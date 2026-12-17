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
 admin:{label:'Admin',pages:['index','municipal','inventory','activity'],home:'index.html'},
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

/* ---------- delete requests / notifications ----------
   The notice list is shared by every computer. supabase-sync.js COMBINES copies (it never lets one copy wipe out
   another), so a notice is never taken out of the list here: "removing" one only hides it for that person
   (hiddenBy). Old notices drop off by the same rule everywhere: every waiting delete request, plus the 300 newest
   of the rest (keep in step with mergeNotifs in supabase-sync.js). */
const trim=a=>{const old=a.filter(n=>n.status!=='pending').slice(0,300);return a.filter(n=>n.status==='pending'||old.includes(n))};
const hidden=n=>(n.hiddenBy||[]).includes(me.username);
const hide=n=>{if(!hidden(n))(n.hiddenBy=n.hiddenBy||[]).push(me.username)};
const pending=()=>notifs().filter(n=>n.status==='pending');
function requestDelete(o){           /* o: {kind, id, label, detail} */
 const all=notifs();
 if(all.some(n=>n.status==='pending'&&n.kind===o.kind&&n.recId===o.id)){toast('A delete request for this record is already waiting for the Admin.','#d97706');return false}
 all.unshift({id:uid(),type:'delete',kind:o.kind,recId:o.id,label:o.label||'',detail:o.detail||'',by:me.username,byName:me.name,role:me.role,at:new Date().toISOString(),status:'pending'});
 wr(NK,trim(all));badge();
 toast('🔔 Delete request sent to the Admin. The record stays until it is confirmed.','#0e7fc0');return true}

/* Information notices (nothing to approve). "to" = who gets it. The person who did the action never gets their own notice.
   connected / resolved: Maintenance -> Admin.   newsub / newcomplaint: Admin -> Maintenance. */
const INFO={
 connected:{to:'admin',text:'marked a subscriber as connected',badge:'✔ Connected',cls:'a',toast:l=>'✅ '+l+' was marked as connected'},
 resolved:{to:'admin',text:'marked a complaint as resolved',badge:'✔ Resolved',cls:'a',toast:l=>'✅ Complaint of '+l+' was marked as resolved'},
 newsub:{to:'maint',text:'added a new water meter subscriber',badge:'🆕 New',cls:'p',toast:l=>'🆕 New subscriber: '+l},
 newcomplaint:{to:'maint',text:'added a new complaint',badge:'🆕 New',cls:'p',toast:l=>'🆕 New complaint from '+l}
};
const isRead=n=>(n.readBy||[]).includes(me.username);      /* clicked (opened) by this login */
const forMe=n=>!!INFO[n.type]&&INFO[n.type].to===role;
const unread=()=>notifs().filter(n=>forMe(n)&&!hidden(n)&&!(n.seenBy||[]).includes(me.username));
function notify(type,o){               /* o: {recId, label, detail} */
 const t=INFO[type];if(!me||!t||t.to===role)return false;
 const all=notifs();
 all.unshift({id:uid(),type,recId:o.recId,label:o.label||'',detail:o.detail||'',by:me.username,byName:me.name,role:me.role,at:new Date().toISOString(),status:'info',seenBy:[]});
 wr(NK,trim(all));badge();return true}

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

/* ---------- delete requests from the phones ----------
   Supabase table account_requests (mogpog-waterworks/supabase/002_account_requests.sql), not app_data.
   A meter reader taps Delete in the phone app; the name stays everywhere until an Admin decides here.
   Only Admins see and decide them (Supabase also refuses anyone else). A decision first "claims" the request
   (it changes only while still waiting), so two Admins cannot both apply it; then Confirm runs the same
   execDelete as a website request (list + register card). Before the SQL is run the table is missing: ignored. */
let PREQ=[],PDONE=[],pLoaded=false;
const sbr=()=>window.SB_REST&&window.SB_REST.headers()?window.SB_REST:null;
async function loadPhoneReqs(){
 const S=sbr();if(!isAdmin||!S)return;
 try{
  const h=S.headers(),[a,b]=await Promise.all([
   fetch(S.url+'account_requests?select=*&status=eq.pending&order=received_at.asc',{headers:h}),
   fetch(S.url+'account_requests?select=*&status=in.(approved,rejected)&order=decided_at.desc&limit=25',{headers:h})]);
  if(!a.ok)return;
  const was=new Set(PREQ.map(q=>q.uuid));PREQ=await a.json();PDONE=b.ok?await b.json():[];
  if(pLoaded&&PREQ.some(q=>!was.has(q.uuid)))toast('🔔 New delete request from a phone','#d97706');
  pLoaded=true;badge();
  const p=document.getElementById('authPanel');if(p&&p.classList.contains('on'))panel();
 }catch(e){console.warn('[auth] phone delete requests',e)}}
async function decidePhone(u,ok){
 const S=sbr(),q=PREQ.find(x=>x.uuid===u);if(!isAdmin||!S||!q)return;
 let reason=null;
 if(ok){if(!confirm('Delete '+q.name+' ('+q.brgy+') and their register card?\n\nAsked by '+(q.sent_name||'a meter reader')+' from a phone. This cannot be undone.'))return}
 else{reason=prompt('Keep '+q.name+'. A reason for the meter reader (optional):','');if(reason===null)return}
 let r=null;
 try{r=await fetch(S.url+'account_requests?uuid=eq.'+encodeURIComponent(u)+'&status=eq.pending',{method:'PATCH',
  headers:{...S.headers(),'Content-Type':'application/json',Prefer:'return=representation'},
  body:JSON.stringify({status:ok?'approved':'rejected',reason:(reason||'').trim()||null,updated_at:new Date().toISOString()})})}catch(e){}
 if(!r||!r.ok){toast('Could not save the decision (no connection, or not allowed). Nothing was deleted. Try again.','#dc2626');return}
 if(!(await r.json()).length){toast('Already decided on another computer.','#d97706');loadPhoneReqs();return}
 if(ok)try{execDelete({kind:'municipal',recId:q.web_id})}catch(e){
  toast('Approved, but this browser could not remove '+q.name+' (storage full?). Delete it by hand.','#dc2626');loadPhoneReqs();return}
 try{sessionStorage.setItem('wm_flash',JSON.stringify({m:ok?'✔ Deleted: '+q.name:'✖ Kept: '+q.name+' (not deleted)',reopen:1}))}catch(e){}
 location.reload()}                  /* reload so the page does not save its old copy of the data back */

/* Hear new and decided phone requests at once (Supabase Realtime; needs 003_account_requests_live.sql).
   The once-a-minute check above stays as a fallback. */
let liveT=null;
function liveReqs(){
 if(!sb||!isAdmin)return;
 try{
  sb.channel('account_requests_live')
   .on('postgres_changes',{event:'*',schema:'public',table:'account_requests'},()=>{clearTimeout(liveT);liveT=setTimeout(loadPhoneReqs,300)})
   .subscribe(st=>{if(st==='CHANNEL_ERROR'||st==='TIMED_OUT')console.warn('[auth] live phone requests:',st)});
 }catch(e){console.warn('[auth] live phone requests not started',e)}}

/* ---------- small UI helpers ---------- */
function toast(t,c){
 let e=document.getElementById('toast');
 if(!e){e=document.createElement('div');e.id='toast';document.body.appendChild(e)}
 e.textContent=t;e.style.background=c||'#0e7fc0';e.style.display='block';clearTimeout(e._t);e._t=setTimeout(()=>e.style.display='none',4200)}
const ago=iso=>{const s=(Date.now()-new Date(iso))/1000;return s<60?'just now':s<3600?Math.floor(s/60)+' min ago':s<86400?Math.floor(s/3600)+' hr ago':new Date(iso).toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'})};

const when=iso=>new Date(iso).toLocaleString('en-PH',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});

function badge(){
 const el=document.getElementById('ubN');if(!el)return;
 const n=isAdmin?pending().length+PREQ.length+unread().length+(window.PE?PE.unseen():0):notifs().filter(x=>x.type==='delete'&&x.by===me.username&&x.status!=='pending'&&!x.seen).length+unread().length;
 el.textContent=n;el.style.display=n?'':'none'}

function card(n,admin,isNew){
 if(INFO[n.type]){const t=INFO[n.type],rd=isRead(n),pill=rd&&t.cls==='p'?'<span class="nbd g">✓ Read</span>':`<span class="nbd ${t.cls}">${t.badge}</span>`;return `<div class="nc nco ${rd?'read':'new'}" data-rec="${esc(n.recId)}" data-type="${n.type}" data-nid="${n.id}" title="Click to open"><div class="nct"><span><b>${esc(n.byName||n.by)}</b> <small>(${esc((ROLES[n.role]||{}).label||n.role)})</small> ${t.text}</span><span class="nrt">${pill}<button class="nx" data-del="${n.id}" title="Remove this notice">✕</button></span></div><div class="ncl">${esc(n.label)}</div>${n.detail?`<small>${esc(n.detail)}</small>`:''}<small>${rd?'':'<b style="color:#0e7fc0">NEW</b> · '}${esc(when(n.at))} (${ago(n.at)})</small><small class="ngo">Click to open ›</small></div>`}
 const who=admin?`<b>${esc(n.byName||n.by)}</b> <small>(${esc((ROLES[n.role]||{}).label||n.role)})</small> wants to delete a ${esc(KINDS[n.kind]?KINDS[n.kind][1]:n.kind)}`:`Delete request: ${esc(KINDS[n.kind]?KINDS[n.kind][1]:n.kind)}`;
 const st=n.status==='pending'?'<span class="nbd p">⏳ Waiting</span>':n.status==='approved'?'<span class="nbd a">✔ Deleted</span>':'<span class="nbd r">✖ Kept</span>';
 return `<div class="nc"><div class="nct">${who}<span class="nrt">${st}${n.status!=='pending'?`<button class="nx" data-del="${n.id}" title="Remove this notice">✕</button>`:''}</span></div><div class="ncl">${esc(n.label)}</div>${n.detail?`<small>${esc(n.detail)}</small>`:''}<small>${ago(n.at)}${n.decidedAt?' · decided '+ago(n.decidedAt):''}</small>
 ${admin&&n.status==='pending'?`<div class="row"><button class="d" data-no="${n.id}">Confirm delete</button><button data-keep="${n.id}">Don't delete</button></div>`:''}</div>`}

function pcard(q){
 const st=q.status==='pending'?'<span class="nbd p">⏳ Waiting</span>':q.status==='approved'?'<span class="nbd a">✔ Deleted</span>':'<span class="nbd r">✖ Kept</span>';
 return `<div class="nc"><div class="nct"><span><b>${esc(q.sent_name||'Meter reader')}</b> <small>(phone app)</small> wants to delete a Municipal subscriber</span><span class="nrt">${st}</span></div><div class="ncl">${esc(q.name)}</div><small>${esc(q.brgy)}</small><small>${ago(q.received_at)}${q.decided_at?' · decided '+ago(q.decided_at):''}${q.reason?' · '+esc(q.reason):''}</small>
 ${q.status==='pending'?`<div class="row"><button class="d" data-pa="${esc(q.uuid)}">Confirm delete</button><button data-pk="${esc(q.uuid)}">Don't delete</button></div>`:''}</div>`}

/* Click a notice -> close the bell and open that subscriber / complaint (these pages are in app.js and complaints.js) */
function markRead(nid){const a=notifs(),n=a.find(x=>x.id===nid);if(n&&!isRead(n)){(n.readBy=n.readBy||[]).push(me.username);wr(NK,a)}}
/* remove notices (✕ on one, "Clear all" on a list). A waiting delete request can never be removed this way.
   Removing only hides it from YOUR list: other people (another Admin, Maintenance) still see their own copy. */
function removeNotif(id){
 const a=notifs(),n=a.find(x=>x.id===id);if(!n||n.status==='pending')return;
 hide(n);if(n.type==='delete'&&n.by===me.username)n.seen=true;wr(NK,a);
 badge();panel()}
function clearNotifs(kind){
 if(!confirm(kind==='info'?'Remove all the updates from your list?':'Remove all the finished delete requests from your list?'))return;
 const a=notifs();
 a.forEach(n=>{if(kind==='info'?forMe(n):(!INFO[n.type]&&n.status!=='pending'&&(isAdmin||n.by===me.username))){hide(n);if(n.type==='delete'&&n.by===me.username)n.seen=true}});
 wr(NK,a);badge();panel()}
/* Subscribers and complaints open only on the main page (index.html). From another page, go there and open it. */
const OPENK='wm_open_rec';
function openRec(type,id){
 const p=document.getElementById('authPanel');if(p)p.classList.remove('on');
 const comp=type==='resolved'||type==='newcomplaint';
 if(PAGE!=='index'){try{sessionStorage.setItem(OPENK,JSON.stringify({type,id}))}catch(e){}location.href='index.html';return}
 try{
  if(comp){if(typeof viewComplaint!=='function')return;if(typeof C!=='undefined'&&!C.some(x=>x.id===id))return toast('That complaint is no longer in the list.','#d97706');viewComplaint(id)}
  else{if(typeof view!=='function')return;if(typeof D!=='undefined'&&D&&!D.some(x=>x.id===id))return toast('That subscriber is no longer in the list.','#d97706');view(id)}
 }catch(e){console.warn('[auth] could not open record',e)}}

function panel(open){
 let p=document.getElementById('authPanel');
 if(!p){p=document.createElement('div');p.id='authPanel';p.addEventListener('mousedown',e=>{if(e.target===p)p.classList.remove('on')});
  p.addEventListener('click',e=>{const t=e.target;if(t.id==='apx')p.classList.remove('on');if(t.dataset.del)return removeNotif(t.dataset.del);if(t.dataset.clear)return clearNotifs(t.dataset.clear);const rc=t.closest&&t.closest('.nco');if(rc&&!t.closest('button')){markRead(rc.dataset.nid);openRec(rc.dataset.type,rc.dataset.rec)}if(t.dataset.no)decide(t.dataset.no,true);if(t.dataset.keep)decide(t.dataset.keep,false);if(t.dataset.pa)decidePhone(t.dataset.pa,true);if(t.dataset.pk)decidePhone(t.dataset.pk,false);if(window.PE)PE.click(t)});
  document.body.appendChild(p)}
 const all=notifs(),fresh=new Set(unread().map(n=>n.id)),info=all.filter(n=>forMe(n)&&!hidden(n)).slice(0,25),mine=(isAdmin?all:all.filter(n=>n.by===me.username)).filter(n=>!INFO[n.type]&&!hidden(n)),wait=mine.filter(n=>n.status==='pending'),done=mine.filter(n=>n.status!=='pending').slice(0,25),pw=isAdmin?PREQ:[],pd=isAdmin?PDONE:[];
 p.innerHTML=`<div class="apbox"><div class="row" style="justify-content:space-between"><h2>🔔 Notifications</h2><button id="apx">✕</button></div>
  <p class="apsub">${isAdmin?'Updates from Maintenance (connected subscribers, resolved complaints) and delete requests. Nothing is deleted until you confirm it.':'Updates from the Admin (new subscribers and complaints) and your delete requests. The Admin must confirm each delete.'}</p>
  <h3 class="ah">Updates (${info.length})${info.length?'<button class="nclr" data-clear="info">Clear all</button>':''}</h3>${info.map(n=>card(n,isAdmin)).join('')||'<div class="apempty">No updates yet.</div>'}
  ${isAdmin&&window.PE?PE.html():''}
  <h3>${isAdmin?'Waiting for your decision':'Waiting for the Admin'} (${wait.length+pw.length})</h3>${wait.map(n=>card(n,isAdmin)).join('')+pw.map(pcard).join('')||'<div class="apempty">No requests waiting.</div>'}
  <h3 class="ah">Recent${done.length?'<button class="nclr" data-clear="done">Clear all</button>':''}</h3>${done.map(n=>card(n,isAdmin)).join('')||(pd.length?'':'<div class="apempty">Nothing yet.</div>')}
  ${pd.length?`<h3 class="ah">Recent from phones</h3>${pd.map(pcard).join('')}`:''}</div>`;
 p.classList.add('on');
 if(isAdmin&&window.PE)PE.seenAll();
 {const a=notifs();let ch=0;a.forEach(n=>{if(!isAdmin&&n.type==='delete'&&n.by===me.username&&n.status!=='pending'&&!n.seen){n.seen=true;ch=1}if(fresh.has(n.id)){(n.seenBy=n.seenBy||[]).push(me.username);ch=1}});if(ch){wr(NK,a);badge()}}}

/* small line icons (no emoji), drawn in the text colour */
const ICO={home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',drop:'<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
 bld:'<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M8 7h2M14 7h2M8 11h2M14 11h2M10 21v-4h4v4"/>',box:'<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
 warn:'<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17v.5"/>',plus:'<path d="M12 5v14M5 12h14"/>',print:'<path d="M7 8V3h10v5M7 17H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-3"/><rect x="7" y="14" width="10" height="7"/>',
 down:'<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>',up:'<path d="M12 16V5M7 10l5-5 5 5M4 20h16"/>',sheet:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>',
 moon:'<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.7 3 2.5 3.5 5.2"/>',
 list:'<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
 search:'<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>',bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
 out:'<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/>',clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',phone:'<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',undo:'<path d="M9 7 4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12h-2" transform="translate(0 -6)"/>',dot:'<circle cx="12" cy="12" r="3"/>'};
const ico=(k,c)=>`<svg class="${c||'ic'}" viewBox="0 0 24 24" aria-hidden="true">${ICO[k]||ICO.dot}</svg>`;
/* sidebar words -> icon; the first match wins, so the longer phrases come first */
const NVI={'activity log':'clock','dashboard':'home','not in municipal':'link','subscriber list':'list','item list':'list','water meter subscribers':'drop','municipal':'bld','subscribers':'drop','inventory':'box','accounts':'users',
 'add':'plus','complaint':'warn','print':'print','restore':'up','import':'up','template':'down','backup':'down','excel':'sheet','export':'sheet','dark':'moon','light mode':'moon','delete':'trash'};

function buildUI(){
 document.body.classList.add('role-'+role);
 document.querySelectorAll('[data-roles]').forEach(el=>{if(!el.dataset.roles.split(/\s+/).includes(role))el.style.setProperty('display','none','important')});
 const side=document.querySelector('.side'),hdr=document.querySelector('.col>header');
 if(side){
  /* an icon in front of every sidebar button, chosen from its words */
  side.querySelectorAll('.nv').forEach(n=>{if(n.querySelector('.nvi'))return;const t=n.textContent.toLowerCase(),k=Object.keys(NVI).find(w=>t.includes(w));
   n.insertAdjacentHTML('afterbegin',ico(k?NVI[k]:'dot','nvi'))});
  /* who is logged in: at the bottom of the sidebar */
  const ini=String(me.name||me.username).split(/[\s.@_]+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join('');
  const b=document.createElement('div');b.className='ub';
  b.innerHTML=`<div class="ubw"><i>${esc(ini)}</i><div><b>${esc(me.name||me.username)}</b><small>${R.label}${role==='reader'?' · '+(me.brgys||[]).length+' brgy':''}</small></div></div>`;
  const ft=side.querySelector('.side-foot');if(ft)ft.replaceWith(b);else side.appendChild(b)}
 /* top bar: search, dark mode, bell, log out (like the mockup) */
 const bar=document.createElement('div');bar.className='tba';
 const q=document.getElementById('q');
 bar.innerHTML=(q?`<label class="tbs">${ico('search')}<input id="tbq" type="search" placeholder="${PAGE==='index'?'Find a subscriber or meter no.':PAGE==='inventory'?'Find an item':'Find a subscriber'}" aria-label="Search"></label>`:'')+
  `<button class="tbb" id="tbDk" aria-label="Dark mode" title="Dark mode">${ico('moon')}</button>`+
  `<button class="tbb" id="ubBell" aria-label="Notifications" title="Notifications">${ico('bell')}<span id="ubN" style="display:none">0</span></button>`+
  `<button class="tbb tbo" id="ubOut" title="Log out">${ico('out')}<span>Log out</span></button>`;
 if(hdr)hdr.appendChild(bar);else if(side)side.insertBefore(bar,side.firstChild);
 const tq=document.getElementById('tbq');
 if(tq&&q)tq.addEventListener('input',()=>{q.value=tq.value;q.dispatchEvent(new Event('input',{bubbles:true}))}),tq.addEventListener('keydown',e=>{if(e.key==='Enter'){const l=document.getElementById('subs')||q;l.scrollIntoView({behavior:'smooth'})}});
 document.getElementById('tbDk').onclick=()=>{const d=document.getElementById('dk');if(d)d.click()};
 document.getElementById('ubBell').onclick=()=>{panel();loadPhoneReqs()};
 if(isAdmin){loadPhoneReqs();setInterval(loadPhoneReqs,60000);liveReqs()}
 document.getElementById('ubOut').onclick=()=>{if(confirm('Log out of the system?'))logout()};
 badge();
 let seen=pending().length,seenC=unread().length;
 const refresh=()=>{badge();const n=pending().length;if(isAdmin&&n>seen)toast('🔔 New delete request waiting for your decision','#d97706');seen=n;const c=unread();if(c.length>seenC)toast(INFO[c[0].type].toast(c[0].label),'#16a34a');seenC=c.length;const p=document.getElementById('authPanel');if(p&&p.classList.contains('on'))panel()};
 addEventListener('wm-notifs',refresh);addEventListener('storage',e=>{if(e.key===NK)refresh()});
 try{const f=JSON.parse(sessionStorage.getItem('wm_flash'));if(f){sessionStorage.removeItem('wm_flash');toast(f.m,'#16a34a');if(f.reopen)panel()}}catch(e){}
 if(PAGE==='index')try{const o=JSON.parse(sessionStorage.getItem(OPENK));if(o){sessionStorage.removeItem(OPENK);setTimeout(()=>openRec(o.type,o.id),0)}}catch(e){}}   /* a notice clicked on another page */

if(me&&PAGE!=='login'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',buildUI);else buildUI()}

window.AUTH={
 user:me,role,isAdmin,roles:ROLES,kinds:KINDS,
 needsApproval:()=>!!(R&&R.approval),
 can:a=>isAdmin||!['import','backup','deleteAll'].includes(a),
 brgyOK:inScope,
 scope:list=>(R&&R.scoped)?list.filter(r=>inScope(r.brgy)):list,
 normBrgy:nkB,requestDelete,notify,logout,toast,esc,uid,
 badge,refreshPanel:()=>{const p=document.getElementById('authPanel');if(p&&p.classList.contains('on'))panel()},when,ago,ico,sb:()=>sb,
 /* used by login.html */
 ready:!!sb,
 signIn:(email,password)=>sb.auth.signInWithPassword({email,password}),
 verify,roleOf,home:r=>ROLES[r].home,
 notifs,pending
};
})();
