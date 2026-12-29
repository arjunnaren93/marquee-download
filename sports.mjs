// Lists every sport, league and team, the week's games with how big each one is, and which TV channels are showing them.
// Scores and schedules: ESPN's public feed. Channel guides: open-epg.com and epgshare01.online.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { spell } from './spell.mjs';

const FEED = 'https://site.api.espn.com/apis/site/v2/sports/', TABLES = 'https://site.api.espn.com/apis/v2/sports/';
const CRICKET = 'https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=cricket&region=in&lang=en';
const DAY = 86400000, NOW = Date.now();
// [id, name, leagues]. A league is [feed path, name, how much a neutral viewer cares 0-10, teams people know best, extra]. Most popular first.
const SPORTS = [
  ['football', 'Football', [
    ['football/nfl', 'NFL', 10, 'Seattle Seahawks|Kansas City Chiefs|Dallas Cowboys|San Francisco 49ers|Philadelphia Eagles|Green Bay Packers|Buffalo Bills|Detroit Lions'],
    ['football/college-football', 'College football', 7, 'Washington Huskies|Ohio State Buckeyes|Alabama Crimson Tide|Georgia Bulldogs|Texas Longhorns|Michigan Wolverines|Notre Dame Fighting Irish|Oregon Ducks|USC Trojans|LSU Tigers', { q: 'groups=80', weeks: 1 }],
    ['football/ufl', 'UFL', 2, '']]],
  ['soccer', 'Soccer', [
    ['soccer/eng.1', 'Premier League', 10, 'Manchester City|Liverpool|Arsenal|Manchester United|Chelsea|Tottenham Hotspur|Newcastle United|Aston Villa'],
    ['soccer/uefa.champions', 'Champions League', 10, 'Real Madrid|Barcelona|Bayern Munich|Paris Saint-Germain|Internazionale'],
    ['soccer/esp.1', 'La Liga', 9, 'Real Madrid|Barcelona|Atlético Madrid|Athletic Club|Real Betis'],
    ['soccer/ita.1', 'Serie A', 7, 'Internazionale|Juventus|AC Milan|Napoli|AS Roma'],
    ['soccer/ger.1', 'Bundesliga', 7, 'Bayern Munich|Borussia Dortmund|Bayer Leverkusen'],
    ['soccer/fra.1', 'Ligue 1', 6, 'Paris Saint-Germain|Marseille|Lyon'],
    ['soccer/usa.1', 'MLS', 6, 'Seattle Sounders FC|Inter Miami CF|LA Galaxy|LAFC|Atlanta United FC'],
    ['soccer/fifa.world', 'World Cup', 10, 'Argentina|Brazil|France|England|Spain|Germany|Portugal|United States'],
    ['soccer/uefa.europa', 'Europa League', 6, ''], ['soccer/uefa.europa.conf', 'Conference League', 4, ''],
    ['soccer/eng.fa', 'FA Cup', 7, ''], ['soccer/eng.league_cup', 'Carabao Cup', 6, ''], ['soccer/esp.copa_del_rey', 'Copa del Rey', 6, ''],
    ['soccer/uefa.nations', 'Nations League', 6, ''], ['soccer/uefa.euro', 'Euros', 9, ''], ['soccer/fifa.cwc', 'Club World Cup', 6, ''],
    ['soccer/ind.1', 'Indian Super League', 5, 'Kerala Blasters FC|Mohun Bagan Super Giant|Bengaluru FC|East Bengal FC|Chennaiyin FC'],
    ['soccer/mex.1', 'Liga MX', 6, 'América|Guadalajara|Cruz Azul'], ['soccer/eng.2', 'Championship', 5, ''], ['soccer/sco.1', 'Scottish Premiership', 4, 'Celtic|Rangers'],
    ['soccer/ned.1', 'Eredivisie', 4, ''], ['soccer/por.1', 'Liga Portugal', 4, ''], ['soccer/tur.1', 'Super Lig', 4, ''], ['soccer/ksa.1', 'Saudi Pro League', 5, 'Al Nassr|Al Hilal'],
    ['soccer/bra.1', 'Brazil Serie A', 4, ''], ['soccer/arg.1', 'Argentina Primera', 4, ''], ['soccer/conmebol.libertadores', 'Copa Libertadores', 5, ''],
    ['soccer/usa.nwsl', 'NWSL', 5, 'Seattle Reign FC'], ['soccer/eng.w.1', "Women's Super League", 4, ''], ['soccer/jpn.1', 'J1 League', 3, ''], ['soccer/aus.1', 'A-League', 3, ''],
    ['soccer/afc.asian.cup', 'Asian Cup', 6, ''], ['soccer/caf.nations', 'Africa Cup of Nations', 6, ''], ['soccer/fifa.friendly', 'International friendlies', 3, '']]],
  ['basketball', 'Basketball', [
    ['basketball/nba', 'NBA', 9, 'Los Angeles Lakers|Golden State Warriors|Boston Celtics|New York Knicks|Portland Trail Blazers|Denver Nuggets|San Antonio Spurs|Oklahoma City Thunder'],
    ['basketball/wnba', 'WNBA', 6, 'Seattle Storm|Indiana Fever|Las Vegas Aces|New York Liberty'],
    ['basketball/mens-college-basketball', 'College basketball', 6, 'Duke Blue Devils|North Carolina Tar Heels|Kansas Jayhawks|Kentucky Wildcats|Gonzaga Bulldogs|UConn Huskies|Washington Huskies', { q: 'groups=50', days: 3 }],
    ['basketball/womens-college-basketball', "Women's college", 5, 'South Carolina Gamecocks|UConn Huskies|LSU Tigers|Iowa Hawkeyes', { q: 'groups=50', days: 3 }]]],
  ['cricket', 'Cricket', []],
  ['baseball', 'Baseball', [['baseball/mlb', 'MLB', 8, 'Seattle Mariners|New York Yankees|Los Angeles Dodgers|Boston Red Sox|San Francisco Giants|Chicago Cubs']]],
  ['hockey', 'Hockey', [['hockey/nhl', 'NHL', 8, 'Seattle Kraken|Edmonton Oilers|Toronto Maple Leafs|Vegas Golden Knights|New York Rangers'], ['hockey/mens-college-hockey', 'College hockey', 2, '']]],
  ['racing', 'Motor racing', [['racing/f1', 'Formula 1', 9, '', { event: /\b(f1|formula 1|formula one)\b/i }], ['racing/nascar-premier', 'NASCAR', 6, '', { event: /\bnascar\b/i }], ['racing/irl', 'IndyCar', 5, '', { event: /\bindycar\b/i }]]],
  ['fighting', 'Fighting', [['mma/ufc', 'UFC', 8, '', { event: /\bufc\b/i }]]],
  ['tennis', 'Tennis', [['tennis/atp', "Men's tennis", 6, '', { event: /\b(atp|tennis)\b/i }], ['tennis/wta', "Women's tennis", 6, '', { event: /\b(wta|tennis)\b/i }]]],
  ['golf', 'Golf', [['golf/pga', 'PGA Tour', 6, '', { event: /\b(pga|golf)\b/i }], ['golf/liv', 'LIV Golf', 4, '', { event: /\bliv golf\b/i }]]],
  ['rugby', 'Rugby', [['rugby/180659', 'Six Nations', 7, ''], ['rugby/267979', 'Premiership Rugby', 4, ''], ['rugby/242041', 'Super Rugby', 4, ''], ['rugby-league/3', 'NRL', 4, '']]],
  ['aussie', 'Aussie rules', [['australian-football/afl', 'AFL', 4, '']]],
  ['lacrosse', 'Lacrosse', [['lacrosse/pll', 'PLL', 2, '']]]
];
// Cricket has no fixed leagues in the feed: tours come and go, so they are sorted into a few that don't.
const NATIONS = 'India|Australia|England|Pakistan|New Zealand|South Africa|Sri Lanka|West Indies|Bangladesh|Afghanistan|Ireland|Zimbabwe|Netherlands|Scotland|Nepal|United States of America'.split('|');
const CRICKETS = [['cricket/8048', 'IPL', 9, /indian premier league/i], ['cricket/intl', 'International cricket', 9, null], ['cricket/8044', 'Big Bash', 6, /^big bash/i], ['cricket/psl', 'Pakistan Super League', 6, /pakistan super league/i],
  ['cricket/hundred', 'The Hundred', 6, /hundred/i], ['cricket/mlc', 'Major League Cricket', 6, /major league cricket/i], ['cricket/sa20', 'SA20', 6, /^sa20|sa20/i], ['cricket/wpl', "Women's Premier League", 6, /women's premier league/i], ['cricket/other', 'Other cricket', 2, null]];
const IPL = [['Chennai Super Kings', 'CSK', 335974], ['Mumbai Indians', 'MI', 335978], ['Royal Challengers Bengaluru', 'RCB', 335970], ['Kolkata Knight Riders', 'KKR', 335971], ['Sunrisers Hyderabad', 'SRH', 628333], ['Rajasthan Royals', 'RR', 335977], ['Delhi Capitals', 'DC', 335975], ['Punjab Kings', 'PBKS', 335973], ['Gujarat Titans', 'GT', 1298769], ['Lucknow Super Giants', 'LSG', 1298768]];

async function get(url) {
  for (let tries = 1; tries < 4; tries++) {
    const r = await fetch(url).catch(() => null);
    if (r?.ok) return r.json().catch(() => null);
    if (r && r.status < 500 && r.status !== 429) return null;
    await new Promise(f => setTimeout(f, 1200 * tries));
  }
  return null;
}
async function each(list, n, job) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) await job(list[i++]); })); }
const ymd = t => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// ---------- teams and games ----------
const LOGO = 'https://a.espncdn.com/i/teamlogos/';
/** A team's colour, unless it is so light or dark that it says nothing on a TV. */
function shade(c) { c = String(c || '').replace('#', '').toLowerCase(); if (!/^[0-9a-f]{6}$/.test(c)) return 0; const n = [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); return Math.min(...n) > 175 || Math.max(...n) < 48 ? 0 : c; }
const pic = u => !u ? 0 : u.startsWith(LOGO) ? '~' + u.slice(LOGO.length) : u;
const kindOf = path => path.startsWith('soccer/') ? 'soccer' : path.startsWith('cricket/') ? 'cricket' : path;
const teams = {}, places = {}, games = [], leagues = [];
function team(path, t) {
  const kind = kindOf(path), all = teams[kind] ||= {};
  if (!t?.id || +t.id < 0) return null;
  const name = t.displayName || t.name || '', short = kind === 'cricket' ? name : t.shortDisplayName || t.abbreviation || name, logo = t.logo || t.logos?.[0]?.href;
  if (t.location) places[kind + t.id] = t.location;
  const old = all[t.id], tint = shade(t.color) || shade(t.alternateColor) || 0;
  // The letters a scoreboard shows, when they aren't already in the crest's address.
  const code = /^[A-Za-z]{2,5}$/.test(t.abbreviation || '') && !String(logo || '').toLowerCase().endsWith('/' + t.abbreviation.toLowerCase() + '.png') ? t.abbreviation.toUpperCase() : 0;
  if (!old) all[t.id] = code ? [name, short === name ? 0 : short, pic(logo), tint, code] : [name, short === name ? 0 : short, pic(logo), tint];
  else { if (!old[2] && logo) old[2] = pic(logo); if (!old[3]) old[3] = tint; if (!old[4] && code) old[4] = code; }
  return +t.id;
}
const placeholder = n => !n || /^(tb[acd]|winner|loser|to be|group [a-z]|[12]st|2nd|3rd)\b|\/|winner|qualifier/i.test(n);
/** Points per game, or share of games won, from "12-3-2". */
function form(record, soccer) {
  const m = /^(\d+)-(\d+)(?:-(\d+))?/.exec(record || ''); if (!m) return null;
  const [w, b, c] = [+m[1], +m[2], +(m[3] || 0)], n = w + b + c;
  return n < 5 ? null : soccer ? (3 * w + b) / n / 3 : (w + c / 2) / n;
}
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

async function league(sport, [path, name, care, best, extra = {}]) {
  const list = await get(`${FEED}${path}/teams?limit=1000`), members = [];
  for (const x of list?.sports?.[0]?.leagues?.[0]?.teams || []) if (!extra.event && x.team.logos?.length && !placeholder(x.team.displayName)) { const id = team(path, x.team); if (id) members.push(id); }
  const table = {};
  if (/^(soccer|rugby|rugby-league|australian-football)\//.test(path)) {
    const t = await get(`${TABLES}${path}/standings`), groups = t?.children || [];
    if (groups.length === 1) for (const e of groups[0].standings?.entries || []) { const r = e.stats?.find(s => s.name === 'rank')?.value, p = e.stats?.find(s => s.name === 'gamesPlayed')?.value; if (r && p > 3) table[e.team.id] = r; }
  }
  // Yesterday to a week ahead. Busy leagues only a few days ahead, to keep this small.
  const ahead = extra.days || (path.startsWith('soccer/') ? 16 : 10), q = extra.q ? '&' + extra.q : '', found = new Map(); let logo = '';
  // The feed takes a day or a whole month, not a range.
  const spans = extra.event || path.startsWith('soccer/') ? [...new Set([ymd(NOW - DAY).slice(0, 6), ymd(NOW + ahead * DAY).slice(0, 6)])] : Array.from({ length: ahead + 2 }, (_, i) => ymd(NOW + (i - 1) * DAY));
  await each(spans, 4, async d => {
    const j = await get(`${FEED}${path}/scoreboard?dates=${d}&limit=400${q}`);
    logo ||= j?.leagues?.[0]?.logos?.[0]?.href || '';
    for (const e of j?.events || []) found.set(e.id, e);
  });
  let n = 0;
  for (const e of found.values()) {
    if (extra.event) {
      // A race weekend or a fight night: each session is its own entry.
      const parts = /^racing|^mma/.test(path) ? /^mma/.test(path) ? [{ date: e.date, status: e.status }] : e.competitions || [] : [{ date: e.date, status: e.status, end: e.endDate }];
      for (const c of parts) {
        const at = Date.parse(c.date || e.date), st = (c.status || e.status)?.type || {}, session = c.type?.text || c.type?.abbreviation || '';
        const end = c.end ? Date.parse(c.end) : 0; if (end ? end < NOW - DAY || at > NOW + 7 * DAY : at < NOW - DAY || at > NOW + 7 * DAY) continue;
        games.push({ path, id: e.id + (parts.length > 1 ? '-' + c.id : ''), at, end, event: (e.shortName && e.shortName.length > 12 && !/^mma/.test(path) ? e.shortName : e.name) || e.name, session: parts.length > 1 ? SESSIONS[session] || session : '', big: 0, why: '' }); n++;
      }
      continue;
    }
    const c = e.competitions?.[0] || {}, h = c.competitors?.find(x => x.homeAway === 'home'), a = c.competitors?.find(x => x.homeAway === 'away'), at = Date.parse(e.date);
    if (!h?.team || !a?.team || at < NOW - 1.3 * DAY || at > NOW + ahead * DAY || placeholder(h.team.displayName) || placeholder(a.team.displayName)) continue;
    const state = (e.status || c.status)?.type || {}; if (/postponed|canceled|cancelled/i.test(state.name || '')) continue;
    const home = team(path, h.team), away = team(path, a.team); if (!home || !away) continue;
    // How big is it? A final or knockout first, then two sides near the top.
    let big = 0, why = '';
    const note = [c.notes?.[0]?.headline, e.season?.slug, c.type?.text, e.week?.text].filter(Boolean).join(' '), soccer = path.startsWith('soccer/');
    if (/\bsuper bowl\b/i.test(note)) [big, why] = [60, 'Super Bowl'];
    else if (/(^|[^-a-z])finals?\b/i.test(note.replace(/(semi|quarter)[- ]?finals?/gi, '')) && !/round|1st|first/i.test(note)) [big, why] = [50, 'Final'];
    else if (/semi-?\s?finals?/i.test(note)) [big, why] = [35, 'Semifinal'];
    else if (/quarter-?\s?finals?/i.test(note)) [big, why] = [26, 'Quarterfinal'];
    else if (e.season?.type === 3 && !soccer) [big, why] = /college/.test(path) ? [18, c.notes?.[0]?.headline && c.notes[0].headline.length < 34 ? c.notes[0].headline : 'Postseason'] : [26, 'Playoffs'];
    const rh = table[h.team.id], ra = table[a.team.id], size = Object.keys(table).length;
    if (rh && ra && size > 8) {
      if (rh + ra <= 7) { big += 24; why ||= `${nth(rh)} v ${nth(ra)}`; } else if (rh <= 6 && ra <= 6) { big += 14; why ||= `${nth(rh)} v ${nth(ra)}`; } else if (Math.min(rh, ra) <= 3) big += 5;
    } else {
      const ranks = [h, a].map(x => x.curatedRank?.current).map(r => r > 0 && r <= 25 ? r : 0);
      if (ranks[0] && ranks[1]) { big += ranks[0] + ranks[1] < 20 ? 24 : 15; why ||= `No. ${Math.min(...ranks)} v No. ${Math.max(...ranks)}`; } else if (ranks[0] || ranks[1]) big += 6;
      else { const f = [h, a].map(x => form(x.records?.[0]?.summary, soccer)); if (f[0] && f[1]) { if (Math.min(...f) >= .62) { big += 16; why ||= 'Two of the best'; } else if (Math.min(...f) >= .52) big += 5; } }
    }
    const tv = [...new Set([...(c.broadcasts || []).flatMap(b => b.names || []), ...(c.geoBroadcasts || []).map(b => b.media?.shortName)].filter(Boolean))].slice(0, 4);
    games.push({ path, id: e.id, at, home, away, big, why, tv, soccer }); n++;
  }
  const pick = best.split('|').filter(Boolean).map(n => members.find(id => teams[kindOf(path)][id][0] === n)).filter(Boolean);
  const missing = best.split('|').filter(n => n && !members.some(id => teams[kindOf(path)][id][0] === n)); if (missing.length) console.log('not found in', name, missing.join(', '));
  leagues.push({ sport, path, name, care, logo, n, members, pick, event: !!extra.event });
}
const SESSIONS = { FP1: 'Practice 1', FP2: 'Practice 2', FP3: 'Practice 3', Qual: 'Qualifying', SS: 'Sprint qualifying', SR: 'Sprint', Race: 'Race' };

async function cricket() {
  const j = await get(CRICKET), out = Object.fromEntries(CRICKETS.map(c => [c[0], { sport: 'cricket', path: c[0], name: c[1], care: c[2], logo: '', n: 0, members: [], pick: [], event: false }]));
  const add = (path, id) => { if (!out[path].members.includes(id)) out[path].members.push(id); };
  for (const [name, short, id] of IPL) { team('cricket/8048', { id, name, abbreviation: short, logo: `${LOGO}cricket/500/${id}.png` }); add('cricket/8048', id); }
  NATIONS.forEach((n, i) => { const id = [6, 2, 1, 7, 5, 3, 8, 4, 25, 40, 29, 9, 15, 30, 32, 11][i]; team('cricket/intl', { id, name: n, logo: `${LOGO}cricket/500/${id}.png` }); add('cricket/intl', id); });
  out['cricket/intl'].pick = [6, 2, 1, 7, 5, 3, 8, 4]; out['cricket/8048'].pick = [335974, 335978, 335970, 335971];
  for (const l of j?.sports?.[0]?.leagues || []) for (const e of l.events || []) {
    const [h, a] = e.competitors || []; if (!h || !a) continue;
    const at = Date.parse(e.date), end = Date.parse(e.endDate || '') || 0;
    if ((end || at + 9 * 3600000) < NOW - DAY || at > NOW + 7 * DAY) continue;
    const full = n => NATIONS.includes((n || '').replace(/ Women$/, '')), path = (CRICKETS.find(c => c[3]?.test(l.name)) || (full(h.displayName) && full(a.displayName) ? CRICKETS[1] : CRICKETS[8]))[0];
    const home = team(path, { ...h, id: h.id }), away = team(path, { ...a, id: a.id }); if (!home || !away) continue;
    if (path !== 'cricket/other') { add(path, home); add(path, away); }
    const nations = path === 'cricket/intl' && !/Women/.test(h.displayName), top = NATIONS.slice(0, 6), final = /\bfinal\b/i.test(e.note || e.description || '');
    games.push({ path, id: e.id, at, end: end && end - at > DAY ? end : 0, home, away, big: final ? 40 : nations && top.includes(h.displayName) && top.includes(a.displayName) ? 20 : 0, why: final ? 'Final' : '', tv: [], soccer: true, feed: 'cricket/' + l.id }); out[path].n++;
  }
  leagues.push(...Object.values(out));
}

// ---------- which channels ----------
const NICK = { 'manchester city': 'man city', 'manchester united': 'man united|man utd|man u', 'tottenham hotspur': 'tottenham|spurs', 'wolverhampton wanderers': 'wolves|wolverhampton', 'nottingham forest': 'nottm forest|forest', 'newcastle united': 'newcastle', 'brighton and hove albion': 'brighton', 'leeds united': 'leeds', 'west ham united': 'west ham', 'leicester city': 'leicester', 'ipswich town': 'ipswich', 'coventry city': 'coventry', 'hull city': 'hull',
  'sheffield united': 'sheff utd|sheffield utd', 'sheffield wednesday': 'sheff wed', 'norwich city': 'norwich', 'west bromwich albion': 'west brom', 'queens park rangers': 'qpr', 'atletico madrid': 'atletico|atl madrid|atl de madrid', 'athletic club': 'athletic bilbao|ath bilbao', 'real betis': 'betis', 'real sociedad': 'sociedad', 'celta vigo': 'celta', 'rayo vallecano': 'rayo', 'deportivo alaves': 'alaves', 'paris saint germain': 'psg|paris sg|paris', 'internazionale': 'inter|inter milan', 'ac milan': 'milan', 'as roma': 'roma', 'bayern munich': 'bayern|bayern munchen|fc bayern', 'borussia dortmund': 'dortmund', 'bayer leverkusen': 'leverkusen', 'borussia monchengladbach': 'gladbach|monchengladbach', 'rb leipzig': 'leipzig', 'eintracht frankfurt': 'frankfurt', 'marseille': 'olympique de marseille|olympique marseille', 'lyon': 'olympique lyonnais',
  'los angeles clippers': 'la clippers', 'la clippers': 'los angeles clippers', 'united states': 'usa|usmnt', 'united states of america': 'usa',
  'new zealand': 'nz', 'australia': 'aus', 'england': 'eng', 'india': 'ind', 'pakistan': 'pak', 'sri lanka': 'sri|slk', 'south africa': 'rsa', 'west indies': 'windies', 'bangladesh': 'ban|bgd', 'afghanistan': 'afg', 'ireland': 'ire', 'zimbabwe': 'zim',
  'adelaide strikers': 'strikers|adelaide s', 'brisbane heat': 'heat|brisbane h', 'hobart hurricanes': 'hurricanes|hobart h', 'melbourne renegades': 'renegades|melbourne r', 'melbourne stars': 'stars|melbourne s', 'perth scorchers': 'scorchers|perth s', 'sydney sixers': 'sixers|sydney s', 'sydney thunder': 'thunder|sydney t',
  'chennai super kings': 'csk', 'mumbai indians': 'mi v|v mi', 'royal challengers bengaluru': 'rcb', 'kolkata knight riders': 'kkr', 'sunrisers hyderabad': 'srh', 'delhi capitals': 'dc v|v dc', 'punjab kings': 'pbks', 'rajasthan royals': 'rr v|v rr', 'gujarat titans': 'gt v|v gt', 'lucknow super giants': 'lsg' };
const names = new Map();
function namesOf(kind, id) {
  const k = kind + id; if (names.has(k)) return names.get(k);
  const t = teams[kind][id], full = norm(t[0]), out = new Set([full]), nick = /^(football|basketball|baseball|hockey)\//.test(kind);
  if (t[1] && norm(t[1]).length > 3) out.add(norm(t[1]));
  if (kind === 'soccer' || kind === 'cricket') { const bare = full.replace(/\b(afc|fc|cf|sc|ac|as|rc|ssc|cd|ud|sd|rcd|ca|club)\b/g, '').replace(/\s+/g, ' ').trim(); if (bare.length > 3) out.add(bare); for (const n of (NICK[bare] || NICK[full] || '').split('|')) if (n) out.add(n); }
  else for (const n of (NICK[full] || '').split('|')) if (n) out.add(n);
  const list = [...out]; if (/college/.test(kind)) list.push(norm(places[k] || ''));
  const r = new RegExp('(?:^| )(?:' + [...new Set(list)].filter(x => x.length > 2 || x === 'nz').sort((a, b) => b.length - a.length).join('|') + ')(?= |$)');
  names.set(k, r); return r;
}
// Same city, different team: "Manchester United v Nottingham Forest" must not count for a Manchester City game. Full names take care of that.
const OLD = /\b(hlts|highlights?|hls|replay|classics?|retro|greatest|encore|rewind|review|preview|magazine|repeat|best of|on demand|melhores|resumen|goals? show|goal zone|goalzone|pre-?game|post-?game|pre-?match|countdown|build ?-?up|tailgate|live scores|matchday|press conference|analysis|no game today|draft|legends?|r\/l)\b|\(r\)|\brepl\b/i;
const SKIP = /event\s?\d|^V[A-Z0-9]|leaguepass|centerice|extrainnings|directkick|gamepass|^sxm|siriusxm|radio|^[KW][A-Z]{2,3}(DT|LD|CD|CA|TV)?\d*\.us$|^[KW]\d\d[A-Z]{2}/i;
const LOCAL = /^(ABC|NBC|CBS|FOX|CW|Telemundo|Univision|MyNetworkTV|UniMas)(?:([KW][A-Z]{2,3})(?:DT\d?|LD\d?|CD\d?)?)?([A-Z][A-Za-z]*?)([A-Z]{2})\.us$/;
const stamp = s => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12)) - (s[15] ? (s[15] === '-' ? -1 : 1) * (+s.slice(16, 18) * 60 + +s.slice(18, 20)) * 60000 : 0);
const plain = s => s.replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
async function guide(country, code, byHour, events) {
  const second = /^[A-Z]/.test(country), r = await fetch(second ? `https://epgshare01.online/epgshare01/epg_ripper_${country}.xml.gz` : `https://www.open-epg.com/files/${country}.xml.gz`).catch(() => null); if (!r?.ok) { console.log('::warning::no guide for', country, r?.status); return; }
  const titles = {}; let n = 0, hits = 0;
  // One programme a line in these files, but don't count on it.
  let rest = '';
  const one = x => {
    if (x.startsWith('<channel')) { const m = /id="([^"]+)"[^]*?<display-name[^>]*>([^<]*)/.exec(x); if (m) titles[m[1]] = plain(m[2]).replace(/\.[a-z]{2}\d?$/, ''); return; }
    const a = /^[^>]*/.exec(x)[0], m = [0, 'start', 'stop', 'channel'].map(k => k && (new RegExp('\\b' + k + '="([^"]+)"').exec(a) || [])[1]); if (!m[1] || !m[2] || !m[3]) return;
    n++; if (SKIP.test(m[3])) return;
    const from = stamp(m[1]), to = stamp(m[2]); if (to < NOW - 3600000 || from > NOW + 7 * DAY || to - from < 40 * 60000) return;
    const near = byHour.get(Math.floor(from / 3600000)), many = events.filter(g => from < (g.end || g.at + 4 * 3600000) && to > g.at + 20 * 60000 && from > g.at - 2 * 3600000); if (!near && !many.length) return;
    const title = plain(/<title[^>]*>([^<]*)/.exec(x)?.[1] || ''), sub = plain(/<sub-title[^>]*>([^<]*)/.exec(x)?.[1] || ''), desc = plain(/<desc[^>]*>([^<]*)/.exec(x)?.[1] || '');
    if (OLD.test(title) || OLD.test(sub)) return;
    // The Australian guide says LIVE when it is, so anything else there is a repeat.
    if (country === 'AU1' && !/^live/i.test(title)) return;
    const head = norm(title + ' ' + sub), body = norm(desc.slice(0, 260)), put = (g, sure) => {
      hits++; let key = m[3] + '|' + code;
      // Both sources list the big channels, each with its own spelling. Keep one.
      if (second && !g.on.has(key)) { const k = spell(titles[m[3]] || m[3]); for (const [o, v] of g.on) if (o.endsWith('|' + code) && spell(v[3]) === k) { key = o; break; } }
      const old = g.on.get(key); if (old) old[4].push([from, to, sure]); else g.on.set(key, [from, to, sure, titles[m[3]] || m[3], [[from, to, sure]]]); };
    for (const g of near || []) {
      if (from > g.at + 40 * 60000 || from < g.at - 150 * 60000 || (to < g.at + 60 * 60000)) continue;
      const kind = kindOf(g.path), h = namesOf(kind, g.home), a = namesOf(kind, g.away);
      if (h.test(head) && a.test(head)) put(g, 2); else if (h.test(head + ' ' + body) && a.test(head + ' ' + body) && SPORTY.test(head)) put(g, 1);
    }
    for (const g of many) {
      if (g.home) { const kind = kindOf(g.path), h = namesOf(kind, g.home), a = namesOf(kind, g.away); if (h.test(head) && a.test(head)) put(g, 2); else if (/cricket|test|odi|t20/.test(head) && h.test(head + ' ' + body) && a.test(head + ' ' + body)) put(g, 1); }
      else if (g.match.test(title + ' ' + sub) && (/\blive\b/i.test(title + ' ' + sub) || Math.abs(from - g.at) < 75 * 60000) && !/\b(show|weekly|unlocked|story|countdown|now|embedded|tuf|ultimate fighter)\b/i.test(title)) {
        // The right day of the right thing: a race must say race, not practice.
        const s = norm(g.session || ''), wants = s && s.split(' ')[0]; if (wants && !head.includes(wants) && !(wants === 'race' && /grand prix|race|400|500|300/.test(head) && !/practice|qualif|sprint/.test(head))) continue; put(g, 1);
      }
    }
  };
  for await (const chunk of Readable.fromWeb(r.body).pipe(createGunzip()).setEncoding('utf8')) {
    rest += chunk; let at, from = 0;
    while ((at = rest.indexOf('</', from)) >= 0) {
      const isP = rest.startsWith('</programme>', at), isC = !isP && rest.startsWith('</channel>', at);
      if (!isP && !isC) { from = at + 2; continue; }
      const piece = rest.slice(0, at), open = Math.max(piece.lastIndexOf('<programme'), piece.lastIndexOf('<channel ')); if (open >= 0) one(piece.slice(open));
      rest = rest.slice(at + (isP ? 12 : 10)); from = 0;
    }
  }
  console.log(country, Object.keys(titles).length, 'channels', n, 'programmes', hits, 'matches');
}
const SPORTY = /live|football|futbol|soccer|league|liga|nba|nfl|nhl|mlb|ncaa|basketball|hockey|baseball|cup|cricket|test|odi|t20|bundesliga|serie|ligue|copa|rugby|nrl|afl|premier/;

const flat = SPORTS.flatMap(([s, , ls]) => ls.map(l => [s, l]));
await Promise.all([each(flat, 6, ([s, l]) => league(s, l)), cricket()]);
const where = p => { const i = flat.findIndex(x => x[1][0] === p), k = i < 0 ? 'cricket' : flat[i][0]; return SPORTS.findIndex(s => s[0] === k) * 100 + (i < 0 ? CRICKETS.findIndex(c => c[0] === p) : i); };
leagues.sort((a, b) => where(a.path) - where(b.path)); games.sort((a, b) => a.at - b.at);
if (games.length < 5) { console.log('::warning::The score feed did not answer, so the old lists stay.'); process.exit(0); }
const byHour = new Map(), events = [], match = Object.fromEntries(flat.filter(x => x[1][4]?.event).map(x => [x[1][0], x[1][4].event]));
for (const g of games) {
  g.on = new Map(); g.match = match[g.path];
  if (g.match || g.end) events.push(g); else if (g.at > NOW - 5 * 3600000) for (let h = Math.floor(g.at / 3600000) - 3; h <= Math.floor(g.at / 3600000) + 1; h++) byHour.set(h, [...(byHour.get(h) || []), g]);
}
for (const [c, code] of [['unitedkingdom', 'uk'], ['india', 'in'], ['canada', 'ca'], ['australia', 'au'], ['unitedstates', 'us'], ['IN4', 'in'], ['AU1', 'au'], ['UK1', 'uk'], ['US2', 'us'], ['CA2', 'ca']]) await guide(c, code, byHour, events);

// ---------- write it small ----------
// A day's play is listed session by session. Join them up over the breaks, and keep the stretch that is on now or next.
for (const g of games) for (const [key, v] of g.on) {
  const runs = []; for (const x of v[4].sort((a, b) => a[0] - b[0])) { const last = runs[runs.length - 1]; if (last && x[0] - last[1] < 75 * 60000) { last[1] = Math.max(last[1], x[1]); last[2] = Math.max(last[2], x[2]); } else runs.push([...x]); }
  const best = runs.find(x => x[1] > NOW) || runs[runs.length - 1]; g.on.set(key, [best[0], best[1], best[2], v[3]]);
}
// A national network's listing can name several games at once, because each town gets a different one. That is only a maybe.
const taken = new Map();
for (const g of games) for (const [key, v] of g.on) if (!LOCAL.test(key.split('|')[0])) taken.set(key, [...(taken.get(key) || []), [g, v]]);
for (const list of taken.values()) for (const [g, v] of list) if (list.some(([o, w]) => o !== g && Math.min(v[1], w[1]) - Math.max(v[0], w[0]) > 45 * 60000)) v[2] = v[2] === 2 && list.filter(([o, w]) => o !== g && w[2] === 2 && Math.min(v[1], w[1]) - Math.max(v[0], w[0]) > 45 * 60000).length === 0 ? 2 : 0;
const channels = [], index = new Map(), min = t => Math.round(t / 60000);
const chan = (name, code) => { const k = name + '|' + code; if (!index.has(k)) { index.set(k, channels.length); channels.push(k); } return index.get(k); };
const paths = leagues.map(l => l.path);
// Two NFL games on the same network at the same time go to different towns, so then every town is listed.
const split = new Set(), nets = games.map(g => { const n = {}; for (const [key, v] of g.on) { const m = LOCAL.exec(key.split('|')[0]); if (m) n[m[1]] = v; } return n; });
nets.forEach((a, i) => nets.forEach((b, j) => { if (i !== j) for (const n in a) if (b[n] && games[i].path === games[j].path && Math.min(a[n][1], b[n][1]) - Math.max(a[n][0], b[n][0]) > 45 * 60000) split.add(i + n); }));
const slate = games.map((g, at) => {
  // Dozens of local stations become one entry: the whole network, or the towns that get it.
  const nets = {}, on = [];
  for (const [key, [from, to, sure, title]] of g.on) {
    const [id, code] = key.split('|'), m = code === 'us' && LOCAL.exec(id);
    if (m) (nets[m[1]] ||= { from, to, at: new Set() }).at.add((m[2] ? m[2] + ' ' : '') + m[3].replace(/([a-z])([A-Z])/g, '$1 $2'));
    else on.push([chan(title, code), min(from), min(to), sure]);
  }
  for (const [net, x] of Object.entries(nets)) {
    if (x.at.size > 60 && !split.has(at + net)) on.push([chan(net, 'us'), min(x.from), min(x.to), 2]);
    else for (const town of x.at) on.push([chan(net + ' @' + town, 'us'), min(x.from), min(x.to), 2]);
  }
  on.sort((a, b) => b[3] - a[3]);
  const row = [paths.indexOf(g.path), g.id, min(g.at), g.home || 0, g.away || 0, g.big, g.why || 0, g.tv?.length ? g.tv : 0, on.slice(0, 260), g.event ? [g.event, g.session || 0] : 0, g.end ? min(g.end) : 0, g.feed || 0];
  while (row.length && row[row.length - 1] === 0) row.pop();
  return row;
});
mkdirSync('out', { recursive: true });
writeFileSync('out/leagues.json', JSON.stringify({ updated: new Date().toISOString(), sports: [...SPORTS.map(s => [s[0], s[1]])], leagues: leagues.map(l => [l.sport, l.path, l.name, l.care, l.logo, l.members, l.pick, l.event ? 1 : 0]), teams }));
writeFileSync('out/slate.json', JSON.stringify({ updated: new Date().toISOString(), paths, channels, games: slate }));
// TVs that get updates early read this one.
writeFileSync('out/slate-next.json', JSON.stringify({ updated: new Date().toISOString(), paths, channels, games: slate }));
console.log(leagues.length, 'leagues', Object.values(teams).reduce((n, t) => n + Object.keys(t).length, 0), 'teams', games.length, 'games', games.filter(g => g.on.size).length, 'with channels');
for (const l of leagues) { const g = games.filter(x => x.path === l.path && x.at > NOW - 3600000); if (g.length) console.log(l.name.padEnd(28), g.length, 'ahead,', g.filter(x => x.on.size).length, 'on a guide channel'); }
