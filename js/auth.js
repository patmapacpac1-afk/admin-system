/* Login (Supabase Auth), roles, barangay scope and delete-approval notifications.
   Load AFTER supabase-sync.js and BEFORE the page's own scripts.
   Accounts are created ONLY in the Supabase dashboard (Authentication > Users). There is no sign-up here.
   Role of a user = app_metadata.role in Supabase ("admin" | "reader" | "maint"). No role set = admin.
   A reader's barangays = app_metadata.brgys (a list of names). Edit ROLES below to change who may open what. */
(function () {
'use strict';
const SB_URL='https://lnokpwsvctavfrtwexec.supabase.co', SB_KEY='sb_publishable_IVC4wI1uvtVrlw2LgvgI-Q_A1mqXYKB';  /* same project as supabase-sync.js; the publishable key is meant to be public */
const SBK='sb-'+SB_URL.replace(/^https?:\/\//,'').split('.')[0]+'-auth-token';   /* where supabase-js keeps the session */
const NK='wm_notifs_v1';
const ROLES={
 admin:{label:'Admin',pages:['index','municipal','inventory'],home:'index.html'},
 reader:{label:'Meter Reader',pages:['municipal'],home:'municipal.html',scoped:true,approval:true},
 maint:{label:'Maintenance',pages:['index'],home:'index.html',approval:true}
};
const KINDS={subscriber:['wm_subscribers_v1','Water Meter subscriber'],complaint:['wm_complaints_v1','complaint'],municipal:['wm_municipal_v1','Municipal subscriber']};
const PAGE=((location.pathname.split('/').pop()||'index.html').replace(/\.html$/,''))||'index';

const rd=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}};
const wr=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const arr=k=>{const a=rd(k,[]);return Array.isArray(a)?a:[]};
const notifs=()=>arr(NK);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const nkB=s=>String(s||'').toUpperCase().replace(/\b(BRGY|BARANGAY|BGY)\b\.?/g,' ').replace(/\bIII\b/g,'3').replace(/\bII\b/g,'2').replace(/\bI\b/g,'1').replace(/[^A-Z0-9Ñ]+/g,'');

/* ---------- Supabase Auth ---------- */
let sb=null;
try{if(window.supabase)sb=window.supabase.createClient(SB_URL,SB_KEY,{auth:{storageKey:SBK,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}})}catch(e){console.warn('[auth] could not start Supabase Auth',e)}
const roleOf=u=>{const r=u&&u.app_metadata&&u.app_metadata.role;return ROLES[r]?r:'admin'};
const toMe=u=>({id:u.id,username:u.email||u.id,name:(u.user_metadata&&(u.user_metadata.name||u.user_metadata.full_name))||String(u.email||'User').split('@')[0],role:roleOf(u),brgys:Array.isArray(u.app_metadata&&u.app_metadata.brgys)?u.app_metadata.brgys:[]});
const saved=()=>{try{const s=JSON.parse(localStorage.getItem(SBK));return s&&s.user&&(s.access_token||s.refresh_token)?s:null}catch(e){return null}};
const dropSession=()=>{try{localStorage.removeItem(SBK)}catch(e){}};
const dead=e=>!!e&&((e.status>=400&&e.status<500&&e.status!==429)||e.name==='AuthSessionMissingError');

/* The page is opened from the saved session straight away (no flash of the page for logged-out visitors);
   verify() then asks Supabase whether that session is still good. */
const sess=saved();
const me=sess?toMe(sess.user):null;
function verify(){
 if(!sb)return Promise.resolve(!!me);
 return sb.auth.getUser().then(r=>{if(r.error&&dead(r.error)){dropSession();return false}return true},()=>true)}   /* offline: keep going */
async function logout(){
 try{if(sb)await Promise.race([sb.auth.signOut({scope:'local'}),new Promise(r=>setTimeout(r,2500))])}catch(e){}   /* 'local' = only this browser, not everyone sharing the account */
 dropSession();location.replace('login.html')}
function bounce(to){try{window.stop()}catch(e){}document.documentElement.style.visibility='hidden';location.replace(to);throw new Error('auth: redirecting')}

if(PAGE!=='login'){
 if(!me)bounce('login.html'+(PAGE==='index'?'':'?next='+encodeURIComponent(PAGE+'.html')));
 if(!ROLES[me.role].pages.includes(PAGE))bounce(ROLES[me.role].home);
 verify().then(ok=>{if(!ok)location.replace('login.html')});
 if(sb)sb.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT'){dropSession();location.replace('login.html')}});
}

const role=me&&me.role, R=role&&ROLES[role];
const isAdmin=role==='admin';
const inScope=b=>!R||!R.scoped||(me.brgys||[]).some(x=>nkB(x)===nkB(b));

/* ---------- delete requests / notifications ---------- */
const pending=()=>notifs().filter(n=>n.status==='pending');
function requestDelete(o){           /* o: {kind, id, label, detail} */
 const all=notifs();
 if(all.some(n=>n.status==='pending'&&n.kind===o.kind&&n.recId===o.id)){toast('A delete request for this record is already waiting for the Admin.','#d97706');return false}
 all.unshift({id:uid(),type:'delete',kind:o.kind,recId:o.id,label:o.label||'',detail:o.detail||'',by:me.username,byName:me.name,role:me.role,at:new Date().toISOString(),status:'pending'});
 wr(NK,all.slice(0,400));badge();
 toast('🔔 Delete request sent to the Admin. The record stays until it is confirmed.','#0e7fc0');return true}

function execDelete(n){
 const k=KINDS[n.kind];if(!k)return;
 wr(k[0],arr(k[0]).filter(x=>x.id!==n.recId));
 if(n.kind==='municipal'){const c=rd('wm_cards_v1',{});if(c&&c[n.recId]){delete c[n.recId];wr('wm_cards_v1',c)}}}
function decide(nid,ok){
 if(!isAdmin)return;
 const all=notifs(),n=all.find(x=>x.id===nid);if(!n||n.status!=='pending')return;
 if(ok)execDelete(n);
 n.status=ok?'approved':'rejected';n.decidedAt=new Date().toISOString();
 wr(NK,all);
 try{sessionStorage.setItem('wm_flash',JSON.stringify({m:ok?'✔ Deleted: '+n.label:'✖ Kept: '+n.label+' (not deleted)',reopen:1}))}catch(e){}
 location.reload()}                  /* reload so the page does not save its old copy of the data back */

/* ---------- small UI helpers ---------- */
function toast(t,c){
 let e=document.getElementById('toast');
 if(!e){e=document.createElement('div');e.id='toast';document.body.appendChild(e)}
 e.textContent=t;e.style.background=c||'#0e7fc0';e.style.display='block';clearTimeout(e._t);e._t=setTimeout(()=>e.style.display='none',4200)}
const ago=iso=>{const s=(Date.now()-new Date(iso))/1000;return s<60?'just now':s<3600?Math.floor(s/60)+' min ago':s<86400?Math.floor(s/3600)+' hr ago':new Date(iso).toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'})};

function badge(){
 const el=document.getElementById('ubN');if(!el)return;
 const n=isAdmin?pending().length:notifs().filter(x=>x.by===me.username&&x.status!=='pending'&&!x.seen).length;
 el.textContent=n;el.style.display=n?'':'none'}

function card(n,admin){
 const who=admin?`<b>${esc(n.byName||n.by)}</b> <small>(${esc((ROLES[n.role]||{}).label||n.role)})</small> wants to delete a ${esc(KINDS[n.kind]?KINDS[n.kind][1]:n.kind)}`:`Delete request: ${esc(KINDS[n.kind]?KINDS[n.kind][1]:n.kind)}`;
 const st=n.status==='pending'?'<span class="nbd p">⏳ Waiting</span>':n.status==='approved'?'<span class="nbd a">✔ Deleted</span>':'<span class="nbd r">✖ Kept</span>';
 return `<div class="nc"><div class="nct">${who}${st}</div><div class="ncl">${esc(n.label)}</div>${n.detail?`<small>${esc(n.detail)}</small>`:''}<small>${ago(n.at)}${n.decidedAt?' · decided '+ago(n.decidedAt):''}</small>
 ${admin&&n.status==='pending'?`<div class="row"><button class="d" data-no="${n.id}">✔ Confirm delete</button><button data-keep="${n.id}">✖ Don't delete</button></div>`:''}</div>`}

function panel(open){
 let p=document.getElementById('authPanel');
 if(!p){p=document.createElement('div');p.id='authPanel';p.addEventListener('mousedown',e=>{if(e.target===p)p.classList.remove('on')});
  p.addEventListener('click',e=>{const t=e.target;if(t.id==='apx')p.classList.remove('on');if(t.dataset.no)decide(t.dataset.no,true);if(t.dataset.keep)decide(t.dataset.keep,false)});
  document.body.appendChild(p)}
 const all=notifs(),mine=isAdmin?all:all.filter(n=>n.by===me.username),wait=mine.filter(n=>n.status==='pending'),done=mine.filter(n=>n.status!=='pending').slice(0,25);
 p.innerHTML=`<div class="apbox"><div class="row" style="justify-content:space-between"><h2>🔔 Notifications</h2><button id="apx">✕</button></div>
  <p class="apsub">${isAdmin?'Delete requests from the Meter Readers and Maintenance. Nothing is deleted until you confirm it.':'Your delete requests. The Admin must confirm each one.'}</p>
  <h3>${isAdmin?'Waiting for your decision':'Waiting for the Admin'} (${wait.length})</h3>${wait.map(n=>card(n,isAdmin)).join('')||'<div class="apempty">No requests waiting.</div>'}
  <h3>Recent</h3>${done.map(n=>card(n,isAdmin)).join('')||'<div class="apempty">Nothing yet.</div>'}</div>`;
 p.classList.add('on');
 if(!isAdmin){const a=notifs();let ch=0;a.forEach(n=>{if(n.by===me.username&&n.status!=='pending'&&!n.seen){n.seen=true;ch=1}});if(ch){wr(NK,a);badge()}}}

function buildUI(){
 document.body.classList.add('role-'+role);
 document.querySelectorAll('[data-roles]').forEach(el=>{if(!el.dataset.roles.split(/\s+/).includes(role))el.style.setProperty('display','none','important')});
 const side=document.querySelector('.side');
 if(side){const b=document.createElement('div');b.className='ub';
  b.innerHTML=`<div class="ubw"><i>${isAdmin?'🛡':role==='reader'?'📋':'🔧'}</i><div><b>${esc(me.name||me.username)}</b><small>${R.label}${role==='reader'?' · '+(me.brgys||[]).length+' brgy':''}</small></div></div>
   <div class="uba"><button id="ubBell" title="Notifications">🔔 <span id="ubN" style="display:none">0</span></button><button id="ubOut" title="Log out">⎋ Log out</button></div>`;
  side.insertBefore(b,side.firstChild);
  document.getElementById('ubBell').onclick=()=>panel();
  document.getElementById('ubOut').onclick=()=>{if(confirm('Log out of the system?'))logout()}}
 badge();
 let seen=pending().length;
 const refresh=()=>{badge();const n=pending().length;if(isAdmin&&n>seen)toast('🔔 New delete request waiting for your decision','#d97706');seen=n;const p=document.getElementById('authPanel');if(p&&p.classList.contains('on'))panel()};
 addEventListener('wm-notifs',refresh);addEventListener('storage',e=>{if(e.key===NK)refresh()});
 try{const f=JSON.parse(sessionStorage.getItem('wm_flash'));if(f){sessionStorage.removeItem('wm_flash');toast(f.m,'#16a34a');if(f.reopen)panel()}}catch(e){}}

if(me&&PAGE!=='login'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',buildUI);else buildUI()}

window.AUTH={
 user:me,role,isAdmin,roles:ROLES,kinds:KINDS,
 needsApproval:()=>!!(R&&R.approval),
 can:a=>isAdmin||!['import','backup','deleteAll'].includes(a),
 brgyOK:inScope,
 scope:list=>(R&&R.scoped)?list.filter(r=>inScope(r.brgy)):list,
 normBrgy:nkB,requestDelete,logout,toast,esc,uid,
 /* used by login.html */
 ready:!!sb,
 signIn:(email,password)=>sb.auth.signInWithPassword({email,password}),
 verify,roleOf,home:r=>ROLES[r].home,
 notifs,pending
};
})();
