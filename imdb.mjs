// Which IMDb number each title has, so a TV can look its rating up in IMDb's own daily file. IMDb doesn't let that file be
// passed on, so no rating is ever read or stored here. The numbers come from TMDB, a share each night, and are remembered:
// imdb-known.json is {movies: {TMDB number: IMDb number or 0}}, imdb.txt is what a TV reads (Ratings.java says how).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const KEY = (process.env.TMDB_KEY || '').trim(), MOST = 45000, STOP = Date.now() + 25 * 60000;
if (!KEY) process.exit(0);
const bearer = KEY.length > 60;
async function get(path) {
  for (let tries = 1; tries <= 4; tries++) {
    const r = await fetch('https://api.themoviedb.org/3' + path + (bearer ? '' : '?api_key=' + KEY), bearer ? { headers: { Authorization: `Bearer ${KEY}` } } : {}).catch(() => null);
    if (r?.ok) return r.json();
    if (r?.status === 404) return {};
    if (r?.status === 401) throw new Error('TMDB did not accept the key');
    await new Promise(f => setTimeout(f, 1500 * tries));
  }
  return null;
}
const ids = JSON.parse(readFileSync('ids.json', 'utf8'));
const old = await fetch(`https://raw.githubusercontent.com/${process.env.GITHUB_REPOSITORY || 'arjunnaren93/marquee-download'}/data/imdb-known.json`);
// Starting over is fine the first time, but not because of a hiccup.
if (!old.ok && old.status !== 404) throw new Error('The known numbers could not be read: ' + old.status);
const known = old.ok ? await old.json() : { movies: {}, series: {} };
// Films and series take turns, best known first. Titles without a number are asked about again now and then.
const jobs = [];
for (let i = 0; i < Math.max(ids.movies.length, ids.series.length); i++) for (const kind of ['movies', 'series']) {
  const x = ids[kind][i]; if (x && (!(x[0] in known[kind]) || (!known[kind][x[0]] && Math.random() < .1))) jobs.push([kind, x[0]]);
}
let next = 0, failed = 0; const most = Math.min(MOST, jobs.length);
await Promise.all(Array.from({ length: 24 }, async () => {
  while (next < most && Date.now() < STOP) {
    const [kind, id] = jobs[next++], d = await get(`/${kind === 'movies' ? 'movie' : 'tv'}/${id}/external_ids`);
    if (!d) { failed++; continue; }
    known[kind][id] = +(/^tt(\d{5,9})$/.exec(d.imdb_id || '') || [])[1] || 0;
  }
}));
const lines = new Map();
for (const [kind, letter] of [['movies', 'm'], ['series', 's']]) for (const [id, e] of [...ids[kind]].reverse()) {
  // The better known title wins when two share a name and year. A title is also listed under its original name, unless that is taken.
  const n = known[kind][id], [k, y, other] = e.split('|'); if (!n || !k || !y) continue;
  lines.set(`${letter}${k}\t${y}`, n); if (other && !lines.has(`${letter}${other}\t${y}`)) lines.set(`${letter}${other}\t${y}`, n);
}
const text = [...lines].map(([k, n]) => `${k}\t${n}`).sort((a, b) => { const x = a.split('\t'), y = b.split('\t'); return x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] - y[1]; });
for (const kind of ['movies', 'series']) console.log(kind, ids[kind].length, 'titles,', ids[kind].filter(x => known[kind][x[0]]).length, 'with an IMDb number,', ids[kind].filter(x => !(x[0] in known[kind])).length, 'still to ask');
console.log('asked', next, 'failed', failed, 'lines', text.length);
if (text.length < 1000) throw new Error('Too few to be right');
mkdirSync('out', { recursive: true }); writeFileSync('out/imdb.txt', text.join('\n') + '\n'); writeFileSync('out/imdb-known.json', JSON.stringify(known));
