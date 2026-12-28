// A TV guide for the next day and a half, for the many channels a TV service sends no listings for.
// Listings: epgshare01.online, open-epg.com, epg.pw and i.mjh.nz (Pluto TV, Samsung TV Plus, Plex). Written in small pieces, so a TV only fetches the ones it needs.
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { Readable } from 'node:stream';
import { spell, clean } from './spell.mjs';
const NOW = Date.now(), MIN = 60000, FROM = NOW - 60 * MIN, TO = NOW + 30 * 60 * MIN, PIECES = 256, BASE = Math.floor(NOW / 86400000) * 1440;
const share = f => `https://epgshare01.online/epgshare01/epg_ripper_${f}.xml.gz`, open = f => `https://www.open-epg.com/files/${f}.xml.gz`, free = f => `https://i.mjh.nz/${f}.xml.gz`;
// Best first: the earlier source wins when both list a channel.
const SOURCES = [['us', share('US2')], ['us', open('unitedstates')], ['uk', open('unitedkingdom')], ['uk', share('UK1')], ['in', open('india')], ['in', share('IN4')], ['in', share('IN1')], ['ca', share('CA2')], ['ca', open('canada')], ['au', share('AU1')], ['au', open('australia')], ['au', 'https://epg.pw/xmltv/epg_AU.xml.gz'],
  ['pk', open('pakistan')], ['us', free('PlutoTV/us')], ['us', free('SamsungTVPlus/us')], ['us', free('Plex/us')], ['in', free('SamsungTVPlus/in')]];
// Countries that come in their own small files, titles only. Everyone else shares the main ones.
const abroad = { nz: ['newzealand'], za: ['ZA1', 'southafrica', 'KE1', 'uganda'], dk: ['denmark'], no: ['norway'], fi: ['finland'], se: ['sweden'], de: ['germany', 'DE1'], fr: ['france'], it: ['italy'], pt: ['portugal'], nl: ['netherlands'], at: ['austria', 'AT1'], cz: ['czech'], pl: ['poland'], ro: ['romania'], bg: ['bulgaria', 'BG1'], gr: ['greece', 'GR1'], al: ['albania', 'macedonia'], yu: ['croatia', 'serbia', 'macedonia', 'slovenia'], tr: ['turkey'], ru: ['russia'], il: ['israel'], id: ['indonesia', 'ID1'], ph: ['philippines', 'PH2', 'PH'], br: ['brazil', 'BR2'], ar: ['uae', 'qatar', 'egypt'], cb: ['trinidad', 'jamaica'] };
for (const c in abroad) for (const f of abroad[c]) SOURCES.push([c, /^(RU|PH)$/.test(f) ? `https://epg.pw/xmltv/epg_${f}.xml.gz` : /^[A-Z]/.test(f) ? share(f) : open(f)]);
const NOISE = /^(V\d?|VIG|SXM|DKO|ART|PLUTO|RTV|UK|HC|PRMTV|PARAMOUNT\+?|PEACOCK(TV)?|PR|BOSSDUMMY|N[A-Z]{2,4}|MILB|MLB|MLS|WNBA|AHL|ECHL|SPHL|UFL|EPL|EFL|SPFL|LALIGA|UCL|WHL|OHL|QMJHL|PROSPECTLEAGUE) - |radio|recharge|^home channel|event ?\d+$|^P\+|^espn play|league pass|center ice \d|extra innings|^[KW]\d\d|^24\/7|^stingray|^music choice/i;
const ADULT = /porn|erox|\b(adult|sex\w*|xtsy|babes|penthouse|xxx|playboy|hustler|brazzers|bang u|studio 66|xpanded|penthouse|vivid|babe|babenation|dorcel|redlight)\b|girl girl/i;
const EMPTY = /^(no (event|game|match|program|programme|info|information|data)|to be announced|tba|tbd|sign(ing)? ?off|off air|n\/a|null$|unknown|program(me)?( info)?$|next (game|match):)/i;
// "CBS KIRO Seattle WA"
const LOCAL = /^(ABC|NBC|CBS|FOX|CW|PBS) ([KW][A-Z]{2,3})(?:-?DT\d?)? (.+?),? ([A-Z]{2})$/, NEAR = /^(ABC|NBC|CBS|FOX|CW|PBS) (.+?), ([A-Z]{2})$/;
const stamp = s => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12)) - (s[15] ? (s[15] === '-' ? -1 : 1) * (+s.slice(16, 18) * 60 + +s.slice(18, 20)) * MIN : 0);
const plain = s => (s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;|&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (a, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const cut = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…';
const near = [], alias = new Map(), book = new Map(), report = [];

const SEEN = new Map();
async function read([code, url]) {
  // Macedonia serves two lists, so fetch it once.
  if (SEEN.has(url)) return { ...SEEN.get(url), code };
  const r = await fetch(url).catch(() => null); if (!r?.ok) { console.log('::warning::no guide at', url, r?.status); return null; }
  const names = {}, icons = {}, rows = new Map(); let rest = '';
  const one = x => {
    if (x.startsWith('<channel')) { const m = /id="([^"]+)"[^]*?<display-name[^>]*>([^<]*)/.exec(x); if (m) { names[m[1]] = plain(m[2]).replace(/\.[a-z]{2}\d?$/, ''); const i = /<icon[^>]*src="(https?:[^"]+)"/.exec(x); if (i) icons[m[1]] = plain(i[1]); } return; }
    const a = /^[^>]*/.exec(x)[0], s = /start="([^"]+)"/.exec(a), e = /stop="([^"]+)"/.exec(a), c = /channel="([^"]+)"/.exec(a); if (!s || !e || !c) return;
    const from = stamp(s[1]), to = stamp(e[1]); if (!(to > FROM && from < TO && to > from)) return;
    const title = plain(/<title[^>]*>([^<]*)/.exec(x)?.[1]); if (!title || EMPTY.test(title)) return;
    const sub = plain(/<sub-title[^>]*>([^<]*)/.exec(x)?.[1]), desc = plain(/<desc[^>]*>([^<]*)/.exec(x)?.[1]);
    if (!rows.has(c[1])) rows.set(c[1], []);
    rows.get(c[1]).push([Math.round(from / MIN) - BASE, Math.max(1, Math.round((to - from) / MIN)), cut(title, 80), cut([sub !== title ? sub : '', desc !== title ? desc : ''].filter(Boolean).join('. '), 110)]);
  };
  for await (const chunk of Readable.fromWeb(r.body).pipe(createGunzip()).setEncoding('utf8')) {
    rest += chunk; let at, from = 0;
    while ((at = rest.indexOf('</', from)) >= 0) {
      const p = rest.startsWith('</programme>', at), c = !p && rest.startsWith('</channel>', at); if (!p && !c) { from = at + 2; continue; }
      const piece = rest.slice(0, at), o = Math.max(piece.lastIndexOf('<programme'), piece.lastIndexOf('<channel ')); if (o >= 0) one(piece.slice(o));
      rest = rest.slice(at + (p ? 12 : 10)); from = 0;
    }
  }
  SEEN.clear(); if (url.includes('macedonia')) SEEN.set(url, { url, names, icons, rows });
  return { code, url, names, icons, rows };
}
function add(key, code, list) {
  if (key.length < 2) return false; const k = key + '|' + code; if (book.has(k)) return false; book.set(k, list); return true;
}
const pics = new Map(), picture = (key, code, url) => { if (!url || key.length < 2) return; const k = key + '|' + code, l = pics.get(k) || []; if (l.length < 2 && !l.includes(url)) pics.set(k, [...l, url]); };
for (let i = 0; i < SOURCES.length; i += 3) for (const s of (await Promise.all(SOURCES.slice(i, i + 3).map(x => read(x).catch(e => (console.log('::warning::', x[1], e.message), null))))).filter(Boolean)) {
  let n = 0;
  // A logo is worth having even when there is nothing listed for the channel.
  if (!s.url.includes('unitedstates')) for (const id in s.icons) { const name = s.names[id] || id; if (!ADULT.test(name) && !NOISE.test(name)) picture(spell(clean(name)), s.code, s.icons[id]); }
  for (const [id, list] of s.rows) {
    const name = s.names[id] || id; if ((NOISE.test(name) && !s.url.includes('mjh.nz')) || ADULT.test(name) || ADULT.test(id)) continue;
    list.sort((a, b) => a[0] - b[0]); const rows = list.filter((e, i) => !i || e[0] >= list[i - 1][0] + 1);
    const o = s.code === 'us' && !LOCAL.test(name) && NEAR.exec(name);
    if (o) { near.push([(o[1] + o[2]).toLowerCase().replace(/[^a-z]/g, ''), rows]); continue; }
    const m = s.code === 'us' && LOCAL.exec(name);
    if (m) {
      const call = m[2].toLowerCase(), net = m[1].toLowerCase(), town = net + spell(m[3].split(/[ -]/).slice(0, 3).join(' '));
      if (add(call, 'us', rows.map(e => e.slice(0, 3)))) n++;
      alias.set(net + m[3].toLowerCase().replace(/[^a-z]/g, ''), call); if (!alias.has(net + m[3].split(/[ -]/)[0].toLowerCase())) alias.set(net + m[3].split(/[ -]/)[0].toLowerCase(), call);
      // The networks as New York and Los Angeles see them.
      const coast = { wabc: 'abc', wnbc: 'nbc', wcbs: 'cbs', wnyw: 'fox', wpix: 'cw', wnet: 'pbs', kabc: 'abcwest', knbc: 'nbcwest', kcbs: 'cbswest', kttv: 'foxwest', ktla: 'cwwest' }[call];
      if (coast) book.set(coast + '|us', rows);
      continue;
    }
    // Thousands of small stations, side channels and bare codes are more than a stick needs.
    if (s.url.includes('unitedstates') && (/^[KW][A-Z]{2,3}\b|\b[KW][A-Z]{2,3}[- ]?(DT|LD|CD|TV)?\d*\b.* [A-Z]{2}$|, [A-Z]{2}\b|^[A-Z0-9]{4,9}$/.test(name) && !/^(ESPN[2U]?|HBO|MSNBC|CNBC|HGTV|BRAVO|NEWSMAX|ESPNEWS|CSPAN\d?|MTV\d?)$/.test(name))) continue;
    // beIN's own list spells itself in file names.
    const said = /bein_|alkass_/i.test(name) ? name.replace(/_/g, ' ').replace(/new |digital|mono.*$/gi, ' ').replace(/ (AR|EN)\b.*/, ' ').replace(/sports ?(\d) ?(english|french)/i, 'SPORTS $2 $1') : name;
    if (add(spell(clean(said)), s.code, abroad[s.code] ? rows.filter(e => e[0] + BASE < NOW / MIN + 26 * 60).map(e => e.slice(0, 3)) : rows)) n++;
  }
  report.push(`${s.url.split('/').slice(-2).join('/')}: ${s.rows.size} channels with listings, ${n} used`);
}
for (const [k, rows] of near) if (!alias.has(k)) add(k, 'us', rows.map(e => e.slice(0, 3)));
for (const [k, call] of alias) if (!book.has(k + '|us')) book.set(k + '|us', call);
console.log(report.join('\n'));
if (book.size < 800) { console.log('::warning::Too little came back, so the old guide stays.'); process.exit(0); }
const pieces = Array.from({ length: PIECES }, () => ({})), hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h % PIECES; };
const far = {};
for (const [k, list] of book) { const i = k.lastIndexOf('|'), key = k.slice(0, i), at = k.slice(i + 1); (abroad[at] ? ((far[at + '-' + hash(key) % 8] ||= {})[key] ||= {}) : (pieces[hash(key)][key] ||= {}))[k.slice(i + 1)] = typeof list === 'string' ? list : list.map(e => e[3] ? e : e.slice(0, 3)); }
rmSync('out/guide', { recursive: true, force: true }); mkdirSync('out/guide', { recursive: true });
let total = 0, most = 0; pieces.forEach((p, i) => { const s = JSON.stringify({ base: BASE, at: NOW, channels: p }); total += s.length; most = Math.max(most, s.length); writeFileSync(`out/guide/${i}.json`, s); });
// Every channel there is a listing for, so a TV can tell how much of its own list is covered.
for (const f in far) { const t = JSON.stringify({ base: BASE, at: NOW, channels: far[f] }); total += t.length; most = Math.max(most, t.length); writeFileSync(`out/guide/${f}.json`, t); }
const known = {}; for (const k of book.keys()) { const i = k.lastIndexOf('|'); (known[k.slice(0, i)] ||= []).push(k.slice(i + 1)); }
writeFileSync('out/guide/names.json', JSON.stringify({ at: NOW, names: Object.fromEntries(Object.entries(known).map(([k, v]) => [k, v.join()])) }));
console.log(book.size, 'channels,', (total / 1e6).toFixed(1), 'MB in', PIECES, 'pieces, largest', Math.round(most / 1024), 'KB');

// ---------- logos ----------
// Links only, from iptv-org's open directory first and then from the guides. A wide, clear picture beats a small square one.
const dir = await Promise.all(['channels', 'logos', 'feeds'].map(f => fetch(`https://iptv-org.github.io/api/${f}.json`).then(r => r.json()).catch(() => null)));
const LAND = { UK: 'uk', GB: 'uk', IE: 'uk', RS: 'yu', HR: 'yu', BA: 'yu', ME: 'yu', MK: 'yu', SI: 'yu', XK: 'al', AE: 'ar', SA: 'ar', QA: 'ar', KW: 'ar', OM: 'ar', IQ: 'ar', SY: 'ar', LB: 'ar', EG: 'ar', MA: 'ar', DZ: 'ar', JO: 'ar', BH: 'ar', TN: 'ar', LY: 'ar', KE: 'za', NG: 'za', GH: 'za', ZM: 'za', UG: 'za', TT: 'cb', JM: 'cb', BB: 'cb', BD: 'in', CY: 'gr' };
if (dir[0] && dir[1]) {
  const best = new Map();
  for (const l of dir[1]) {
    if (!l.in_use || !/^https:/.test(l.url) || !/^(PNG|WebP|JPEG)$/.test(l.format) || /\.svg$/i.test(l.url)) continue;
    const wide = l.width && l.height ? l.width / l.height : 1;
    const score = (l.format === 'JPEG' ? -6 : 0) + (wide >= 1.2 && wide <= 5 ? 3 : wide < 0.8 ? -3 : 0) + (l.width >= 200 ? 1 : l.width ? -2 : 0) + (/imgur|wikimedia|tmsimg|jiotv|fubo/.test(l.url) ? 2 : 0) + (l.tags.includes('black') || l.tags.includes('dark') ? -2 : 0) + (l.feed ? -0.5 : 0) + (/wikia|ibb\.co/.test(l.url) ? -2 : 0);
    const old = best.get(l.channel); if (!old || score > old[1]) best.set(l.channel, [l.url, score]);
  }
  const lands = new Set([...Object.values(LAND), 'us', 'in', 'ca', 'au', 'pk', ...Object.keys(abroad)]);
  for (const c of dir[0]) {
    const land = LAND[c.country] || c.country.toLowerCase(), b = best.get(c.id); if (!b || c.is_nsfw || !lands.has(land)) continue;
    for (const n of [c.name, ...c.alt_names]) { const k = spell(clean(n)) + '|' + land; if (k.indexOf('|') > 1) { const l = (pics.get(k) || []).filter(u => u !== b[0]); if (!pics.has(k) || !pics.get(k).own) { const next = [b[0], ...l].slice(0, 2); next.own = true; pics.set(k, next); } } }
  }
}
// What sort of channel each one is, and for India and Pakistan its language, for the filters in Live TV.
if (dir[0]) {
  const KIND = [['K', /kids|animation/], ['S', /sports/], ['N', /news|business|weather|legislative/], ['M', /movies/], ['U', /music/], ['R', /religious/], ['D', /documentary|science|education/], ['H', /shop/], ['L', /lifestyle|cooking|travel|auto|outdoor|relax/], ['E', /entertainment|series|general|comedy|classic|family|culture|public/]];
  const lang = {}, kinds = {}; for (const f of dir[2] || []) if (f.languages?.length && (f.is_main || !lang[f.channel])) lang[f.channel] = f.languages[0];
  for (const c of dir[0]) {
    const land = LAND[c.country] || c.country.toLowerCase(); if (c.is_nsfw || !(abroad[land] || /^(us|uk|in|ca|au|pk)$/.test(land))) continue;
    const said = c.categories.join(' '), k = KIND.find(x => x[1].test(said)); if (!k && !/^(in|pk)$/.test(land)) continue;
    if (land === 'us' && /^[KW][A-Z0-9]{2,5}(-|$)/.test(c.name)) continue;
    for (const n of [c.name, ...c.alt_names]) { const key = spell(clean(n)); if (key.length > 1) (kinds[key] ||= {})[land] ??= (k ? k[0] : '-') + (/^(in|pk)$/.test(land) && lang[c.id] ? lang[c.id] : ''); }
  }
  const t = JSON.stringify(Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, Object.entries(v).map(([l, x]) => l + x).join()])));
  writeFileSync('out/guide/kinds.json', t); console.log(Object.keys(kinds).length, 'channels with a type,', Math.round(t.length / 1024), 'KB');
}
// The big networks, which the directory only has as drawings a TV page can't show.
const W = 'https://upload.wikimedia.org/wikipedia/commons/thumb/';
for (const [k, u] of [['abc|us', W + '2/2f/ABC-2021-LOGO.svg/250px-ABC-2021-LOGO.svg.png'], ['fox|us', W + 'c/c0/Fox_Broadcasting_Company_logo_%282019%29.svg/250px-Fox_Broadcasting_Company_logo_%282019%29.svg.png']]) pics.set(k, [u, ...(pics.get(k) || [])].slice(0, 2));
const START = ['https://i.imgur.com/', 'https://images.open-epg.com/', 'https://upload.wikimedia.org/wikipedia/commons/', 'https://jiotvimages.cdn.jio.com/dare_images/images/', 'https://dtil.tmsimg.com/assets/', 'https://'];
// Tiles are small, so ask for small pictures where the host can make them.
const small = u => u.replace(/(commons\/thumb\/.*\/)(?:500|960|1280|1920)px-/, '$1250px-').replace(/\?lock=720x540$/, '?w=240&h=180').replace(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/([^?]+)\?raw=true$/, 'https://raw.githubusercontent.com/$1/$2');
const short = v => { const u = small(v); const i = START.findIndex(p => u.startsWith(p)); return i < 0 ? '' : i + u.slice(START[i].length); };
if (pics.size > 3000) {
  const parts = Array.from({ length: 64 }, () => ({})); let have = 0;
  for (const [k, l] of pics) { const i = k.lastIndexOf('|'), key = k.slice(0, i), list = l.map(short).filter(Boolean); if (list.length) { have++; (parts[hash(key) % 64][key] ||= {})[k.slice(i + 1)] = list; } }
  mkdirSync('out/guide/logos', { recursive: true }); let size = 0; parts.forEach((p, i) => { const t = JSON.stringify({ from: START, logos: p }); size += t.length; writeFileSync(`out/guide/logos/${i}.json`, t); });
  console.log(have, 'logos,', (size / 1e6).toFixed(1), 'MB');
}
