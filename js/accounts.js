/* Accounts page (Admin only): create / edit / disable / delete accounts and assign barangays to Meter Readers */
(function(){
'use strict';
const A=AUTH,$=s=>document.querySelector(s),esc=A.esc,ROLES=A.roles,LIM=A.limits;
const U=()=>A.users();
const brgyList=()=>{try{const M=JSON.parse(localStorage.getItem('wm_municipal_v1'))||[];return[...new Set(M.map(r=>String(r.brgy||'').trim().toUpperCase()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))}catch(e){return[]}};
const cnt=r=>U().filter(u=>u.role===r).length;

function render(){
 const list=U();
 $('#stats').innerHTML=Object.keys(ROLES).map(r=>`<div class="stat ${cnt(r)>=LIM[r]?'g':'w'}"><b>${cnt(r)} / ${LIM[r]}</b><span>${ROLES[r].label} account${LIM[r]>1?'s':''}</span></div>`).join('');
 $('#tb').innerHTML=list.map(u=>`<tr class="${u.active===false?'off':''}" style="cursor:default"><td><b>${esc(u.name)}</b></td><td>${esc(u.username)}</td>
  <td><span class="rb ${u.role}">${ROLES[u.role].label}</span></td>
  <td>${u.role==='reader'?`<div class="chips">${(u.brgys||[]).map(b=>`<span class="chip2">${esc(b)}</span>`).join('')||'<small style="color:#dc2626">None assigned</small>'}</div>`:'<small style="color:var(--mu)">—</small>'}</td>
  <td>${u.active===false?'<span class="badge b-dis">Disabled</span>':'<span class="badge b-con">Active</span>'}</td>
  <td class="act2"><button class="sm" data-a="edit" data-id="${u.id}">✎ Edit</button> ${u.id===A.user.id?'':`<button class="sm o" data-a="tog" data-id="${u.id}">${u.active===false?'Enable':'Disable'}</button> <button class="sm d" data-a="del" data-id="${u.id}">🗑</button>`}</td></tr>`).join('')
  ||'<tr><td colspan="6" class="empty">No accounts yet.</td></tr>';
 $('#today').textContent=new Date().toLocaleDateString('en-PH',{weekday:'long',year:'numeric',month:'long',day:'numeric'})}

function form(id){
 const u=id?U().find(x=>x.id===id):{role:'reader',name:'',username:'',brgys:[],active:true};if(!u)return;
 const others=U().filter(x=>x.role==='reader'&&x.id!==id);
 const all=[...new Set([...brgyList(),...(u.brgys||[])])];
 const mine=new Set((u.brgys||[]).map(A.normBrgy));
 const owner=b=>others.filter(o=>(o.brgys||[]).some(x=>A.normBrgy(x)===A.normBrgy(b))).map(o=>o.name);
 const roleOpts=Object.keys(ROLES).map(r=>`<option value="${r}" ${r===u.role?'selected':''} ${!id&&cnt(r)>=LIM[r]?'disabled':''}>${ROLES[r].label}${!id&&cnt(r)>=LIM[r]?' (limit reached)':''}</option>`).join('');
 $('#mb').innerHTML=`<h2>${id?'Edit Account':'New Account'}</h2><p style="color:var(--mu);margin:4px 0 0">${id?'Leave the password empty to keep the current one.':'Give these login details to the person who will use the account.'}</p>
 <div class="f" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:12px">
  <div><label>Role</label><select id="a_role" ${id?'disabled':''}>${roleOpts}</select></div>
  <div><label>Display name</label><input id="a_name" value="${esc(u.name)}" placeholder="e.g. Juan Dela Cruz"></div>
  <div><label>Username</label><input id="a_user" value="${esc(u.username)}" autocapitalize="none" placeholder="no spaces" ${id?'':''}></div>
  <div><label>${id?'New password':'Password'} (min. 8)</label><input id="a_pw" type="text" autocomplete="off" placeholder="${id?'(unchanged)':''}"></div>
  <div id="a_bw" style="grid-column:1/-1"><label>Barangays this Meter Reader covers</label>
   <div class="bg">${all.map(b=>{const o=owner(b);return`<label><input type="checkbox" class="a_b" value="${esc(b)}" ${mine.has(A.normBrgy(b))?'checked':''}> ${esc(b)}${o.length?` <small>also ${esc(o.join(', '))}</small>`:''}</label>`}).join('')||'<small style="color:var(--mu)">No barangays found yet. Import the municipal list first, or type them below.</small>'}</div>
   <input id="a_extra" style="margin-top:8px" placeholder="Other barangays, separated by commas (optional)">
   <small style="color:var(--mu)">The reader sees only subscribers whose barangay matches these.</small></div>
 </div>
 <div class="foot"><button id="mx2">Cancel</button><button class="p" id="a_save" data-id="${id||''}">💾 Save</button></div>`;
 const sync=()=>{$('#a_bw').style.display=$('#a_role').value==='reader'?'':'none'};$('#a_role').onchange=sync;sync();
 $('#m').classList.add('on')}

async function save(id){
 const g=k=>$('#a_'+k).value.trim(),T=A.toast;
 const list=U(),old=id?list.find(x=>x.id===id):null,role=old?old.role:g('role'),un=g('user').toLowerCase(),pw=$('#a_pw').value;
 if(!g('name'))return T('Please enter the display name','#dc2626');
 if(!/^[a-z0-9._-]{3,}$/.test(un))return T('Username: at least 3 letters/numbers, no spaces','#dc2626');
 if(list.some(x=>x.username===un&&x.id!==id))return T('That username is already used','#dc2626');
 if(!old&&cnt(role)>=LIM[role])return T('Limit reached for '+ROLES[role].label+' accounts','#dc2626');
 if((!old||pw)&&pw.length<8)return T('Password must be at least 8 characters','#dc2626');
 let brgys=[];
 if(role==='reader'){
  const seen=new Set();
  [...document.querySelectorAll('.a_b:checked')].map(c=>c.value).concat(g('extra').split(',')).map(s=>s.trim().toUpperCase()).filter(Boolean).forEach(b=>{const k=A.normBrgy(b);if(!seen.has(k)){seen.add(k);brgys.push(b)}});
  if(!brgys.length)return T('Choose at least one barangay for the Meter Reader','#dc2626')}
 try{
  const rec=old||{id:A.uid(),role,active:true,created:new Date().toISOString()};
  rec.name=g('name');rec.username=un;rec.brgys=brgys;
  if(pw){rec.salt=A.newSalt();rec.hash=await A.hashPw(pw,rec.salt)}
  if(!old)list.push(rec);
  A.saveUsers(list);$('#m').classList.remove('on');render();T(old?'Account updated':'Account created','#16a34a');
  if(old&&old.id===A.user.id&&pw)T('Your password was changed','#16a34a')
 }catch(e){T(e.message,'#dc2626')}}

function toggle(id){
 const list=U(),u=list.find(x=>x.id===id);if(!u)return;
 if(u.role==='admin'&&u.active!==false&&list.filter(x=>x.role==='admin'&&x.active!==false).length<2)return A.toast('You cannot disable the last Admin account','#dc2626');
 u.active=u.active===false;A.saveUsers(list);render();A.toast(u.name+(u.active?' enabled':' disabled'),'#16a34a')}
function del(id){
 const list=U(),u=list.find(x=>x.id===id);if(!u)return;
 if(u.role==='admin'&&list.filter(x=>x.role==='admin').length<2)return A.toast('You cannot delete the last Admin account','#dc2626');
 if(!confirm('Delete the account of '+u.name+' ('+u.username+')?\nThey will no longer be able to log in.'))return;
 A.saveUsers(list.filter(x=>x.id!==id));render();A.toast('Account deleted','#dc2626')}

document.addEventListener('click',e=>{
 const t=e.target;
 if(t.id==='bNew')return form();
 if(t.id==='mx2')return $('#m').classList.remove('on');
 if(t.id==='a_save')return save(t.dataset.id);
 const a=t.closest('[data-a]');if(!a)return;
 a.dataset.a==='edit'?form(a.dataset.id):a.dataset.a==='tog'?toggle(a.dataset.id):del(a.dataset.id)});
$('#m').addEventListener('mousedown',e=>{if(e.target.id==='m')$('#m').classList.remove('on')});

function setDark(on){document.body.classList.toggle('dark',on);$('#dk').textContent=on?'☀ Light Mode':'🌙 Dark Mode';try{localStorage.setItem('wm_dark',on?'1':'0')}catch(e){}}
$('#dk').onclick=()=>setDark(!document.body.classList.contains('dark'));
try{setDark(localStorage.getItem('wm_dark')==='1')}catch(e){}
render();
})();
