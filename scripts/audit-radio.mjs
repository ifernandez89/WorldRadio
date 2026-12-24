import {writeFile} from 'node:fs/promises';
const base = 'https://de1.api.radio-browser.info/json/';
async function query(p) {
  const res = await fetch(base+p,{headers:{'User-Agent':'WorldRadio/1.5.4 catalog audit'},signal:AbortSignal.timeout(120000)});
  if (!res.ok) throw Error(String(res.status));
  return res.json();
}
const stats = await query('stats');
const rows = [];
for (let offset=0; offset<stats.stations+1000;) {
  const batch = await query('stations?hidebroken=false&limit=80000&offset='+offset);
  if (!batch.length) break;
  rows.push(...batch);
  offset+=batch.length;
  if (offset>=stats.stations+stats.stations_broken) break;
}
const stations = new Map(rows.map(s=>[s.stationuuid,s]));
const failed = [...stations.values()].filter(s=>s.lastcheckok===0);
const unknown = [...stations.values()].filter(s=>![0,1].includes(s.lastcheckok)).length;
const stale = [...stations.values()].filter(s=>s.lastcheckok===1 && !(Date.parse(s.lastchecktime_iso8601)>Date.now()-48*3600000)).length;
console.log(stats.stations,stations.size,failed.length,unknown,stale);
console.log(rows.filter(s=>s.name==='Best Pro Electronic').map(s=>[s.lastcheckok,s.lastchecktime_iso8601]));
if (Math.abs(stations.size-stats.stations)>stats.stations_broken+100) throw Error('incomplete');
const out={timestamp:new Date().toISOString(),source:base+'stations?hidebroken=false',total:stations.size,unknown,stale,failed:failed.map(s=>({id:s.stationuuid,name:s.name,country:s.countrycode,checked:s.lastchecktime_iso8601,previousSuccess:s.lastcheckoktime_iso8601}))};
await writeFile('docs/radio-audit.json',JSON.stringify(out,null,2)+'\n');
