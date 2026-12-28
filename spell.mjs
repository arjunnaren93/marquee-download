// One spelling for a channel, whoever wrote it down. The app has the same rules in fans.js, and both must agree.
export const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const FILL = /\b(hd|fhd|uhd|qhd|sd|4k|8k|hevc|raw|vip|h265|60fps|50fps|1080p?|720p|2160p|backup|feed|live|channel|the|dt\d?)\b/g;
const PLACE = /^(us|usa|uk|ca|can|canada|au|aus|in|ind|india|ie|gb)\b|\b(us|usa|uk|ca|canada|au|india)$/g;
export const SAME = { skysportspl: 'skysportspremierleague', skysportsepl: 'skysportspremierleague', skyspremierleague: 'skysportspremierleague', skyspmainev: 'skysportsmainevent', skysportsme: 'skysportsmainevent', skymainevent: 'skysportsmainevent', foxsports1: 'fs1', foxsports2: 'fs2', usanetwork: 'usa', usanet: 'usa', nbcsn: 'nbcsports',
  espnews: 'espnews', cbssn: 'cbssportsnetwork', cbssportsnet: 'cbssportsnetwork', nflnet: 'nflnetwork', mlbnet: 'mlbnetwork', nhlnet: 'nhlnetwork', bigtennetwork: 'btn', secn: 'secnetwork', accn: 'accnetwork', sonysportsten1: 'sonyten1', sonysportsten2: 'sonyten2', sonysportsten3: 'sonyten3', sonysportsten4: 'sonyten4', sonysportsten5: 'sonyten5', willowcricket: 'willow', willowtv: 'willow',
  foxcric501: 'foxcricket', cricfoxcric501: 'foxcricket', foxcricket501: 'foxcricket', foxsports501: 'foxcricket', cricfoxcricket: 'foxcricket', foxcric: 'foxcricket', sonyten3hindi: 'sonyten3', sonysportsten3hindi: 'sonyten3', sonysportsten4tamil: 'sonyten4', eurosports: 'eurosport', homeandgardentelevision: 'hgtv', investigationdiscovery: 'id', gameshownetwork: 'gsn', newenglandsportsnetwork: 'nesn', turnerclassicmovies: 'tcm', msnbc: 'msnow', nationalgeographic: 'natgeo', nationalgeographicwild: 'natgeowild', eentertainmenttelevision: 'eentertainment', mtvmusictelevision: 'mtv',
  sonyentertainmenttelevision: 'sonytv', set: 'sonytv', sonysab: 'sab', sabtv: 'sab', sonysabtv: 'sab', colorstv: 'colors', vijaytv: 'starvijay', vijay: 'starvijay', btsport1: 'tntsports1', btsport2: 'tntsports2', btsport3: 'tntsports3', btsport4: 'tntsports4', nbceaststream: 'nbc', nbcweststream: 'nbcwest', abcnational: 'abc', abcnationalwest: 'abcwest', disneyjr: 'disneyjunior', e: 'eentertainment' };
export function spell(name) {
  const n = norm(name).replace(/^skysp(?!orts)\s?/, 'sky sports '); let s = n.replace(FILL, ' ').replace(/\s+/g, ' ').trim(), t = s.replace(PLACE, ' ').trim();
  if (t.replace(/ /g, '').length < 3 || /^(net|network)$/.test(t)) t = s;
  // "CBS E" is plain CBS. The other coast is a different channel.
  if (!/^(bbc|itv|middle|far|news)|\band e$/.test(t)) t = t.replace(/ (east|eastern|e)$/, '').replace(/ (pacific|western|w)$/, ' west');
  t = t.replace(/ /g, ''); return SAME[t] || t;
}
