// One spelling for a channel, whoever wrote it down. The app has the same rules in fans.js, and both must agree.
export const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const SAME = {
  skysportpl: 'skysportpremierleague', skysportepl: 'skysportpremierleague', skyspremierleague: 'skysportpremierleague', skyspmainev: 'skysportmainevent', skysportme: 'skysportmainevent',
  skymainevent: 'skysportmainevent', foxsport1: 'fs1', foxsport2: 'fs2', usanetwork: 'usa', usanet: 'usa', nbcsn: 'nbcsport', cbssn: 'cbssportnetwork', cbssportnet: 'cbssportnetwork',
  nflnet: 'nflnetwork', mlbnet: 'mlbnetwork', nhlnet: 'nhlnetwork', bigtennetwork: 'btn', secn: 'secnetwork', accn: 'accnetwork', sonysportten1: 'sonyten1', sonysportten2: 'sonyten2',
  sonysportten3: 'sonyten3', sonysportten4: 'sonyten4', sonysportten5: 'sonyten5', willowcricket: 'willow', willowtv: 'willow', foxcric501: 'foxcricket', cricfoxcric501: 'foxcricket',
  foxcricket501: 'foxcricket', foxsport501: 'foxcricket', cricfoxcricket: 'foxcricket', foxcric: 'foxcricket', sonyten3hindi: 'sonyten3', sonysportten3hindi: 'sonyten3',
  sonysportten4tamil: 'sonyten4', homeandgardentelevision: 'hgtv', investigationdiscovery: 'id', gameshownetwork: 'gsn', newenglandsportnetwork: 'nesn', turnerclassicmovies: 'tcm', msnbc: 'msnow',
  nationalgeographic: 'natgeo', nationalgeographicwild: 'natgeowild', eentertainmenttelevision: 'eentertainment', mtvmusictelevision: 'mtv', sonyentertainmenttelevision: 'sonytv', set: 'sonytv',
  sonysab: 'sab', sabtv: 'sab', sonysabtv: 'sab', colorstv: 'colors', vijaytv: 'starvijay', vijay: 'starvijay', btsport1: 'tntsport1', btsport2: 'tntsport2', btsport3: 'tntsport3',
  btsport4: 'tntsport4', nbceaststream: 'nbc', nbcweststream: 'nbcwest', abcnational: 'abc', abcnationalwest: 'abcwest', disneyjr: 'disneyjunior', e: 'eentertainment', bbc1: 'bbcone', bbc2: 'bbctwo',
  bbc3: 'bbcthree', bbc4: 'bbcfour', itv: 'itv1', watch: 'w', uktvw: 'w', talktv: 'talk', foodnetworkuk: 'foodnetwork', virginone: 'virginmediaone', virgintwo: 'virginmediatwo',
  virginthree: 'virginmediathree', lifetimemovienetwork: 'lmn', lifetimemovie: 'lmn', lifetimenetwork: 'lifetime', nbanetwork: 'nbatv', cbsn: 'cbsnews', diynetwork: 'magnolianetwork',
  spike: 'paramountnetwork', showtime: 'paramountwithshowtime', hbo2comedy: 'hbocomedy', euronewsenglish: 'euronews', starvijaytv: 'starvijay', starvijayindia: 'starvijay', colortamil: 'colorstamil',
  starmaatv: 'starmaa', geminimovie: 'geminimovies', starmaamovie: 'starmaamovies', mazhavil: 'mazhavilmanorama', amritatv: 'amrita', news18newsup: 'news18up', goodnewstv: 'goodnewstoday',
  gntnews: 'goodnewstoday', wiontv: 'wion', picture: 'andpictures', andpicture: 'andpictures', starmovieselect: 'starmoviesselect', nickelodeonindia: 'nick', skyscifihorror: 'skycinemascifihorror',
  skycinemaskyfi: 'skycinemascifihorror', skymoviesdrama: 'skycinemadrama', skymoviespremiere: 'skycinemapremiere', premier: 'skycinemapremiere', starsport1eng: 'starsport1',
  starsport1english: 'starsport1', starsport2english: 'starsport2', sonysport1: 'sonyten1', sonysport2: 'sonyten2', sonysport3: 'sonyten3', sonysport4tamil: 'sonyten4', sonysport4telugu: 'sonyten4',
  sonysport4: 'sonyten4', sonysport5: 'sonyten5', skysportcric: 'skysportcricket', skysport1: 'skysportmainevent', willowsport: 'willow2', willowtvhd: 'willow', eurosport1: 'eurosport',
  geotv: 'geoentertainment', '10peach': '10comedy', '10bold': '10drama', cnainternational: 'cna', channelnewsasia: 'cna', newsasia: 'cna', discoverychannel: 'discovery',
  skysportmainevents: 'skysportmainevent', skysortsf1: 'skysportf1', natgeowildlife: 'natgeowild', crimeinv: 'crimeandinvestigation', ci: 'crimeandinvestigation' };
const FILL = /\b(hd|fhd|uhd|qhd|sd|4k|8k|hevc|raw|vip|h ?26[45]|60fps|50fps|1080p?|720p|2160p|backup|feed|live|channel|the|dt\d?|lq)\b/g;
const PLACE = /^(us|usa|uk|ca|can|canada|au|aus|in|ind|india|ie|gb)\b|\b(us|usa|uk|ca|canada|au|india)$/g;
const one = k => k.replace(/sports/g, 'sport');
// What services put in front of a name: "TM: Sun TV", "UKFHD : Dave", "Cric Star Sports 1", "Canal+ TVP Info".
const LABEL = /^(?:tm|tl|my|bd|kand|kannada|telugu|tamil|marathi|guj|gujarati|ori|cri|cric|ire|uk ?(?:fhd|uhd|hd|sd|4k)?|us|usa|ca|ca-fr|au|nz|at|cz|ro|bg|alb?|ex-yu(?: pink)?|rus|fra?|no|fi|dk|se|ir|is|il|np|nepal|afg|dstv|uae|sa|qa|kw|iq|sy|lb|mor|dz|eg|carib|ph|it|sport ar|news ar|music|islam ar|kids|pl-m|c\+fr|ch|sg|hk|me|id|es|gr|tr|de|nl|pt|br|en|ar)(?: ?\([^)]*\))?\s*:\s*/i;
const CODE = /^(?:(?:CRIC|Cric|CRI|UK ?(?:FHD|UHD|HD|SD)|Uk(?:fhd|hd|sd)|CA-FR|CA-?|US|USA|AU|NZ|BD|ORI|Ori|AT|CZ|FRA|FR|NP|Eg|Dz|Mor|Iq|IQ|Sy|Lb|Kw|Qa|Sa|Carib|PH|ID|PL-M|C\+FR|CH|SG|HK|ME|MY|LK)(?: ?\((?:PH|Asian|SP|V\+|VD|FLOW|Carib|C\+CAR)\))?|PolsatBoxGo|PlayerPL|Tata Play|Yes|YES)\s+(?=\S)/;
/** The name without labels, quality marks and notes. */
export function clean(t){
  let s=String(t);if(/Ƨ/.test(s))s=s.replace(/[ƧЧӨЯ]/g,c=>({'Ƨ':'S','Ч':'Y','Ө':'O','Я':'R'}[c]));
  s=s.replace(/ʜᴅ/g,'HD').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/''.*?''/g,' ').replace(/^\[[^\]]*\]\s*/,'').replace(/^[A-Z][a-z]+,\s*/,'').replace(/[-–]? ?\bSUB [A-Z]{2}\b/,' ').replace(/\s-\s?[HS]D\b|\b[FU]?HD\+/g,' ').replace(/\b(Magneta|Magenta)$|\s-\s*Fastway$/i,' ');
  for(let i=0;i<2;i++){let b=s.replace(LABEL,'');if(b===s||!b)b=s.replace(CODE,'');if(b.trim().length>1)s=b;}
  if(/^Canal\+ (?!sport|film|premium|family|\d|extra|4k|seriale|dokument|box|domo|kuchnia|now|series)/i.test(s))s=s.slice(7);
  const c=s.replace(/\((?!pacific|west|east)[^)]*\)/gi,' ').replace(/\s+/g,' ').trim();if(c.length>1)s=c;
  return s.replace(/^(\S{3,}) \1(?= )/i,'$1').replace(/\b(NG|AZ|MW|NA)$/,'').trim();
}
export function spell(name){
  let n=norm(name).replace(/^skysp(?!ort)\s?/,'sky sports ').replace(/\b(f?hd|sd)(?=\d)/g,' ').replace(/^u and (?=dave|drama|eden|alibi|gold|w$|yesterday|laughs)/,'');
  let s=n.replace(FILL,' ').replace(/\s+/g,' ').trim(),t=s.replace(PLACE,' ').trim();if(/^\d$/.test(s))s=t='channel'+s;
  if(t.replace(/ /g,'').length<3||/^(net|network)$/.test(t))t=s;
  if(!/^(bbc|itv|middle|far|news)|\band e$/.test(t))t=t.replace(/ (east|eastern|e)$/,'').replace(/ (pacific|western|w)$/,' west');
  t=one(t.replace(/ /g,''));return Object.prototype.hasOwnProperty.call(SAME,t)?SAME[t]:t;
}
