const H={'User-Agent':'MarqueeLists/1.0 (nightly list builder)'},T=['Dangal (2016 film)','3 Idiots','Drishyam (2013 film)','Kumbalangi Nights','Vikram (2022 film)'];
async function p(n,u,o){const t=Date.now();try{const r=await fetch(u,{...o,signal:AbortSignal.timeout(15000)}),x=await r.text();console.log('PROBE',n,r.status,x.length,Date.now()-t,'ms',r.headers.get('retry-after'),r.ok?'':x.replace(/\s+/g,' ').slice(0,200));return x}catch(e){console.log('PROBE',n,e.message)}}
const q=(t,x)=>new URLSearchParams({action:'query',prop:'revisions',rvprop:'content',rvslots:'main',format:'json',formatversion:'2',titles:t.join('|'),...x});
await p('post5','https://en.wikipedia.org/w/api.php',{method:'POST',headers:{...H,'Content-Type':'application/x-www-form-urlencoded'},body:q(T)});
const g=await p('get5','https://en.wikipedia.org/w/api.php?'+q(T),{headers:{...H,'Accept-Encoding':'gzip'}});
await p('get1','https://en.wikipedia.org/w/api.php?'+q(['3 Idiots']),{headers:H});
for(let i=0;i<12;i++)await p('again'+i,'https://en.wikipedia.org/w/api.php?'+q(T,{x:i}),{headers:H});
const {marks,sentences,reception,OUTLETS}=await import('./critics.mjs');
for(const a of JSON.parse(g).query.pages){const t0=Date.now(),c=a.revisions[0].slots.main.content,m=marks(c);console.log('PROBE',a.title,c.length,Date.now()-t0,'ms',JSON.stringify(m))}
