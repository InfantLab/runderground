// Turn OpenTracks exports named "#runderground NNN - Station" into runs: track, tracker entry and draft run page.
// Run by itself:  node import.mjs <inbox folder> [--force NNN]
import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';
import {stations,LINES} from './tfl.mjs';import {VAULT,TRACKS,TRACK_FILE} from './paths.mjs';

const HOME=[51.461726,-0.110144],TRACKER=VAULT+'/stats/tube-runs-tracker.md';
const metres=(a,b)=>Math.hypot((a[0]-b[0])*111195,(a[1]-b[1])*111195*Math.cos(51.5*Math.PI/180));
const plain=s=>s.toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]/g,'');
const slug=s=>s.toLowerCase().replace(/&/g,'and').replace(/['’.]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const two=n=>String(n).padStart(2,'0');
const hms=s=>{s=Math.round(s);const h=s/3600|0,m=s%3600/60|0;return(h?h+'h ':'')+`${m}m ${s%60}s`};
const secs=t=>[['h',3600],['m',60],['s',1]].reduce((a,[u,k])=>a+k*(t.match(new RegExp(`(\\d+)${u}`))?.[1]||0),0);
const london=(t,o)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London',...o}).format(t);

export function parse(xml){
  const text=k=>(xml.match(new RegExp(`<${k}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${k}>`))?.[1]||'').trim();
  const id=text('name').match(/#runderground\s+(\d{3})\b[\s\-–:]*(.*)/i);if(!id)return null;
  // station = the longest TfL name the title starts with, so "Euston Square" isn't read as "Euston" and trailing emoji are ignored
  const said=plain(id[2]),station=Object.keys(stations).filter(s=>said.startsWith(plain(s))).sort((a,b)=>b.length-a.length)[0];
  let blocks=[...xml.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"[\s\S]*?<time>([^<]+)<\/time>[\s\S]*?<\/trkpt>/g)].map(m=>({ll:[+m[1],+m[2]],t:Date.parse(m[3]),at:m.index,end:m.index+m[0].length}));
  if(blocks.length<2)return{n:id[1],title:id[2],station,problem:'the track is empty'};
  // drop anything recorded after getting home (the phone is often left running)
  const lastAway=blocks.findLastIndex(p=>metres(p.ll,HOME)>150),arrive=blocks.findIndex((p,i)=>i>lastAway&&metres(p.ll,HOME)<40);
  if(arrive>0&&arrive<blocks.length-1){xml=xml.slice(0,blocks[arrive].end)+'\n</trkseg>\n</trk>\n</gpx>\n';blocks=blocks.slice(0,arrive+1)}
  const breaks=[...xml.matchAll(/<trkseg>/g)].map(m=>m.index);let dist=0,moving=0;
  for(let i=1;i<blocks.length;i++){const a=blocks[i-1],b=blocks[i];if(breaks.some(x=>x>a.at&&x<b.at))continue;
    const d=metres(a.ll,b.ll),dt=(b.t-a.t)/1000;dist+=d;if(dt>0&&d/dt>.5)moving+=dt}
  const a=blocks[0],z=blocks.at(-1),far=station&&metres(a.ll,[stations[station].lat,stations[station].lon]);
  const problem=!station?`no Tube station matches "${id[2]}"`:far>500?`it starts ${Math.round(far)} m from ${station}`:metres(z.ll,HOME)>300?`it ends ${(metres(z.ll,HOME)/1000).toFixed(1)} km from home`:null;
  return{n:id[1],station,problem,xml,desc:text('desc'),km:dist/1000,moving,elapsed:(z.t-a.t)/1000,start:a.t,date:london(a.t,{dateStyle:'short'}),from:a.ll,to:z.ll}}

export const entries=t=>t.split(/\n### (?=\d{3}\. )/).slice(1).map(b=>({n:b.slice(0,3),name:b.match(/^\d+\. (.*?) - /)[1],date:b.match(/ - (\d{4}-\d\d-\d\d)/)[1],km:parseFloat(b.match(/\*\*Distance:\*\* *([\d.]+)/)[1]),s:secs(b.match(/\*\*Time:\*\* *([^\n]*)/)[1])}));

function addToTracker(r){
  let t=fs.readFileSync(TRACKER,'utf8');const s=stations[r.station],pace=Math.round(r.moving/+r.km.toFixed(2));
  const block=`### ${r.n}. ${r.station} - ${r.date}\n**Lines:** ${s.lines.map(l=>LINES[l][0]).join(', ')}\n**Zone:** ${s.zone}\n**Distance:** ${r.km.toFixed(2)} km\n**Time:** ${hms(r.moving)}\n**Pace:** ${pace/60|0}:${two(pace%60)} /km\n**Source:** OpenTracks\n**Notes:** [[${r.date}-${slug(r.station)}|Run page]]\n\n`;
  const at=t.search(/^### \d{3}\. /m);if(at<0)throw Error('the tracker has no runs in it');t=t.slice(0,at)+block+t.slice(at);
  // totals, worked out from every entry
  const all=entries(t),km=all.reduce((a,x)=>a+x.km,0),time=all.reduce((a,x)=>a+x.s,0),by=[...all].sort((a,b)=>a.km-b.km),ends=x=>`${x.name} (${x.km.toFixed(2)} km)`;
  const set=(k,v)=>{t=t.replace(new RegExp(`^(- )?\\*\\*${k}:\\*\\*[^\\n]*`,'m'),(_,d='')=>`${d}**${k}:** ${v}`)};
  set('Last Updated',london(Date.now(),{dateStyle:'short'}));set('Completed',all.length);set('Remaining',272-all.length);set('Completion',(all.length/2.72).toFixed(1)+'%');
  set('Total Distance',km.toFixed(2)+' km');set('Total Moving Time',hms(time));set('Longest Run',ends(by.at(-1)));set('Shortest Run',ends(by[0]));set('Average Distance',(km/all.length).toFixed(2)+' km');
  t=t.replace(/^(\*\*GPX tracks:\*\* all )\d+/m,`$1${all.length}`);
  const [y,m]=r.date.split('-'),month=new Date(r.date).toLocaleString('en-GB',{month:'long',timeZone:'UTC'}),mine=all.filter(x=>x.date.startsWith(`${y}-${m}`)).reverse();
  const sum=`#### ${month}\n- Stations completed: ${mine.length} (${mine.map(x=>x.name).join(', ')})\n- Distance: ${mine.reduce((a,x)=>a+x.km,0).toFixed(2)} km\n`;
  const p=t.indexOf('## 📅 Monthly Progress'),q=t.indexOf('\n## ',p+5);
  if(p>=0){let prog=t.slice(p,q);if(!prog.includes(`### ${y}\n`))prog=prog.replace('\n### ',()=>`\n### ${y}\n\n### `);
    const ys=prog.indexOf(`### ${y}\n`),ye=(i=>i<0?prog.length:i)(prog.slice(ys+4).search(/^### \d{4}$/m));const yEnd=ye===prog.length?ye:ys+4+ye;
    let yr=prog.slice(ys,yEnd);const old=new RegExp(`#### ${month}\\n(?:- [^\\n]*\\n)+`);
    yr=old.test(yr)?yr.replace(old,()=>sum):yr.replace(`### ${y}\n`,()=>`### ${y}\n\n${sum}`);t=t.slice(0,p)+prog.slice(0,ys)+yr+prog.slice(yEnd)+t.slice(q)}
  fs.writeFileSync(TRACKER+'.tmp',t);fs.renameSync(TRACKER+'.tmp',TRACKER)}

function addPage(r,track){
  const f=`${VAULT}/notes/${r.date}-${slug(r.station)}.md`;if(fs.existsSync(f))return;const s=stations[r.station],pace=Math.round(r.moving/+r.km.toFixed(2)),ll=p=>p.map(x=>x.toFixed(6)).join(', ');
  fs.writeFileSync(f,`# ${r.station} — ${r.date}

## Runderground ${r.n}

**Station:** ${r.station}
**Date:** ${r.date}
**Lines:** ${s.lines.map(l=>LINES[l][0]).join(', ')}
**Zone:** ${s.zone}
**Strava Activity:** 
**Run Note Status:** draft

## Snapshot

- **Distance:** ${r.km.toFixed(2)} km
- **Moving Time:** ${hms(r.moving)}
- **Elapsed Time:** ${hms(r.elapsed)}
- **Pace:** ${pace/60|0}:${two(pace%60)} /km
- **Start Time:** ${london(r.start,{dateStyle:'short',timeStyle:'short'})} (London)
- **Weather:** TBD

## Station Factoid

- **One-liner:** 
- **Why it matters:** 
- **Source:** 

## Route / Stats

- **Route summary:** ${r.station} to home in Brixton.
- **Start lat/lng:** ${ll(r.from)}
- **Finish lat/lng:** ${ll(r.to)}
- **Map / polyline stored:** [${track}](file:///C:/Users/caspar/OneDrive/Library/running/runderground/${track})

## Notes

- ${r.desc||'No description in OpenTracks.'}

## Thoughts

Draft made automatically from the OpenTracks file.
`,{flag:'wx'})}

// Returns {added:[{n,station,file}],held:[{file,why}]}. saveTrack(file) runs before the tracker changes, so a run is never listed without its track.
export function importRuns(inbox,{force=[],saveTrack=()=>{}}={}){
  const added=[],held=[];if(!fs.existsSync(inbox))return{added,held};
  const found=fs.readdirSync(inbox).filter(f=>/\.gpx$/i.test(f)).map(f=>({f,r:parse(fs.readFileSync(path.join(inbox,f),'utf8'))})).filter(x=>x.r).sort((a,b)=>a.r.n-b.r.n);
  for(const{f,r}of found){const done=entries(fs.readFileSync(TRACKER,'utf8'));if(done.some(x=>x.n===r.n))continue;
    const twice=done.find(x=>x.name===r.station),why=twice?`${r.station} is already run ${twice.n}`:r.problem;
    if(why&&!(force.includes(r.n)&&r.station&&r.xml)){held.push({file:f,why});continue}
    const track=`${r.n}_${r.date}_${slug(r.station)}.gpx`;fs.writeFileSync(path.join(TRACKS,track),r.xml);saveTrack(track);addPage(r,track);addToTracker(r);added.push({n:r.n,station:r.station,file:track})}
  return{added,held}}

if(process.argv[1]===fileURLToPath(import.meta.url)&&process.argv[2]){const i=process.argv.indexOf('--force');console.log(importRuns(process.argv[2],{force:i>0?[process.argv[i+1]]:[]}))}
