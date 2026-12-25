if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol))window.addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').catch(e=>console.warn('sw',e))});
(function(){
'use strict';
const CATS=[['elem','Elementary'],['hs','Highschool']];
const DANCES=[['street','Street Dance'],['pilgrims','Pilgrims Dance']];
const DEF_AWARDS=()=>[{id:'music',n:'Best in Music'},{id:'costume',n:'Best in Costume'}];
let AWARDS=DEF_AWARDS().map(a=>[a.id,a.n]);
const ADMIN_EMAIL='admin@voyadores.local';   // must match the email in firestore.rules
const APP_VERSION='v185';   // change this on every release so installed apps show the Update prompt
const APK_URL='';          // optional: link to an .apk you host (e.g. a GitHub release). Leave empty to hide.
const COPY='\u00A9 2014 Zara Tabulation Team. All rights reserved.';
const DEMO_PW='0000';   // only used in demo mode (no Firebase). Never used with Firebase.

function defaultCfg(){return{
  event:'Peñafrancia Voyadores Festival Street and Pilgrims Dance Competition 2026',
  weights:{street:40,pilgrims:60},
  contingents:{elem:7,hs:7},
  criteria:{
    street:[['Faithfulness to the Theme & Peñafrancia Devotion',10],['Choreography & Street Dance Execution',10],['Musicality, Rhythm, and Coordination',8],['Costume, Visual Impact, and Overall Presentation',6],['Energy, Discipline, Formation, and Audience Engagement',6]].map(([n,max])=>({n,max})),
    pilgrims:[['Spiritual Interpretation & Devotional Impact',20],['Choreography, Storytelling, & Artistic Interpretation',15],['Technical Performance & Execution',10],['Musical Composition & Dramatic Integration',8],['Costume, Production Design, & Visual Excellence',7]].map(([n,max])=>({n,max}))
  },
  deductions:{street:DED(),pilgrims:DED()},
  jcrit:{street:[],pilgrims:[]}
}}
function DED(){return[
    ['Insufficient number of performers (less than 60), or exceeding the maximum (over 100)',1],
    ['Inclusion of students below Grade 2 in the elementary category',1],
    ['Exceeding the allowable number of props bearers (over 50) or non-compliance with eligible roles',1],
    ['Exceeding the maximum 10-minute allocation, including entrance, set-up and exit',1],
    ['Execution of prohibited movements (e.g., acrobatics, being thrown into the air)',1],
    ['Use of the actual image of INA on costumes, props, or sets',1],
    ['Personification of INA (e.g., assigning a Festival Queen)',1],
    ['Use of pyrotechnics, poppers, water, or liquid substances during performance',1],
    ['Late arrival for the 2:00 PM Thanksgiving Mass',2],
    ['Arrival after the official start of the parade (after 4:00 PM). Forfeits the remaining ₱10k cash assistance',0]
  ].map(([n,pts],i)=>({id:'d'+i,n,pts}))}
function normCfg(c){c=c||{};const dd=defaultCfg().deductions;const d=c.deductions;
  if(Array.isArray(d)){c.deductions={street:JSON.parse(JSON.stringify(d)),pilgrims:JSON.parse(JSON.stringify(d))}}
  else if(!d){c.deductions=dd}else{c.deductions.street=c.deductions.street||dd.street;c.deductions.pilgrims=c.deductions.pilgrims||dd.pilgrims}
  ['street','pilgrims'].forEach(k=>c.deductions[k].forEach((x,i)=>{if(!x.id)x.id='d'+i}));
  if(!c.jcrit)c.jcrit={street:[],pilgrims:[]};['street','pilgrims'].forEach(k=>{if(!Array.isArray(c.jcrit[k]))c.jcrit[k]=[]});
  if(!Array.isArray(c.awards))c.awards=DEF_AWARDS();
  c.awards.forEach((a,i)=>{if(!a.id)a.id='a'+i});
  AWARDS=c.awards.map(a=>[a.id,a.n||'Award']);return c}

/* ---------- state ---------- */
const S={intro:'on',confirm:null,jsc:'elem',jsd:'street',jall:true,mode:'',cfg:null,judges:{},secrets:{},scores:{},deds:{},awards:{},session:null,cat:'elem',sub:'street',hdr:[null,null,null,null],paper:'a4',archive:{},sumYear:null,share:{on:false},fcat:'elem',fsub:'street',atab:'setup',acat:'elem',asub:'street',draft:null,msg:'',ready:false,unsubs:[],pending:{}};
let db=null,AUTH=null;
const $app=document.getElementById('app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
function applyTheme(t){document.documentElement.setAttribute('data-theme',t);try{const m=document.querySelector('meta[name=theme-color]');if(m)m.content=t==='dark'?'#2c1b5a':'#432a7a'}catch(e){}}
const curTheme=()=>document.documentElement.getAttribute('data-theme')==='dark'?'dark':'light';
applyTheme(ls.get('tally.theme')||(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'));
/* sliding light/dark switch: click it or drag the knob. The moon morphs into the sun and the whole page fades between themes in step with the knob. */
const THI=`<svg class="thi" viewBox="0 0 24 24" aria-hidden="true"><defs><mask id="thmask" maskUnits="userSpaceOnUse" x="-10" y="-10" width="44" height="44"><rect x="-10" y="-10" width="44" height="44" fill="#fff"/><circle class="cut" cx="16.4" cy="8.2" r="6.2" fill="#000"/></mask></defs><g class="rays" stroke-width="2.1" stroke-linecap="round" fill="none"><path d="M12 2.2v2.3M12 19.5v2.3M2.2 12h2.3M19.5 12h2.3M5.1 5.1l1.6 1.6M17.3 17.3l1.6 1.6M5.1 18.9l1.6-1.6M17.3 6.7l1.6-1.6"/></g><circle class="disc" cx="12" cy="12" r="6.6" mask="url(#thmask)"/><path class="st" d="M19 2.6l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7z"/></svg>`;
const themeBtn=cls=>`<button class="thsw ${cls||''}" data-act="theme" role="switch" aria-checked="${curTheme()==='dark'}" aria-label="Dark mode" title="Click or drag to switch light / dark" style="--f:${curTheme()==='dark'?0:1}"><span class="thk">${THI}</span></button>`;
function setTheme(t){ls.set('tally.theme',t);applyTheme(t);document.querySelectorAll('.thsw').forEach(b=>{b.setAttribute('aria-checked',String(t==='dark'));b.style.setProperty('--f',t==='dark'?0:1)})}
const TH={busy:false,drag:null};
const thVT=()=>!!document.startViewTransition&&!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
function thBegin(){
  const s=curTheme(),target=s==='dark'?'light':'dark',st={s,target,vt:null,f0:s==='dark'?0:1};
  if(thVT()){
    st.p=0;st.anim=null;
    try{st.vt=document.startViewTransition(()=>{applyTheme(target)});st.vt.finished.catch(()=>{});
      /* the fade is a paused Web Animation on the new-theme layer that we scrub with the knob - runs on the GPU, no page-wide restyling */
      st.vt.ready.then(()=>{if(!st.vt)return;st.anim=document.documentElement.animate([{opacity:0},{opacity:1}],{duration:1000,fill:'both',easing:'linear',pseudoElement:'::view-transition-new(root)'});st.anim.pause();st.anim.currentTime=st.p*1000}).catch(()=>{})}catch(e){st.vt=null}
  }
  if(!st.vt)applyTheme(target);
  return st}
function thSet(st,f){
  const sw=document.querySelector('.thsw');if(sw)sw.style.setProperty('--f',f);
  st.p=st.s==='dark'?f:1-f;if(st.anim)st.anim.currentTime=Math.max(0,Math.min(1,st.p))*1000}
const thTween=(st,from,to,ms)=>new Promise(res=>{const t0=performance.now();const step=n=>{const k=Math.min(1,(n-t0)/ms),e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;thSet(st,from+(to-from)*e);k<1?requestAnimationFrame(step):res()};requestAnimationFrame(step)});
async function thFinish(st,commit){
  if(st.vt){
    try{await st.vt.updateCallbackDone}catch(e){}
    if(!commit)applyTheme(st.s);
    try{st.vt.skipTransition()}catch(e){}}
  else if(!commit)applyTheme(st.s);
  setTheme(commit?st.target:st.s);TH.busy=false}
async function thClick(){
  if(TH.busy)return;TH.busy=true;
  const st=thBegin();await thTween(st,st.f0,1-st.f0,360);await thFinish(st,true)}
{
 document.addEventListener('pointerdown',e=>{const sw=e.target.closest&&e.target.closest('.thsw');if(!sw||TH.busy)return;
  const k=sw.querySelector('.thk'),travel=sw.offsetWidth-k.offsetWidth-6,f0=curTheme()==='dark'?0:1;
  TH.drag={sw,travel,x0:e.clientX,f0,f:f0,moved:false,st:null};try{sw.setPointerCapture(e.pointerId)}catch(x){}});
 document.addEventListener('pointermove',e=>{const d=TH.drag;if(!d)return;const dx=e.clientX-d.x0;
  if(!d.moved&&Math.abs(dx)>4){d.moved=true;TH.busy=true;d.st=thBegin()}
  if(d.moved){d.f=Math.max(0,Math.min(1,d.f0+dx/d.travel));if(!d.raf)d.raf=requestAnimationFrame(()=>{d.raf=0;thSet(d.st,d.f)})}});
 const end=async()=>{const d=TH.drag;if(!d)return;TH.drag=null;
  if(!d.moved)return;if(d.raf){cancelAnimationFrame(d.raf);d.raf=0}
  window.__thSwallow=true;setTimeout(()=>{window.__thSwallow=false},150);
  const commit=Math.abs(d.f-d.f0)>.5,to=commit?1-d.f0:d.f0;
  await thTween(d.st,d.f,to,120+420*Math.abs(to-d.f));await thFinish(d.st,commit)};
 document.addEventListener('pointerup',end);document.addEventListener('pointercancel',end);}
let device=ls.get('tally.device');
if(!device){device='d'+Math.random().toString(36).slice(2,10)+Date.now().toString(36);ls.set('tally.device',device)}
const r2=n=>Math.round(n*100)/100;
const fmt=n=>(Math.round(n*100)/100).toFixed(2);
(function(){
  const bar=document.createElement('div');bar.id='netbar';bar.className='netbar';bar.hidden=true;bar.setAttribute('role','status');window.__placeNet=()=>{};document.body.appendChild(bar);if(!window.__net)window.__net={offline:typeof navigator!=='undefined'&&navigator.onLine===false,pending:0,had:false};
  const fit=()=>document.documentElement.style.setProperty('--nb','0px');
  window.addEventListener('resize',fit);
  function upd(){upd0();fit()}
  function upd0(){const n=window.__net;if(!n){bar.hidden=true;return}
    const p=n.pending|0;
    if(n.offline){bar.className='netbar off';bar.textContent='Offline mode. Will update the tally when online.';bar.hidden=false}
    else if(p){bar.className='netbar sync';bar.textContent='Back online. Updating the tally…';bar.hidden=false}
    else bar.hidden=true}
  window.addEventListener('writefail',e=>{const c=String((e.detail&&e.detail.code)||'');toast(c==='permission-denied'?'Not saved. Sign out, then sign in again with your current password.':'A change was not saved: '+explainErr(e.detail))});
  window.addEventListener('netchange',upd);
  window.__netUpd=upd;upd();
  window.addEventListener('synced',()=>{upd();toast('Back online. Tally updated.')});
})();
/* ---------- install app + update prompt ---------- */
const IS_WEB=/^https?:$/.test(location.protocol);
const isStandalone=()=>{try{return matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: window-controls-overlay)').matches||navigator.standalone===true}catch(e){return false}};
let installed=isStandalone();
/* Phones in portrait (browser or installed app) must always use the phone layout, never a zoomed-out desktop one */
const fixVP=()=>{try{const vm=document.querySelector('meta[name=viewport]');if(!vm)return;if(!(isStandalone()||/^android-app:/.test(document.referrer||'')))return;
  const sw=Math.min(screen.width,screen.height),portrait=(screen.orientation?screen.orientation.type.indexOf('portrait')===0:innerHeight>=innerWidth);
  const base='width=device-width,initial-scale=1,minimum-scale=1,viewport-fit=cover';
  const want=(sw<=700&&portrait)?('width='+sw+',initial-scale=1,minimum-scale=1,viewport-fit=cover'):base;
  if(vm.content!==want)vm.content=want}catch(e){}};
/* Fallback: if a phone still gets a wide (desktop-sized) layout, make that layout behave like the phone one */
const forcePhone=()=>{try{
  if(window.__fp)return;
  /* Only the installed app is protected: a browser tab keeps whatever the person chose (e.g. Desktop site) */
  const app=isStandalone()||/^android-app:/.test(document.referrer||'');
  const sw=screen.width,touch=(navigator.maxTouchPoints||0)>0;
  if(!(app&&touch&&sw<=900&&innerWidth>sw*1.4&&innerWidth>900))return;
  window.__fp=1;
  const sh=n=>String(n+2600)+'px';
  for(const sheet of document.styleSheets){let rules;try{rules=sheet.cssRules}catch(e){continue}
    for(const r of rules){if(r.type!==4||/print/.test(r.media.mediaText))continue;
      r.media.mediaText=r.media.mediaText.replace(/(max|min)-width:\s*(\d+(?:\.\d+)?)px/g,(m,k,n)=>k+'-width:'+sh(+n))}}
  document.documentElement.style.zoom=String(innerWidth/sw);document.documentElement.style.setProperty('--z',String(innerWidth/sw));
  document.documentElement.classList.add('fp')
}catch(e){}};
forcePhone();addEventListener('load',forcePhone);
fixVP();addEventListener('orientationchange',()=>setTimeout(fixVP,150));addEventListener('resize',()=>setTimeout(fixVP,150));
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();window.__ip=e;if(S.ready!==undefined)softRender()});
window.addEventListener('appinstalled',()=>{installed=true;window.__ip=null;toast('App installed.');softRender()});
const canInstall=()=>IS_WEB&&!installed&&S.mode!=='claude';
const instBtn=cls=>canInstall()?`<button class="btn ${cls||''}" data-act="install">${S.mode==='claude'?'':'Download App'}</button>`:'';
async function installApp(){
  if(window.__ip){const p=window.__ip;window.__ip=null;try{await p.prompt();const r=await p.userChoice;if(r&&r.outcome==='accepted')toast('Installing…')}catch(e){}softRender();return}
  const ua=navigator.userAgent||'';const ios=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
  const and=/Android/.test(ua);
  const steps=ios?['Open this page in <b>Safari</b>.','Tap the <b>Share</b> button.','Choose <b>Add to Home Screen</b>, then <b>Add</b>.']
   :and?['Tap the <b>⋮</b> menu in Chrome.','Choose <b>Install app</b> (or <b>Add to Home screen</b>).','Tap <b>Install</b>.']
   :['In Chrome or Edge, click the <b>install icon</b> at the right end of the address bar,','or open the browser menu and choose <b>Install Voyadores Festival Tabulation</b>.'];
  const m=document.createElement('div');m.className='modal';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');
  m.innerHTML=`<div class="panel"><h2 style="font-size:20px;color:#2b211c">Download App</h2><p class="hint">Install this tabulator on your device. It opens like a normal app, works offline, and updates itself.</p><ol>${steps.map(x=>`<li>${x}</li>`).join('')}</ol>${APK_URL?`<p><a class="btn pri" style="display:inline-block;text-decoration:none" href="${esc(APK_URL)}">Download Android APK</a></p>`:''}<div class="row" style="justify-content:flex-end"><button class="btn" data-close>Close</button></div></div>`;
  m.addEventListener('click',e=>{if(e.target===m||e.target.hasAttribute('data-close'))m.remove()});
  document.body.appendChild(m);m.querySelector('[data-close]').focus()}
let updShown=false;
function showUpdate(v){
  if(updShown||ls.get('tally.deferred')===v)return;updShown=true;
  const m=document.createElement('div');m.className='modal';m.id='updbar';m.setAttribute('role','alertdialog');m.setAttribute('aria-modal','true');
  m.innerHTML=`<div class="panel"><h2 style="font-size:20px;color:#2b211c">Update available</h2><p class="hint">A new version of the tabulator (${esc(v)}) is ready.</p><div style="display:grid;gap:8px"><button class="btn pri" data-upd="go">Install</button><button class="btn" data-upd="later">Download and install later</button></div></div>`;
  m.addEventListener('click',async e=>{const k=e.target.getAttribute&&e.target.getAttribute('data-upd');
    if(k==='go'){e.target.disabled=true;e.target.textContent='Installing…';await applyUpdate()}
    else if(k==='later'){e.target.disabled=true;e.target.textContent='Downloading…';
      try{await Promise.all(['./','app.js','style.css'].map(u=>fetch(u,{cache:'reload'})))}catch(x){}
      ls.set('tally.deferred',v);m.remove();toast('Update downloaded. It installs the next time you open the app.')}});
  document.body.appendChild(m)}
async function applyUpdate(){
  const wait=Object.keys(S.pending||{}).length;if(wait)await new Promise(r=>setTimeout(r,1200));
  try{await Promise.all(['./','index.html','style.css','app.js'].map(u=>fetch(u,{cache:'reload'})))}catch(e){}   // refresh the browser's own HTTP cache so the reload really gets the new files
  try{const rg=await navigator.serviceWorker.getRegistration();if(rg)await rg.update()}catch(e){}
  try{if(window.caches){const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)))}}catch(e){}
  location.reload()}
async function checkUpdate(){
  if(!IS_WEB||S.mode==='claude'||(window.__net&&window.__net.offline))return;
  try{const r=await fetch('app.js?vcheck='+Date.now(),{cache:'no-store'});if(!r.ok)return;
    const t=await r.text();const m=t.match(/const APP_VERSION='([^']+)'/);
    if(m&&m[1]!==APP_VERSION)showUpdate(m[1])}catch(e){}}
if(IS_WEB){setTimeout(checkUpdate,3000);setInterval(checkUpdate,20*60*1000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkUpdate()})}
function toast(t){const e=document.getElementById('toast');e.textContent=t;e.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>e.hidden=true,2200)}
const catName=c=>CATS.find(x=>x[0]===c)[1];
const nG=c=>Math.max(0,+(S.cfg&&S.cfg.contingents[c])||0);
const crit=d=>S.cfg.criteria[d]||[];
const maxTotal=d=>crit(d).reduce((a,c)=>a+(+c.max||0),0);
const pwOf=j=>{const s=S.secrets[j.id];return s&&s.pw!==undefined?s.pw:(j.password||'')};
const allJudges=()=>Object.values(S.judges).sort((a,b)=>a.n-b.n);
const judgeList=()=>allJudges().filter(j=>!j.ded);
const dedJudges=()=>Object.values(S.judges).filter(j=>j.ded).sort((x,y)=>String(x.id).localeCompare(String(y.id),undefined,{numeric:true}));
const dedJudge=()=>dedJudges()[0]||null;
const jcrit=d=>(S.cfg&&S.cfg.jcrit&&S.cfg.jcrit[d])||[];
const critOf=(j,d)=>j&&j.ded?jcrit(d):crit(d);
const does=(j,d)=>d==='street'?j.street!==false:d==='pilgrims'?j.pilgrims!==false:true;
function rankIn(vals,v){return 1+vals.filter(x=>r2(x)>r2(v)).length}

/* ---------- scoring ---------- */
const sid=(j,c,d)=>`${j}__${c}__${d}`;
function cell(j,c,d,g,ci){const doc=S.scores[sid(j,c,d)];const v=doc&&doc.v&&doc.v[g]&&doc.v[g][ci];return v===undefined||v===null||v===''?null:+v}
function judgeTotal(j,c,d,g){let t=0,any=false;critOf(S.judges[j],d).forEach((_,ci)=>{const v=cell(j,c,d,g,ci);if(v!==null){t+=v;any=true}});return any?t:null}
function avgCrit(c,d,g,ci){const vs=judgeList().filter(j=>does(j,d)).map(j=>cell(j.id,c,d,g,ci)).filter(v=>v);return vs.length?vs.reduce((a,b)=>a+b,0)/vs.length:0}
function dedPts(c,d,g){const m=(S.deds[`${c}__${d}`]||{}).d||{};const row=m[g]||{};return (S.cfg.deductions[d]||[]).reduce((a,it)=>a+(row[it.id]?(+it.pts||0):0),0)}
/* with several deduction judges the points taken off are their average (judges who entered nothing are left out) */
function jdedPts(c,d,g){const ts=dedJudges().filter(dj=>does(dj,d)).map(dj=>judgeTotal(dj.id,c,d,g)).filter(v=>v!==null);return ts.length?ts.reduce((x,y)=>x+y,0)/ts.length:0}
function danceFinal(c,d,g){const sub=crit(d).reduce((a,_,ci)=>a+avgCrit(c,d,g,ci),0);const ded=dedPts(c,d,g)+jdedPts(c,d,g);return{sub,ded,final:Math.max(0,sub-ded)}}
function table(c,d){const rows=[];for(let g=1;g<=nG(c);g++){const f=danceFinal(c,d,g);rows.push({g,avgs:crit(d).map((_,ci)=>avgCrit(c,d,g,ci)),...f})}const all=rows.map(r=>r.final);rows.forEach(r=>r.rank=rankIn(all,r.final));return rows}
function overall(c){const st=table(c,'street'),pl=table(c,'pilgrims');const rows=st.map((s,i)=>({g:s.g,street:s.final,pilgrims:pl[i].final,total:s.final+pl[i].final}));const all=rows.map(r=>r.total);rows.forEach(r=>r.rank=rankIn(all,r.total));return rows}
function awardRank(j,c,a,g){const d=S.awards[`${j}__${c}__${a}`];const v=d&&d.ranks&&d.ranks[g];return v?+v:null}
function awardTable(c,a){const js=judgeList();const rows=[];for(let g=1;g<=nG(c);g++){const rs=js.map(j=>awardRank(j.id,c,a,g)).filter(Boolean);rows.push({g,n:rs.length,sum:rs.reduce((x,y)=>x+y,0),avg:rs.length?rs.reduce((x,y)=>x+y,0)/rs.length:null})}
  const avgs=rows.filter(r=>r.avg!==null).map(r=>-r.avg);rows.forEach(r=>r.rank=r.avg===null?null:1+avgs.filter(x=>r2(x)>r2(-r.avg)).length);return rows}

/* ---------- data ---------- */
function unsubAll(){S.unsubs.forEach(f=>{try{f()}catch(e){}});S.unsubs=[]}
function watchColl(name,onDocs,q){
  const ref=q?q(db.collection(name)):db.collection(name);
  S.unsubs.push(ref.onSnapshot(snap=>{onDocs(snap.docs.map(d=>({id:d.id,data:d.data()})));softRender()},e=>{console.warn(name,e)}))}
function startCommon(){
  S.unsubs.push(db.doc('config/main').onSnapshot(s=>{if(window.__dbErr){window.__dbErr=null}S.cfg=s.exists?normCfg(s.data()):null;S.draft=null;softRender()},e=>{console.warn(e);window.__dbErr=explainErr(e);window.dispatchEvent(new Event('dberr'))}));
  [1,2,3,4].forEach(i=>S.unsubs.push(db.doc('config/hdr'+i).onSnapshot(s=>{const d=s.exists?s.data():null;S.hdr[i-1]=d&&d.d?d:null;softRender()},e=>console.warn(e))));
  S.unsubs.push(db.doc('config/paper').onSnapshot(s=>{const d=s.exists?s.data():null;S.paper=d&&d.size==='long'?'long':'a4';softRender()},e=>console.warn(e)));
  S.unsubs.push(db.doc('config/share').onSnapshot(s=>{S.share=s.exists?s.data():{on:false};if(!S.share)S.share={on:false};softRender()},e=>console.warn(e)));
  watchColl('judges',ds=>{S.judges={};ds.forEach(d=>S.judges[d.id]={...d.data,id:d.id});checkSession()});
  if(S.mode!=='firebase')watchColl('secrets',ds=>{S.secrets={};ds.forEach(d=>S.secrets[d.id]=d.data)});
}
function startRole(){
  const s=S.session;if(!s)return;
  if(s.role==='admin'){
    if(S.mode==='firebase')watchColl('secrets',ds=>{S.secrets={};ds.forEach(d=>S.secrets[d.id]=d.data)});
    watchColl('scores',ds=>{keepPending(ds)});
    watchColl('deductions',ds=>{S.deds={};ds.forEach(d=>S.deds[d.id]=d.data)});
    watchColl('awards',ds=>{keepAwards(ds)});
    watchColl('archive',ds=>{S.archive={};ds.forEach(d=>S.archive[d.id]=d.data)});
    shareLast='';{const tm=setInterval(syncShare,2500);S.unsubs.push(()=>clearInterval(tm))}
  }else{
    const id=s.id;
    watchColl('scores',ds=>{keepPending(ds)},c=>c.where('judge','==',id));
    watchColl('awards',ds=>{keepAwards(ds)},c=>c.where('judge','==',id));
  }
}
function keepPending(ds){const keep={};Object.keys(S.pending).forEach(k=>{if(S.scores[k])keep[k]=S.scores[k]});S.scores={};ds.forEach(d=>S.scores[d.id]=d.data);Object.assign(S.scores,keep)}
function keepAwards(ds){const keep={};Object.keys(S.pending).forEach(k=>{if(S.awards[k])keep[k]=S.awards[k]});S.awards={};ds.forEach(d=>S.awards[d.id]=d.data);Object.assign(S.awards,keep)}
function restart(){unsubAll();S.scores={};S.deds={};S.awards={};startCommon();startRole()}
function checkSession(){
  const s=S.session;
  if(s&&s.role==='judge'&&S.judges[s.id]){const me=S.judges[s.id];Object.keys(S.scores).forEach(k=>{const dd=S.scores[k]&&S.scores[k].dance;if(dd&&k.startsWith(s.id+'__')&&!does(me,dd)){delete S.scores[k];clearTimeout(timers[k]);delete S.pending[k]}})}
  if(s&&s.role==='judge'&&Object.keys(S.judges).length){
    const j=S.judges[s.id];
    if(!j||j.claimedBy!==device){S.session=null;ls.del('tally.session');S.msg=j?'Admin released this account. Sign in again.':'This judge account no longer exists.';unsubAll();startCommon();render()}
  }
}

/* ---------- debounced writes ---------- */
const timers={};
function queueSet(coll,id,docData,key){
  S.pending[key]=1;clearTimeout(timers[key]);
  timers[key]=setTimeout(async()=>{try{await db.collection(coll).doc(id).set(docData());delete S.pending[key];flash(window.__net&&window.__net.offline?'Saved on this device':'Saved')}catch(e){console.warn(e);toast('Could not save. Check your connection.')}},450);
}
function flash(t){const e=document.getElementById('savedAt');if(e)e.textContent=t+' · '+new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})}

/* ---------- render ---------- */
let busy=false;
function softRender(){
  const a=document.activeElement;
  if(a&&/^(INPUT|SELECT)$/.test(a.tagName)&&$app.contains(a)&&a.type!=='checkbox'&&a.type!=='button'){busy=true;return}
  busy=false;render()}
document.addEventListener('focusout',()=>{setTimeout(()=>{const a=document.activeElement;if(busy&&!(a&&/^(INPUT|SELECT)$/.test(a.tagName)&&$app.contains(a))){busy=false;render()}},60)});


/* liquid tab blob: the selected tab separates from the others; moving it stretches like water, then settles */
window.__liq=window.__liq||{};
/* curved navbar: one glass bar whose outline rises into a bump over the selected tab; the bump glides to the next tab */
function liqPath(W,H,cx,a){
  const yb=H-8,yt=8,s=26,xs=16,xe=W-16;
  const c=Math.max(xs+a+s,Math.min(xe-a-s,cx)),x0=c-a-s,x1=c-a+12,x2=c+a-12,x3=c+a+s;
  return `M${xs},${yb}H${x0}C${x0+s*.9},${yb} ${x1-s*.9},${yt} ${x1},${yt}H${x2}C${x2+s*.9},${yt} ${x3-s*.9},${yb} ${x3},${yb}H${xe}`;
}
function liqPlace(anim){
  document.querySelectorAll('#app .tabs').forEach((bar,i)=>{
    const sel=bar.querySelector('.tab[aria-selected="true"]');
    bar.classList.add('liq');
    bar.querySelectorAll('.liqblob,.liqsvg').forEach(e=>e.remove());
    let lp=bar.querySelector('.liqlamp');
    if(!sel){if(lp)lp.remove();return}
    if(!lp){lp=document.createElement('div');lp.className='liqlamp';lp.setAttribute('aria-hidden','true');bar.insertBefore(lp,bar.firstChild)}
    const key=i+'|'+(bar.querySelector('.tab')||{}).dataset.act;
    const g={l:sel.offsetLeft,w:sel.offsetWidth};
    const old=window.__liq[key];window.__liq[key]=g;
    lp.style.left=g.l+'px';lp.style.width=g.w+'px';
    if(anim&&old&&old.l!==g.l&&lp.animate){
      lp.animate([{left:old.l+'px',width:old.w+'px'},{left:g.l+'px',width:g.w+'px'}],{duration:620,easing:'cubic-bezier(.6,0,.2,1)'});
    }
  });
}
window.addEventListener('resize',()=>liqPlace(false));
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>liqPlace(false));

/* second sidebar: every sub-tab strip is moved into it as a group of side buttons */
function sideTabs(){
  const strips=[...document.querySelectorAll('#app .tabs')];
  if(!strips.length)return;
  let nav=document.querySelector('#app .side2');
  if(!nav){const sh=document.querySelector('#app .shell');const first=sh&&sh.querySelector('.side');if(!first)return;
    nav=document.createElement('nav');nav.className='side side2';nav.setAttribute('aria-label','Views');first.after(nav);sh.classList.add('has2')}
  strips.forEach(st=>{
    const act=(st.querySelector('.tab')||{}).dataset;const lab=document.createElement('div');lab.className='sl';
    lab.textContent=act&&/^(fcat|jsc)$/.test(act.act)?'Category':'View';nav.appendChild(lab);
    st.querySelectorAll('.tab').forEach(b=>{const on=b.getAttribute('aria-selected')==='true';b.className='vsub';b.removeAttribute('role');b.removeAttribute('aria-selected');if(on)b.setAttribute('aria-current','page');nav.appendChild(b)});
    const sh=st.querySelector('.shareopt');if(sh)nav.appendChild(sh);
    st.remove()});
}


/* nest: on wide screens the second sidebar is folded into the first one, expanding under the selected tab (phones keep the chip rows) */
function isPhone(){return window.matchMedia('(max-width:900px)').matches||document.documentElement.classList.contains('fp')}
window.__nk=window.__nk||{l1:'',l2:''};
/* a real mouse/pen moving over the page turns the hover effects on, whatever the device reports */
['pointermove','pointerover'].forEach(ev=>document.addEventListener(ev,e=>{if(e.pointerType==='mouse'||e.pointerType==='pen'){if(!document.documentElement.classList.contains('mouse'))document.documentElement.classList.add('mouse')}else if(e.pointerType==='touch'){document.documentElement.classList.remove('mouse')}},{passive:true}));
function nohl(){const sh=document.querySelector('#app .shell.nest');
  if(!sh){ /* phone: same rule - a newly picked main tab / page shows no highlighted sub-tab until one is tapped */
    const s2=document.querySelector('#app .shell>.side2');if(!s2)return;
    const clr=q=>s2.querySelectorAll(q).forEach(b=>{b.removeAttribute('aria-current');b.dataset.nohl='1'});
    if(window.__nohl)clr('button[aria-current="page"]');else if(window.__nohl2)clr('button.vsub[aria-current="page"]');return}
  if(window.__nohl&&sh.querySelector('.subtree')){
    window.__pend2=null;
    sh.querySelectorAll('.subtree.lvl2').forEach(x=>x.remove());sh.querySelectorAll('.subtree .dlicon').forEach(x=>x.remove());
    sh.querySelectorAll('.subtree button[aria-current="page"]').forEach(b=>{b.removeAttribute('aria-current');b.dataset.nohl='1'})}
  else if(window.__nohl2)sh.querySelectorAll('.subtree.lvl2 button[aria-current="page"]').forEach(b=>{b.removeAttribute('aria-current');b.dataset.nohl='1'})}
/* phone: the menu / category tabs become CONNECTED tabs - the selected one flows into the card below it */
function mobTabs(){
  const sh=document.querySelector('#app .shell');if(!sh||!isPhone())return;
  const first=sh.querySelector(':scope>.side:not(.side2)'),s2=sh.querySelector(':scope>.side2'),main=sh.querySelector(':scope>.main');
  if(first){first.classList.add('ctabs');(s2||main)&&(s2||main).classList.add('cjoin');return}
  if(!s2)return;
  const cats=[...s2.querySelectorAll('button[data-act="cat"]')];if(!cats.length)return;
  const strip=document.createElement('nav');strip.className='side ctabs';
  cats.forEach(b=>{const r=b.closest('.sidrow');strip.appendChild(b);if(r&&!r.querySelector('button:not(.dlicon)'))r.remove()});
  const l=s2.querySelector(':scope>.sl');if(l)l.remove();
  sh.insertBefore(strip,s2);
  if(!s2.children.length){s2.remove();main&&main.classList.add('cjoin')}else s2.classList.add('cjoin')}
/* wide tables: show a fade + swipe chevron on the edge that still has hidden columns */
function scrollHints(){
  document.querySelectorAll('#app .scroll').forEach(sc=>{
    if(sc.parentElement&&sc.parentElement.classList.contains('swrap'))return;
    const w=document.createElement('div');w.className='swrap';sc.parentNode.insertBefore(w,sc);w.appendChild(sc);
    w.insertAdjacentHTML('beforeend','<span class="swl" aria-hidden="true"><i>\u2039</i></span><span class="swr" aria-hidden="true"><b>Swipe</b><i>\u203a</i></span>');
    const upd=()=>{const m=sc.scrollWidth-sc.clientWidth;w.classList.toggle('more',m>4&&sc.scrollLeft<m-4);w.classList.toggle('less',sc.scrollLeft>4)};
    sc.addEventListener('scroll',upd,{passive:true});upd();setTimeout(upd,250);setTimeout(upd,1200);
    if(window.ResizeObserver){const ro=new ResizeObserver(upd);ro.observe(sc);if(sc.firstElementChild)ro.observe(sc.firstElementChild)}})}
function fitSide(){const sh=document.querySelector('#app .shell.nest');if(!sh)return;
  const f=document.querySelector('#app .appfoot'),fh=f?f.offsetHeight:0,top=sh.getBoundingClientRect().top+window.scrollY;
  const bar=document.querySelector('.bar');sh.style.setProperty('--stick',((bar?bar.offsetHeight:52)+12)+'px');
  sh.style.setProperty('--sideh',Math.max(240,Math.round(window.innerHeight-top-fh-12))+'px')}
window.addEventListener('resize',()=>fitSide());

const CHEV='<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
function nestSide(){
  if(isPhone())return;
  const sh=document.querySelector('#app .shell');if(!sh)return;
  const first=sh.querySelector(':scope>.side:not(.side2)'),s2=sh.querySelector(':scope>.side2');
  const mk=l=>{const d=document.createElement('div');d.className='side side2 subtree '+l;return d};
  const rowOf=b=>b.closest('.sidrow')||b;
  const isGrp=n=>n.classList&&(n.classList.contains('sl')||n.classList.contains('shareopt')||(n.matches&&(n.matches('button.vsub')||n.matches('.sidrow:has(button.vsub)'))));
  const anim=(el,key,slot)=>{if(window.__nk[slot]===key)return;window.__nk[slot]=key;if(!el.animate)return;const h=el.scrollHeight;el.style.overflow='hidden';
    const a=el.animate([{height:'0px',opacity:0,'--sp-t':'0px','--sp-b':'0px','--sm-t':'0px','--sm-b':'0px'},{height:h+'px',opacity:1}],{duration:520,easing:'cubic-bezier(.45,0,.35,1)'});a.onfinish=a.oncancel=()=>{el.style.overflow=''}};
  let top=first||s2,l2Host=null,l2Anchor=null,l2Key='';
  if(first&&!s2){sh.classList.add('nest');return}   /* Summary: same sidebar size as the other pages */
  if(first&&s2){
    const cur=first.querySelector('button[aria-current="page"]');if(!cur){return}
    window.__col=window.__col||{};const closed=!!window.__col[cur.dataset.v];
    const s=mk('lvl1');[...s2.children].forEach(n=>s.appendChild(n));s2.remove();
    const lab=s.querySelector(':scope>.sl');if(lab)lab.remove();
    if(closed)cur.classList.add('collapsed');
    rowOf(cur).after(s);
    first.querySelectorAll('button[data-act="sect"]').forEach(b=>{if(b.dataset.v!=='summary')b.insertAdjacentHTML('beforeend',CHEV)});
    sh.classList.remove('has2');sh.classList.add('nest');
    if(closed){s.remove();window.__nk.l1='m|'+cur.dataset.v+'|c';window.__nk.l2='';sh.classList.add('nest');return}
    window.__pend=()=>anim(s,'m|'+cur.dataset.v,'l1');   /* measured after the page groups are built/removed */
    l2Host=s;l2Anchor=s.querySelector('button[aria-current="page"]:not(.vsub):not(.dlicon)');
    l2Key='p|'+(S.atab||'');
  }else if(s2){   /* judge: one sidebar - its views fold under the selected category */
    l2Host=s2;l2Anchor=s2.querySelector('button[data-act="cat"][aria-current="page"]');l2Key='c|'+(S.cat||'');
    sh.classList.add('nest');
  }
  if(l2Host&&l2Anchor){
    const grp=[...l2Host.children].filter(isGrp);
    if(grp.length&&window.__col2&&window.__col2[l2Key]){grp.forEach(n=>n.remove());l2Anchor.classList.add('collapsed');l2Anchor.insertAdjacentHTML('beforeend',CHEV);window.__nk.l2=''}
    else if(grp.length){const s=mk('lvl2');grp.forEach(n=>s.appendChild(n));rowOf(l2Anchor).after(s);l2Anchor.insertAdjacentHTML('beforeend',CHEV);window.__pend2=()=>anim(s,l2Key,'l2')}
    else window.__nk.l2=l2Key;
  }
}
let __wide=!isPhone();
window.addEventListener('resize',()=>{const w=!isPhone();if(w!==__wide){__wide=w;if(S.session)render()}});

/* download icon: lives in the sidebar beside the selected title (left side), only for the selected one */
function placeDl(){
  let h=window.__dl;if(!h)return;
  if(h.cat&&((S.session&&S.session.role==='admin'&&S.atab==='jsheet')||dlChoices()))h={cat:h.cat};   /* one download button; the pop-up offers the rest */
  const h2=document.querySelector('#app .main .panel h2');
  if(h2){   /* the download icon(s) sit right after the page title */
    const sub=h.sub&&S.atab==='jsheet'?h.sub.replace('class="dlicon ','class="dlicon red '):h.sub;
    const one=(S.session&&S.session.role==='admin'&&S.atab==='jsheet')||dlChoices();
    const html=(one&&h.cat?[h.cat]:[h.cat,h.jsc,sub,h.fin]).filter(Boolean).join('');
    if(html){const sp=document.createElement('span');sp.className='titledl';sp.innerHTML=html;h2.appendChild(sp)}
    return}
  const wrap=(tg,html)=>{if(!tg||!html)return;const row=document.createElement('div');row.className='sidrow';tg.before(row);row.insertAdjacentHTML('beforeend',html);row.appendChild(tg)};
  const q=s=>document.querySelector('#app '+s);
  if(h.cat)wrap(q('.side2>button[aria-current="page"]:not(.vsub)')||q('.side:not(.side2) button[data-v="summary"][aria-current="page"]'),h.cat);
  if(h.jsc)wrap(q('.side2 button.vsub[aria-current="page"][data-act="jsc"]'),h.jsc);
  if(h.sub)wrap(q('.side2 button.vsub[aria-current="page"][data-act="sub"],.side2 button.vsub[aria-current="page"][data-act="asub"],.side2 button.vsub[aria-current="page"][data-act="jsd"]'),h.sub);
  if(h.fin)wrap(q('.side2 button.vsub[aria-current="page"][data-act="fsub"]')||q('.side2 button.vsub[aria-current="page"][data-act="fcat"]'),h.fin);
}

/* glide: when another sidebar tab is picked, its highlight slides and stretches over from the previous tab instead of jumping */
window.__sg=window.__sg||{};
/* glide bookkeeping: a sub-tab group inside the nested sidebar is keyed by its act (only one is open at a time) and must be the same list of tabs to glide */
function sgKey(nav,i,b){return(nav.classList.contains('subtree')?'S':i)+'|'+b.dataset.act}
function sgSig(nav){return[...nav.querySelectorAll('button')].filter(x=>!x.classList.contains('glide')).map(x=>x.dataset.act+':'+(x.dataset.v||'')+':'+x.textContent.trim()).join('~')}
function sideGlide(){
  const reduce=false; /* the tab glide always plays, even if the device asks for reduced motion */
  const first=!window.__rendered;window.__rendered=true;
  document.querySelectorAll('#app .side').forEach((nav,i)=>{
    const nr=nav.getBoundingClientRect(),sig=sgSig(nav),sub=nav.classList.contains('subtree');
    nav.querySelectorAll('button[aria-current="page"]:not(.glide)').forEach(b=>{
      const br=b.getBoundingClientRect(),key=sgKey(nav,i,b);
      const g={t:br.top-nr.top+nav.scrollTop,l:br.left-nr.left+nav.scrollLeft,w:br.width,h:br.height};
      let old=window.__sg[key];
      if(old&&sub&&old.sig!==sig)old=null;
      if(!old&&!first&&(sub||b.classList.contains('vsub'))&&b.animate&&!b.classList.contains('glide')){
        /* nothing was highlighted here before: the pill grows in softly instead of snapping on */
        b.animate([{opacity:0,transform:'scale(.72)'},{opacity:1,transform:'scale(1.06)',offset:.6},{opacity:1,transform:'scale(1)'}],{duration:420,easing:'cubic-bezier(.34,1.3,.5,1)'});return}
      if(reduce||!old||!b.animate||(Math.abs(old.t-g.t)<2&&Math.abs(old.l-g.l)<2)||Math.abs(old.t-g.t)>900||Math.abs(old.l-g.l)>1400)return;
      const gh=document.createElement('button');
      gh.className=b.className+' glide';gh.dataset.act=b.dataset.act;gh.setAttribute('aria-current','page');gh.setAttribute('aria-hidden','true');gh.tabIndex=-1;
      gh.style.cssText=`position:absolute;left:${g.l}px;top:${g.t}px;width:${g.w}px!important;min-width:${g.w}px!important;height:${g.h}px!important;margin:0;pointer-events:none;z-index:${nav.classList.contains('ctabs')?-1:0}`;
      const op=nav.style.position;if(getComputedStyle(nav).position==='static'){nav.style.setProperty('position','relative','important');nav.style.setProperty('top','auto','important');nav.style.setProperty('bottom','auto','important')}nav.appendChild(gh);
      {const cs=getComputedStyle(b);['backgroundImage','backgroundColor','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','borderTopStyle','borderRightStyle','borderBottomStyle','borderLeftStyle','borderTopColor','borderRightColor','borderBottomColor','borderLeftColor','borderRadius','boxShadow','backdropFilter','webkitBackdropFilter'].forEach(p=>{const v=cs[p];if(v)gh.style.setProperty(p.replace(/[A-Z]/g,m=>'-'+m.toLowerCase()),v,'important')})}
      b.classList.add('glidehold');
      /* the highlight follows the REAL tab every frame, so it never lags while the list is still sliding */
      gh.style.left='0px';gh.style.top='0px';gh.style.transformOrigin='0 0';gh.style.setProperty('transition','none','important');gh.style.setProperty('animation','none','important');
      const live=()=>{const r=b.getBoundingClientRect(),n2=nav.getBoundingClientRect();return{t:r.top-n2.top+nav.scrollTop,l:r.left-n2.left+nav.scrollLeft,w:r.width,h:r.height}};
      const T0=performance.now(),D=520;let stopped=false;
      const done=()=>{if(stopped)return;stopped=true;gh.remove();b.classList.remove('glidehold');nav.style.removeProperty('position');nav.style.removeProperty('top');nav.style.removeProperty('bottom');if(op)nav.style.position=op;};
      const ease=p=>p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2;
      const tick=now=>{
        if(stopped)return;
        if(!b.isConnected||!gh.isConnected){done();return}
        const p=Math.min(1,(now-T0)/D),e=ease(p),L=live();
        const x=old.l+(L.l-old.l)*e,y=old.t+(L.t-old.t)*e,bump=1+.1*Math.sin(Math.PI*p);
        gh.style.transform=`translate(${x}px,${y}px) scale(${Math.abs(L.l-old.l)>2?bump:1},${Math.abs(L.t-old.t)>2?bump:1})`;
        if(p<1)requestAnimationFrame(tick);else done()};
      gh.style.transform=`translate(${old.l}px,${old.t}px)`;requestAnimationFrame(tick);
    })})}

function render(){
  if(!db){$app.innerHTML='';return}
  /* admin: after a refresh, come back to the section and page that was open (nothing highlighted until a sub-tab is picked) */
  if(S.session&&S.session.role==='admin'){
    if(!window.__navRestored){window.__navRestored=true;
      try{const n=JSON.parse(localStorage.getItem('vy_nav')||'null');
        if(n&&n.atab&&['setup','tabulation','judges','printing','elem','hs','jsheet','summary'].includes(n.atab)){
          Object.assign(S,{atab:n.atab,last:n.last||{},asub:n.asub||S.asub,aall:n.aall!==false,jsc:n.jsc||S.jsc,jsd:n.jsd||S.jsd,jall:n.jall!==false});
          window.__nohl=n.atab!=='summary'}}catch(e){}}
    else{try{localStorage.setItem('vy_nav',JSON.stringify({atab:S.atab,last:S.last,asub:S.asub,aall:S.aall,jsc:S.jsc,jsd:S.jsd,jall:S.jall}))}catch(e){}}}
  /* remember where each selected tab is shown RIGHT NOW (before the page is rebuilt) - the glide starts from there */
  {const sg={};document.querySelectorAll('#app .side').forEach((nav,i)=>{const nr=nav.getBoundingClientRect(),sig=sgSig(nav);
    nav.querySelectorAll('button[aria-current="page"]:not(.glide)').forEach(b=>{const br=b.getBoundingClientRect();sg[sgKey(nav,i,b)]={t:br.top-nr.top+nav.scrollTop,l:br.left-nr.left+nav.scrollLeft,w:br.width,h:br.height,sig}});
    nav.querySelectorAll('button.glide').forEach(b=>{const br=b.getBoundingClientRect();sg[sgKey(nav,i,b)]={t:br.top-nr.top+nav.scrollTop,l:br.left-nr.left+nav.scrollLeft,w:br.width,h:br.height,sig}})});window.__sg=sg}
  document.body.classList.toggle('in',!!S.session);document.documentElement.classList.toggle('hs',!!S.session);
  if(!S.session){$app.innerHTML=loginView();if(window.__placeNet)window.__placeNet();return}
  const s=S.session;
  const who=s.role==='admin'?'Admin · Tabulator':(S.judges[s.id]?S.judges[s.id].username:'Judge');
  const me=s.role==='judge'?(S.judges[s.id]||{}):null;
  const ev=S.cfg?S.cfg.event:'Street and Pilgrims Dance Competition';
  $app.innerHTML=`<div class="loginbg appbg" aria-hidden="true"><i class="s7"></i><i class="s1"></i><i class="s2"></i><i class="s3"></i><i class="s4"></i><i class="s5"></i><i class="s6"></i><i class="s8"></i><i class="s9"></i><i class="s10"></i><i class="s11"></i><i class="s12"></i><i class="s13"></i><i class="s14"></i><i class="s15"></i></div><div class="bar"><div class="brand"><b>${esc(ev)}</b></div>
    <span class="chip"><i></i>${esc(who)}</span><span class="hint" id="savedAt"></span>
    ${(window.__dl=dlInfo(s),'')}${themeBtn()}
    <button class="btn" data-act="logout">Sign out</button></div>
    ${hdrHtml('print-only hdrimgs')}
    <div class="print-only print-head"><b>${esc(ev)}</b><div>${esc(viewTitle())}</div>${me&&me.fullName?`<div>Judge: ${esc(me.fullName)}</div>`:''}<div>Printed ${esc(new Date().toLocaleString())}</div></div>
    ${S.mode==='local'?'<div class="msg warn" style="margin:0 0 14px">Demo mode: scores stay in this browser only. Connect Firebase to share scores between judges.</div>':''}
    ${s.role==='admin'?adminView():judgeView()}
    ${s.role==='admin'&&(S.atab==='elem'||S.atab==='hs')?`<div class="print-only sig">${judgeList().map(j=>`<div><b>${esc(j.fullName||j.username)}</b><br><i>Judge ${j.n}</i></div>`).join('')}<div><i>Tabulator</i></div></div>`:''}
    ${s.role==='judge'?`<div class="print-only sig"><div><b>${esc(me.fullName||me.username||'')}</b><br><i>Judge signature</i></div></div>`:''}
    <footer class="appfoot">${COPY}</footer>`;
  sideTabs();placeDl();dlPaint();nestSide();mobTabs();nohl();if(window.__pend){const f=window.__pend;window.__pend=null;f()}if(window.__pend2){const f=window.__pend2;window.__pend2=null;f()}placeGhost();fitSide();scrollHints();sideGlide();fitPins();if(window.__placeNet)window.__placeNet();
}
function fitPins(){const r=document.documentElement.style;const go=()=>{const b=$app.querySelector('.bar'),t=$app.querySelector('.tabs:not(.sub)');r.setProperty('--barh',b?b.offsetHeight+'px':'0px');r.setProperty('--tabh',t?t.offsetHeight+'px':'0px')};go();setTimeout(go,60)}
window.addEventListener('resize',()=>{if(S.session)fitPins()});
function dlLabel(s){
  if(s.role==='judge'){if(S.cat==='final'){const fc=S.fcat||'elem',fs=S.fsub||'street';return S.fall?'Download all Overall Final Scoresheets':S.fcall?`Download ${catName(fc)} Category Scoresheets`:`Download ${catName(fc)} ${SUBN[fs]} (Final)`}return S.call?`Download ${catName(S.cat)} Category Scoresheets`:`Download ${catName(S.cat)} ${SUBN[S.sub]}`}
  if(S.atab==='elem'||S.atab==='hs')return S.aall?`Download ${catName(S.atab)} Category Scoresheets`:`Download ${catName(S.atab)} ${SUBN[S.asub]}`;
  if(S.atab==='jsheet')return S.jall?`Download ${catName(S.jsc)} Category Judges Score Sheets`:`Download ${catName(S.jsc)} ${SUBN[S.jsd]} Judges Score Sheets`;
  if(S.atab==='summary')return'Download Summary';
  return'Download'}
const DLSVG='<svg viewBox="0 0 24 24" aria-hidden="true"><path class="dla" d="M12 4v10M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19h14"/></svg>';
/* download progress: wave-filled circle 0-100%, then a check, then back to the arrow */
let DLP=null;
const dlKey=b=>b.dataset.v+'|'+(b.classList.contains('sub')?'s':'c');
const DLBUSY='<span class="dlw"><i></i><i></i></span><svg class="dlr" viewBox="0 0 36 36" aria-hidden="true"><circle class="dlr-bg" cx="18" cy="18" r="16.5"/><circle class="dlr-fg" cx="18" cy="18" r="16.5" pathLength="100"/></svg><b class="dlpct">0</b><svg class="dlck" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2L18.5 7.8"/></svg>';
function dlPaint(){
  document.querySelectorAll('.dlicon').forEach(b=>{
    const on=DLP&&dlKey(b)===DLP.k;
    if(!on){if(b.classList.contains('dlbusy')||b.classList.contains('dldone')){b.classList.remove('dlbusy','dldone');b.innerHTML=DLSVG;b.style.removeProperty('--p')}return}
    if(!b.classList.contains('dlbusy')){b.classList.add('dlbusy');b.innerHTML=DLBUSY}
    b.style.setProperty('--p',DLP.p);const n=b.querySelector('.dlpct');if(n)n.textContent=Math.round(DLP.p);
    b.classList.toggle('dldone',DLP.st==='done')})}
const dlWait=ms=>new Promise(r=>setTimeout(r,ms));
let DLSEG=null;
async function dlStep(p){if(!DLP)return;if(DLSEG)p=(DLSEG.i*100+p)/DLSEG.n;DLP.p=Math.max(DLP.p,Math.min(99,p));dlPaint();await dlWait(70)}
function dlDone(){if(!DLP)return;DLP.p=100;DLP.st='done';dlPaint();const me=DLP;setTimeout(()=>{if(DLP===me){DLP=null;dlPaint()}},1600)}
function dlReset(){DLP=null;dlPaint()}
const mkDl=(v,label,cls)=>`<button class="dlicon ${cls||''}" data-act="download" data-v="${v}" title="${esc(label)}" aria-label="${esc(label)}">${DLSVG}</button>`;
/* which download icons to show: cat = beside the selected title, sub = beside the selected sub-tab */
function dlInfo(s){
  if(S.mode==='claude')return null;
  const L=dlLabel(s);
  if(s.role==='judge'){
    if(S.cat==='final'){
      if(S.fall)return{cat:mkDl('all',L)};
      return{fin:mkDl(S.fcall?'all':'one',L)}}
    return{cat:mkDl('all',`Download ${catName(S.cat)} Category Scoresheets`),sub:mkDl('one',`Download ${catName(S.cat)} ${SUBN[S.sub]}`,'sub')}}
  if(['elem','hs'].includes(S.atab)&&S.cfg)return{cat:mkDl('all',`Download ${catName(S.atab)} Category Scoresheets`),sub:mkDl('one',`Download ${catName(S.atab)} ${SUBN[S.asub]}`,'sub')};
  if(S.atab==='jsheet'&&S.cfg)return{cat:mkDl('jall','Download all Judges Score Sheets (Elementary and Highschool)'),jsc:mkDl('all',`Download ${catName(S.jsc)} Category Judges Score Sheets (all)`,'y'),sub:mkDl('one',`Download ${catName(S.jsc)} ${SUBN[S.jsd]} Judges Score Sheets`,'sub')};
  if(S.atab==='summary'&&S.sumYear&&S.archive[S.sumYear])return{cat:mkDl('one',L)};
  return null}
const CATIC={elem:'<svg class="mini" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 5.5C4.5 4 8 4 12 6c4-2 7.500-2 10-.5V19c-2.500-1.500-6-1.500-10 .5-4-2-7.500-2-10-.5zM12 6v13.500"/></svg>',
 hs:'<svg class="mini" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 9l10-5 10 5-10 5zM6 11.500V16c0 1.500 2.700 3 6 3s6-1.500 6-3v-4.500M22 9v6"/></svg>',
 jsheet:'<svg class="mini" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1zM8 6H6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-2M9 12h6M9 16h4"/></svg>',
 final:'<svg class="mini" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM8.500 13.500L7 21l5-3 5 3-1.500-7.500"/></svg>',
 setup:'<svg class="mini" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4"/></svg>',
 judges:'<svg class="mini" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 20v-1.500a3.500 3.500 0 0 0-3.500-3.500h-5A3.500 3.500 0 0 0 4 18.500V20M10 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM20 20v-1.500a3.500 3.500 0 0 0-2.500-3.300M15.500 4.200a3.500 3.500 0 0 1 0 6.600"/></svg>',
 printing:'<svg class="mini" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2M7 14h10v6H7z"/></svg>'};
const TABN={summary:'Summary',setup:'Tabulation Setup',judges:'Judges Setup',printing:'Printing Setup',elem:'Elementary Category',hs:'Highschool Category',jsheet:'Judges Score Sheet'};
const SUBN={street:'Street Dance',pilgrims:'Pilgrims Dance',overall:'Overall Scores',awards:'Special Awards',deds:'Deductions',jded:'Performance Deduction'};
function viewTitle(){
  const s=S.session;if(!s)return'';
  if(s.role==='judge'&&S.cat==='final')return'Overall Final Score';
  if(s.role==='judge')return`${catName(S.cat)} Category · ${SUBN[S.sub]}`;
  if(S.atab==='elem'||S.atab==='hs')return`${TABN[S.atab]} · ${SUBN[S.asub]}`;
  if(S.atab==='summary')return`Summary · ${S.sumYear||''}`;
  if(S.atab==='jsheet')return`Judges Score Sheet · ${catName(S.jsc)} Category · ${SUBN[S.jsd]}`;
  return TABN[S.atab]||''}

function loginView(){return`<div class="loginbg" aria-hidden="true"><i class="s7"></i><i class="s1"></i><i class="s2"></i><i class="s3"></i><i class="s4"></i><i class="s5"></i><i class="s6"></i><i class="s8"></i><i class="s9"></i></div><div class="logintools">${themeBtn()}${instBtn()}</div>${S.intro!=='off'?`<button type="button" class="introov${S.intro==='go'?' go':''}" data-act="enter" aria-label="Tap the logo to sign in"><div class="lg"><svg viewBox="0 0 200 262" role="img" aria-label="Cartoon of Nuestra Señora de Peñafrancia"><g><circle cx="100" cy="64" r="50" fill="#ffc90e" opacity=".3"/><g stroke="#ffc90e" stroke-width="4" stroke-linecap="round"><path d="M100 4v10M100 114v6M40 64h10M150 64h10M57 21l7 7M143 21l-7 7M57 107l7-7M143 107l-7-7"/></g><circle cx="100" cy="64" r="42" fill="none" stroke="#ffc90e" stroke-width="3"/><path d="M100 98C66 108 44 176 34 234H166C156 176 134 108 100 98Z" fill="#f04125"/><path d="M100 98C62 108 38 182 30 234H64C70 178 84 132 100 120C116 132 130 178 136 234H170C162 182 138 108 100 98Z" fill="#432a7a"/><path d="M100 98C62 108 38 182 30 234M100 98C138 108 162 182 170 234M100 120C84 132 70 178 64 234M100 120C116 132 130 178 136 234" fill="none" stroke="#ffc90e" stroke-width="3.5" stroke-linecap="round"/><g fill="#ffc90e"><path d="M100 142l8 10-8 10-8-10z"/><path d="M100 176l9 11-9 11-9-11z"/><path d="M100 208l10 12-10 12-10-12z"/></g><path d="M100 40C80 40 72 58 74 82C76 98 88 104 100 104C112 104 124 98 126 82C128 58 120 40 100 40Z" fill="#4a2c17"/><ellipse cx="100" cy="69" rx="17" ry="21" fill="#f4cfa6"/><circle cx="92.5" cy="67" r="2.3" fill="#2a1b12"/><circle cx="107.5" cy="67" r="2.3" fill="#2a1b12"/><circle cx="88" cy="75" r="4" fill="#f27a6b" opacity=".55"/><circle cx="112" cy="75" r="4" fill="#f27a6b" opacity=".55"/><path d="M93 78Q100 84 107 78" fill="none" stroke="#a5412a" stroke-width="2" stroke-linecap="round"/><path d="M79 46L83 26L92 39L100 19L108 39L117 26L121 46Z" fill="#ffc90e" stroke="#d99a00" stroke-width="2" stroke-linejoin="round"/><g fill="#f04125"><circle cx="83" cy="26" r="3"/><circle cx="100" cy="19" r="3.4"/><circle cx="117" cy="26" r="3"/></g><rect x="79" y="43" width="42" height="6" rx="3" fill="#ffc90e" stroke="#d99a00" stroke-width="1.5"/><path d="M44 150Q58 142 72 150L77 186H40Z" fill="#fecd05" stroke="#d99a00" stroke-width="2" stroke-linejoin="round"/><circle cx="58" cy="136" r="11" fill="#f4cfa6"/><path d="M48 134Q58 122 68 134Q58 128 48 134Z" fill="#4a2c17"/><circle cx="58" cy="136" r="15" fill="none" stroke="#ffc90e" stroke-width="2.5"/><circle cx="54.5" cy="137" r="1.5" fill="#2a1b12"/><circle cx="61.5" cy="137" r="1.5" fill="#2a1b12"/><path d="M55 142Q58 145 61 142" fill="none" stroke="#a5412a" stroke-width="1.5" stroke-linecap="round"/><ellipse cx="82" cy="170" rx="7" ry="5.5" fill="#f4cfa6"/><ellipse cx="118" cy="170" rx="7" ry="5.5" fill="#f4cfa6"/><rect x="18" y="232" width="164" height="20" rx="10" fill="#5ac8c8"/><path d="M30 242q8-6 16 0t16 0 16 0 16 0 16 0 16 0 16 0 16 0" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".8"/></g></svg><div class="inacap">Viva la Virgen!</div></div><div class="taphint">Tap the logo to sign in</div></button>`:''}<div class="login${S.intro==='on'||S.intro==='back'?' hid':''}"><div class="ina${S.intro==='off'?'':' ph'}"><div class="lg"${S.intro==='off'?' data-act="logo" role="button" tabindex="0" aria-label="Show the big logo"':''}><svg viewBox="0 0 200 262" role="img" aria-label="Cartoon of Nuestra Señora de Peñafrancia"><g><circle cx="100" cy="64" r="50" fill="#ffc90e" opacity=".3"/><g stroke="#ffc90e" stroke-width="4" stroke-linecap="round"><path d="M100 4v10M100 114v6M40 64h10M150 64h10M57 21l7 7M143 21l-7 7M57 107l7-7M143 107l-7-7"/></g><circle cx="100" cy="64" r="42" fill="none" stroke="#ffc90e" stroke-width="3"/><path d="M100 98C66 108 44 176 34 234H166C156 176 134 108 100 98Z" fill="#f04125"/><path d="M100 98C62 108 38 182 30 234H64C70 178 84 132 100 120C116 132 130 178 136 234H170C162 182 138 108 100 98Z" fill="#432a7a"/><path d="M100 98C62 108 38 182 30 234M100 98C138 108 162 182 170 234M100 120C84 132 70 178 64 234M100 120C116 132 130 178 136 234" fill="none" stroke="#ffc90e" stroke-width="3.5" stroke-linecap="round"/><g fill="#ffc90e"><path d="M100 142l8 10-8 10-8-10z"/><path d="M100 176l9 11-9 11-9-11z"/><path d="M100 208l10 12-10 12-10-12z"/></g><path d="M100 40C80 40 72 58 74 82C76 98 88 104 100 104C112 104 124 98 126 82C128 58 120 40 100 40Z" fill="#4a2c17"/><ellipse cx="100" cy="69" rx="17" ry="21" fill="#f4cfa6"/><circle cx="92.5" cy="67" r="2.3" fill="#2a1b12"/><circle cx="107.5" cy="67" r="2.3" fill="#2a1b12"/><circle cx="88" cy="75" r="4" fill="#f27a6b" opacity=".55"/><circle cx="112" cy="75" r="4" fill="#f27a6b" opacity=".55"/><path d="M93 78Q100 84 107 78" fill="none" stroke="#a5412a" stroke-width="2" stroke-linecap="round"/><path d="M79 46L83 26L92 39L100 19L108 39L117 26L121 46Z" fill="#ffc90e" stroke="#d99a00" stroke-width="2" stroke-linejoin="round"/><g fill="#f04125"><circle cx="83" cy="26" r="3"/><circle cx="100" cy="19" r="3.4"/><circle cx="117" cy="26" r="3"/></g><rect x="79" y="43" width="42" height="6" rx="3" fill="#ffc90e" stroke="#d99a00" stroke-width="1.5"/><path d="M44 150Q58 142 72 150L77 186H40Z" fill="#fecd05" stroke="#d99a00" stroke-width="2" stroke-linejoin="round"/><circle cx="58" cy="136" r="11" fill="#f4cfa6"/><path d="M48 134Q58 122 68 134Q58 128 48 134Z" fill="#4a2c17"/><circle cx="58" cy="136" r="15" fill="none" stroke="#ffc90e" stroke-width="2.5"/><circle cx="54.5" cy="137" r="1.5" fill="#2a1b12"/><circle cx="61.5" cy="137" r="1.5" fill="#2a1b12"/><path d="M55 142Q58 145 61 142" fill="none" stroke="#a5412a" stroke-width="1.5" stroke-linecap="round"/><ellipse cx="82" cy="170" rx="7" ry="5.5" fill="#f4cfa6"/><ellipse cx="118" cy="170" rx="7" ry="5.5" fill="#f4cfa6"/><rect x="18" y="232" width="164" height="20" rx="10" fill="#5ac8c8"/><path d="M30 242q8-6 16 0t16 0 16 0 16 0 16 0 16 0 16 0 16 0" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".8"/></g></svg><div class="inacap">Viva la Virgen!</div></div></div><div class="panel">
  <h1><span class="w1">Voyadores</span><span class="w2">Festival</span><span class="w3">Tabulation</span></h1>
  <form id="loginForm" class="grid" style="grid-template-columns:1fr">
   <div class="field"><label for="lu">Username</label><input id="lu" autocomplete="username" autocapitalize="off" required></div>
   <div class="field"><label for="lp">Password</label><input id="lp" type="password" autocomplete="current-password" required></div>
   <button class="btn pri" type="submit" id="lbtn">Sign in</button></form>
  ${S.msg?`<div class="msg bad">${esc(S.msg)}</div>`:window.__net&&window.__net.offline?`<div class="msg warn">You are offline. Judges already signed in on this device can continue, and scores update the tally when you are back online.</div>`:window.__dbErr?`<div class="msg bad">Database problem: ${esc(window.__dbErr)}</div>`:''}
  ${S.mode==='local'?'<div class="msg warn">Demo mode: data stays in this browser only.</div>':''}
  <p class="hint" style="margin-bottom:0">A judge account works on one device only. If you are locked out, ask the tabulator to release it.</p></div></div><footer class="appfoot loginfoot">${COPY}</footer>`}

/* ---- judge ---- */
function judgeView(){
  if(!S.cfg)return`<div class="panel empty">The tabulator has not published a score sheet yet.</div>`;
  const j=S.session.id;
  const me0=S.judges[j]||{};
  const subs=[['street','Street Dance'],['pilgrims','Pilgrims Dance'],['overall','Overall Scores'],['awards','Special Awards']].filter(x=>!me0.ded||x[0]==='street'||x[0]==='pilgrims').filter(x=>!['street','pilgrims'].includes(x[0])||does(me0,x[0]));
  if(!subs.some(x=>x[0]===S.sub))S.sub=subs[0][0];
  const sub=S.sub;
  const shareOn=sharedOn();if(S.cat==='final'&&!shareOn)S.cat='elem';
  const me=S.judges[j]||{};
  return`<div class="panel no-print jnamebar" style="margin-bottom:16px"><div class="row"><div class="field" style="flex:1;min-width:230px"><input id="jname" data-jname aria-label="Your name" value="${esc(me.fullName||'')}" placeholder="Type your full name" autocomplete="name"></div></div></div>
<div class="shell has2 jshell"><nav class="side side2" aria-label="Categories"><div class="sl">Category</div>${CATS.map(([k,n])=>`<button data-act="cat" data-v="${k}" ${S.cat===k?'aria-current="page"':''}>${CATIC[k]||''}${n} Category</button>`).join('')}${shareOn?`<button data-act="cat" data-v="final" ${S.cat==='final'?'aria-current="page"':''}>${CATIC.final}Overall Final Score</button>`:''}</nav><div class="main">
  ${S.cat==='final'?finalView():`<div class="tabs sub" role="tablist">${subs.map(([k,n])=>`<button class="tab" role="tab" aria-selected="${sub===k}" data-act="sub" data-v="${k}">${n}</button>`).join('')}</div>
  ${sub==='street'||sub==='pilgrims'?judgeSheet(j,S.cat,sub):sub==='overall'?judgeOverall(j,S.cat):judgeAwards(j,S.cat)}`}</div></div>`}

function judgeSheet(j,c,d){
  const jd=!!(S.judges[j]||{}).ded,cr=critOf(S.judges[j],d),n=nG(c),w=S.cfg.weights[d],mx=cr.reduce((a,x)=>a+(+x.max||0),0);
  if(jd&&!cr.length)return`<div class="panel"><div class="head"><div><h2>${catName(c)} · ${DANCES.find(x=>x[0]===d)[1]} · Performance Deduction</h2></div></div><div class="empty">The tabulator has not added deduction criteria yet.</div></div>`;
  let h=`<div class="panel"><div class="head"><div><h2>${catName(c)} · ${DANCES.find(x=>x[0]===d)[1]}${jd?' · Performance Deduction':' · Competition'}</h2></div><span class="pill">${jd?'Comes off the final score':w+'% of total'}</span></div>
  <div class="scroll"><table data-sheet="${c}|${d}"><thead><tr><th>Group</th>${cr.map(x=>`<th>${esc(x.n)} <span class="mono">(${jd?'max '+x.max:x.max+'%'})</span></th>`).join('')}<th>${jd?'Total deducted':'Final Score'}<br><span class="mono">/ ${mx}</span></th>${jd?'':'<th>Rank</th>'}</tr></thead><tbody>`;
  for(let g=1;g<=n;g++){
    h+=`<tr data-g="${g}"><td>Group ${g}</td>${cr.map((x,ci)=>{const v=cell(j,c,d,g,ci);return`<td><input type="number" inputmode="decimal" min="0" max="${x.max}" step="0.5" value="${v===null?'':v}" data-cell="${g}|${ci}" data-max="${x.max}" aria-label="Group ${g}, ${esc(x.n)}"></td>`}).join('')}<td class="tot num" data-tot></td>${jd?'':'<td class="rank" data-rank></td>'}</tr>`}
  h+=`</tbody></table></div>${n===0?'<div class="empty">No contingents set up for this category.</div>':''}</div>`;
  setTimeout(()=>refreshSheet(c,d),0);
  return h}

function refreshSheet(c,d,root){
  const t=(root||document).querySelector(`table[data-sheet="${c}|${d}"]`);if(!t)return;
  const j=S.session.id;const tots=[];
  t.querySelectorAll('tbody tr').forEach(tr=>{const g=tr.dataset.g;const v=judgeTotal(j,c,d,g);tots.push(v);tr.querySelector('[data-tot]').textContent=v===null?'':fmt(v)});
  const filled=tots.filter(v=>v!==null);
  t.querySelectorAll('tbody tr').forEach((tr,i)=>{const v=tots[i];const rk=tr.querySelector('[data-rank]');if(!rk)return;rk.innerHTML=v===null?'':`<b>${rankIn(filled,v)}</b>`;tr.classList.toggle('r1',v!==null&&rankIn(filled,v)===1)})}

function judgeOverall(j,c){
  const me=S.judges[j]||{};const n=nG(c);const rows=[];
  const hS=does(me,'street'),hP=does(me,'pilgrims');
  for(let g=1;g<=n;g++){const st=hS?judgeTotal(j,c,'street',g):null,pl=hP?judgeTotal(j,c,'pilgrims',g):null;rows.push({g,s:st,p:pl,t:(st===null&&pl===null)?null:(st||0)+(pl||0)})}
  const all=rows.filter(r=>r.t!==null).map(r=>r.t);
  const mx=(hS?maxTotal('street'):0)+(hP?maxTotal('pilgrims'):0);
  return`<div class="panel"><div class="head"><div><h2>${catName(c)} · Overall Scores</h2><p class="no-print">Your own scores added together. Contingent deductions are applied by the tabulator.</p></div></div>
  <div class="scroll"><table><thead><tr><th>Group</th>${hS?`<th>Street Dance<br><span class="mono">/ ${maxTotal('street')}</span></th>`:''}${hP?`<th>Pilgrims Dance<br><span class="mono">/ ${maxTotal('pilgrims')}</span></th>`:''}<th>Overall<br><span class="mono">/ ${mx}</span></th><th>Rank</th></tr></thead><tbody>
  ${rows.map(r=>`<tr class="${r.t!==null&&rankIn(all,r.t)===1?'r1':''}"><td>Group ${r.g}</td>${hS?`<td class="num">${r.s===null?'':fmt(r.s)}</td>`:''}${hP?`<td class="num">${r.p===null?'':fmt(r.p)}</td>`:''}<td class="tot num">${r.t===null?'':fmt(r.t)}</td><td class="rank">${r.t===null?'':`<b>${rankIn(all,r.t)}</b>`}</td></tr>`).join('')}</tbody></table></div></div>`}

function judgeAwards(j,c){
  const n=nG(c);
  return`<div class="panel"><div class="head"><div><h2>${catName(c)} · Special Awards</h2><p class="no-print">Rank every group from 1 (best) to ${n}. Each rank can be used once per award.</p></div></div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));align-items:start">
  ${AWARDS.map(([a,name])=>{const ranks=[];for(let g=1;g<=n;g++)ranks.push(awardRank(j,c,a,g));
    return`<div><h3 style="font-size:16px;margin-bottom:8px">${name}</h3><div class="scroll"><table><thead><tr><th>Group</th><th>Your rank</th></tr></thead><tbody>
    ${ranks.map((r,i)=>{const dup=r&&ranks.filter(x=>x===r).length>1;return`<tr><td>Group ${i+1}</td><td><select hidden data-award="${a}|${c}|${i+1}" class="rksel ${dup||(r&&r>n)?'bad':''}" aria-label="${name}, Group ${i+1}">${rankOpts(ranks,i,n)}</select><button type="button" class="rkbtn ${dup||(r&&r>n)?'bad':''}" aria-haspopup="listbox" aria-label="${name}, Group ${i+1} rank">${r||'\u2014'}</button></td></tr>`}).join('')}</tbody></table></div>
    <div class="hint" id="aw-${a}-${c}" style="margin-top:6px">${awardNote(ranks,n)}</div></div>`}).join('')}</div></div>`}
/* rank dropdown: only the numbers no other group has taken yet (plus this group's own) */
function rankOpts(ranks,i,n){const used=new Set(ranks.filter((x,k)=>x&&k!==i));let h=`<option value=""${ranks[i]?'':' selected'}>\u2014</option>`;
  for(let k=1;k<=n;k++)if(!used.has(k)||ranks[i]===k)h+=`<option value="${k}"${ranks[i]===k?' selected':''}>${k}</option>`;return h}
/* themed rank picker (replaces the browser's own drop-down) */
function closeRk(){const o=document.querySelector('.rkpop');if(o)o.remove()}
document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('.rkbtn');
  if(!b){if(!(e.target.closest&&e.target.closest('.rkpop')))closeRk();return}
  const sel=b.previousElementSibling;if(!sel||sel.tagName!=='SELECT')return;
  const had=document.querySelector('.rkpop');closeRk();if(had&&had._for===b)return;
  const opts=[...sel.options];
  const p=document.createElement('div');p.className='rkpop';p._for=b;p.setAttribute('role','listbox');
  p.innerHTML=opts.map(o=>o.value===''?`<button type="button" class="rkclr" data-v="">Clear</button>`:`<button type="button" role="option" class="rkopt${o.selected?' on':''}" data-v="${o.value}">${o.value}</button>`).join('');
  document.body.appendChild(p);
  const r=b.getBoundingClientRect(),pw=p.offsetWidth,ph=p.offsetHeight;
  let x=Math.min(Math.max(8,r.left+r.width/2-pw/2),innerWidth-pw-8),y=r.bottom+6;if(y+ph>innerHeight-8)y=Math.max(8,r.top-ph-6);
  p.style.left=x+'px';p.style.top=y+'px';
  p.addEventListener('click',ev=>{const o=ev.target.closest('button[data-v]');if(!o)return;
    sel.innerHTML=sel.innerHTML;sel.value=o.dataset.v;sel.dispatchEvent(new Event('input',{bubbles:true}));closeRk();b.focus()})
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeRk()});
window.addEventListener('scroll',closeRk,true);window.addEventListener('resize',closeRk);
function awardNote(ranks,n){const f=ranks.filter(Boolean);const dup=f.length!==new Set(f).size;return dup?'Two groups share a rank. Give each group its own rank.':f.length===n?'All groups ranked.':`${f.length} of ${n} groups ranked.`}

/* ---- admin ---- */
const SETUP_TABS=['setup','printing','judges'];
const sectOf=k=>SETUP_TABS.includes(k)?'setup':k==='summary'?'summary':'scores';
function adminView(){
  const sect=sectOf(S.atab);
  const tabs=Object.entries(TABN).filter(([k])=>sectOf(k)===sect);
  return`<div class="shell${sect==='summary'?'':' has2'}"><nav class="side" aria-label="Sections"><div class="sl">Menu</div>
    <button data-act="sect" data-v="setup" ${sect==='setup'?'aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>Setup</button>
    <button data-act="sect" data-v="scores" ${sect==='scores'?'aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>Scores</button>
    <button data-act="sect" data-v="summary" ${sect==='summary'?'aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>Summary</button></nav>${sect==='summary'?'':`<nav class="side side2" aria-label="Pages"><div class="sl">${sect==='setup'?'Setup':'Scores'}</div>${tabs.map(([k,n])=>`<button data-act="atab" data-v="${k}" ${S.atab===k?'aria-current="page"':''}>${CATIC[k]||''}${n}</button>`).join('')}${sect==='scores'?`<label class="shareopt"><input type="checkbox" data-share ${S.share&&S.share.on?'checked':''}> Share Overall Scores</label>`:''}</nav>`}<div class="main">${sect==='summary'?summaryView():`
  ${S.atab==='setup'?setupView():S.atab==='printing'?printingView():S.atab==='judges'?judgesView():!S.cfg?`<div class="panel empty">Load the score sheet in Tabulation Setup first.</div>`:S.atab==='jsheet'?jsheetView():catAdmin(S.atab)}`}</div></div>`}

function hdrHtml(cls){const im=S.hdr.filter(Boolean);if(!im.length)return'';
  const sum=im.reduce((a,i)=>a+i.w/i.h,0);
  return`<div class="${cls}" style="--sum:${sum.toFixed(4)};--n:${im.length}">${im.map(i=>`<img src="${i.d}" style="flex:${(i.w/i.h).toFixed(4)} 1 0" alt="">`).join('')}</div>`}
function printingView(){
  const slot=i=>{const h=S.hdr[i];return`<div class="hslot"><button class="hbox${h?' has':''}" data-act="hdrpick" data-v="${i}" aria-label="Upload header image ${i+1}">${h?`<img src="${h.d}" alt="Header image ${i+1}">`:`<span>Image ${i+1}<br>+</span>`}</button>
    ${h?`<div class="hrow"><button class="btn" data-act="hdrpick" data-v="${i}">Replace</button><button class="btn" data-act="hdrdel" data-v="${i}">Remove</button></div>`:''}</div>`};
  const ev=S.cfg?S.cfg.event:'Street and Pilgrims Dance Competition';
  const hasAny=S.hdr.some(Boolean);
  return`<div class="panel"><div class="head"><div><h2>Header images</h2><p>Upload up to four images. They print across the top of every page and are sized to fit the width of the paper.</p></div></div>
    <div class="hslots">${[0,1,2,3].map(slot).join('')}</div>
    <input type="file" id="hdrfile" accept="image/*" hidden>
    ${S.msg?`<div class="msg warn" style="margin-top:12px">${esc(S.msg)}</div>`:''}</div>
  <div class="panel"><div class="head"><div><h2>Paper size</h2><p>Used for the downloaded PDF and the preview below. Landscape.</p></div></div>
    <div class="row" style="gap:8px">${[['a4','A4 (297 × 210 mm)'],['long','Long (13 × 8.5 in)']].map(([k,n])=>`<button class="btn${S.paper===k?' gold':''}" aria-pressed="${S.paper===k}" data-act="paper" data-v="${k}">${n}</button>`).join('')}</div></div>
  <div class="panel"><div class="head"><div><h2>Paper preview</h2><p>${S.paper==='long'?'Long':'A4'} landscape, the same as Download.</p></div></div>
    <div class="pwrap"><div class="paper${S.paper==='long'?' long':''}">${hasAny?hdrHtml('hdrimgs'):'<div class="pv-none">Header images appear here</div>'}
      <div class="pv-ev">${esc(ev)}</div><div class="pv-sub">Elementary Category · Street Dance</div>
      ${Array.from({length:7},()=>'<div class="pv-row"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>').join('')}</div></div></div>`}
const MAXIMG=42000;
function loadImg(file){return new Promise((res,rej)=>{const u=URL.createObjectURL(file);const im=new Image();im.onload=()=>{URL.revokeObjectURL(u);res(im)};im.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('bad'))};im.src=u})}
async function compressImg(file){
  const im=await loadImg(file);if(!im.naturalWidth||!im.naturalHeight)throw new Error('bad');
  let sc=Math.min(1,900/im.naturalWidth,320/im.naturalHeight);
  for(let k=0;k<10;k++){
    const w=Math.max(1,Math.round(im.naturalWidth*sc)),h=Math.max(1,Math.round(im.naturalHeight*sc));
    const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.drawImage(im,0,0,w,h);
    let d=c.toDataURL('image/png');if(d.length<=MAXIMG)return{d,w,h};
    x.globalCompositeOperation='destination-over';x.fillStyle='#fff';x.fillRect(0,0,w,h);
    for(const q of[.88,.74,.6]){d=c.toDataURL('image/jpeg',q);if(d.length<=MAXIMG)return{d,w,h}}
    sc*=.78}
  throw new Error('big')}
/* ---------- yearly summary ---------- */
function archYears(){return Object.keys(S.archive||{}).sort((a,b)=>b-a)}
function winnersOf(rows,key){const w=rows.filter(r=>r.rank===1&&(key?r[key]>0:r.avg!==null)).map(r=>'Group '+r.g);return w.length?w.join(', '):''}
function makeSnapshot(year){
  const q=n=>Math.round((+n||0)*100)/100,cats={};
  CATS.forEach(([c,cn])=>{
    const dd=d=>({crit:crit(d).map(x=>({n:x.n,max:x.max})),rows:table(c,d).map(r=>({g:r.g,avgs:r.avgs.map(q),ded:q(r.ded),final:q(r.final),rank:r.rank}))});
    cats[c]={name:cn,n:nG(c),street:dd('street'),pilgrims:dd('pilgrims'),
      overall:overall(c).map(r=>({g:r.g,street:q(r.street),pilgrims:q(r.pilgrims),total:q(r.total),rank:r.rank})),
      awards:AWARDS.map(([a,name])=>({id:a,n:name,rows:awardTable(c,a).map(r=>({g:r.g,n:r.n,avg:r.avg===null?null:q(r.avg),rank:r.rank}))})),
      deds:Object.fromEntries(DANCES.map(([d])=>{const items=S.cfg.deductions[d]||[],m=(S.deds[`${c}__${d}`]||{}).d||{};return[d,{items:items.map(it=>({n:it.n,pts:+it.pts||0})),rows:Array.from({length:nG(c)},(_,i)=>i+1).map(g=>({g,t:items.map(it=>(m[g]||{})[it.id]?1:0),total:dedPts(c,d,g)}))}]}))}});
  return{year:+year,event:S.cfg.event,savedAt:Date.now(),weights:{...S.cfg.weights},judges:judgeList().length,cats}}
function summaryView(){
  const years=archYears(),sel=S.sumYear&&S.archive[S.sumYear]?String(S.sumYear):null;
  const yDef=sel||new Date().getFullYear();
  const top=`<div class="panel no-print"><div class="head"><div><h2>Yearly summary</h2><p>Save each year's final results here. They stay after you clear the scores for the next event.</p></div></div>
    <div class="row yrow"><div class="field" style="width:130px"><label for="sumy">Year</label><input type="number" id="sumy" min="2000" max="2100" value="${yDef}"></div>
    <button class="btn pri" data-act="savearchive"${S.cfg?'':' disabled'}>Save current results to this year</button></div>
    <p class="hint" style="margin-top:8px">${S.cfg?'If the year was already saved, it is replaced.':'Load the score sheet in Tabulation Setup first.'}</p></div>`;
  const all=years.length?`<div class="panel no-print"><div class="head"><div><h2>All years</h2><p>Select a year to see its full results.</p></div></div>
    <div class="scroll"><table><thead><tr><th>Year</th>${CATS.map(([k,n])=>`<th>${n} champion</th>`).join('')}<th>Saved on</th></tr></thead><tbody>
    ${years.map(y=>{const a=S.archive[y];return`<tr class="${y===sel?'r1':''}"><td><button class="btn sm${y===sel?' pri':''}" data-act="sumyear" data-v="${y}">${y}</button></td>${CATS.map(([k])=>`<td>${a.cats&&a.cats[k]?(winnersOf(a.cats[k].overall,'total')||'–'):'–'}</td>`).join('')}<td>${esc(new Date(a.savedAt).toLocaleDateString())}</td></tr>`}).join('')}</tbody></table></div></div>`
    :'<div class="panel empty no-print">No years saved yet. Enter the year above and press Save once the scores are final.</div>';
  if(!sel)return top+all;
  const a=S.archive[sel];
  const head=`<div class="panel no-print"><div class="head"><div><h2>${sel} results</h2><p>${esc(a.event)} · ${a.judges} judge${a.judges===1?'':'s'}</p></div>
    <button class="btn bad" data-act="delarchive" data-v="${sel}">Delete ${sel}</button></div></div>`;
  const dance=(c,cn,d,dn)=>{const x=a.cats[c][d],w=a.weights[d];return`<div class="panel"><div class="head"><div><h2>${sel} · ${cn} · ${dn}</h2></div><span class="pill">${w}% of total score</span></div>
    <div class="scroll"><table><thead><tr><th>Group</th>${x.crit.map(k=>`<th>${esc(k.n)} <span class="mono">(${k.max}%)</span></th>`).join('')}<th>Deductions</th><th>Final Score <span class="mono">(${w}%)</span></th><th>Rank</th></tr></thead><tbody>
    ${x.rows.map(r=>`<tr class="${r.rank===1&&r.final>0?'r1':''}"><td>Group ${r.g}</td>${r.avgs.map(v=>`<td class="num">${v?fmt(v):''}</td>`).join('')}<td class="num">${r.ded?'−'+fmt(r.ded):''}</td><td class="tot num">${r.final?fmt(r.final):''}</td><td class="rank">${r.final?`<b>${r.rank}</b>`:''}</td></tr>`).join('')}</tbody></table></div></div>`};
  const cat=([c,cn])=>{const k=a.cats&&a.cats[c];if(!k)return'';
    const win=winnersOf(k.overall,'total');
    return`<div class="panel"><div class="head"><div><h2>${sel} · ${cn} · Overall results</h2>${win?`<p>Champion: <b>${esc(win)}</b></p>`:''}</div><span class="pill">${a.weights.street+a.weights.pilgrims}% total</span></div>
    <div class="scroll"><table><thead><tr><th>Group</th><th>Street Dance (${a.weights.street}%)</th><th>Pilgrims Dance (${a.weights.pilgrims}%)</th><th>Overall</th><th>Rank</th></tr></thead><tbody>
    ${k.overall.map(r=>`<tr class="${r.rank===1&&r.total>0?'r1':''}"><td>Group ${r.g}</td><td class="num">${r.street?fmt(r.street):''}</td><td class="num">${r.pilgrims?fmt(r.pilgrims):''}</td><td class="tot num">${r.total?fmt(r.total):''}</td><td class="rank">${r.total?`<b>${r.rank}</b>`:''}</td></tr>`).join('')}</tbody></table></div></div>
    ${dance(c,cn,'street','Street Dance')}${dance(c,cn,'pilgrims','Pilgrims Dance')}
    <div class="panel"><div class="head"><div><h2>${sel} · ${cn} · Special awards</h2></div></div>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));align-items:start">${(k.awards||[]).map(w=>`<div><h3 style="font-size:16px;margin-bottom:8px">${esc(w.n)}${winnersOf(w.rows)?` · <span class="mono">${esc(winnersOf(w.rows))}</span>`:''}</h3><div class="scroll"><table><thead><tr><th>Group</th><th>Average rank</th><th>Result</th></tr></thead><tbody>
    ${w.rows.map(r=>`<tr class="${r.rank===1?'r1':''}"><td>Group ${r.g}</td><td class="num">${r.avg===null?'':fmt(r.avg)}</td><td class="rank">${r.rank?`<b>${r.rank}</b>`:''}</td></tr>`).join('')}</tbody></table></div></div>`).join('')}</div></div>`};
  return top+all+head+CATS.map(cat).join('')}
/* ---------- share overall scores ---------- */
function sharedOn(){return !!(S.share&&S.share.on&&S.share.cats&&S.share.cats.elem&&S.share.cats.elem.overall)}
function shareSnapshot(){const sn=makeSnapshot(0);delete sn.savedAt;delete sn.year;sn.on=true;return sn}
let shareLast='';
function syncShare(){
  if(!S.session||S.session.role!=='admin'||!S.share||!S.share.on||!S.cfg)return;
  const snap=shareSnapshot(),sg=JSON.stringify(snap);if(sg===shareLast)return;shareLast=sg;
  db.doc('config/share').set({...snap,at:Date.now()}).catch(e=>{console.warn(e);shareLast=''})}
function snapView(a,c,sub,pre){
  const k=a.cats[c],cn=k.name,w=a.weights,P=pre?pre+' · ':'';
  if(sub==='street'||sub==='pilgrims'){const d=sub,dn=SUBN[d],x=k[d],wd=w[d];
    return`<div class="panel"><div class="head"><div><h2>${P}${cn} · Score sheet overall, ${dn}</h2><p class="no-print">Criterion scores are the average of all judges who scored them. Deductions come off the sum.</p></div><span class="pill">${wd}% of total score</span></div>
    <div class="scroll"><table><thead><tr><th>Group</th>${x.crit.map(q=>`<th>${esc(q.n)} <span class="mono">(${q.max}%)</span></th>`).join('')}<th>Deductions</th><th>Final Score <span class="mono">(${wd}%)</span></th><th>Rank</th></tr></thead><tbody>
    ${x.rows.map(r=>`<tr class="${r.rank===1&&r.final>0?'r1':''}"><td>Group ${r.g}</td>${r.avgs.map(v=>`<td class="num">${v?fmt(v):''}</td>`).join('')}<td class="num">${r.ded?'−'+fmt(r.ded):''}</td><td class="tot num">${r.final?fmt(r.final):''}</td><td class="rank">${r.final?`<b>${r.rank}</b>`:''}</td></tr>`).join('')}</tbody></table></div></div>`}
  if(sub==='overall')
    return`<div class="panel"><div class="head"><div><h2>${P}${cn} · Overall score</h2><p class="no-print">Street Dance plus Pilgrims Dance, after deductions.</p></div><span class="pill">${w.street+w.pilgrims}% total</span></div>
    <div class="scroll"><table><thead><tr><th>Group</th><th>Street Dance (${w.street}%)</th><th>Pilgrims Dance (${w.pilgrims}%)</th><th>Overall</th><th>Rank</th></tr></thead><tbody>
    ${k.overall.map(r=>`<tr class="${r.rank===1&&r.total>0?'r1':''}"><td>Group ${r.g}</td><td class="num">${r.street?fmt(r.street):''}</td><td class="num">${r.pilgrims?fmt(r.pilgrims):''}</td><td class="tot num">${r.total?fmt(r.total):''}</td><td class="rank">${r.total?`<b>${r.rank}</b>`:''}</td></tr>`).join('')}</tbody></table></div></div>`;
  if(sub==='awards')
    return`<div class="panel"><div class="head"><div><h2>${P}${cn} · Special awards</h2><p class="no-print">Judges rank each group. The group with the lowest average rank places first.</p></div></div>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));align-items:start">${(k.awards||[]).map(w2=>`<div><h3 style="font-size:16px;margin-bottom:8px">${esc(w2.n)}</h3><div class="scroll"><table><thead><tr><th>Group</th><th>Judges ranked</th><th>Average rank</th><th>Result</th></tr></thead><tbody>
    ${w2.rows.map(r=>`<tr class="${r.rank===1?'r1':''}"><td>Group ${r.g}</td><td class="num">${r.n}</td><td class="num">${r.avg===null?'':fmt(r.avg)}</td><td class="rank">${r.rank?`<b>${r.rank}</b>`:''}</td></tr>`).join('')}</tbody></table></div></div>`).join('')}</div></div>`;
  return DANCES.map(([d,dn])=>{const x=(k.deds||{})[d]||{items:[],rows:[]};
    return`<div class="panel"><div class="head"><div><h2>${P}${cn} · Deductions, ${dn}</h2></div></div>
    <div class="scroll"><table class="ded"><thead><tr><th>Group</th>${x.items.map((it,i)=>`<th title="${esc(it.n)}">${i+1}<br><span class="mono">${it.pts?it.pts+' pt'+(it.pts>1?'s':''):'Forfeit'}</span></th>`).join('')}<th>Total</th></tr></thead><tbody>
    ${x.rows.map(r=>`<tr><td>Group ${r.g}</td>${r.t.map(v=>`<td>${v?'✓':''}</td>`).join('')}<td class="num tot">${r.total||''}</td></tr>`).join('')}</tbody></table></div>
    <div class="legend">${x.items.map((it,i)=>`<span><b class="mono">${i+1}</b> ${esc(it.n)}</span>`).join('')}</div></div>`}).join('')}
function finalView(){
  const a=S.share,c=a.cats[S.fcat]?S.fcat:'elem',sub=S.fsub||'street',w=a.weights;
  const subs=[['street',`Street Dance (${w.street}%)`],['pilgrims',`Pilgrims Dance (${w.pilgrims}%)`],['overall','Overall'],['awards','Special Awards'],['deds','Deductions']];
  return`<div class="tabs sub" role="tablist" style="margin-bottom:8px">${CATS.map(([k,n])=>`<button class="tab" role="tab" aria-selected="${c===k}" data-act="fcat" data-v="${k}">${CATIC[k]||''}${n}</button>`).join('')}</div>
  <div class="tabs sub" role="tablist">${subs.map(([k,n])=>`<button class="tab" role="tab" aria-selected="${sub===k}" data-act="fsub" data-v="${k}">${n}</button>`).join('')}</div>
  ${snapView(a,c,sub,'')}`}
function jlabel(j){return j.fullName||j.username}
function jsheetView(){
  const c=S.jsc,d=S.jsd,js=judgeList().filter(j=>d==='awards'||does(j,d));
  const dances=[['street','Street Dance'],['pilgrims','Pilgrims Dance'],['awards','Special Awards']];
  return`<div class="tabs sub no-print" role="tablist">${CATS.map(([k,n])=>`<button class="tab" role="tab" aria-selected="${c===k}" data-act="jsc" data-v="${k}">${CATIC[k]||''}${n} Category</button>`).join('')}</div>
  <div class="tabs sub no-print" role="tablist">${dances.map(([k,n])=>`<button class="tab" role="tab" aria-selected="${d===k}" data-act="jsd" data-v="${k}">${n}</button>`).join('')}</div>
  ${js.length?js.map(j=>d==='awards'?jsAwards(j,c):jsSheet(j,c,d)).join(''):'<div class="panel empty">No judges assigned to this dance. Set this in Judges Setup.</div>'}`}
function jsGroupAvg(c,d,nj){
  if(d==='awards'){
    const ts=AWARDS.map(([a])=>awardTable(c,a));
    return`<div class="panel gavg"><div class="head"><div><h2>Group Average</h2><p>${catName(c)} Category · Special Awards · average of the ranks given by ${nj} judge${nj>1?'s':''}</p></div></div>
    <div class="scroll"><table class="bordered"><thead><tr><th>Group</th>${AWARDS.map(([a,nm])=>`<th>${nm}<br>Average rank</th><th>${nm}<br>Result</th>`).join('')}</tr></thead><tbody>
    ${ts[0].map((_,i)=>`<tr><td>Group ${i+1}</td>${ts.map(t=>`<td class="num">${t[i].avg===null?'':fmt(t[i].avg)}</td><td class="rank">${t[i].rank?`<b>${t[i].rank}</b>`:''}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`}
  const cr=crit(d),rows=table(c,d);const all=rows.map(r=>r.sub);
  return`<div class="panel gavg"><div class="head"><div><h2>Group Average</h2><p>${catName(c)} Category · ${SUBN[d]} · average of ${nj} judge${nj>1?'s':''}, before deductions</p></div><span class="pill">${S.cfg.weights[d]}% of total</span></div>
  <div class="scroll"><table class="bordered"><thead><tr><th>Group</th>${cr.map(x=>`<th>${esc(x.n)} <span class="mono">(${x.max}%)</span></th>`).join('')}<th>Average Score <span class="mono">/ ${maxTotal(d)}</span></th><th>Rank</th></tr></thead><tbody>
  ${rows.map(r=>`<tr class="${r.sub>0&&rankIn(all,r.sub)===1?'r1':''}"><td>Group ${r.g}</td>${r.avgs.map(v=>`<td class="num">${v?fmt(v):''}</td>`).join('')}<td class="tot num">${r.sub?fmt(r.sub):''}</td><td class="rank">${r.sub?`<b>${rankIn(all,r.sub)}</b>`:''}</td></tr>`).join('')}</tbody></table></div></div>`}
function jsSheet(j,c,d){
  const cr=crit(d),n=nG(c);const tots=[];for(let g=1;g<=n;g++)tots.push(judgeTotal(j.id,c,d,g));
  const filled=tots.filter(v=>v!==null);
  return`<div class="panel jsheet"><div class="head"><div><h2>${esc(jlabel(j))}</h2><p>Judge ${j.n} (${esc(j.username)}) · ${catName(c)} Category · ${SUBN[d]}</p></div><span class="pill">${S.cfg.weights[d]}% of total</span></div>
  <div class="scroll"><table class="bordered"><thead><tr><th>Group</th>${cr.map(x=>`<th>${esc(x.n)} <span class="mono">(${x.max}%)</span></th>`).join('')}<th>Final Score <span class="mono">/ ${maxTotal(d)}</span></th><th>Rank</th></tr></thead><tbody>
  ${tots.map((t,i)=>`<tr><td>Group ${i+1}</td>${cr.map((_,ci)=>{const v=cell(j.id,c,d,i+1,ci);return`<td class="num">${v===null?'':v}</td>`}).join('')}<td class="tot num">${t===null?'':fmt(t)}</td><td class="rank">${t===null?'':`<b>${rankIn(filled,t)}</b>`}</td></tr>`).join('')}</tbody></table></div>
  <div class="print-only sig"><div><b>${esc(jlabel(j))}</b><br><i>Judge signature</i></div></div></div>`}
function jsAwards(j,c){
  const n=nG(c);const rows=[];for(let g=1;g<=n;g++)rows.push(g);
  return`<div class="panel jsheet"><div class="head"><div><h2>${esc(jlabel(j))}</h2><p>Judge ${j.n} (${esc(j.username)}) · ${catName(c)} Category · Special Awards</p></div></div>
  <div class="scroll"><table class="bordered"><thead><tr><th>Group</th>${AWARDS.map(([a,nm])=>`<th>${nm} (rank)</th>`).join('')}</tr></thead><tbody>
  ${rows.map(g=>`<tr><td>Group ${g}</td>${AWARDS.map(([a])=>{const r=awardRank(j.id,c,a,g);return`<td class="num">${r||''}</td>`}).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="print-only sig"><div><b>${esc(jlabel(j))}</b><br><i>Judge signature</i></div></div></div>`}

function jcritPanel(d){
  const J=d.jcrit||(d.jcrit={street:[],pilgrims:[]});
  return`<div class="panel"><div class="head"><div><h2>Judge Deduction Criteria</h2><p>Criteria scored by the deduction judge. For each group the judge enters points to deduct, up to the maximum shown. The total comes off that group's final score for the dance.</p></div></div>
  ${DANCES.map(([k,n])=>{const L=J[k]||(J[k]=[]);return`<h3 class="sect">${n}</h3>${L.length?`<div class="scroll"><table class="crit bordered"><thead><tr><th>#</th><th style="text-align:left">Deduction criterion</th><th>Max points to deduct</th><th></th></tr></thead><tbody>${L.map((x,i)=>`<tr><td class="num">${i+1}</td><td><input type="text" value="${esc(x.n)}" data-jn="${k}|${i}" aria-label="Deduction criterion name"></td><td><input type="number" min="0" step="0.5" value="${x.max}" data-jm="${k}|${i}" aria-label="Maximum points to deduct"></td><td><button class="btn sm bad" data-act="deljcrit" data-v="${k}|${i}">Remove</button></td></tr>`).join('')}</tbody></table></div>`:'<div class="hint">No criteria yet.</div>'}<div style="margin:8px 0 14px"><button class="btn sm" data-act="addjcrit" data-v="${k}">Add criterion</button></div>`}).join('')}</div>`}
function setupView(){
  if(!S.cfg)return`<div class="panel"><div class="head"><div><h2>Create the score sheet</h2><p>Start from the 2026 festival criteria, then change anything you need.</p></div></div><button class="btn gold" data-act="loaddefaults">Load festival defaults</button></div>`;
  const d=S.draft||(S.draft=JSON.parse(JSON.stringify(S.cfg)));
  const critTable=k=>{const dn=SUBN[k];return`<div class="panel"><div class="head"><div><h2>${dn}</h2><p>Criteria are the most points a judge can give. Deductions come off a contingent's final score.</p></div></div>
    <div class="row" style="margin-bottom:14px"><div class="field" style="width:auto;min-width:170px"><label for="w-${k}" style="white-space:nowrap">Share of total score (%)</label><input type="number" id="w-${k}" min="0" max="100" value="${d.weights[k]}" data-w="${k}"></div></div>
    <h3 class="sect">Criteria</h3>
    <div class="scroll"><table class="crit bordered"><thead><tr><th style="text-align:left">Criterion</th><th>Percentage</th><th></th></tr></thead><tbody>
    ${d.criteria[k].map((x,i)=>`<tr><td><input type="text" value="${esc(x.n)}" data-cn="${k}|${i}" aria-label="Criterion name"></td><td><input type="number" min="0" step="0.5" value="${x.max}" data-cm="${k}|${i}" aria-label="Percentage"></td><td><button class="btn sm bad" data-act="delcrit" data-v="${k}|${i}">Remove</button></td></tr>`).join('')}
    </tbody><tfoot><tr><td style="text-align:left">Total</td><td class="num" data-sumcell="${k}"></td><td></td></tr></tfoot></table></div>
    <div style="margin-top:10px"><button class="btn sm" data-act="addcrit" data-v="${k}">Add criterion</button></div>
    <hr class="sep">
    <h3 class="sect">Deductions</h3>
    <div class="scroll"><table class="crit bordered"><thead><tr><th>#</th><th style="text-align:left">Deduction rule</th><th>Points off</th><th></th></tr></thead><tbody>
    ${d.deductions[k].map((x,i)=>`<tr><td class="num">${i+1}</td><td><input type="text" value="${esc(x.n)}" data-dn="${k}|${i}" aria-label="Deduction rule"></td><td><input type="number" min="0" step="0.5" value="${x.pts}" data-dp="${k}|${i}" aria-label="Points off"></td><td><button class="btn sm bad" data-act="deldd" data-v="${k}|${i}">Remove</button></td></tr>`).join('')}
    </tbody></table></div>
    <p class="hint" style="margin:8px 0">Use 0 points for a rule with a penalty other than points, such as forfeiting cash assistance. Removing a rule also removes any ticks already recorded for it.</p>
    <button class="btn sm" data-act="adddd" data-v="${k}">Add deduction</button></div>`};
  setTimeout(updateSums,0);
  return`<div class="panel"><div class="head"><div><h2>Competition</h2><p>Event title and number of contingents (groups) per category.</p></div></div>
   <div class="grid"><div class="field" style="grid-column:1/-1"><label for="ev">Event name</label><input id="ev" value="${esc(d.event)}" data-ev></div>
   ${CATS.map(([k,n])=>`<div class="field"><label for="ct-${k}">${n} contingents</label><input type="number" id="ct-${k}" min="0" max="40" value="${d.contingents[k]}" data-ct="${k}"></div>`).join('')}</div></div>
   ${critTable('street')}${critTable('pilgrims')}
    ${jcritPanel(d)}
    <div class="panel"><div class="head"><div><h2>Special Awards</h2><p>Each judge ranks every group for each award, 1 being the best. The award with the lowest average rank wins.</p></div></div>
     ${d.awards.length?`<div class="scroll"><table class="crit bordered"><thead><tr><th>#</th><th style="text-align:left">Award name</th><th></th></tr></thead><tbody>
     ${d.awards.map((x,i)=>`<tr><td class="num">${i+1}</td><td><input type="text" value="${esc(x.n)}" data-an="${i}" aria-label="Award name"></td><td><button class="btn sm bad" data-act="delaward" data-v="${i}">Remove</button></td></tr>`).join('')}
     </tbody></table></div>`:'<div class="hint">No special awards. Add one below.</div>'}
     <p class="hint" style="margin:8px 0">Removing an award also removes the ranks judges already entered for it, once you press Save and publish.</p>
     <button class="btn sm" data-act="addaward">Add award</button></div>
   <div class="panel"><div class="row"><button class="btn pri" data-act="savecfg">Save and publish to judges</button><span class="hint">Judges see the new score sheet right away. Scores already entered are kept.</span></div>
   <hr style="border:0;border-top:1px solid var(--line);margin:16px 0"><div class="row"><button class="btn bad" data-act="clearscores" id="clearBtn">Clear all scores, ranks and deductions</button><span class="hint">Starts a fresh event. Judge accounts stay.</span></div></div>${dataPanels()}`}
function dataPanels(){
  return`<div class="panel"><div class="head"><div><h2>Backup and restore</h2><p>Download everything (setup, judge accounts and passwords, scores, awards, deductions and the yearly archive) as one file. Keep it somewhere safe, because it contains the judges' passwords. Restore adds and overwrites records from a backup file. It does not delete anything.</p></div></div>
   <div class="row"><button class="btn pri" data-act="backup">Download backup</button><label class="btn" style="cursor:pointer">Restore from backup file<input type="file" accept="application/json,.json" id="restoreFile" style="display:none"></label></div></div>
  ${S.mode==='firebase'?`<div class="panel"><div class="head"><div><h2>Admin password</h2><p>Change the tabulator password. Use at least 8 characters.</p></div></div>
   <div class="row"><div class="field" style="width:190px"><label for="cpcur">Current password</label><input type="password" id="cpcur" autocomplete="current-password"></div><div class="field" style="width:190px"><label for="cpnew">New password</label><input type="password" id="cpnew" autocomplete="new-password"></div><div class="field" style="width:190px"><label for="cpnew2">Repeat new password</label><input type="password" id="cpnew2" autocomplete="new-password"></div><button class="btn pri" data-act="changepw" style="align-self:end">Change password</button></div></div>`:''}`}
const BK_COLLS=['config','judges','secrets','scores','awards','deductions','archive'];
async function doBackup(){
  const out={app:'voyadores-tally',version:1,made:new Date().toISOString(),data:{}};
  for(const c of BK_COLLS){const snap=await db.collection(c).get();out.data[c]={};snap.docs.forEach(d=>out.data[c][d.id]=d.data())}
  const blob=new Blob([JSON.stringify(out)],{type:'application/json'});const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='Voyadores-Backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);
  toast('Backup downloaded')}
async function doRestore(file){
  let o;try{o=JSON.parse(await file.text())}catch(e){toast('That file is not a backup');return}
  if(!o||o.app!=='voyadores-tally'||!o.data){toast('That file is not a Voyadores backup');return}
  const n=BK_COLLS.reduce((a,c)=>a+Object.keys(o.data[c]||{}).length,0);
  if(!await askConfirm({title:'Restore this backup?',text:`${n} records from the backup made ${o.made?new Date(o.made).toLocaleString():'(date unknown)'} will be restored. Records with the same name are overwritten.`,ok:'Restore',safe:true}))return;
  for(const c of BK_COLLS)for(const [id,d] of Object.entries(o.data[c]||{}))await db.collection(c).doc(id).set(d);
  toast(`Restored ${n} records`)}
document.addEventListener('change',async e=>{
  if(e.target.id==='restoreFile'){const f=e.target.files[0];e.target.value='';if(f){try{await doRestore(f)}catch(err){console.warn(err);toast('Restore failed: '+explainErr(err))}}}});

function updateSums(){if(!S.draft)return;DANCES.forEach(([k])=>{const s=S.draft.criteria[k].reduce((a,c)=>a+(+c.max||0),0);const sc=document.querySelector(`[data-sumcell="${k}"]`);if(sc)sc.textContent=s+'%'})}

function jScoreKeys(id,d){return Object.keys(S.scores).filter(k=>k.startsWith(id+'__')&&(!d||(S.scores[k]&&S.scores[k].dance===d)))}
function countScores(id,d){return jScoreKeys(id,d).reduce((n,k)=>n+Object.values((S.scores[k]||{}).v||{}).reduce((m,row)=>m+Object.keys(row||{}).length,0),0)}
async function clearJudgeDance(id,d){await Promise.all(jScoreKeys(id,d).map(k=>db.collection('scores').doc(k).delete()))}
async function releaseJudge(id){
  const ops=[];
  jScoreKeys(id).forEach(k=>ops.push(db.collection('scores').doc(k).delete()));
  Object.keys(S.awards).filter(k=>k.startsWith(id+'__')).forEach(k=>ops.push(db.collection('awards').doc(k).delete()));
  ops.push(db.collection('judges').doc(id).update({claimedBy:null,claimedAt:null,fullName:''}));
  await Promise.all(ops);toast('Released. Scores and name cleared.');render()}
async function setAssign(id,d,on){
  if(!on)await clearJudgeDance(id,d);
  await db.collection('judges').doc(id).update({[d]:on});
  toast(on?'Saved':`${SUBN[d]} scores cleared and judge unassigned`);render()}
async function applyAssign(ns,np){
  await Promise.all(judgeList().map(async j=>{const st=j.n<=ns,pl=j.n<=np;
    if(!st&&does(j,'street'))await clearJudgeDance(j.id,'street');
    if(!pl&&does(j,'pilgrims'))await clearJudgeDance(j.id,'pilgrims');
    await db.collection('judges').doc(j.id).update({street:st,pilgrims:pl})}));
  toast(`${ns} judges on Street Dance, ${np} on Pilgrims Dance`);render()}
function newPw(){const al='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',a=new Uint32Array(6);crypto.getRandomValues(a);return Array.from(a,x=>al[x%al.length]).join('')}
function judgesView(){
  const js=judgeList();
  const prog=j=>{if(!S.cfg)return'';return''};
  const cf=S.confirm?`<div class="msg warn" style="margin:0 0 14px"><b>${esc(S.confirm.text)}</b><div class="row" style="margin-top:10px"><button class="btn bad" data-act="confirmyes">Clear scores and continue</button><button class="btn" data-act="confirmno">Cancel</button></div></div>`:'';
  return`${cf}<div class="panel"><div class="head"><div><h2>Judge accounts</h2><p>Each account locks to the first device that signs in, even after sign out. <b>Release</b> lets another device sign in and keeps the scores, for example when a phone dies. <b>Release &amp; clear</b> also removes the judge's scores and name, so a new person starts with a blank sheet.</p></div>
    <div class="row"><div class="field" style="width:110px"><label for="jn">Judges</label><input type="number" id="jn" min="1" max="30" value="${Math.max(js.length,5)}"></div><button class="btn pri" data-act="makejudges" style="align-self:end">Create accounts</button></div></div>
  ${js.length?`<div class="row" style="margin:0 0 14px;padding:12px;border:1px solid var(--line);border-radius:8px;background:var(--surface2)"><div class="field" style="width:160px"><label for="ns">Street Dance judges</label><input type="number" id="ns" min="0" max="30" value="${js.filter(j=>does(j,'street')).length}"></div><div class="field" style="width:160px"><label for="np">Pilgrims Dance judges</label><input type="number" id="np" min="0" max="30" value="${js.filter(j=>does(j,'pilgrims')).length}"></div><button class="btn pri" data-act="applycounts" style="align-self:end">Apply</button><span class="hint" style="flex:1;min-width:220px">Judges are assigned in order. 3 and 9 means Judge1 to Judge3 score both dances and Judge4 to Judge9 score Pilgrims Dance only. Tick the boxes below to pick different judges.</span></div>
  <div class="scroll"><table><thead><tr><th>#</th><th>Name</th><th>Username</th><th>Password</th><th>Street Dance</th><th>Pilgrims Dance</th><th>Status</th><th>Scores entered</th><th></th></tr></thead><tbody>
  ${js.map(j=>`<tr><td>${j.n}</td><td style="text-align:left">${j.fullName?esc(j.fullName):'<span class="hint">not entered</span>'}</td><td><input class="jin" type="text" value="${esc(j.username)}" data-ju="${j.id}" style="width:130px;border:1px solid var(--line);background:var(--surface);border-radius:6px;padding:6px 8px" aria-label="Username for judge ${j.n}"></td>
   <td><input class="jin" type="text" value="${esc(pwOf(j))}" data-jp="${j.id}" style="width:100px;border:1px solid var(--line);background:var(--surface);border-radius:6px;padding:6px 8px" aria-label="Password for judge ${j.n}"></td>
   <td><input type="checkbox" ${does(j,'street')?'checked':''} data-jdance="${j.id}|street" aria-label="Judge ${j.n} scores Street Dance"></td><td><input type="checkbox" ${does(j,'pilgrims')?'checked':''} data-jdance="${j.id}|pilgrims" aria-label="Judge ${j.n} scores Pilgrims Dance"></td>
   <td>${j.claimedBy?'<span class="pill bad">In use</span>':'<span class="pill ok">Available</span>'}</td>
   <td class="num">${scoresEntered(j.id)}</td>
   <td><div class="row acts" style="justify-content:center"><button class="btn sm" data-act="releasekeep" data-v="${j.id}" ${j.claimedBy?'':'disabled'} title="Let another device sign in. Scores and name are kept.">Release</button><button class="btn sm bad" data-act="release" data-v="${j.id}" title="Let another device sign in and clear this judge's scores and name.">Release &amp; clear</button><button class="btn sm bad" data-act="deljudge" data-v="${j.id}">Delete</button></div></td></tr>`).join('')}</tbody></table></div>
  <p class="hint">Judges with a box unticked do not see that dance and are left out of its average. Each account gets a random password. Give every judge their own username and password. Edit a field and leave it to save.</p>`:`<div class="empty">No judge accounts yet. Enter how many judges can join and press Create accounts.</div>`}</div>
  ${S.msg?`<div class="msg warn">${esc(S.msg)}</div>`:''}${dedJudgePanel()}`}
const dedNo=j=>j.id==='jd'?1:(+String(j.id).slice(2)||1);
function dedJudgePanel(){
  const djs=dedJudges();
  const inp=(v,at,w,lab)=>`<input class="jin" type="text" value="${esc(v)}" ${at} style="width:${w}px;border:1px solid var(--line);background:var(--surface);border-radius:6px;padding:6px 8px" aria-label="${lab}">`;
  return`<div class="panel"><div class="head"><div><h2>Deduction judge${djs.length>1?'s':''}</h2><p>Extra accounts that only enter the Judge Deduction Criteria (set in Tabulation Setup). They are not part of the judges' averages.${djs.length>1?' With more than one, the points deducted are the average of their entries.':''}</p></div>
    <div class="row"><div class="field" style="width:110px"><label for="djn">Judges</label><input type="number" id="djn" min="1" max="30" value="${Math.max(djs.length,1)}"></div><button class="btn pri" data-act="makeded" style="align-self:end">Create accounts</button></div></div>
  ${djs.length?`<div class="row" style="margin:0 0 14px;padding:12px;border:1px solid var(--line);border-radius:8px;background:var(--surface2)"><div class="field" style="width:160px"><label for="dns">Street Dance judges</label><input type="number" id="dns" min="0" max="30" value="${djs.filter(j=>does(j,'street')).length}"></div><div class="field" style="width:160px"><label for="dnp">Pilgrims Dance judges</label><input type="number" id="dnp" min="0" max="30" value="${djs.filter(j=>does(j,'pilgrims')).length}"></div><button class="btn pri" data-act="applyded" style="align-self:end">Apply</button><span class="hint" style="flex:1;min-width:220px">Deduction judges are assigned in order. 1 and 2 means the first deduction judge scores both dances and the second scores Pilgrims Dance only. Tick the boxes below to pick different judges.</span></div>
  <div class="scroll"><table><thead><tr><th>#</th><th>Name</th><th>Username</th><th>Password</th><th>Street Dance</th><th>Pilgrims Dance</th><th>Status</th><th>Entries</th><th></th></tr></thead><tbody>${djs.map(dj=>`<tr><td>${dedNo(dj)}</td><td style="text-align:left">${dj.fullName?esc(dj.fullName):'<span class="hint">not entered</span>'}</td><td>${inp(dj.username,`data-ju="${dj.id}"`,130,'Deduction judge username')}</td><td>${inp(pwOf(dj),`data-jp="${dj.id}"`,100,'Deduction judge password')}</td>
   <td><input type="checkbox" ${does(dj,'street')?'checked':''} data-jdance="${dj.id}|street" aria-label="Deduction judge ${dedNo(dj)} scores Street Dance"></td><td><input type="checkbox" ${does(dj,'pilgrims')?'checked':''} data-jdance="${dj.id}|pilgrims" aria-label="Deduction judge ${dedNo(dj)} scores Pilgrims Dance"></td>
   <td>${dj.claimedBy?'<span class="pill bad">In use</span>':'<span class="pill ok">Available</span>'}</td><td class="num">${countScores(dj.id)}</td><td><div class="row acts" style="justify-content:center"><button class="btn sm" data-act="releasekeep" data-v="${dj.id}" ${dj.claimedBy?'':'disabled'}>Release</button><button class="btn sm bad" data-act="release" data-v="${dj.id}">Release &amp; clear</button><button class="btn sm bad" data-act="deljudge" data-v="${dj.id}">Delete</button></div></td></tr>`).join('')}</tbody></table></div>`:`<div class="empty">No deduction judge yet. Enter how many and press Create accounts.</div>`}</div>`}
async function applyDedAssign(ns,np){
  await Promise.all(dedJudges().map(async(j,i)=>{const st=i+1<=ns,pl=i+1<=np;
    if(!st&&does(j,'street'))await clearJudgeDance(j.id,'street');
    if(!pl&&does(j,'pilgrims'))await clearJudgeDance(j.id,'pilgrims');
    await db.collection('judges').doc(j.id).update({street:st,pilgrims:pl})}));
  toast(`${ns} deduction judge(s) on Street Dance, ${np} on Pilgrims Dance`);render()}
function scoresEntered(id){if(!S.cfg)return'';let f=0,t=0;CATS.forEach(([c])=>DANCES.forEach(([d])=>{if(!does(S.judges[id]||{},d))return;for(let g=1;g<=nG(c);g++)crit(d).forEach((_,ci)=>{t++;if(cell(id,c,d,g,ci)!==null)f++})}));return`${f} / ${t}`}

function catAdmin(c){
  const subs=[['street','Street Dance (40%)'],['pilgrims','Pilgrims Dance (60%)'],['overall','Overall'],['awards','Special Awards'],['deds','Deductions'],['jded','Performance Deduction']];
  subs[0][1]=`Street Dance (${S.cfg.weights.street}%)`;subs[1][1]=`Pilgrims Dance (${S.cfg.weights.pilgrims}%)`;
  const sub=S.asub;
  return`<div class="tabs sub" role="tablist">${subs.map(([k,n])=>`<button class="tab" role="tab" aria-selected="${sub===k}" data-act="asub" data-v="${k}">${n}</button>`).join('')}</div>
  ${sub==='street'||sub==='pilgrims'?adminDance(c,sub):sub==='overall'?adminOverall(c):sub==='awards'?adminAwards(c):sub==='jded'?adminJDeds(c):adminDeds(c)}`}

function adminDance(c,d){
  const cr=crit(d),rows=table(c,d),js=judgeList().filter(j=>does(j,d));
  return`<div class="panel"><div class="head"><div><h2>${catName(c)} · Score sheet overall, ${DANCES.find(x=>x[0]===d)[1]}</h2><p class="no-print">Criterion scores are the average of all judges who scored them. Deductions come off the sum.</p></div><span class="pill">${S.cfg.weights[d]}% of total score</span></div>
  <div class="scroll"><table><thead><tr><th>Group</th>${cr.map(x=>`<th>${esc(x.n)} <span class="mono">(${x.max}%)</span></th>`).join('')}<th>Deductions</th><th>Final Score <span class="mono">(${S.cfg.weights[d]}%)</span></th><th>Rank</th>${js.map(j=>`<th>${esc(j.username)}</th>`).join('')}</tr></thead><tbody>
  ${rows.map(r=>`<tr class="${r.rank===1&&r.final>0?'r1':''}"><td>Group ${r.g}</td>${r.avgs.map(v=>`<td class="num">${v?fmt(v):''}</td>`).join('')}<td class="num">${r.ded?'−'+fmt(r.ded):''}</td><td class="tot num">${r.final?fmt(r.final):''}</td><td class="rank">${r.final?`<b>${r.rank}</b>`:''}</td>${js.map(j=>{const t=judgeTotal(j.id,c,d,r.g);return`<td class="num">${t===null?'':fmt(t)}</td>`}).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="legend no-print"><span>Judge columns show each judge's own total out of ${maxTotal(d)}, before deductions. Deductions include any points from the deduction judge.</span></div></div>`}

function adminOverall(c){
  const rows=overall(c);
  return`<div class="panel"><div class="head"><div><h2>${catName(c)} · Overall score</h2><p class="no-print">Street Dance plus Pilgrims Dance, after deductions.</p></div><span class="pill">${S.cfg.weights.street+S.cfg.weights.pilgrims}% total</span></div>
  <div class="scroll"><table><thead><tr><th>Group</th><th>Street Dance (${S.cfg.weights.street}%)</th><th>Pilgrims Dance (${S.cfg.weights.pilgrims}%)</th><th>Overall</th><th>Rank</th></tr></thead><tbody>
  ${rows.map(r=>`<tr class="${r.rank===1&&r.total>0?'r1':''}"><td>Group ${r.g}</td><td class="num">${r.street?fmt(r.street):''}</td><td class="num">${r.pilgrims?fmt(r.pilgrims):''}</td><td class="tot num">${r.total?fmt(r.total):''}</td><td class="rank">${r.total?`<b>${r.rank}</b>`:''}</td></tr>`).join('')}</tbody></table></div></div>`}

function adminAwards(c){
  return`<div class="panel"><div class="head"><div><h2>${catName(c)} · Special awards</h2><p class="no-print">Judges rank each group. The group with the lowest average rank places first.</p></div></div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));align-items:start">${AWARDS.map(([a,name])=>{const rows=awardTable(c,a);
  return`<div><h3 style="font-size:16px;margin-bottom:8px">${name}</h3><div class="scroll"><table><thead><tr><th>Group</th><th>Judges ranked</th><th>Rank total</th><th>Average rank</th><th>Result</th></tr></thead><tbody>
  ${rows.map(r=>`<tr class="${r.rank===1?'r1':''}"><td>Group ${r.g}</td><td class="num">${r.n}</td><td class="num">${r.n?r.sum:''}</td><td class="num">${r.avg===null?'':fmt(r.avg)}</td><td class="rank">${r.rank?`<b>${r.rank}</b>`:''}</td></tr>`).join('')}</tbody></table></div></div>`}).join('')}</div></div>`}

function adminJDeds(c){
  return DANCES.map(([d,dn])=>{
    const djs=dedJudges().filter(x=>does(x,d));
    const cr=jcrit(d);
    if(!cr.length||!djs.length)return`<div class="panel"><div class="head"><div><h2>${catName(c)} · Performance Deduction, ${dn}</h2></div></div><div class="empty">${!cr.length?'No judge deduction criteria yet. Add them in Tabulation Setup.':'No deduction judge yet. Create one in Judges Setup.'}</div></div>`;
    const G=Array.from({length:nG(c)},(_,k)=>k+1);
    const one=dj=>`<div class="panel"><div class="head"><div><h2>${catName(c)} · Performance Deduction, ${dn}${djs.length>1?' · '+esc(jlabel(dj)):''}</h2><p class="no-print">Points entered by the deduction judge${dj.fullName?' ('+esc(dj.fullName)+')':''}. ${djs.length>1?'The average of all deduction judges':'The total'} comes off the ${dn} final score.</p></div></div>
    <div class="scroll"><table><thead><tr><th>Group</th>${cr.map(x=>`<th>${esc(x.n)} <span class="mono">(max ${x.max})</span></th>`).join('')}<th>Total deducted</th></tr></thead><tbody>
    ${G.map(g=>{const t=judgeTotal(dj.id,c,d,g);return`<tr><td>Group ${g}</td>${cr.map((x,ci)=>{const v=cell(dj.id,c,d,g,ci);return`<td class="num">${v===null?'':fmt(v)}</td>`}).join('')}<td class="num tot">${t?'−'+fmt(t):''}</td></tr>`}).join('')}</tbody></table></div></div>`;
    const avg=djs.length>1?`<div class="panel"><div class="head"><div><h2>${catName(c)} · Performance Deduction, ${dn} · Average of ${djs.length} judges</h2><p class="no-print">This average is what comes off the ${dn} final score.</p></div></div><div class="scroll"><table><thead><tr><th>Group</th>${djs.map(dj=>`<th>${esc(jlabel(dj))}</th>`).join('')}<th>Average deducted</th></tr></thead><tbody>${G.map(g=>{const v=jdedPts(c,d,g);return`<tr><td>Group ${g}</td>${djs.map(dj=>{const t=judgeTotal(dj.id,c,d,g);return`<td class="num">${t===null?'':'−'+fmt(t)}</td>`}).join('')}<td class="num tot">${v?'−'+fmt(v):''}</td></tr>`}).join('')}</tbody></table></div></div>`:'';
    return djs.map(one).join('')+avg}).join('')}
function adminDeds(c){
  return DANCES.map(([d,dn])=>{
    const items=S.cfg.deductions[d]||[];
    const m=(S.deds[`${c}__${d}`]||{}).d||{};
    return`<div class="panel"><div class="head"><div><h2>${catName(c)} · Deductions, ${dn}</h2><p class="no-print">Tick every rule a contingent broke. Points come off its ${dn} final score.</p></div></div>
    <div class="scroll"><table class="ded"><thead><tr><th>Group</th>${items.map((x,i)=>`<th title="${esc(x.n)}">${i+1}<br><span class="mono">${x.pts?x.pts+' pt'+(x.pts>1?'s':''):'Forfeit'}</span></th>`).join('')}<th>Total</th></tr></thead><tbody>
    ${Array.from({length:nG(c)},(_,k)=>k+1).map(g=>`<tr><td>Group ${g}</td>${items.map((x,i)=>`<td><input type="checkbox" ${(m[g]||{})[x.id]?'checked':''} data-ded="${c}|${d}|${g}|${x.id}" aria-label="Group ${g}: ${esc(x.n)}"></td>`).join('')}<td class="num tot" data-dt="${c}|${d}|${g}">${dedPts(c,d,g)||''}</td></tr>`).join('')}</tbody></table></div>
    <div class="legend">${items.map((x,i)=>`<span><b class="mono">${i+1}</b> ${esc(x.n)}</span>`).join('')}</div></div>`}).join('')}

/* ---------- PDF download ---------- */
/* download pop-up: tick what to download. "All" = one PDF; each other ticked item = its own PDF */
function dlChoices(){
  const s0=S.session;if(!s0||S.mode==='claude')return null;
  if(s0.role==='admin'&&(S.atab==='elem'||S.atab==='hs')&&S.cfg){const c=S.atab;
    return{cat:c,all:`Download ${catName(c)} Category Scoresheets`,items:[['street','Street Dance Scoresheet Only'],['pilgrims','Pilgrims Dance Scoresheet Only'],['overall','Overall Scores'],['awards','Special Awards'],['deds','Deductions'],['jded','Performance Deduction']],cur:S.asub}}
  if(s0.role==='judge'&&S.cat!=='final'){const me=S.judges[s0.id]||{},c=S.cat;
    const it=[];if(does(me,'street'))it.push(['street','Street Dance Scoresheet Only']);if(does(me,'pilgrims'))it.push(['pilgrims','Pilgrims Dance Scoresheet Only']);
    if(!me.ded){it.push(['overall','Overall Scores']);it.push(['awards','Special Awards'])}
    return{cat:c,all:`Download ${catName(c)} Category Scoresheets`,items:it,cur:S.sub,title:'Download my Scoresheet'}}
  return null}
function openJsPicker(btn){
  const key=dlKey(btn),cn=catName(S.jsc);
  const list=[['jall','Download all Judges Score Sheets (Elementary and Highschool)'],['all',`Download ${cn} Category Judges Score Sheets (all)`],['one',`Download ${cn} ${SUBN[S.jsd]} Judges Score Sheets`]];
  const m=document.createElement('div');m.className='modal dlpick';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');
  m.innerHTML=`<div class="panel"><h2 style="font-size:20px;color:#2b211c;margin-bottom:12px">Download</h2><div class="dlist">${list.map(([k,n])=>`<label><input type="checkbox" data-dl="${k}"${k==='one'?' checked':''}><span>${esc(n)}</span></label>`).join('')}</div>
  <div class="row" style="justify-content:flex-end;gap:8px;margin-top:14px"><button class="btn" data-dlx="cancel">Cancel</button><button class="btn pri" data-dlx="ok">Confirm</button></div></div>`;
  const sync=()=>{m.querySelector('[data-dlx="ok"]').disabled=!m.querySelector('input:checked')};
  m.addEventListener('change',sync);
  m.addEventListener('click',async e=>{const x=e.target.getAttribute&&e.target.getAttribute('data-dlx');
    if(e.target===m||x==='cancel'){m.remove();return}if(x!=='ok')return;
    const sel=list.map(l=>l[0]).filter(k=>m.querySelector(`input[data-dl="${k}"]`).checked);m.remove();if(DLP||!sel.length)return;
    DLP={k:key,p:0,st:'run'};dlPaint();
    try{for(let i=0;i<sel.length;i++){DLSEG={i,n:sel.length};await downloadPdf(sel[i]==='all'||sel[i]==='jall',sel[i]==='jall');if(i<sel.length-1)await dlWait(450)}}catch(err){console.warn(err)}
    DLSEG=null;if(DLP&&DLP.st!=='done')dlReset()});
  document.body.appendChild(m);m.querySelector('[data-dlx="ok"]').focus();return true}
/* the open group folds up (height + fade) before the next tab opens, so the tab below glides up instead of jumping */
async function toggleGroup(key){
  window.__col2=window.__col2||{};const shut=!window.__col2[key];window.__col2[key]=shut;
  if(shut)collapseOld('.subtree.lvl2',true);
  render()}
function collapseOld(sel,yes){
  /* old group = a collapsing ghost copy placed where it was, while the new group expands at the same time */
  window.__gh=null;
  const el=yes&&!isPhone()?document.querySelector('#app '+sel):null;
  if(!el||!el.animate)return Promise.resolve();
  const prev=el.previousElementSibling,a=prev&&(prev.matches('button')?prev:[...prev.querySelectorAll('button')].find(b=>!b.classList.contains('dlicon')));
  const cl=el.cloneNode(true);
  cl.querySelectorAll('[data-act]').forEach(x=>x.removeAttribute('data-act'));cl.querySelectorAll('[aria-current]').forEach(x=>x.removeAttribute('aria-current'));
  cl.querySelectorAll('.glide,.dlicon').forEach(x=>x.remove());cl.setAttribute('aria-hidden','true');
  window.__gh={el:cl,h:el.getBoundingClientRect().height,act:a&&a.dataset.act,v:a&&a.dataset.v};
  return Promise.resolve()}
function placeGhost(){
  const g=window.__gh;window.__gh=null;if(!g)return;
  const sh=document.querySelector('#app .shell');if(!sh||!g.act)return;
  const b=sh.querySelector(`button[data-act="${g.act}"][data-v="${g.v}"]:not(.dlicon)`);if(!b)return;
  const row=b.closest('.sidrow')||b;row.after(g.el);
  g.el.style.cssText+=';overflow:hidden;pointer-events:none';
  const gap=parseFloat(getComputedStyle(row.parentElement).rowGap)||0;   /* the extra ghost child adds one flex gap: cancel it so nothing below moves */
  const an=g.el.animate([{height:g.h+'px',opacity:1,'--sm-b':(6-gap)+'px'},{height:'0px',opacity:0,'--sp-t':'0px','--sp-b':'0px','--sm-t':'0px','--sm-b':(-gap)+'px'}],{duration:520,easing:'cubic-bezier(.45,0,.35,1)',fill:'forwards'});
  an.onfinish=an.oncancel=()=>g.el.remove()}
/* plain confirmation before a direct download (e.g. the judge's Overall Final Score) */
/* themed confirmation pop-up (used for every remove / clear / delete) */
function askConfirm(o){return new Promise(res=>{
  const m=document.createElement('div');m.className='modal dlpick cfm';m.setAttribute('role','alertdialog');m.setAttribute('aria-modal','true');
  m.innerHTML=`<div class="panel"><h2 style="font-size:20px;color:#2b211c;margin-bottom:8px">${esc(o.title||'Are you sure?')}</h2><p class="hint" style="margin:0 0 4px;font-size:14px">${esc(o.text||'')}</p>
  <div class="row" style="justify-content:flex-end;gap:8px;margin-top:16px"><button class="btn" data-cf="no">Cancel</button><button class="btn ${o.safe?'pri':'bad'}" data-cf="yes">${esc(o.ok||'Remove')}</button></div></div>`;
  const end=v=>{document.removeEventListener('keydown',kd,true);m.remove();res(v)};
  const kd=e=>{if(e.key==='Escape'){e.stopPropagation();end(false)}};
  document.addEventListener('keydown',kd,true);
  m.addEventListener('click',e=>{const x=e.target.getAttribute&&e.target.getAttribute('data-cf');if(e.target===m||x==='no')end(false);else if(x==='yes')end(true)});
  document.body.appendChild(m);m.querySelector('[data-cf="no"]').focus()})}
function askDl(btn,label,run){
  const m=document.createElement('div');m.className='modal dlpick';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');
  m.innerHTML=`<div class="panel"><h2 style="font-size:20px;color:#2b211c;margin-bottom:12px">Download</h2><div class="dlist"><label class="dlall" style="cursor:default"><span>${esc(label||btn.getAttribute('title')||'Download the Overall Final Score')}</span></label></div>
  <div class="row" style="justify-content:flex-end;gap:8px;margin-top:14px"><button class="btn" data-dlx="cancel">Cancel</button><button class="btn pri" data-dlx="ok">Confirm</button></div></div>`;
  m.addEventListener('click',e=>{const x=e.target.getAttribute&&e.target.getAttribute('data-dlx');
    if(e.target===m||x==='cancel'){m.remove();return}
    if(x==='ok'){m.remove();if(run){run();return}btn.dataset.ok='1';btn.click();setTimeout(()=>{delete btn.dataset.ok},0)}});
  document.body.appendChild(m);m.querySelector('[data-dlx="ok"]').focus()}
function dlPartsFor(key,cat){
  const s0=S.session;
  if(s0.role==='judge'){const jid=s0.id;return key==='overall'?judgeOverall(jid,cat):key==='awards'?judgeAwards(jid,cat):judgeSheet(jid,cat,key)}
  return key==='street'||key==='pilgrims'?adminDance(cat,key):key==='overall'?adminOverall(cat):key==='awards'?adminAwards(cat):key==='deds'?adminDeds(cat):adminJDeds(cat)}
function openDlPicker(btn){
  const s0=S.session;
  if(s0&&s0.role==='admin'&&S.atab==='jsheet'&&S.cfg)return openJsPicker(btn);
  const ch=dlChoices();if(!ch)return false;
  const key=dlKey(btn);
  if(s0.role==='judge'){   /* judges: one plain confirmation, everything of theirs in one PDF */
    askDl(btn,`Download my Score sheet (${catName(ch.cat)} Category)`,async()=>{if(DLP)return;DLP={k:key,p:0,st:'run'};dlPaint();
      try{DLSEG=null;await downloadPdf(true,false)}catch(err){console.warn(err)}
      if(DLP&&DLP.st!=='done')dlReset()});
    return true}
  const pre=null;
  const m=document.createElement('div');m.className='modal dlpick';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');
  m.innerHTML=`<div class="panel"><h2 style="font-size:20px;color:#2b211c;margin-bottom:12px">${esc(ch.title||'Download')}</h2><div class="dlist"><label class="dlall"><input type="checkbox" data-dl="all"><span>${esc(ch.all)}</span></label>${ch.items.map(([k,n])=>`<label><input type="checkbox" data-dl="${k}"><span>${esc(n)}</span></label>`).join('')}</div>
  <div class="row" style="justify-content:flex-end;gap:8px;margin-top:14px"><button class="btn" data-dlx="cancel">Cancel</button><button class="btn pri" data-dlx="ok" disabled>Confirm</button></div></div>`;
  const boxes=()=>[...m.querySelectorAll('input[data-dl]')],one=k=>m.querySelector(`input[data-dl="${k}"]`);
  const sync=()=>{m.querySelector('[data-dlx="ok"]').disabled=!boxes().some(b=>b.checked)};
  if(pre)pre.forEach(k=>{one(k).checked=true});else{boxes().forEach(b=>b.checked=true)}
  m.addEventListener('change',e=>{const b=e.target;if(!b.dataset||!b.dataset.dl)return;
    if(b.dataset.dl==='all')boxes().forEach(x=>x.checked=b.checked);
    else one('all').checked=ch.items.every(([k])=>one(k).checked);
    sync()});
  m.addEventListener('click',async e=>{
    const x=e.target.getAttribute&&e.target.getAttribute('data-dlx');
    if(e.target===m||x==='cancel'){m.remove();return}
    if(x!=='ok')return;
    const all=one('all').checked,sel=ch.items.map(i=>i[0]).filter(k=>one(k).checked);
    m.remove();if(DLP)return;
    DLP={k:key,p:0,st:'run'};dlPaint();
    try{
      if(all){DLSEG=null;await downloadPdf(true,false)}
      else{
        for(let i=0;i<sel.length;i++){
          DLSEG={i,n:sel.length};
          const host=document.createElement('div');host.style.cssText='position:absolute;left:-99999px;top:0;width:1200px';
          host.innerHTML=dlPartsFor(sel[i],ch.cat);document.body.appendChild(host);
          host.querySelectorAll('table[data-sheet]').forEach(tb=>{const[c,d]=tb.dataset.sheet.split('|');refreshSheet(c,d,host)});
          const nm=ch.items.find(z=>z[0]===sel[i])[1].replace(' Scoresheet Only','');
          try{await downloadPdf2(`${catName(ch.cat)} Category · ${nm}`,host)}finally{host.remove()}
          if(i<sel.length-1)await dlWait(450)}}
    }catch(err){console.warn(err)}
    DLSEG=null;if(DLP&&DLP.st!=='done')dlReset()});
  document.body.appendChild(m);m.querySelector('[data-dlx="ok"]').focus();sync();return true}

function loadLib(src){return new Promise((res,rej)=>{const e=document.createElement('script');e.src=src;e.onload=res;e.onerror=()=>rej(new Error('load '+src));document.head.appendChild(e)})}
async function pdfLibs(){
  if(!(window.jspdf&&window.jspdf.jsPDF))await loadLib('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  if(!(window.jspdf&&window.jspdf.jsPDF.API.autoTable))await loadLib('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js')}
async function downloadPdf(all,both){
  const s0=S.session;
  all=!!all&&(s0.role==='judge'||(s0.role==='admin'&&(S.atab==='elem'||S.atab==='hs'||S.atab==='jsheet')));
  const cat=s0.role==='judge'?S.cat:S.atab==='jsheet'?S.jsc:S.atab;
  const jsh=s0.role==='admin'&&S.atab==='jsheet';
  const fin=s0.role==='judge'&&S.cat==='final';
  const fc=(S.share&&S.share.cats&&S.share.cats[S.fcat])?S.fcat:'elem';
  const ttl=all?(jsh?(both?'Judges Score Sheets · All Categories':`Judges Score Sheets · ${catName(S.jsc)} Category · All`):fin?(S.fall?'Overall Final Score · All':`Overall Final Score · ${catName(fc)} Category`):`${catName(cat)} Category · All`):viewTitle();
  let host=null;
  try{
    if(all||jsh){   /* Judges Score Sheet: always build exactly the sheets asked for, never scrape the page */
      host=document.createElement('div');host.style.cssText='position:absolute;left:-99999px;top:0;width:1200px';
      const jid=s0.id,jme=S.judges[jid]||{};
      const parts=jsh?(both?CATS.map(([k])=>k):[cat]).flatMap(ck=>(all?['street','pilgrims','awards']:[S.jsd]).flatMap(d=>judgeList().filter(j=>d==='awards'||does(j,d)).map(j=>d==='awards'?jsAwards(j,ck):jsSheet(j,ck,d)))):fin?CATS.filter(([k])=>S.share&&S.share.cats&&S.share.cats[k]&&(S.fall||k===fc)).flatMap(([k])=>['street','pilgrims','overall','awards','deds'].map(sb=>snapView(S.share,k,sb,''))):s0.role==='judge'?[...(does(jme,'street')?[judgeSheet(jid,cat,'street')]:[]),...(does(jme,'pilgrims')?[judgeSheet(jid,cat,'pilgrims')]:[]),...(jme.ded?[]:[judgeOverall(jid,cat),judgeAwards(jid,cat)])]
        :[adminDance(cat,'street'),adminDance(cat,'pilgrims'),adminOverall(cat),adminAwards(cat),adminDeds(cat),adminJDeds(cat)];
      host.innerHTML=parts.join('');document.body.appendChild(host);
      host.querySelectorAll('table[data-sheet]').forEach(t=>{const[c,d]=t.dataset.sheet.split('|');refreshSheet(c,d,host)})}
    await downloadPdf2(ttl,host||$app)}
  finally{if(host)host.remove()}}
async function downloadPdf2(ttl,root){
  await dlStep(6);
  try{await pdfLibs()}catch(e){console.warn(e);toast('Could not load the PDF tool. Check your connection.');dlReset();return}
  await dlStep(18);
  const {jsPDF}=window.jspdf;const doc=new jsPDF({orientation:'landscape',unit:'pt',format:S.paper==='long'?[612,936]:'a4'});
  const W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight(),M=32;
  const clean=t=>String(t||'').replace(/−/g,'-').replace(/\s+/g,' ').trim();
  const ev=S.cfg?S.cfg.event:'Street and Pilgrims Dance Competition';
  const me=S.session.role==='judge'?(S.judges[S.session.id]||{}):null;
  let y=M,first=true;
  const head=()=>{const hi=S.hdr.filter(Boolean);
    if(hi.length){const av=W-2*M,gp=8,sm=hi.reduce((a,i)=>a+i.w/i.h,0),hh=Math.min(113,(av-gp*(hi.length-1))/sm),tw=sm*hh+gp*(hi.length-1);let x=M+(av-tw)/2;
      hi.forEach(i=>{const w=i.w/i.h*hh;doc.addImage(i.d,i.d.startsWith('data:image/png')?'PNG':'JPEG',x,y,w,hh);x+=w+gp});y+=hh+22}
    doc.setFont('helvetica','bold');doc.setFontSize(13);doc.text(clean(ev),M,y);y+=15;
    doc.setFont('helvetica','normal');doc.setFontSize(10);doc.text(clean(ttl),M,y);y+=13;
    if(me&&me.fullName){doc.text('Judge: '+clean(me.fullName),M,y);y+=13}
    doc.setFontSize(8);doc.text('Printed '+new Date().toLocaleString(),M,y);y+=6;
    doc.setLineWidth(1);doc.line(M,y,W-M,y);y+=14};
  const sign=names=>{if(y>H-70){doc.addPage();y=M}y+=30;const n=names.length,gap=18,w=(W-2*M-gap*(n-1))/n;
    names.forEach((nm,i)=>{const x=M+i*(w+gap);doc.line(x,y,x+w,y);doc.setFont('helvetica','bold');doc.setFontSize(11);doc.text(clean(nm[0]),x+w/2,y+12,{align:'center'});doc.setFont('helvetica','italic');doc.setFontSize(9);doc.text(nm[1],x+w/2,y+24,{align:'center'})});doc.setFont('helvetica','normal');y+=36};
  head();
  const panels=[...root.querySelectorAll('.panel')].filter(p=>p.querySelector('table')&&!p.classList.contains('no-print'));
  for(let pi=0;pi<panels.length;pi++){const pan=panels[pi];await dlStep(18+Math.round(72*pi/Math.max(1,panels.length)));
    if((pan.classList.contains('jsheet')||pan.classList.contains('gavg'))&&!first){doc.addPage();y=M;head()}
    const h2=pan.querySelector('.head h2'),sub=pan.querySelector('.head p:not(.no-print)');
    if(h2){if(y>H-90){doc.addPage();y=M}doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text(clean(h2.textContent),M,y);y+=13}
    if(sub){doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.text(clean(sub.textContent),M,y);y+=10}
    pan.querySelectorAll('table').forEach(tb=>{
      const t=tb.closest('div:not(.scroll)')?.querySelector('h3');
      if(t&&pan.querySelectorAll('table').length>1){doc.setFont('helvetica','bold');doc.setFontSize(10);doc.text(clean(t.textContent),M,y+8);y+=14}
      doc.autoTable({html:tb,startY:y+4,theme:'grid',margin:{left:M,right:M,top:M,bottom:M},
        styles:{fontSize:8,cellPadding:3,halign:'center',valign:'middle',lineColor:[120,120,120],lineWidth:.4,textColor:0},
        headStyles:{fillColor:[225,225,225],textColor:0,fontStyle:'bold'},footStyles:{fillColor:[240,240,240],textColor:0},
        columnStyles:{0:{halign:'left',fontStyle:'bold',cellWidth:46,minCellWidth:46}},
        didParseCell:d=>{const el=d.cell.raw;if(el&&el.querySelector){const inp=el.querySelector('input');if(inp)d.cell.text=[inp.type==='checkbox'?(inp.checked?'X':''):inp.value]}
          d.cell.text=d.cell.text.map(x=>String(x).replace(/−/g,'-').replace(/\s+/g,' ').trim())}});
      y=doc.lastAutoTable.finalY+12});
    if(pan.classList.contains('jsheet')){const j=pan.querySelector('.head h2').textContent;sign([[j,'Judge signature']])}
    first=false}
  if(S.session.role==='admin'&&(S.atab==='elem'||S.atab==='hs'))sign(judgeList().map(j=>[j.fullName||j.username,'Judge '+j.n]).concat([['','Tabulator']]));
  if(S.session.role==='judge')sign([[(me&&(me.fullName||me.username))||'','Judge signature']]);
  /* judges' files end with who they are: J1_First_Last (DJ1_... for a deduction judge) */
  let who='';
  if(me){const nm=String(me.fullName||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'');
    who='-'+(me.ded?'DJ'+dedNo(me):'J'+me.n)+(nm?'_'+nm:'')}
  const fn='Voyadores-Tally-'+clean(ttl).replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'')+who+'.pdf';
  {const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(90);doc.text(COPY,W/2,H-14,{align:'center'})}}
  await dlStep(96);
  doc.save(fn);if(!DLSEG||DLSEG.i===DLSEG.n-1){dlDone();toast(DLSEG&&DLSEG.n>1?DLSEG.n+' PDFs downloaded':'PDF downloaded')}}

/* ---------- events ---------- */
document.addEventListener('submit',async e=>{
  if(e.target.id!=='loginForm')return;e.preventDefault();
  const u=document.getElementById('lu').value.trim(),p=document.getElementById('lp').value;
  const btn=document.getElementById('lbtn');btn.disabled=true;
  S.msg='';
  const FB=S.mode==='firebase',off=()=>!!(window.__net&&window.__net.offline);
  const enter=sess=>{S.session=sess;ls.set('tally.session',JSON.stringify(sess));S.cat='elem';S.sub='street';restart();render()};
  const hashOf=async(id)=>{try{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(device+'|'+id+'|'+p));return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('')}catch(err){return null}};
  try{
    if(u.toLowerCase()==='admin'||u.toLowerCase()===ADMIN_EMAIL){
      if(FB){if(off()){S.msg='You are offline. The tabulator must sign in with a connection.';render();return}await AUTH.adminIn(p);device=AUTH.uid();enter({role:'admin'});return}
      if(p===DEMO_PW){enter({role:'admin'});return}
      S.msg='Wrong username or password.';render();return}
    const find=()=>allJudges().find(x=>x.username.toLowerCase()===u.toLowerCase());
    const bad=j=>!j||(!FB&&pwOf(j)!==p);
    const refresh=async()=>{const snap=await db.collection('judges').get();const m={};snap.docs.forEach(d=>m[d.id]={...d.data(),id:d.id});S.judges=m;
      if(!FB){const sn=await db.collection('secrets').get();const s2={};sn.docs.forEach(d=>s2[d.id]=d.data());S.secrets=s2}};
    let j=find();
    if(bad(j)){
      try{await refresh()}catch(err){console.warn(err);if(!off()){S.msg='Could not reach the database: '+explainErr(err);render();return}}
      j=find()}
    if(bad(j)){S.msg=judgeList().length?'Wrong username or password.':'No judge accounts exist yet. Ask the tabulator to create them in Judges Setup.';render();return}
    if(FB&&AUTH.uid())device=AUTH.uid();
    const bound=ls.get('tally.bound');
    if(bound&&bound!==j.id){const bj=S.judges[bound];if(bj&&bj.claimedBy===device){S.msg=`This device is locked to ${bj.username}. It cannot sign in to another account.`;render();return}}
    if(off()){
      let ok=bound===j.id&&j.claimedBy===device;
      if(ok&&FB){let st=null;try{st=JSON.parse(ls.get('tally.pwh')||'null')}catch(err){}const h=await hashOf(j.id);ok=!!(st&&h&&st.id===j.id&&st.h===h)}
      if(ok){enter({role:'judge',id:j.id});return}
      S.msg='You are offline. A judge account must be signed in once with a connection before it can work offline.';render();return}
    if(FB){
      await AUTH.anon();device=AUTH.uid();
      try{await AUTH.verify(j.id,p)}catch(err){if(err&&err.code==='permission-denied'){S.msg=judgeList().length?'Wrong username or password.':'No judge accounts exist yet.';render();return}throw err}
      const cur=(await db.collection('judges').doc(j.id).get()).data()||{};
      if(cur.claimedBy&&cur.claimedBy!==device){S.msg='This account is already in use on another device. Ask the tabulator to release it.';render();return}
      if(!cur.claimedBy){try{await AUTH.claim(j.id)}catch(err){if(err&&err.code==='permission-denied'){S.msg='This account is already in use on another device. Ask the tabulator to release it.';render();return}throw err}}
      const h=await hashOf(j.id);if(h)ls.set('tally.pwh',JSON.stringify({id:j.id,h}));
    }else{
      const ref=db.collection('judges').doc(j.id);
      const lease=await ref.acquire({holder:device,ttlMs:4000});
      if(!lease.acquired){S.msg='Another sign-in is in progress. Try again in a few seconds.';render();return}
      const cur=(await ref.get()).data()||{};
      if(cur.claimedBy&&cur.claimedBy!==device){S.msg='This account is already in use on another device. Ask the tabulator to release it.';render();return}
      if(!cur.claimedBy)await ref.update({claimedBy:device,claimedAt:Date.now()});
    }
    ls.set('tally.bound',j.id);
    enter({role:'judge',id:j.id});
  }catch(err){console.warn(err);S.msg=off()?'You are offline. A judge account must be signed in once with a connection before it can work offline.':(FB&&/^auth\//.test(String(err&&err.code))&&!/network|too-many|operation|api-key/.test(String(err.code))?'Wrong username or password. (First time? Create the admin user in Firebase > Authentication.)':'Sign-in failed: '+explainErr(err));render()}
  finally{const b=document.getElementById('lbtn');if(b)b.disabled=false}
});

window.addEventListener('dberr',()=>{if(S.session)return;const u=document.getElementById('lu'),p=document.getElementById('lp');if(!u||(!u.value&&!p.value))render()});
document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-act]');if(!t)return;
  const a=t.dataset.act,v=t.dataset.v;
  if(a==='cat'&&v===S.cat&&!isPhone()){await toggleGroup('c|'+v)}
  else if(a==='cat'){await collapseOld('.subtree.lvl2',v!==S.cat);window.__col2={};window.__nohl2=true;window.__nohl=false;S.cat=v;if(v!=='final'){S.sub='street';S.call=true}else S.fall=true;render()}
  else if(a==='sub'){window.__nohl2=false;window.__nohl=false;S.sub=v;S.call=false;render()}
  else if(a==='fcat'){window.__nohl2=false;S.fcat=v;S.fsub='street';S.fall=false;S.fcall=true;render()}
  else if(a==='fsub'){window.__nohl2=false;S.fsub=v;S.fall=false;S.fcall=false;render()}
  else if(a==='sect'&&v!=='summary'&&v===sectOf(S.atab)&&!isPhone()){
    window.__col=window.__col||{};const open=!window.__col[v];window.__col[v]=open;
    if(open)collapseOld('.subtree.lvl1',true);render()}
  else if(a==='sect'){window.__col={};await collapseOld('.subtree.lvl1',true);window.__nohl=(v!=='summary');S.last=S.last||{};S.last[sectOf(S.atab)]=S.atab;S.atab=(S.last[v])||(v==='setup'?'setup':v==='summary'?'summary':'elem');if(v==='scores'&&(S.atab==='elem'||S.atab==='hs')){S.asub='street';S.aall=true}if(S.atab==='jsheet')S.jall=true;S.msg='';S.confirm=null;render()}
  else if(a==='atab'&&v===S.atab&&!window.__nohl&&!isPhone()){await toggleGroup('p|'+v)}
  else if(a==='atab'){await collapseOld('.subtree.lvl2',v!==S.atab);window.__col2={};window.__nohl2=true;window.__nohl=false;if(v==='jsheet')S.jall=true;if(v==='elem'||v==='hs'){S.asub='street';S.aall=true}S.atab=v;S.msg='';S.confirm=null;render()}
  else if(a==='asub'){window.__nohl2=false;window.__nohl=false;S.aall=false;S.asub=v;render()}
  else if(a==='jsc'){window.__nohl2=false;S.jsc=v;S.jall=true;render()}
  else if(a==='jsd'){window.__nohl2=false;S.jsd=v;S.jall=false;render()}
  else if(a==='paper'){S.paper=v;render();try{await db.doc('config/paper').set({size:v})}catch(err){console.warn(err)}}
  else if(a==='sumyear'){S.sumYear=v;render()}
  else if(a==='savearchive'){
    const y=Math.round(+(document.getElementById('sumy')||{}).value);
    if(!(y>=2000&&y<=2100)){toast('Enter a year between 2000 and 2100');return}
    if(!S.cfg){toast('Load the score sheet first');return}
    const snap=makeSnapshot(y);
    if(!CATS.some(([c])=>snap.cats[c].overall.some(r=>r.total>0))){toast('There are no scores to save yet');return}
    if(S.archive[y]&&!t.dataset.armed){t.dataset.armed=1;t.textContent=`Replace the saved ${y}? Press again to confirm`;setTimeout(()=>{if(t.isConnected){delete t.dataset.armed;t.textContent='Save current results to this year'}},4000);return}
    S.archive[y]=snap;S.sumYear=String(y);render();
    try{await db.collection('archive').doc(String(y)).set(snap);toast(`Results saved to ${y}`)}catch(err){console.warn(err);toast('Could not save. Try again.')}}
  else if(a==='delarchive'){
    if(!await askConfirm({title:`Delete ${v}?`,text:'The saved year and its results will be removed. This cannot be undone.',ok:'Delete'}))return;
    delete S.archive[v];S.sumYear=null;render();
    try{await db.collection('archive').doc(String(v)).delete();toast(`${v} deleted`)}catch(err){console.warn(err)}}
  else if(a==='hdrpick'){S.hslot=+v;const fi=document.getElementById('hdrfile');if(fi)fi.click()}
  else if(a==='hdrdel'){if(!await askConfirm({title:'Remove this image?',text:'The header image will be removed from the printed scoresheets.',ok:'Remove'}))return;S.hdr[+v]=null;render();try{await db.doc('config/hdr'+(+v+1)).delete()}catch(err){console.warn(err)}}
  else if(a==='download'){if(DLP)return;if(openDlPicker(t))return;if(!t.dataset.ok&&S.session&&S.session.role==='judge'&&S.cat==='final'){askDl(t);return}DLP={k:dlKey(t),p:0,st:'run'};dlPaint();try{await downloadPdf(v==='all'||v==='jall',v==='jall')}catch(err){console.warn(err)}if(DLP&&DLP.st!=='done')dlReset()}
  else if(a==='print'){const old=document.title;document.title='Voyadores Festival Tabulation - '+viewTitle();const back=()=>{document.title=old;window.removeEventListener('afterprint',back)};window.addEventListener('afterprint',back);window.print()}
  else if(a==='theme'){if(window.__thSwallow){window.__thSwallow=false;return}thClick()}
  else if(a==='install'){installApp()}
  else if(a==='logo'){if(S.intro!=='off')return;const ph=document.querySelector('.ina .lg'),lg=document.querySelector('.login');if(!ph||!lg)return;
    S.intro='back';const t=ph.getBoundingClientRect();
    const ov=document.createElement('button');ov.type='button';ov.className='introov go back';ov.appendChild(ph.cloneNode(true));ov.firstChild.removeAttribute('data-act');
    document.body.appendChild(ov);const big=ov.querySelector('.lg'),b=big.getBoundingClientRect();
    big.style.transformOrigin='0 0';big.animate([{transform:`translate(${t.left-b.left}px,${t.top-b.top}px) scale(${t.width/b.width})`},{transform:'translate(0px,0px) scale(1)'}],{duration:2600,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'});
    ph.style.visibility='hidden';lg.classList.add('hid','back');
    setTimeout(()=>{ov.remove();if(S.session)return;S.intro='on';render()},2650)}
  else if(a==='enter'){const ov=document.querySelector('.introov');if(!ov||S.intro!=='on')return;S.intro='go';
    const big=ov.querySelector('.lg'),ph=document.querySelector('.ina .lg');
    if(big&&ph){const b=big.getBoundingClientRect(),t=ph.getBoundingClientRect();const sc=t.width/b.width;
      big.style.transformOrigin='0 0';big.animate([{transform:'translate(0px,0px) scale(1)'},{transform:`translate(${t.left-b.left}px,${t.top-b.top}px) scale(${sc})`}],{duration:2600,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'})}
    ov.classList.add('go');const lg=document.querySelector('.login');if(lg)lg.classList.remove('hid');
    setTimeout(()=>{S.intro='off';const o=document.querySelector('.introov');if(o)o.remove();const p=document.querySelector('.ina.ph');if(p)p.classList.remove('ph');const l=document.querySelector('.ina .lg');if(l){l.setAttribute('data-act','logo');l.setAttribute('role','button');l.setAttribute('tabindex','0');l.setAttribute('aria-label','Show the big logo')}const u=document.getElementById('lu');if(u)u.focus()},2800)}
  else if(a==='logout'){S.intro='on';const wasAdmin=S.session&&S.session.role==='admin';S.session=null;ls.del('tally.session');S.msg='';unsubAll();S.scores={};S.deds={};S.awards={};if(AUTH&&wasAdmin){S.secrets={};try{await AUTH.out();await AUTH.anon();device=AUTH.uid()}catch(err){console.warn(err)}}startCommon();render()}
  else if(a==='loaddefaults'){await db.doc('config/main').set(defaultCfg());toast('Festival defaults loaded')}
  else if(a==='addjcrit'){(S.draft.jcrit[v]=S.draft.jcrit[v]||[]).push({n:'New criterion',max:5});render()}
  else if(a==='deljcrit'){if(!await askConfirm({title:'Remove this criterion?',text:'It will be taken out of the scoresheet when you save.',ok:'Remove'}))return;const[k,i]=v.split('|');S.draft.jcrit[k].splice(+i,1);render()}
  else if(a==='makeded'){const el=document.getElementById('djn'),n=Math.max(1,Math.min(30,+(el&&el.value)||1));
    const jobs=[];for(let k=1;k<=n;k++){const id=k===1?'jd':'jd'+k;if(!S.judges[id]){jobs.push(db.collection('secrets').doc(id).set({pw:newPw()}));jobs.push(db.collection('judges').doc(id).set({n:0,ded:true,username:k===1?'Deduction':'Deduction '+k,claimedBy:null,street:true,pilgrims:true}))}}
    await Promise.all(jobs);toast(`${n} deduction judge account${n>1?'s':''} ready`);render()}
  else if(a==='addded'){const ids=new Set(dedJudges().map(x=>x.id));let k=1;while(ids.has(k===1?'jd':'jd'+k))k++;const id=k===1?'jd':'jd'+k;
    await db.collection('secrets').doc(id).set({pw:newPw()});await db.collection('judges').doc(id).set({n:0,ded:true,username:k===1?'Deduction':'Deduction '+k,claimedBy:null,street:true,pilgrims:true});toast('Deduction judge added');render()}
  else if(a==='applyded'){
    const ns=Math.max(0,+document.getElementById('dns').value||0),np=Math.max(0,+document.getElementById('dnp').value||0);
    const loss=[];dedJudges().forEach((j,i)=>{[['street',ns],['pilgrims',np]].forEach(([d,n])=>{if(i+1>n&&does(j,d)){const c=countScores(j.id,d);if(c)loss.push(`${jlabel(j)} ${SUBN[d]} (${c})`)}})});
    if(loss.length){S.confirm={text:`Applying this clears scores already entered: ${loss.join(', ')}.`,run:()=>applyDedAssign(ns,np)};render()}
    else await applyDedAssign(ns,np)}
  else if(a==='addcrit'){S.draft.criteria[v].push({n:'New criterion',max:5});render()}
  else if(a==='adddd'){S.draft.deductions[v].push({id:'n'+Date.now().toString(36),n:'New deduction',pts:1});render()}
  else if(a==='addaward'){S.draft.awards.push({id:'a'+Date.now().toString(36),n:'New award'});render()}
  else if(a==='delaward'){if(!await askConfirm({title:'Remove this award?',text:'It will be taken out of the scoresheet when you save.',ok:'Remove'}))return;S.draft.awards.splice(+v,1);render()}
  else if(a==='deldd'){if(!await askConfirm({title:'Remove this deduction?',text:'It will be taken out of the scoresheet when you save.',ok:'Remove'}))return;const[k,i]=v.split('|');S.draft.deductions[k].splice(+i,1);render()}
  else if(a==='delcrit'){if(!await askConfirm({title:'Remove this criterion?',text:'It will be taken out of the scoresheet when you save.',ok:'Remove'}))return;const[k,i]=v.split('|');S.draft.criteria[k].splice(+i,1);render()}
  else if(a==='savecfg'){
    const d=S.draft;d.weights.street=+d.weights.street||0;d.weights.pilgrims=+d.weights.pilgrims||0;
    d.jcrit=d.jcrit||{street:[],pilgrims:[]};['street','pilgrims'].forEach(k=>{d.criteria[k].forEach(c=>c.max=+c.max||0);d.deductions[k].forEach(x=>x.pts=+x.pts||0);d.jcrit[k]=(d.jcrit[k]||[]).map(x=>({n:(x.n||'').trim()||'Deduction',max:+x.max||0}))});
    CATS.forEach(([k])=>d.contingents[k]=Math.max(0,Math.min(40,+d.contingents[k]||0)));
    d.awards=d.awards.map(a=>({id:a.id,n:(a.n||'').trim()||'Award'}));
    const keep=new Set(d.awards.map(a=>a.id));
    const gone=Object.keys(S.awards).filter(k=>!keep.has(k.split('__')[2]));
    await Promise.all(gone.map(k=>db.collection('awards').doc(k).delete()));
    await db.doc('config/main').set(d);toast('Score sheet published to judges')}
  else if(a==='clearscores'){
    if(!await askConfirm({title:'Clear all scores?',text:'Every judge\'s scores, ranks and deductions will be erased. This cannot be undone.',ok:'Clear everything'}))return;
    for(const coll of ['scores','deductions','awards']){const snap=await db.collection(coll).get();await Promise.all(snap.docs.map(d=>db.collection(coll).doc(d.id).delete()))}
    S.scores={};S.deds={};S.awards={};toast('All scores cleared');render()}
  else if(a==='backup'){try{await doBackup()}catch(err){console.warn(err);toast('Backup failed: '+explainErr(err))}}
  else if(a==='changepw'){
    const cur=document.getElementById('cpcur').value,n1=document.getElementById('cpnew').value,n2=document.getElementById('cpnew2').value;
    if(n1.length<8){toast('Use at least 8 characters');return}
    if(n1!==n2){toast('The two new passwords do not match');return}
    try{await AUTH.changePw(cur,n1);['cpcur','cpnew','cpnew2'].forEach(i=>{document.getElementById(i).value=''});toast('Admin password changed')}catch(err){console.warn(err);toast(/invalid-credential|wrong-password/.test(String(err&&err.code))?'Current password is wrong':explainErr(err))}}
  else if(a==='makejudges'){
    const n=Math.max(1,Math.min(30,+document.getElementById('jn').value||0));
    const have=judgeList();
    const jobs=[];for(let i=1;i<=n;i++){const id='j'+i;if(!S.judges[id]){jobs.push(db.collection('secrets').doc(id).set({pw:newPw()}));jobs.push(db.collection('judges').doc(id).set({n:i,username:'Judge'+i,claimedBy:null,street:true,pilgrims:true}))}}await Promise.all(jobs);
    const extra=have.filter(j=>j.n>n);
    S.msg=extra.length?`${extra.length} account(s) above ${n} were kept. Delete them below if you do not need them.`:'';
    toast(`${n} judge accounts ready`);render()}
  else if(a==='applycounts'){
    const ns=Math.max(0,+document.getElementById('ns').value||0),np=Math.max(0,+document.getElementById('np').value||0);
    const loss=[];judgeList().forEach(j=>{[['street',ns],['pilgrims',np]].forEach(([d,n])=>{if(j.n>n&&does(j,d)){const c=countScores(j.id,d);if(c)loss.push(`${jlabel(j)} ${SUBN[d]} (${c})`)}})});
    if(loss.length){S.confirm={text:`Applying this clears scores already entered: ${loss.join(', ')}.`,run:()=>applyAssign(ns,np)};render()}
    else await applyAssign(ns,np)}
  else if(a==='confirmyes'){const f=S.confirm&&S.confirm.run;S.confirm=null;render();if(f)await f()}
  else if(a==='confirmno'){S.confirm=null;render()}
  else if(a==='releasekeep'){await db.collection('judges').doc(v).update({claimedBy:null,claimedAt:null});toast('Released. Scores and name kept.');render()}
  else if(a==='release'){
    if(!await askConfirm({title:'Release this judge?',text:'The judge\'s device is unlocked and their entered scores are cleared. This cannot be undone.',ok:'Release & clear'}))return;
    await releaseJudge(v)}
  else if(a==='deljudge'){
    if(!await askConfirm({title:'Delete this judge?',text:'The judge account and its password are removed. This cannot be undone.',ok:'Delete'}))return;
    await db.collection('judges').doc(v).delete();await db.collection('secrets').doc(v).delete();toast('Judge deleted')}
});

document.addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset.cell){
    const[g,ci]=t.dataset.cell.split('|');const c=S.cat,d=S.sub,j=S.session.id,max=+t.dataset.max;
    if(!does(S.judges[j]||{},d))return;
    let val=t.value===''?null:+t.value;
    if(val!==null&&(val<0||val>max||isNaN(val))){t.value='';val=null;t.classList.add('bad');setTimeout(()=>t.classList.remove('bad'),700)}
    else t.classList.remove('bad');
    const id=sid(j,c,d);
    const doc=S.scores[id]||(S.scores[id]={judge:j,cat:c,dance:d,v:{}});
    doc.v[g]=doc.v[g]||{};if(val===null)delete doc.v[g][ci];else doc.v[g][ci]=val;
    refreshSheet(c,d);queueSet('scores',id,()=>S.scores[id],id);
  }
  else if(t.dataset.award){
    const[a,c,g]=t.dataset.award.split('|');const j=S.session.id,n=nG(c);
    const id=`${j}__${c}__${a}`;const doc=S.awards[id]||(S.awards[id]={judge:j,cat:c,award:a,ranks:{}});
    const val=t.value===''?null:Math.round(+t.value);
    if(val===null)delete doc.ranks[g];else doc.ranks[g]=val;
    const ranks=[];for(let k=1;k<=n;k++)ranks.push(doc.ranks[k]||null);
    document.querySelectorAll(`[data-award^="${a}|${c}|"]`).forEach((inp,i)=>{if(inp.tagName==='SELECT'){inp.innerHTML=rankOpts(ranks,i,n);const bt=inp.nextElementSibling;if(bt){bt.textContent=ranks[i]||'\u2014';bt.classList.toggle('bad',!!ranks[i]&&(ranks.filter(x=>x===ranks[i]).length>1||ranks[i]>n))}}const r=ranks[i];inp.classList.toggle('bad',!!r&&(ranks.filter(x=>x===r).length>1||r>n||r<1))});
    const note=document.getElementById(`aw-${a}-${c}`);if(note)note.textContent=awardNote(ranks,n);
    S.pending[id]=1;queueSet('awards',id,()=>S.awards[id],id);
    setTimeout(()=>{},0);
  }
  else if(S.draft){
    if(t.dataset.ev!==undefined)S.draft.event=t.value;
    else if(t.dataset.ct)S.draft.contingents[t.dataset.ct]=t.value;
    else if(t.dataset.w){const k=t.dataset.w,o=k==='street'?'pilgrims':'street';let v=Math.round((+t.value||0)*100)/100;if(v<0)v=0;if(v>100){v=100;t.value=100}
      S.draft.weights[k]=t.value===''?'':v;const ov=Math.round((100-(+v||0))*100)/100;S.draft.weights[o]=ov;const oi=document.getElementById('w-'+o);if(oi)oi.value=ov;updateSums()}
    else if(t.dataset.cn){const[k,i]=t.dataset.cn.split('|');S.draft.criteria[k][+i].n=t.value}
    else if(t.dataset.an){S.draft.awards[+t.dataset.an].n=t.value}
    else if(t.dataset.dn){const[k,i]=t.dataset.dn.split('|');S.draft.deductions[k][+i].n=t.value}
    else if(t.dataset.dp){const[k,i]=t.dataset.dp.split('|');S.draft.deductions[k][+i].pts=t.value}
    else if(t.dataset.jn){const[k,i]=t.dataset.jn.split('|');S.draft.jcrit[k][+i].n=t.value}
    else if(t.dataset.jm){const[k,i]=t.dataset.jm.split('|');S.draft.jcrit[k][+i].max=t.value}
    else if(t.dataset.cm){const[k,i]=t.dataset.cm.split('|');S.draft.criteria[k][+i].max=t.value;updateSums()}
  }
});

document.addEventListener('change',async e=>{
  const t=e.target;
  if(t.dataset.share!==undefined){
    if(t.checked&&!S.cfg){t.checked=false;toast('Load the score sheet first');return}
    const on=t.checked;S.share={...(S.share||{}),on};
    try{
      if(on){const snap=shareSnapshot();shareLast=JSON.stringify(snap);await db.doc('config/share').set({...snap,at:Date.now()});toast('Overall scores shared with judges')}
      else{shareLast='';await db.doc('config/share').set({on:false});toast('Sharing stopped')}
    }catch(err){console.warn(err);toast('Could not update sharing. Try again.')}
    return}
  if(t.id==='hdrfile'){const f=t.files&&t.files[0];const i=S.hslot;t.value='';if(!f||i==null)return;
    try{const o=await compressImg(f);S.hdr[i]=o;S.msg='';render();await db.doc('config/hdr'+(i+1)).set(o);toast('Image '+(i+1)+' saved')}
    catch(err){console.warn(err);S.msg='That image could not be used. Try a PNG or JPG file.';render()}
    return}
  if(t.dataset.ded){
    const[c,d,g,i]=t.dataset.ded.split('|');const id=`${c}__${d}`;
    const doc=S.deds[id]||(S.deds[id]={d:{}});doc.d=doc.d||{};doc.d[g]=doc.d[g]||{};
    if(t.checked)doc.d[g][i]=1;else delete doc.d[g][i];
    const cellEl=document.querySelector(`[data-dt="${c}|${d}|${g}"]`);if(cellEl)cellEl.textContent=dedPts(c,d,+g)||'';
    await db.collection('deductions').doc(id).set(doc);toast('Deduction saved');
  }
  else if(t.dataset.jdance){const[id,d]=t.dataset.jdance.split('|');const on=t.checked;
    if(!on){const n=countScores(id,d);if(n>0){t.checked=true;const j=S.judges[id]||{};S.confirm={text:`${jlabel(j)} has ${n} ${SUBN[d]} score${n>1?'s':''} entered. Unassigning clears them.`,run:()=>setAssign(id,d,false)};render();return}}
    await setAssign(id,d,on)}
  else if(t.dataset.jname!==undefined){
    const val=t.value.trim();await db.collection('judges').doc(S.session.id).update({fullName:val});toast('Name saved')}
  else if(t.dataset.ju||t.dataset.jp){
    const id=t.dataset.ju||t.dataset.jp,f=t.dataset.ju?'username':'password',val=t.value.trim();
    if(!val){toast('This field cannot be empty');render();return}
    if(f==='username'&&allJudges().some(j=>j.id!==id&&j.username.toLowerCase()===val.toLowerCase())){toast('Another judge already has that username');render();return}
    if(f==='password')await db.collection('secrets').doc(id).set({pw:val});else await db.collection('judges').doc(id).update({[f]:val});toast('Saved')}
});

/* ---------- boot ---------- */
/* ---------- storage backends ----------
   1) claude.ai artifact: built-in shared database.
   2) GitHub Pages or any host: Firebase Firestore. Paste your web app config below.
   3) No config: demo mode that keeps data in this browser only. */
const FIREBASE_CONFIG={apiKey:"AIzaSyBIwQO-sh2h_dhM4_lrkJb1BsBmxPMhMV0",authDomain:"voyadores-tally.firebaseapp.com",projectId:"voyadores-tally",storageBucket:"voyadores-tally.firebasestorage.app",messagingSenderId:"303764231041",appId:"1:303764231041:web:69fee2d172c7f966774e80"};
/* Example:
const FIREBASE_CONFIG={apiKey:"...",authDomain:"...",projectId:"...",appId:"..."};
*/
function loadScript(src){return new Promise((res,rej)=>{const e=document.createElement('script');e.src=src;e.onload=res;e.onerror=rej;document.head.appendChild(e)})}
async function firebaseDb(){
  const v='10.12.2',base=`https://www.gstatic.com/firebasejs/${v}/`;
  await loadScript(base+'firebase-app-compat.js');
  await Promise.all([loadScript(base+'firebase-auth-compat.js'),loadScript(base+'firebase-firestore-compat.js')]);
  firebase.initializeApp(FIREBASE_CONFIG);
  const auth=firebase.auth(),fs=firebase.firestore();
  try{await fs.enablePersistence({synchronizeTabs:true})}catch(e){console.warn('offline storage unavailable',e&&e.code)}
  /* offline banner: offline = browser says so; pending = writes not yet confirmed by the server */
  const net=window.__net=window.__net||{offline:typeof navigator!=='undefined'&&navigator.onLine===false,pending:0,had:false};
  net.offline=navigator.onLine===false||net.offline;
  const evt=n=>window.dispatchEvent(new Event(n));
  /* a phone can say "online" while the wifi has no internet, so also ask Google's servers every few seconds */
  async function probe(){
    let ok=navigator.onLine!==false;
    if(ok){try{const ac=new AbortController(),t=setTimeout(()=>ac.abort(),6000);await fetch('https://firestore.googleapis.com/?_='+Date.now(),{mode:'no-cors',cache:'no-store',signal:ac.signal});clearTimeout(t)}catch(e){ok=false}}
    if(net.offline===!ok)return;
    if(!ok)net.had=net.had||net.pending>0;
    net.offline=!ok;evt('netchange');
    if(ok&&!net.pending&&net.had){net.had=false;evt('synced')}}
  window.addEventListener('online',()=>{probe()});
  window.addEventListener('offline',()=>{net.offline=true;evt('netchange')});
  setInterval(probe,8000);setTimeout(probe,1500);evt('netchange');
  function track(p){
    net.pending++;if(net.offline)net.had=true;evt('netchange');
    p.then(()=>{net.pending--;evt('netchange');if(!net.pending&&net.had){net.had=false;evt('synced')}},
      e=>{net.pending--;evt('netchange');console.warn('write failed',e);window.dispatchEvent(new CustomEvent('writefail',{detail:e}))})}
  const clean=x=>JSON.parse(JSON.stringify(x));
  const docRef=r=>({id:r.id,
    get:()=>r.get(),
    async set(x){track(r.set(clean(x)))},
    async update(x){track(r.update(clean(x)))},
    async delete(){track(r.delete())},
    async acquire(){return{acquired:true}},
    onSnapshot:(n,e)=>r.onSnapshot(n,e)});
  const query=q=>({where:(f,o,x)=>query(q.where(f,o,x)),get:()=>q.get(),onSnapshot:(n,e)=>q.onSnapshot(n,e)});
  const timeout=(p,ms)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(Object.assign(new Error('timeout'),{code:'unavailable'})),ms))]);
  const A={
    ready:()=>new Promise(r=>{const off=auth.onAuthStateChanged(u=>{off();r(u)})}),
    uid:()=>auth.currentUser&&auth.currentUser.uid,
    isAdmin:()=>{const u=auth.currentUser;return !!u&&!u.isAnonymous&&u.email===ADMIN_EMAIL},
    async anon(){if(!auth.currentUser)await auth.signInAnonymously();return auth.currentUser.uid},
    async adminIn(pw){await timeout(auth.signInWithEmailAndPassword(ADMIN_EMAIL,pw),15000)},
    async out(){await auth.signOut()},
    async changePw(cur,nw){const u=auth.currentUser;await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(ADMIN_EMAIL,cur));await u.updatePassword(nw)},
    /* step 1: prove the password (rules compare it with the secret). step 2: take the account if it is free. */
    async verify(j,pw){await timeout(fs.doc('devices/'+auth.currentUser.uid).set({judge:j,pw,t:Date.now()}),15000)},
    async claim(j){await timeout(fs.doc('judges/'+j).update({claimedBy:auth.currentUser.uid,claimedAt:Date.now()}),15000)}
  };
  return{auth:A,db:{collection:n=>({...query(fs.collection(n)),doc:id=>docRef(fs.collection(n).doc(id))}),doc:p=>docRef(fs.doc(p))}};
}
function explainErr(e){
  const c=String((e&&e.code)||''),m=String((e&&e.message)||e||'');
  if(c==='permission-denied')return'Firebase refused this request. Publish firestore.rules in Firebase (Firestore Database > Rules) as described in the setup guide.';
  if(/operation-not-allowed|admin-restricted/.test(c))return'Turn on Anonymous and Email/Password sign-in in Firebase (Authentication > Sign-in method).';
  if(/wrong-password|invalid-credential|user-not-found|invalid-login/.test(c))return'Wrong username or password.';
  if(c==='auth/too-many-requests')return'Too many attempts. Wait a few minutes and try again.';
  if(/network-request-failed|unavailable/.test(c)||/Failed to fetch|NetworkError|Load failed|timeout/i.test(m))return'Could not reach Firebase. Check the internet connection.';
  if(/api-key|invalid-api/.test(c))return'The Firebase config pasted into this page is not valid.';
  if(c==='auth/requires-recent-login')return'Please sign out, sign in again and retry.';
  if(c==='auth/weak-password')return'Use a longer password (at least 8 characters).';
  return m||'Unknown error';}
function localDb(){
  const KEY='tally.local';const subs=[];
  const load=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch(e){return{}}};
  const save=d=>{try{localStorage.setItem(KEY,JSON.stringify(d))}catch(e){}};
  const notify=()=>subs.slice().forEach(f=>f());
  window.addEventListener('storage',e=>{if(e.key===KEY)notify()});
  const snapOf=(coll,id)=>{const v=(load()[coll]||{})[id];return{id,exists:v!==undefined,data:()=>v===undefined?undefined:JSON.parse(JSON.stringify(v))}};
  const docRef=(coll,id)=>({id,
    async get(){return snapOf(coll,id)},
    async set(v){const d=load();(d[coll]=d[coll]||{})[id]=JSON.parse(JSON.stringify(v));save(d);notify()},
    async update(v){const d=load();const cur=(d[coll]||{})[id];if(cur===undefined)throw new Error('missing');Object.assign(cur,JSON.parse(JSON.stringify(v)));save(d);notify()},
    async delete(){const d=load();if(d[coll])delete d[coll][id];save(d);notify()},
    async acquire(){return{acquired:true}},
    onSnapshot(next){const f=()=>next(snapOf(coll,id));subs.push(f);setTimeout(f,0);return()=>{const i=subs.indexOf(f);if(i>=0)subs.splice(i,1)}}});
  const query=(coll,flt)=>{const docs=()=>Object.keys(load()[coll]||{}).map(id=>snapOf(coll,id)).filter(s=>!flt||s.data()[flt[0]]===flt[2]);
    return{where:(f,o,v)=>query(coll,[f,o,v]),async get(){return{docs:docs()}},
      onSnapshot(next){const f=()=>next({docs:docs()});subs.push(f);setTimeout(f,0);return()=>{const i=subs.indexOf(f);if(i>=0)subs.splice(i,1)}}}};
  const coll=n=>({...query(n),doc:id=>docRef(n,id)});
  return{collection:coll,doc:p=>{const[c,i]=p.split('/');return docRef(c,i)}};
}
async function getBackend(){
  try{if(window.claude&&claude.use){const d=await claude.use('db');if(d)return{db:d,mode:'claude'}}}catch(e){}
  if(FIREBASE_CONFIG){const f=await firebaseDb();return{db:f.db,auth:f.auth,mode:'firebase'}}
  return{db:localDb(),mode:'local'}
}
async function boot(){
  let b;
  try{b=await getBackend()}catch(err){console.warn(err);$app.innerHTML='<div class="login"><div class="ina"><div class="msg bad">Could not start: '+esc(explainErr(err))+'</div><p class="hint">Check the Firebase config in this page and the internet connection, then reload.</p></div></div>';return}
  db=b.db;AUTH=b.auth||null;S.mode=b.mode;
  if(AUTH){try{const u=await AUTH.ready();if(!u)await AUTH.anon()}catch(e){console.warn(e)}device=AUTH.uid()||device}
  try{const raw=ls.get('tally.session');if(raw)S.session=JSON.parse(raw)}catch(e){}
  if(AUTH&&S.session&&((S.session.role==='admin')!==AUTH.isAdmin())){S.session=null;ls.del('tally.session')}
  startCommon();startRole();render();
}
boot();
})();
