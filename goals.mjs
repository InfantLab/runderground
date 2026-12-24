// One-off repair: derive line, zone and name-based goals from TfL data; hand-fix the rest.
import fs from 'fs';import os from 'os';
import {stations} from './tfl.mjs';
const F=os.homedir()+'/brain/1_Projects/runderground/data/sub-goals.json';
const G=JSON.parse(fs.readFileSync(F,'utf8')),all=Object.keys(stations).sort();
const by=f=>all.filter(n=>f(n,stations[n])),word=w=>n=>n.split(/[\s-]/).some(x=>x.startsWith(w));
const S={};
S['zone-1']=by((n,s)=>/1/.test(s.zone));S['zone-1-2']=by((n,s)=>/[12]/.test(s.zone));
for(const g of G.sub_goals){const l=g.id==='victoria-line'?'victoria':g.id.startsWith('line-')?g.id.slice(5):null;if(l)S[g.id]=by((n,s)=>s.lines.includes(l))}
for(const d of['East','North','South'])S['compass-'+d.toLowerCase()]=by(word(d));
S['compass-west']=by(word('Wes'));
S['compass-rose']=[...new Set(['east','west','north','south'].flatMap(d=>S['compass-'+d]))].sort();
S.parks=by(n=>/\bPark\b/.test(n));
S.colours=by(n=>/Black|White|Green|Red|Gold/.test(n));
S.royal=by(n=>/King|Queen|Royal|Regent|Victoria|Earl|Baron|Knight/.test(n));
S['acton-family']=by(n=>/Acton/.test(n));S['clapham-hat-trick']=by(n=>/Clapham/.test(n));
S['south-of-the-river']=['Balham','Battersea Power Station','Bermondsey','Borough','Brixton','Canada Water','Clapham Common','Clapham North','Clapham South','Colliers Wood','East Putney','Elephant & Castle','Kennington','Kew Gardens','Lambeth North','London Bridge','Morden','Nine Elms','North Greenwich','Oval','Richmond','South Wimbledon','Southfields','Southwark','Stockwell','Tooting Bec','Tooting Broadway','Vauxhall','Waterloo','Wimbledon','Wimbledon Park'];
for(const g of G.sub_goals){const old=new Set(g.stations);let n=S[g.id]||g.stations;
  if(g.id.startsWith('pre-'))n=[...new Set([...n,'Ladbroke Grove'])].sort();
  const bad=n.filter(x=>!stations[x]);if(bad.length)console.log('UNKNOWN',g.id,bad.join(', '));
  const add=n.filter(x=>!old.has(x)),del=[...old].filter(x=>!n.includes(x));
  if(add.length||del.length)console.log(g.id,old.size,'->',n.length,'| +',add.join(', '),'| -',del.join(', '));
  g.stations=n;if(S[g.id]&&g.notes&&/[Vv]erify|partial|Verify/.test(g.notes))g.notes='From TfL open data, 2026-12-23.';
  g.description=g.description.replace(/All \d+ stations/,'All stations')}
G.last_updated='2026-12-23';G.version='1.1';G.notes='Station names use TfL names. Line, zone and name-based lists are derived from TfL open data (see ~/code/runderground/goals.mjs). Opening-date, Holden, literary and sport lists are hand-made.';
fs.writeFileSync(F,JSON.stringify(G,null,2));
