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
  const names = {}, rows = new Map(); let rest = '';
  const one = x => {
    if (x.startsWith('<channel')) { const m = /id="([^"]+)"[^]*?<display-name[^>]*>([^<]*)/.exec(x); if (m) names[m[1]] = plain(m[2]).replace(/\.[a-z]{2}\d?$/, ''); return; }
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
  SEEN.clear(); if (url.includes('macedonia')) SEEN.set(url, { url, names, rows });
  return { code, url, names, rows };
}
function add(key, code, list) {
  if (key.length < 2) return false; const k = key + '|' + code; if (book.has(k)) return false; book.set(k, list); return true;
}
for (let i = 0; i < SOURCES.length; i += 3) for (const s of (await Promise.all(SOURCES.slice(i, i + 3).map(x => read(x).catch(e => (console.log('::warning::', x[1], e.message), null))))).filter(Boolean)) {
  let n = 0;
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
