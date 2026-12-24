// Match phone photos to runs by time. PXL_ filenames and GPX times are both UTC.
import fs from 'fs';import os from 'os';
const H=os.homedir()+'/OneDrive',X=H+'/Library/running/runderground',PAD=10*60e3;
const SRC=['Gallery/Camera','Pictures/Uploads','Pictures/Camera Roll','Pictures/Camera'].map(d=>`${H}/${d}`);
const when=f=>{const m=f.match(/^PXL_(\d{4})(\d\d)(\d\d)_(\d\d)(\d\d)(\d\d)\d{3}.*\.(jpe?g|heic)$/i);return m?Date.UTC(m[1],m[2]-1,m[3],m[4],m[5],m[6]):null};
const walk=d=>!fs.existsSync(d)?[]:fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?(/^20\d\d|^\d\d$/.test(e.name)?walk(`${d}/${e.name}`):[]):[`${d}/${e.name}`]);
export function match(){
  const seen=new Set(),all=SRC.flatMap(walk).map(p=>({p,f:p.split('/').pop()})).map(x=>({...x,t:when(x.f)})).filter(x=>x.t&&!seen.has(x.f)&&seen.add(x.f)).sort((a,b)=>a.t-b.t);
  return fs.readdirSync(X).filter(f=>/^\d{3}_.*gpx$/.test(f)).sort().map(f=>{
    const s=fs.readFileSync(`${X}/${f}`,'utf8'),pts=[...s.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"[\s\S]*?<time>([^<]+)/g)].map(m=>({x:+m[2],y:+m[1],t:Date.parse(m[3])}));
    const a=pts[0].t,b=pts.at(-1).t;
    const ph=all.filter(x=>x.t>=a-PAD&&x.t<=b+PAD).map(x=>{const q=pts.reduce((m,p)=>Math.abs(p.t-x.t)<Math.abs(m.t-x.t)?p:m);return{f:x.f,p:x.p,t:x.t,pos:[+q.x.toFixed(5),+q.y.toFixed(5)]}});
    return{n:f.slice(0,3),file:f,start:a,end:b,photos:ph}})}
if(process.argv[2]==='list')for(const r of match())console.log(r.n,r.file.slice(15,-4).padEnd(26),r.photos.length,r.photos.map(p=>Math.round((p.t-r.start)/60e3)+"'").join(' '));

// picks.json: {"026":["main.jpg","other.jpg"]}, main photo first. Written by the review page, read by build.mjs.
export const picks=()=>fs.existsSync('picks.json')?JSON.parse(fs.readFileSync('picks.json','utf8')):{};
export async function exportPicks(){ // public copies: resized, upright, no metadata
  const {default:sharp}=await import('sharp'),P=picks(),out={};fs.mkdirSync('.photos',{recursive:true});const want=new Set();
  for(const r of match()){const list=(P[r.n]||[]).map(f=>r.photos.find(p=>p.f===f)||(()=>{throw Error(`${r.n}: ${f} not found in the gallery`)})());if(!list.length)continue;list.splice(1,99,...list.slice(1).sort((a,b)=>a.t-b.t)); // main first, rest in time order
    out[r.n]=await Promise.all(list.map(async p=>{const id=`${r.n}-${p.f.slice(4,22)}`;let m;
      for(const[s,w]of[['',1600],['-s',480]]){const o=`.photos/${id}${s}.jpg`;want.add(`${id}${s}.jpg`);if(!fs.existsSync(o))await sharp(p.p).rotate().resize(w,w,{fit:'inside',withoutEnlargement:true}).jpeg({quality:80,mozjpeg:true}).toFile(o);if(!s)m=await sharp(o).metadata()}
      return{id,w:m.width,h:m.height,pos:p.pos}}))}
  fs.rmSync('site/photos',{recursive:true,force:true});if(want.size){fs.mkdirSync('site/photos',{recursive:true});for(const f of want)fs.copyFileSync('.photos/'+f,'site/photos/'+f)}
  return out}

if(process.argv[2]==='review'){
  const {default:sharp}=await import('sharp'),{default:http}=await import('http'),PORT=8766;
  const R=match().filter(r=>r.photos.length).reverse(),by=new Map(R.flatMap(r=>r.photos.map(p=>[p.f,p])));fs.mkdirSync('.review',{recursive:true});
  const making=new Map(),thumb=f=>{const o='.review/'+f+'.jpg';if(fs.existsSync(o))return Promise.resolve(o);if(!making.has(f))making.set(f,sharp(by.get(f).p).rotate().resize(720,720,{fit:'inside'}).jpeg({quality:76}).toFile(o+'.tmp').then(()=>{fs.renameSync(o+'.tmp',o);return o}).finally(()=>making.delete(f)));return making.get(f)};
  const nm=r=>r.file.slice(15,-4).replace(/-/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase());
  const data=()=>JSON.stringify({picks:picks(),runs:R.map(r=>({n:r.n,name:nm(r),date:r.file.slice(4,14),start:r.start,photos:r.photos.map(p=>({f:p.f,t:p.t}))}))}).replace(/</g,'\\u003c');
  http.createServer(async(q,s)=>{try{const u=new URL(q.url,'http://localhost');
    if(q.headers.host!==`localhost:${PORT}`){s.writeHead(403).end();return}
    if(u.pathname==='/'){s.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}).end(fs.readFileSync('review.html','utf8').replace('/*DATA*/null',()=>data()));return}
    if(u.pathname.startsWith('/t/')){const f=decodeURIComponent(u.pathname.slice(3));if(!by.has(f)){s.writeHead(404).end();return}const o=await thumb(f);s.writeHead(200,{'content-type':'image/jpeg','cache-control':'max-age=86400'});fs.createReadStream(o).pipe(s);return}
    if(u.pathname==='/pick'&&q.method==='POST'&&q.headers.origin===`http://localhost:${PORT}`){let b='';for await(const c of q)b+=c;const{n,list}=JSON.parse(b),r=R.find(r=>r.n===n);if(!r||!list.every(f=>r.photos.some(p=>p.f===f))){s.writeHead(400).end();return}
      const P=picks();if(list.length)P[n]=list;else delete P[n];fs.writeFileSync('picks.json',JSON.stringify(P,null,1));s.writeHead(204).end();return}
    s.writeHead(404).end()}catch(e){console.error(e.message);s.writeHead(500).end()}}).listen(PORT,'127.0.0.1',()=>console.log(`Review at http://localhost:${PORT}`));
  const todo=R.flatMap(r=>r.photos.map(p=>p.f));await Promise.all([0,1,2,3].map(async()=>{let f;while(f=todo.shift())await thumb(f).catch(e=>console.error(f,e.message))}));console.log('thumbnails ready')}
