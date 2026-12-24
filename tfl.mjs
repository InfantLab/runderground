// Stations and line geometry from TfL open data (data/tfl).
import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';
const D=path.join(path.dirname(fileURLToPath(import.meta.url)),'data/tfl');
export const LINES={bakerloo:['Bakerloo','#B26300'],central:['Central','#DC241F'],circle:['Circle','#FFC80A'],district:['District','#007D32'],'hammersmith-city':['Hammersmith & City','#F589A6'],jubilee:['Jubilee','#838D93'],metropolitan:['Metropolitan','#9B0058'],northern:['Northern','#111111'],piccadilly:['Piccadilly','#0019A8'],victoria:['Victoria','#039BE5'],'waterloo-city':['Waterloo & City','#76D0BD']};
export const clean=n=>n.replace(/ \((?!Olympia).*?\)/g,'').replace(/-?\s*Underground( Station)?/g,'').replace(/\bSt\. /g,'St ').trim();
const rd=f=>JSON.parse(fs.readFileSync(path.join(D,f),'utf8'));
export const stations={};
for(const l in LINES)for(const s of rd(`stop-${l}.json`)){
  if(!s.modes.includes('tube'))continue;const n=clean(s.commonName);if(l==='metropolitan'&&n==='Willesden Green')continue; // passes through
  const z=(s.additionalProperties.find(p=>p.key==='Zone')||{}).value||'';
  const o=stations[n]??={lat:s.lat,lon:s.lon,zone:z,lines:[]};if(!o.lines.includes(l))o.lines.push(l)}
// adjacent station pairs -> which lines run there
const pairs=new Map(),pos={};
for(const l in LINES)for(const q of rd(`tfl-${l}.json`).stopPointSequences){const p=q.stopPoint;
  for(const s of p)pos[s.stationId||s.id]=[+s.lon.toFixed(5),+s.lat.toFixed(5)];
  for(let i=1;i<p.length;i++){const a=p[i-1].stationId||p[i-1].id,b=p[i].stationId||p[i].id;if(a===b)continue;const k=[a,b].sort().join('|');(pairs.get(k)||pairs.set(k,new Set).get(k)).add(l)}}
// tidy: trains that run non-stop past stations should follow the track, not cut the corner
const nid=(l,n)=>{for(const q of rd(`tfl-${l}.json`).stopPointSequences)for(const s of q.stopPoint)if(clean(s.name)===n)return s.stationId||s.id};
const km=(a,b)=>Math.hypot((pos[a][0]-pos[b][0])*69.2,(pos[a][1]-pos[b][1])*111.2);
const wp=nid('jubilee','Wembley Park'),fr=nid('jubilee','Finchley Road'),wg=nid('jubilee','Willesden Green');
for(const[k,s]of pairs){const p=k.split('|');if(s.has('metropolitan')&&(p.includes(wg)||(p.includes(wp)&&p.includes(fr)))){s.delete('metropolitan')}}
{let q=rd('tfl-jubilee.json').stopPointSequences[0].stopPoint.map(s=>s.stationId||s.id),i=q.indexOf(wp),j=q.indexOf(fr);if(i>j)[i,j]=[j,i];for(let x=i+1;x<=j;x++)pairs.get([q[x-1],q[x]].sort().join('|')).add('metropolitan')}
for(const l in LINES){const e=[...pairs].filter(([,s])=>s.has(l)).map(([k])=>k.split('|'));
  for(const[a,b]of e.sort((x,y)=>km(...y)-km(...x))){const dist={[a]:0},todo=[a];
    while(todo.length){const c=todo.shift();for(const[x,y]of e){if((x===a&&y===b)||!pairs.get(x+'|'+y).has(l))continue;const n=x===c?y:y===c?x:null;if(!n)continue;const d=dist[c]+km(x,y);if(d<(dist[n]??1e9)&&d<km(a,b)*1.25){dist[n]=d;todo.push(n)}}}
    if(dist[b]){pairs.get(a+'|'+b).delete(l);console.log('express dropped:',l,(km(a,b)).toFixed(1)+'km')}}}
for(const[k,s]of pairs)if(!s.size)pairs.delete(k);
// chain segments that carry the same set of lines, then offset the lines side by side
const sets=new Map();for(const[k,s]of pairs){const id=[...s].sort().join(',');(sets.get(id)||sets.set(id,[]).get(id)).push(k.split('|'))}
export const lineFeatures=[];
for(const[id,segs]of sets){const adj={};for(const[a,b]of segs){(adj[a]??=new Set).add(b);(adj[b]??=new Set).add(a)}
  const take=(a,b)=>{adj[a].delete(b);adj[b].delete(a)};
  const starts=()=>Object.keys(adj).find(k=>adj[k].size===1)||Object.keys(adj).find(k=>adj[k].size>0);
  for(let s;s=starts();){const p=[s];for(let c=s;adj[c].size;){const n=[...adj[c]][0];take(c,n);p.push(n);c=n}
    let g=p.map(x=>pos[x]);if(g[0][0]>g.at(-1)[0])g.reverse();
    const ls=id.split(',');ls.forEach((l,i)=>lineFeatures.push({type:'Feature',properties:{line:l,color:LINES[l][1],off:i-(ls.length-1)/2},geometry:{type:'LineString',coordinates:g}}))}}

export const order=l=>[...new Set(rd(`tfl-${l}.json`).stopPointSequences.flatMap(q=>q.stopPoint.map(s=>clean(s.name))))];
