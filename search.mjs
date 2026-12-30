// Two things search needs, in small pieces so a TV only fetches the piece it is looking at:
// posters/<0-127>.json, TMDB posters by title, people/<two letters>.json, which films and shows each person is in,
// and like/<0-127>.json, what people who liked a title also liked.
// stories/<0-511>.json has what each film is about by title and year, for when a TV service describes another film with the same name.
// backs/<0-511>.json has the wide picture of each title by year, for its own page.
// Also lengths.json, how many minutes the best-known films run, for Surprise me.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const KEY = (process.env.TMDB_KEY || '').trim();
if (!KEY) process.exit(0);
let asked = 0, failed = 0;
async function get(path, params = {}) {
  const url = new URL('https://api.themoviedb.org/3' + path), bearer = KEY.length > 60;
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (!bearer) url.searchParams.set('api_key', KEY);
  for (let tries = 1; ; tries++) {
    const r = await fetch(url, bearer ? { headers: { Authorization: `Bearer ${KEY}` } } : {}).catch(() => null);
    asked++;
    if (r?.ok) return r.json();
    if (r?.status === 401) throw new Error('TMDB did not accept the key');
    if (tries === 5) { failed++; return null; }
    await new Promise(f => setTimeout(f, 1500 * tries));
  }
}
async function each(list, most, job) { let next = 0; await Promise.all(Array.from({ length: most }, async () => { while (next < list.length) await job(list[next++]); })); }
// Both must match the app.
const plain = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const keyOf = t => plain(t).replace(/^the /, '').replace(/ /g, '');
const slot = (k, pieces = 128) => { let h = 0; for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0; return h % pieces; };

const now = new Date().getFullYear(), posters = Array.from({ length: 128 }, () => ({})), people = new Map(), likes = Array.from({ length: 128 }, () => ({})), stories = Array.from({ length: 512 }, () => ({})), backs = Array.from({ length: 512 }, () => ({})), lengths = {};
const short = t => { t = (t || '').replace(/\s+/g, ' ').trim(); return t.length > 320 ? t.slice(0, 320).replace(/\s+\S*$/, '').replace(/[,;:. ]+$/, '') + '…' : t; };
for (const [letter, type, when, sign] of [['m', 'movie', 'primary_release_year', 'primary_release_date'], ['s', 'tv', 'first_air_date_year', 'first_air_date']]) {
  const seen = new Map(), wanted = new Map(), jobs = [];
  const LANGS = [['ml', 25], ['hi', 30], ['ta', 25], ['te', 25], ['kn', 12], ['bn', 8], ['pa', 8], ['en', 200]];
  // The best known of each language, for who is in what.
  for (const [l, pages] of LANGS) for (let p = 1; p <= (type === 'tv' ? Math.ceil(pages / 2) : pages); p++) jobs.push({ who: true, q: { with_original_language: l, sort_by: 'vote_count.desc', page: p } }, { q: { with_original_language: l, sort_by: 'popularity.desc', page: p } });
  for (let p = 1; p <= 150; p++) jobs.push({ who: p <= 60, q: { sort_by: 'popularity.desc', page: p } });
  // Then the most watched of every year, for posters.
  for (let y = now + 1; y >= 1950; y--) for (let p = 1; p <= (y >= 2010 ? 50 : y >= 1990 ? 25 : 8); p++) jobs.push({ y, p, q: { [when]: y, sort_by: 'popularity.desc', page: p } });
  const last = {};
  await each(jobs, 20, async j => {
    if (j.y && last[j.y] < j.p) return;
    const d = await get(`/discover/${type}`, j.q); if (!d) return; if (j.y) last[j.y] = Math.min(last[j.y] ?? 500, d.total_pages);
    for (const x of d.results) { seen.set(x.id, x); if (j.who) wanted.set(x.id, x); }
  });
  let art = 0;
  for (const x of [...seen.values()].sort((a, b) => a.popularity - b.popularity)) {
    const y = (x.release_date || x.first_air_date || '').slice(0, 4); if (!x.poster_path) continue;
    for (const t of new Set([keyOf(x.title || x.name || ''), keyOf(x.original_title || x.original_name || '')])) if (t) {
      // By popularity, so if two share a name and year the better known one wins.
      const all = posters[slot(letter + t)][letter + t] ??= {}; all[y] = [x.poster_path.slice(1), x.original_language, x.id]; art++;
      // Always the same title's as the poster, so a missing one takes away the other's.
      const wide = backs[slot(letter + t, 512)][letter + t] ??= {}; if (x.backdrop_path) wide[y] = x.backdrop_path.slice(1); else delete wide[y];
      // The story has to be the same film's as the poster, so a missing one takes away the other film's.
      if (type === 'movie') { const told = stories[slot(letter + t, 512)][letter + t] ??= {}, story = short(x.overview); if (story) told[y] = story; else delete told[y]; }
    }
  }
  await each([...wanted.values()], 24, async x => {
    const who = type === 'tv' ? 'aggregate_credits' : 'credits', all = await get(`/${type}/${x.id}`, { append_to_response: who + ',recommendations' }); if (!all) return;
    const d = all[who] || {};
    const y = (x.release_date || x.first_air_date || '').slice(0, 4), k = keyOf(x.title || x.name || ''); if (!k) return;
    if (type === 'movie' && all.runtime >= 40) for (const t of new Set([k, keyOf(x.original_title || '')])) if (t) { const at = lengths[t] ??= {}; if (t === k || !at[y]) at[y] = all.runtime; }
    const also = (all.recommendations?.results || []).slice(0, 20).map(o => { const n = keyOf(o.title || o.name || ''); return n && (o.media_type === 'tv' || (!o.media_type && type === 'tv') ? 's' : 'm') + n + '|' + (o.release_date || o.first_air_date || '').slice(0, 4); }).filter(Boolean);
    if (also.length) (likes[slot(letter + k)][letter + k] ??= {})[y] = also;
    for (const c of [...(d.cast || []).slice(0, 10), ...(d.crew || []).filter(c => c.job === 'Director')]) {
      const p = people.get(c.id) || { n: c.name, l: new Map() }; people.set(c.id, p); p.l.set(letter + k + '|' + y, x.vote_count);
    }
  });
  console.log(type, 'titles', seen.size, 'posters', art, 'credits from', wanted.size, 'asked', asked, 'failed', failed);
}
const who = {};
for (const p of people.values()) {
  const n = plain(p.n || ''), l = [...p.l].sort((a, b) => b[1] - a[1]).slice(0, 80).map(x => x[0]); if (l.length < 2 || !n) continue;
  for (const f of new Set(n.split(' ').map(w => w.slice(0, 2)))) if (/^[a-z]{2}$/.test(f)) (who[f] ??= []).push([p.n, l]);
}
mkdirSync('out/posters', { recursive: true }); mkdirSync('out/people', { recursive: true }); mkdirSync('out/like', { recursive: true }); mkdirSync('out/stories', { recursive: true });
stories.forEach((p, i) => writeFileSync(`out/stories/${i}.json`, JSON.stringify(p))); console.log('stories', stories.reduce((n, p) => n + Object.keys(p).length, 0), 'bytes a piece', Math.round(stories.reduce((n, p) => n + JSON.stringify(p).length, 0) / 512));
likes.forEach((p, i) => writeFileSync(`out/like/${i}.json`, JSON.stringify(p))); console.log('likes', likes.reduce((n, p) => n + Object.keys(p).length, 0), 'bytes a piece', Math.round(likes.reduce((n, p) => n + JSON.stringify(p).length, 0) / 128));
writeFileSync('out/lengths.json', JSON.stringify(lengths)); console.log('lengths', Object.keys(lengths).length);
mkdirSync('out/backs', { recursive: true }); backs.forEach((p, i) => writeFileSync(`out/backs/${i}.json`, JSON.stringify(p))); console.log('backs', backs.reduce((n, p) => n + Object.keys(p).length, 0), 'bytes a piece', Math.round(backs.reduce((n, p) => n + JSON.stringify(p).length, 0) / 512));
// faces.json: the posters titles.json has no room for, one "key|year|poster" a line, so a TV can match its whole library in one go.
{
  const known = JSON.parse(readFileSync('out/titles.json', 'utf8')), faces = {};
  for (const [kind, letter] of [['movies', 'm'], ['series', 's']]) {
    const have = new Set(known[kind].map(e => e.split('|')).filter(p => p[6]).map(p => p[0] + '|' + p[1])), lines = [];
    for (const p of posters) for (const [k, years] of Object.entries(p)) if (k[0] === letter) for (const [y, x] of Object.entries(years)) if (y && !have.has(k.slice(1) + '|' + y)) lines.push(`${k.slice(1)}|${y}|${x[0]}`);
    faces[kind] = lines.join('\n'); console.log('faces', kind, lines.length);
  }
  writeFileSync('out/faces.json', JSON.stringify(faces));
}
posters.forEach((p, i) => writeFileSync(`out/posters/${i}.json`, JSON.stringify(p)));
let most = 0; for (const [f, l] of Object.entries(who)) { const s = JSON.stringify(l.sort((a, b) => b[1].length - a[1].length)); most = Math.max(most, s.length); writeFileSync(`out/people/${f}.json`, s); }
console.log('people', people.size, 'files', Object.keys(who).length, 'largest', most);
for (const n of ['Mohanlal', 'Fahadh Faasil', 'Tom Hanks', 'Shah Rukh Khan']) console.log(n, [...people.values()].filter(p => p.n === n).map(p => p.l.size));
