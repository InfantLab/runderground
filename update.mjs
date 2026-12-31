// Keep the site current: import new OpenTracks runs, rebuild, and publish if anything changed. Block runs this on a timer (see block/).
// node update.mjs [--dry-run]   --dry-run builds but doesn't publish or message
import fs from 'fs';import os from 'os';import path from 'path';import crypto from 'crypto';import {execFileSync,spawn} from 'child_process';import {fileURLToPath} from 'url';
import {importRuns} from './import.mjs';import {picks} from './photos.mjs';import {TRACKS,PHOTOS} from './paths.mjs';
process.chdir(path.dirname(fileURLToPath(import.meta.url)));
const E=process.env,dry=process.argv.includes('--dry-run'),STATE=E.RUNDERGROUND_STATE||os.homedir()+'/.local/state/runderground',INBOX=STATE+'/inbox',STATEFILE=STATE+'/state.json';
const REMOTE=E.RUNDERGROUND_REMOTE,SITE='https://runderground.onemonkey.org/',MACHINE=E.RUNDERGROUND_CAPROVER||'captmonkey';
const run=(c,a,o={})=>{try{return execFileSync(c,a,{encoding:'utf8',stdio:'pipe',maxBuffer:1e8,timeout:15*60e3,...o})}
  catch(e){const err=String(e.stderr||e.message).trim();console.error(err);throw Error(`${c}: ${err.match(/^\w*Error: .*/m)?.[0]||err.split('\n').pop()}`)}};
const tell=m=>{console.log(m);if(E.RUNDERGROUND_NOTIFY&&!dry)try{run(E.RUNDERGROUND_NOTIFY,[m])}catch(e){console.error('message not sent:',e.message)}};
fs.mkdirSync(INBOX,{recursive:true});fs.mkdirSync(TRACKS,{recursive:true});
const state=fs.existsSync(STATEFILE)?JSON.parse(fs.readFileSync(STATEFILE,'utf8')):{},save=()=>{if(!dry)fs.writeFileSync(STATEFILE,JSON.stringify(state,null,1))};

function photosHere(){const have=new Set(),walk=d=>{if(fs.existsSync(d))for(const e of fs.readdirSync(d,{withFileTypes:true}))e.isDirectory()?walk(d+'/'+e.name):have.add(e.name)};PHOTOS.forEach(walk);return have}
function getPhotos(){ // only the picked ones, and only if they aren't here yet
  const want=()=>{const h=photosHere();return[...new Set(Object.values(picks()).flat())].filter(f=>!h.has(f))};
  const need=want();if(!need.length||!REMOTE)return;
  const list=STATE+'/photos.filter',years=[...new Set(need.map(f=>f.slice(4,8)))];
  fs.writeFileSync(list,need.flatMap(f=>[`+ /${f}`,...years.flatMap(y=>[`+ /${y}/${f}`,`+ /${y}/**/${f}`])]).join('\n')+'\n- *\n');
  run('rclone',['copy',REMOTE+'Gallery/Camera',PHOTOS[0],'--filter-from',list]);console.log('photos fetched:',need.length-want().length,'of',need.length)}

const files=d=>fs.readdirSync(d,{recursive:true}).map(String).filter(f=>fs.statSync(path.join(d,f)).isFile()).sort();
function token(){ // read afresh each time, so changing it in Bitwarden is enough
  if(!E.RUNDERGROUND_TOKEN_SECRET)return E.CAPROVER_APP_TOKEN;let t='';
  try{t=execFileSync(E.RUNDERGROUND_SECRET_HELPER,[E.RUNDERGROUND_TOKEN_SECRET],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:60e3}).trim()}
  catch(e){if(!/secret not found/.test(String(e.stderr)))throw Error('could not read Bitwarden Secrets Manager')}
  if(!t)throw Error(`the CapRover app token is not in Bitwarden Secrets Manager yet. Add it as ${E.RUNDERGROUND_TOKEN_SECRET}`);return t}
function deploy(){run('tar',['-cf','deploy.tar','captain-definition','Dockerfile','dist']);
  // An app token never expires and only works for this app; without one, fall back to the saved login. The token travels in the environment, not on the command line.
  const key=token(),args=key?['deploy']:['deploy','-n',MACHINE,'-a','runderground','-t','deploy.tar'],env=key?{...E,CAPROVER_URL:E.CAPROVER_URL||'https://captain.onemonkey.org',CAPROVER_APP:'runderground',CAPROVER_TAR_FILE:'./deploy.tar'}:E;
  return new Promise((ok,no)=>{ // the caprover CLI crashes on Node 26 if its input is closed, so give it an open pipe
    const p=spawn('caprover',args,{stdio:['pipe','pipe','pipe'],env,shell:process.platform==='win32'}),t=setTimeout(()=>{why='CapRover took more than 5 minutes';p.kill()},5*60e3);let why;
    const see=d=>{process.stdout.write(d);if(/not valid anymore|login again/i.test(d)){why='the CapRover login has expired';p.kill()}}; // it would wait for a password for ever
    p.stdout.on('data',see);p.stderr.on('data',see);
    p.on('error',no).on('exit',c=>{clearTimeout(t);c===0&&!why?ok():no(Error(why||'caprover deploy failed, code '+c))})})}
async function live(html){for(let i=0;i<12;i++){if(await fetch(SITE,{cache:'no-store'}).then(r=>r.text(),()=>'')===html)return true;await new Promise(r=>setTimeout(r,5000))}return false}

try{
  if(E.RUNDERGROUND_FETCH)console.log(run('sh',['-c',E.RUNDERGROUND_FETCH],{env:{...E,INBOX}}).trim()||'no new files in Drive'); // puts new OpenTracks files in $INBOX
  if(REMOTE)run('rclone',['copy',REMOTE+'Library/running/runderground',TRACKS,'--include','/[0-9][0-9][0-9]_*.gpx']);
  const saveTrack=f=>{if(REMOTE)run('rclone',['copyto',path.join(TRACKS,f),`${REMOTE}Library/running/runderground/${f}`])};
  const {added,held}=dry?{added:[],held:[]}:importRuns(INBOX,{saveTrack});
  state.announce=[...(state.announce||[]),...added.map(r=>`${r.n} ${r.station}`)];save();
  state.held??={};for(const h of held)if(state.held[h.file]!==h.why){tell(`Runderground: "${h.file}" is not on the site, because ${h.why}.`);state.held[h.file]=h.why;save()}
  getPhotos();
  console.log(run('node',['build.mjs']).split('\n').find(l=>/ runs /.test(l)));
  const html=fs.readFileSync('dist/index.html','utf8'),count=+html.match(/(\d+) of 272 so far/)[1];
  if(count<(state.count||0))throw Error(`the tracker lists ${count} runs but ${state.count} are published; not publishing fewer`);
  const hash=crypto.createHash('sha256');for(const f of files('dist'))hash.update(f).update(fs.readFileSync('dist/'+f));const now=hash.digest('hex');
  if(now===state.published)console.log('no change');
  else if(dry)console.log('would publish');
  else{await deploy();if(!await live(html))throw Error('deployed, but the live page does not match the build');
    state.published=now;state.count=count;const names=state.announce;state.announce=[];save();console.log('published',count,'runs');
    if(names.length)tell(`Runderground: ${names.join(' and ')} ${names.length>1?'are':'is'} on the site (${count} of 272). No photos yet; they need picking.\n${SITE}`)}
  if(state.error){tell('Runderground: updates are working again.');delete state.error;save()}
}catch(e){ // message once per problem, not every half hour
  if(state.error!==e.message){tell(`Runderground: the site update failed. ${e.message}`);state.error=e.message;save()}else console.error(e.message);
  process.exitCode=1}
