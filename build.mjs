// Build dist/ from the vault tracker, run pages, goals, GPX files and TfL data.  Run: node build.mjs
import fs from 'fs';import os from 'os';import path from 'path';import {LINES,stations,lineFeatures,order} from './tfl.mjs';import{exportPicks}from'./photos.mjs';
const H=os.homedir(),V=H+'/brain/1_Projects/runderground',X=H+'/OneDrive/Library/running/runderground';
process.chdir(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/,'$1')));
const shots=await exportPicks();
const read=f=>fs.readFileSync(f,'utf8'),facts=JSON.parse(read('facts.json'));
const said={'007':'Also the 13th South London marathon.','010':"Walk, don't run.",'013':'Lost my wallet.','025':'Walk / run.','026':'Xmas shuffle and shopping.'};
function simplify(p,tol=4){const k=Math.cos(51.5*Math.PI/180)*111195,q=p.map(([x,y])=>[x*k,y*111195]),keep=new Set([0,p.length-1]),st=[[0,p.length-1]];
  while(st.length){const[i,j]=st.pop(),[x1,y1]=q[i],dx=q[j][0]-x1,dy=q[j][1]-y1,L=dx*dx+dy*dy;let b=0,at=0;
    for(let m=i+1;m<j;m++){const[x,y]=q[m],t=L?Math.max(0,Math.min(1,((x-x1)*dx+(y-y1)*dy)/L)):0,d=Math.hypot(x-x1-t*dx,y-y1-t*dy);if(d>b){b=d;at=m}}
    if(b>tol){keep.add(at);st.push([i,at],[at,j])}}
  return[...keep].sort((a,b)=>a-b).map(i=>[+p[i][0].toFixed(5),+p[i][1].toFixed(5)])}
const gpx=Object.fromEntries(fs.readdirSync(X).filter(f=>/^\d{3}_.*gpx$/.test(f)).map(f=>[f.slice(0,3),f]));
const runs=read(V+'/stats/tube-runs-tracker.md').split(/\n### (?=\d{3}\. )/).slice(1).map(b=>{
  const n=b.slice(0,3),f=k=>(b.match(new RegExp(`\\*\\*${k}:\\*\\* *([^\\n]*)`))||[,''])[1].trim();
  const name=b.match(/^\d+\. (.*?)(?: - lost my wallet.*?)? - \d{4}-/)[1],date=b.match(/ - (\d{4}-\d\d-\d\d)/)[1];
  if(!stations[name])throw Error('station? '+name);if(!gpx[n])throw Error('no gpx '+n);
  const pts=[...read(X+'/'+gpx[n]).matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)].map(m=>[+m[2],+m[1]]);
  const note=`${V}/notes/${date}-${gpx[n].slice(15,-4)}.md`;let[fact,src]=facts[n]||[];
  if(!fact&&fs.existsSync(note)){const t=read(note);fact=t.match(/One-liner:\*\* *(.+)/)?.[1];src=t.match(/Source:\*\* *(\S+)/)?.[1]}
  if(src&&!src.startsWith('http'))src='https://en.wikipedia.org/wiki/'+src;
  return{n,name,date,km:parseFloat(f('Distance')),time:f('Time'),pace:f('Pace').replace(/ ?\/km/,''),fact,src,photos:shots[n]||[],said:said[n],lines:stations[name].lines,path:simplify(pts)}}).sort((a,b)=>a.n-b.n);
const done=new Set(runs.map(r=>r.name));
const goals=JSON.parse(read(V+'/data/sub-goals.json')).sub_goals.map(g=>({id:g.id,name:g.name,cat:g.id==='victoria-line'?'line':g.category,badge:g.badge,desc:g.description,st:g.id==='alphabet'?g.stations.map(x=>done.has(x)?x:([...done].sort().find(d=>d[0]===x[0])||x)):g.stations}));
for(const g of goals)if(g.cat==='line'){const o=order(g.id==='victoria-line'?'victoria':g.id.slice(5));g.st.sort((a,b)=>o.indexOf(a)-o.indexOf(b))}
const data={runs,goals,lines:LINES,stations:Object.fromEntries(Object.entries(stations).map(([k,s])=>[k,[+s.lon.toFixed(5),+s.lat.toFixed(5),s.lines]])),tube:{type:'FeatureCollection',features:lineFeatures},total:272,home:runs.at(-1).path.at(-1)};
fs.mkdirSync('dist',{recursive:true});for(const f of fs.readdirSync('dist'))fs.rmSync('dist/'+f,{recursive:true,force:true});fs.cpSync('site','dist',{recursive:true});
const html=read('template.html').replace('/*DATA*/null',()=>JSON.stringify(data).replace(/</g,'\\u003c')).replaceAll('{{COUNT}}',runs.length).replaceAll('{{KM}}',Math.round(runs.reduce((a,r)=>a+r.km,0)));
fs.writeFileSync('dist/index.html',html);
console.log(runs.length,'runs',(html.length/1024|0)+' KB');for(const g of goals)console.log(g.id,g.st.filter(s=>done.has(s)).length+'/'+g.st.length);console.log('no fact:',runs.filter(r=>!r.fact).map(r=>r.n).join());
