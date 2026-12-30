// What Indian critics and Metacritic made of a title, for "More ratings". Wikidata says which article is about which film and
// holds Metacritic's marks (CC0). English Wikipedia's reception sections say "X of The Times of India gave the film 3.5 out of 5
// stars" (CC BY-SA). Only a sentence with one known outlet and one mark counts, so a mark can't land on the wrong outlet.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const AGENT = { 'User-Agent': 'MarqueeLists/1.0 (nightly list builder)' };
// [as shown, how Wikipedia writes it]
export const OUTLETS = [
  ['The Times of India', /\b(The )?Times of India\b/], ['Hindustan Times', /\bHindustan Times\b/], ['India Today', /\bIndia Today\b/],
  ['The New Indian Express', /\bNew Indian Express\b/], ['Cinema Express', /\bCinema Express\b/], ['The Indian Express', /(?<!New )\bIndian Express\b/],
  ['The Hindu', /\bThe Hindu\b(?! Business)/], ['NDTV', /\bNDTV\b/], ['Firstpost', /\bFirst ?post\b/i], ['Rediff', /\bRediff(\.com)?\b/i],
  ['Bollywood Hungama', /\bBollywood Hungama\b/], ['Film Companion', /\bFilm Companion\b/], ['Pinkvilla', /\bPinkvilla\b/i], ['News18', /\b(CNN[- ])?News ?18\b/],
  ['CNN-IBN', /\b(CNN[- ]IBN|IBN ?Live)\b/], ['Deccan Chronicle', /\bDeccan Chronicle\b/], ['Deccan Herald', /\bDeccan Herald\b/], ['Bangalore Mirror', /\bBangalore Mirror\b/],
  ['Sify', /\bSify(\.com)?\b/i], ['Manorama', /\b(Onmanorama|Malayala Manorama|Manorama Online)\b/i], ['Mathrubhumi', /\bMathrubhumi\b/], ['Mid-Day', /\bMid[- ]?Day\b/i],
  ['DNA', /\b(Daily News and Analysis|Daily News & Analysis|DNA( India)?)\b/], ['Filmfare', /\bFilmfare\b(?! Award)/], ['The Quint', /\bThe Quint\b/], ['Scroll', /\bScroll\.in\b/],
  ['Koimoi', /\bKoimoi\b/i], ['Zee News', /\bZee News\b/], ['OTTplay', /\bOTT ?play\b/i], ['The Week', /\bThe Week\b/], ['Outlook', /\bOutlook( India)?\b/], ['The Telegraph', /\bThe Telegraph\b/],
  ['123telugu', /\b123 ?telugu(\.com)?\b/i], ['Idlebrain', /\bIdlebrain(\.com)?\b/i], ['Great Andhra', /\bGreat ?Andhra(\.com)?\b/i], ['Behindwoods', /\bBehindwoods\b/i], ['Lensmen Reviews', /\bLensmen( Reviews)?\b/],
  ['Mint', /\bMint\b/], ['Business Standard', /\bBusiness Standard\b/], ['Dina Thanthi', /\bDina Thanthi\b/], ['Times Now', /\bTimes Now\b/], ['ABP', /\bABP (News|Live|Nadu|Desam)\b/], ['The Free Press Journal', /\bFree Press Journal\b/], ['Eenadu', /\bEenadu\b/], ['Sakshi', /\bSakshi\b(?= (gave|rated|post))/], ['Asianet', /\bAsianet( News)?\b/], ['The Economic Times', /\bEconomic Times\b/], ['Ananda Vikatan', /\bAnanda Vikatan\b/]
];
const WORDS = { zero: 0, half: .5, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }, W = Object.keys(WORDS).join('|');
const NUM = `(\\d{1,3}(?:\\.\\d{1,2})?(?:\\s?[½¼¾])?|[½]|(?:${W})(?:[- ]and[- ]a[- ]half)?)`;
const MARK = new RegExp(`(?<![\\d.])${NUM}(?:[- ]stars?)?(?:\\s+rating)?\\s*(?:/|out\\s+of(?:\\s+a\\s+possible)?|on a scale of)\\s*(5|five|10|ten|100)(?![\\d.]*\\d)`, 'gi');
function value(s) {
  s = s.toLowerCase().trim(); const half = /and[- ]a[- ]half/.test(s) ? .5 : /½/.test(s) ? .5 : /¼/.test(s) ? .25 : /¾/.test(s) ? .75 : 0, n = s.replace(/[- ]and[- ]a[- ]half|\s?[½¼¾]/g, '');
  return (n === '' ? 0 : n in WORDS ? WORDS[n] : +n) + half;
}
/** Wikitext to sentences, without footnotes, so a dot inside a link or a name doesn't end one. */
export function sentences(t) {
  t = t.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/gi, '\u0001').replace(/<ref[\s\S]*?<\/ref>/gi, '\u0001');
  t = t.replace(/\{\{\s*(?:rating|stars)\s*\|\s*([\d.]+)\s*\|\s*(\d+)[^{}]*\}\}/gi, ' $1/$2 ').replace(/\{\{\s*(?:frac|fraction)\s*\|\s*(\d+)\s*\|\s*1\s*\|\s*2\s*\}\}/gi, '$1½').replace(/\{\{\s*(?:nbsp|spaces?)\s*\}\}/gi, ' ');
  for (let i = 0; i < 4; i++) t = t.replace(/\{\{[^{}]*\}\}/g, ' ');
  t = t.replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, ' ').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\[https?:\S+ ([^\]]*)\]/g, '$1').replace(/'{2,}/g, '').replace(/&nbsp;/g, ' ').replace(/<[^>]+>/g, ' ');
  // A quotation can hold other marks and names, and is never where the mark is given.
  t = t.replace(/"[^"\n]{1,900}"/g, '""').replace(/“[^”\n]{1,900}”/g, '""');
  return t.split(/\n+|\u0001|(?<=[a-z\d)"”%][.!?]["”]?)\s+(?=[A-Z"“])/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}
/** The parts under a heading about reviews, leaving out music and awards. */
export function reception(t) {
  const out = []; let on = 0;
  for (const l of t.split('\n')) {
    const h = /^(={2,6})\s*(.*?)\s*\1\s*$/.exec(l);
    if (h) { const n = h[1].length, yes = /recepti|review|critic|respon/i.test(h[2]) && !/music|soundtrack|song|audio|album/i.test(h[2]), no = /music|soundtrack|song|audio|album|award|accolade|box office|controvers|audience/i.test(h[2]);
      if (yes) on = n; else if (no || n <= on) on = no && n > on && on ? -on : 0; else if (on < 0 && n <= -on) on = 0; else if (on < 0) on = -on; continue; }
    if (on > 0) out.push(l);
  }
  return out.join('\n');
}
/** [[outlet, mark, out of], ...] */
export function marks(text) {
  const got = new Map();
  for (const s of sentences(reception(text))) {
    if (/soundtrack|album|\bsongs?\b|music review|trailer|first season|season (one|two|three|\d)|respectively|\beach\b|\bboth\b/i.test(s)) continue;
    const m = [...s.matchAll(MARK)]; if (m.length !== 1) continue;
    let who = OUTLETS.filter(o => o[1].test(s)); if (who.length !== 1) continue;
    const of = value(m[0][2]), v = value(m[0][1]); if (!(v >= 0 && v <= of) || (of === 5 && v * 4 % 1 && v * 10 % 1) || (of === 100 && who[0][0] !== 'Ananda Vikatan')) continue;
    // Two different marks from one outlet (the Hindi and the Tamil version, say): neither is sure.
    const had = got.get(who[0][0]); got.set(who[0][0], had === undefined || had && had[0] === v && had[1] === of ? [v, of] : null);
  }
  return [...got].filter(x => x[1]).map(([n, x]) => [n, ...x]);
}

async function sparql(query) {
  for (let tries = 1; ; tries++) {
    const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', headers: { ...AGENT, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'query=' + encodeURIComponent(query), signal: AbortSignal.timeout(90000) }).catch(e => ({ status: e.name }));
    if (r.ok) return (await r.json()).results.bindings;
    if (tries === 3) throw new Error('Wikidata answered ' + r.status);
    await new Promise(f => setTimeout(f, 20000));
  }
}
async function main() {
  const ids = JSON.parse(readFileSync('ids.json', 'utf8')), out = { outlets: OUTLETS.map(o => o[0]), movies: {}, series: {}, metacritic: { movies: {}, series: {} } }, seen = [];
  for (const [kind, prop] of [['movies', 'P4947'], ['series', 'P4983']]) {
    const names = new Map(ids[kind]), put = (to, id, v) => { const p = (names.get(id) || '').split('|'); if (p[0] && p[1]) for (const k of [p[0], p[2]]) if (k) { const at = to[k] ??= {}; if (!(p[1] in at) || k === p[0]) at[p[1]] = v; } };
    const mc = await sparql(`SELECT ?id ?score WHERE { ?f wdt:${prop} ?id ; p:P444 ?s . ?s a wikibase:BestRank ; ps:P444 ?score ; pq:P447 wd:Q150248 . }`); let n = 0;
    for (const b of mc) { const m = /^(\d{1,3})\s*(\/\s*100)?$/.exec(b.score.value.trim()); if (m && +m[1] <= 100 && names.has(+b.id.value)) { put(out.metacritic[kind], +b.id.value, +m[1]); n++; } }
    console.log(kind, 'Metacritic', mc.length, 'matched', n);
    const pages = new Map(); for (const b of await sparql(`SELECT ?id ?t WHERE { ?f wdt:${prop} ?id ; wdt:P495 wd:Q668 . ?a schema:about ?f ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?t }`)) if (names.has(+b.id.value)) pages.set(b.t.value, +b.id.value);
    const titles = [...pages.keys()]; let read = 0, some = 0, all = 0;
    let next = 0, lost = 0, why = ''; const t0 = Date.now(), one = async () => { while (next < titles.length) {
      const i = next; next += 50;
      let j; for (let tries = 0; tries < 4 && !j; tries++) { j = await fetch('https://en.wikipedia.org/w/api.php', { method: 'POST', headers: { ...AGENT, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', format: 'json', formatversion: '2', titles: titles.slice(i, i + 50).join('|') }), signal: AbortSignal.timeout(60000) }).then(r => { if (!r.ok) why = r.status; return r.ok ? r.json() : null; }).then(x => x?.query ? x : null).catch(() => null); if (!j) await new Promise(f => setTimeout(f, 5000 * (tries + 1))); }
      if (!j) lost += 50;
      for (const p of j?.query.pages || []) { const t = p.revisions?.[0]?.slots?.main?.content; if (!t) continue; read++; const l = marks(t); if (!l.length) continue; some++; all += l.length;
        put(out[kind], pages.get(p.title), l.map(([n, v, of]) => [out.outlets.indexOf(n), v, of])); seen.push([p.title, l, t]); }
    } }; await Promise.all([one(), one(), one()]);
    console.log(Math.round((Date.now() - t0) / 1000), 's, not read', lost, why);
    console.log(kind, 'articles', titles.length, 'read', read, 'with marks', some, 'marks', all);
  }
  if (process.env.SHOW) { // a sample to check by eye
    const n = {}; seen.forEach(x => x[1].forEach(l => n[l[0]] = (n[l[0]] || 0) + 1)); console.log(JSON.stringify(n));
    for (let i = 0; i < 45; i++) { const x = seen[Math.floor(seen.length * (i + .5) / 45)]; console.log('#', x[0]); for (const l of x[1].slice(0, 3)) console.log('   ', l.join(' '), '<=', sentences(reception(x[2])).filter(s => OUTLETS.find(o => o[0] === l[0])[1].test(s)).join(' || ').slice(0, 330)); }
  }
  if (Object.keys(out.movies).length < 300) throw new Error('Too few to be right');
  mkdirSync('out', { recursive: true }); writeFileSync('out/critics.json', JSON.stringify(out)); console.log('bytes', JSON.stringify(out).length);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
