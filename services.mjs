// Lists which titles are on each streaming app, most popular first, plus this week's trending. Data: TMDB and JustWatch.
import { mkdirSync, writeFileSync } from 'node:fs';

const KEY = (process.env.TMDB_KEY || '').trim();
if (!KEY) { console.log('::warning::Add a repository secret named TMDB_KEY to turn on the app lists.'); process.exit(0); }

// [id in the app, region, names TMDB uses, known ids]
const SERVICES = [
  ['netflix', 'US', /^netflix/i, [8]], ['prime', 'US', /^amazon prime video/i, [9]], ['disney', 'US', /^disney ?(\+|plus)/i, [337]],
  ['hulu', 'US', /^hulu$/i, [15]], ['apple', 'US', /^apple tv ?(\+|plus)$/i, [350]], ['hbo', 'US', /^(hbo )?max$/i, [1899]],
  ['peacock', 'US', /^peacock/i, [386, 387]], ['paramount', 'US', /^paramount ?(\+|plus)/i, [531]], ['crunchyroll', 'US', /^crunchyroll$/i, [283]],
  ['starz', 'US', /^starz$/i, [43]], ['hotstar', 'IN', /hotstar/i, []], ['zee5', 'IN', /^zee ?5$/i, []], ['sonyliv', 'IN', /^sony ?liv$/i, []]
];

async function get(path, params = {}) {
  const url = new URL('https://api.themoviedb.org/3' + path), bearer = KEY.length > 60;
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (!bearer) url.searchParams.set('api_key', KEY);
  for (let tries = 1; ; tries++) {
    const r = await fetch(url, bearer ? { headers: { Authorization: `Bearer ${KEY}` } } : {}).catch(() => null);
    if (r?.ok) return r.json();
    if (r?.status === 401) throw new Error('TMDB did not accept the key');
    if (tries === 5) throw new Error(`${path} failed with ${r?.status}`);
    await new Promise(f => setTimeout(f, 1500 * tries));
  }
}
// Must match keyOf() in the app's catalog.js
const keyOf = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^the /, '').replace(/ /g, '');
function entry(x) {
  const key = keyOf(x.title || x.name || ''), other = keyOf(x.original_title || x.original_name || '');
  const year = (x.release_date || x.first_air_date || '').slice(0, 4);
  return key && `${key}|${year}${other && other !== key ? '|' + other : ''}`;
}
// Everything seen, with popularity, genres and original language, so the app can sort and filter.
const seen = { movies: new Map(), series: new Map() };
async function all(path, params, kind, max = 500) {
  const first = await get(path, { ...params, page: 1 }), pages = Math.min(first.total_pages, max), out = [first.results];
  let next = 2;
  await Promise.all(Array.from({ length: 10 }, async () => { while (next <= pages) { const p = next++; out[p - 1] = (await get(path, { ...params, page: p })).results; } }));
  for (const x of out.flat()) seen[kind].set(x.id, x);
  return [...new Set(out.flat().map(entry).filter(Boolean))];
}

const result = { updated: new Date().toISOString(), services: {}, trending: {}, logos: {}, names: {} };
// Each app's own written logo, as TMDB supplies it. The name is checked, so a wrong number can never show the wrong logo.
const NETWORKS = { netflix: [213], prime: [1024], disney: [2739], hulu: [453], apple: [2552], hbo: [3186, 6783], peacock: [3353], paramount: [4330], crunchyroll: [1112], starz: [318], hotstar: [3919, 5920], zee5: [2590], sonyliv: [2646] };
const NAMED = { netflix: /^netflix$/i, prime: /^(amazon )?prime video$/i, disney: /^disney\+$/i, hulu: /^hulu$/i, apple: /^apple tv\+?$/i, hbo: /^(hbo )?max$/i, peacock: /^peacock$/i, paramount: /^paramount\+/i, crunchyroll: /^crunchyroll$/i, starz: /^starz$/i, hotstar: /hotstar/i, zee5: /^zee5$/i, sonyliv: /^sony ?liv$/i };
for (const [id, tries] of Object.entries(NETWORKS)) for (const n of tries) {
  const d = await get(`/network/${n}`, { append_to_response: 'images' }).catch(() => null);
  console.log('network', n, id, d?.name, d?.logo_path);
  if (!d || !NAMED[id].test((d.name || '').trim())) continue;
  const wide = (d.images?.logos || []).filter(l => /png$/.test(l.file_path)).sort((a, b) => b.vote_average - a.vote_average)[0], path = wide?.file_path || d.logo_path;
  if (path) { result.names[id] = [path.slice(1), +(wide?.aspect_ratio || 0).toFixed(2)]; break; }
}
for (const [kind, type] of [['movies', 'movie'], ['series', 'tv']]) {
  const known = {};
  for (const region of ['US', 'IN']) known[region] = (await get(`/watch/providers/${type}`, { watch_region: region })).results;
  for (const [id, region, name, ids] of SERVICES) {
    const found = known[region].filter(p => ids.includes(p.provider_id) || (name.test(p.provider_name.trim()) && !/channel|store/i.test(p.provider_name)));
    if (!found.length) { console.log(`${id} ${kind}: not found`); continue; }
    // Each app's own icon, as TMDB supplies it for showing where something streams.
    const main = found.find(p => ids.includes(p.provider_id)) || found[0]; if (main.logo_path) result.logos[id] ??= main.logo_path.slice(1);
    const list = await all(`/discover/${type}`, { watch_region: region, with_watch_providers: found.map(p => p.provider_id).join('|'),
      with_watch_monetization_types: 'flatrate|free|ads', sort_by: 'popularity.desc' }, kind);
    (result.services[id] ??= {})[kind] = list;
    console.log(`${id} ${kind}: ${list.length} from ${found.map(p => p.provider_name).join(', ')}`);
  }
  await all(`/discover/${type}`, { sort_by: 'popularity.desc' }, kind);
  await all(`/discover/${type}`, { sort_by: 'popularity.desc', with_original_language: 'en' }, kind);
  for (const l of ['hi', 'ta', 'te', 'ml', 'kn', 'pa']) await all(`/discover/${type}`, { sort_by: 'popularity.desc', with_original_language: l }, kind, 100);
  const pages = await Promise.all([1, 2, 3, 4, 5].map(page => get(`/trending/${type}/week`, { page })));
  result.trending[kind] = pages.flatMap(p => p.results).map(entry).filter(Boolean);
}
mkdirSync('out', { recursive: true });
writeFileSync('out/services.json', JSON.stringify(result));
const titles = {};
for (const kind of ['movies', 'series']) {
  titles[kind] = [...seen[kind].values()].sort((a, b) => b.popularity - a.popularity).map((x, rank) => {
    const e = entry(x), p = e && e.split('|');
    // A score only counts once enough people have voted. Posters stand in when the provider's own is broken.
    return e && [p[0], p[1], p[2] || '', (x.genre_ids || []).join(','), x.original_language || '',
      x.vote_count >= 20 ? x.vote_average.toFixed(1) : '', rank < 9000 && x.poster_path ? x.poster_path.slice(1) : ''].join('|');
  }).filter(Boolean);
  console.log(`titles ${kind}: ${titles[kind].length}`);
}
writeFileSync('out/titles.json', JSON.stringify(titles));

// Film logos, clean artwork and credits for the titles people are most likely to land on.
const art = {};
for (const [kind, type] of [['movies', 'movie'], ['series', 'tv']]) {
  const list = [...seen[kind].values()].sort((a, b) => b.popularity - a.popularity).slice(0, 2500);
  art[kind] = {}; let next = 0, failed = 0;
  await Promise.all(Array.from({ length: 16 }, async () => {
    while (next < list.length) {
      const x = list[next++], e = entry(x); if (!e) continue;
      const d = await get(`/${type}/${x.id}`, { append_to_response: 'images,credits,external_ids', include_image_language: `en,null,${x.original_language}` }).catch(() => { failed++; return null; });
      if (!d) continue;
      const logos = (d.images?.logos || []).filter(l => /png$/.test(l.file_path)), logo = logos.find(l => l.iso_639_1 === 'en') || logos[0];
      const back = (d.images?.backdrops || []).filter(b => !b.iso_639_1 && b.width >= 1280)[0];
      const by = type === 'movie' ? (d.credits?.crew || []).filter(c => c.job === 'Director').map(c => c.name) : (d.created_by || []).map(c => c.name);
      const p = e.split('|');
      art[kind][p[0] + '|' + p[1]] = [logo ? logo.file_path.slice(1) : '', logo ? +(logo.aspect_ratio || 0).toFixed(2) : 0, (back?.file_path || x.backdrop_path || '').slice(1),
        by.slice(0, 2).join(' and '), (d.credits?.cast || []).slice(0, 4).map(c => c.name).join(', '), d.imdb_id || d.external_ids?.imdb_id || ''];
    }
  }));
  console.log(`art ${kind}: ${Object.keys(art[kind]).length}, ${Object.values(art[kind]).filter(a => a[0]).length} with logos, ${failed} failed`);
}
writeFileSync('out/art.json', JSON.stringify(art));
