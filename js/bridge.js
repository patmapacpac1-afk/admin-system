/* Water Meter page <-> Municipal list bridge + full-system backup.
   Loaded BEFORE app.js. Only defines functions; they use app.js helpers (D, $, esc, uid, toast, render...) when called. */
const MUK='wm_municipal_v1',LBK='wm_last_backup';
const FULL_KEYS=['wm_subscribers_v1','wm_municipal_v1','wm_complaints_v1','wm_cards_v1','wm_tariff_v1','wm_inventory_v1'];
let MI={ids:new Set(),keys:new Set(),names:new Map(),bm:new Map(),n:0};
let TRK={q:'',edit:{}};

/* ---- name / barangay matching (ignores order of words, initials, I/II/III vs 1/2/3) ---- */
const nkName=s=>String(s||'').toLowerCase().replace(/[^a-z0-9ñ ]+/g,' ').split(/\s+/).filter(w=>w.length>1).sort().join(' ');
const nkBrgy=s=>String(s||'').toUpperCase().replace(/\b(BRGY|BARANGAY|BGY)\b/g,' ').replace(/\bIII\b/g,'3').replace(/\bII\b/g,'2').replace(/\bI\b/g,'1').replace(/[^A-Z0-9Ñ]+/g,'');

function muniLoad(){try{const a=JSON.parse(localStorage.getItem(MUK));return Array.isArray(a)?a:[]}catch(e){return[]}}
function muniIndex(){
 const M=muniLoad(),ids=new Set(),keys=new Set(),names=new Map(),bm=new Map();
 M.forEach(r=>{if(r.id)ids.add(r.id);if(r.wmId)ids.add(r.wmId);
  const n=nkName(r.name),b=nkBrgy(r.brgy);keys.add(n+'|'+b);
  if(n){if(!names.has(n))names.set(n,[]);names.get(n).push(r.brgy||'?')}
  if(b&&!bm.has(b))bm.set(b,r.brgy)});
 return{ids,keys,names,bm,n:M.length}}
const inMuni=s=>MI.ids.has(s.id)||MI.keys.has(nkName(s.name)+'|'+nkBrgy(s.address));

/* best barangay for a subscriber: {b: barangay, ok: sure?} */
function guessBrgy(s){
 const a=String(s.address||'').trim();if(!a)return{b:'',ok:false};
 const k=nkBrgy(a);
 if(MI.bm.has(k))return{b:MI.bm.get(k),ok:true};
 if(!MI.bm.size)return{b:a.toUpperCase(),ok:true};          /* municipal list is still empty */
 if(k.length>=4){const c=[...MI.bm].filter(([x])=>x.length>=4&&(x.includes(k)||k.includes(x)));if(c.length===1)return{b:c[0][1],ok:false}}
 return{b:a.toUpperCase(),ok:false}}

const muniRec=(s,b)=>({id:uid(),brgy:String(b).trim().toUpperCase(),name:s.name,type:'Residential',line:'Operational',meter:'IN-SERVICE',balance:0,wmId:s.id});
function muniAdd(list){
 const M=muniLoad(),have=new Set(M.map(r=>r.wmId).filter(Boolean));
 const add=list.filter(([s])=>!have.has(s.id)).map(([s,b])=>muniRec(s,b));
 try{localStorage.setItem(MUK,JSON.stringify(add.concat(M)))}catch(e){toast('Browser storage is full - nothing was transferred. Make a backup first.','#dc2626');return -1}
 return add.length}

/* ---- red mini button next to the name ---- */
function muBtn(s){
 return inMuni(s)?'<span class="mm ok" title="Already in the Municipal list">✓ M</span>'
  :`<button class="mm" title="NOT in the Municipal list yet - click to add it" onclick="event.stopPropagation();muniOne('${s.id}')">＋ M</button>`}
function updTrk(){
 const n=D.filter(s=>!inMuni(s)).length,e=$('#trkN');if(e){e.textContent=n;e.style.display=n?'':'none'}}

/* one click from the table */
function muniOne(id){
 const s=D.find(x=>x.id===id);if(!s)return;MI=muniIndex();if(inMuni(s))return render();
 const g=guessBrgy(s);
 if(!g.ok){toast('Please check the barangay of '+s.name+' first, then press Transfer.','#d97706');return openTracker('',id)}
 const n=muniAdd([[s,g.b]]);if(n<0)return;
 render();toast('✔ '+s.name+' → Municipal list ('+g.b+')','#16a34a')}

/* ---- tracker: everyone NOT yet in the municipal list ---- */
function trkRows(){
 MI=muniIndex();const t=TRK.q.toLowerCase();
 const L=D.filter(s=>!inMuni(s)&&(!t||[s.name,s.address,s.location,s.meter].join(' ').toLowerCase().includes(t)));
 const rows=L.map((s,i)=>{
  const g=guessBrgy(s),ed=TRK.edit[s.id],val=ed!==undefined?ed:g.b,dup=MI.names.get(nkName(s.name));
  return `<tr><td>${i+1}</td><td><b>${esc(s.name)}</b>${dup?`<small style="color:#d97706">⚠ same name already in Municipal (${esc(dup.join(', '))})</small>`:''}</td>
  <td>${esc(s.address)||'—'}</td>
  <td><input class="tb ${(ed===undefined&&!g.ok)||!val?'warn':''}" list="dlB" id="tb_${s.id}" value="${esc(val)}" placeholder="Type barangay" onchange="TRK.edit['${s.id}']=this.value.trim();this.classList.toggle('warn',!this.value.trim())"></td>
  <td style="white-space:nowrap"><button class="sm g" onclick="trkOne('${s.id}')">Transfer ▶</button></td></tr>`}).join('');
 return{L,rows}}
function openTracker(q,focusId){
 if(q!==undefined)TRK.q=q;
 const{L,rows}=trkRows(),all=D.filter(s=>!inMuni(s)).length;
 $('#mb').classList.remove('wide');
 $('#mb').innerHTML=`<div class="row" style="justify-content:space-between"><div><h2>🔴 Not in the Municipal list</h2><span style="color:var(--mu)">${all} subscriber(s) from the Water Meter list are not in the Municipal list yet. They stay in this Water Meter list after transfer.</span></div><button class="np" onclick="closeM()">✕</button></div>
  <div class="row np" style="margin:14px 0"><input type="text" id="tq" placeholder="🔍 Search name / address..." value="${esc(TRK.q)}" oninput="TRK.q=this.value;trkFilter()">
   <button class="g" onclick="trkAll()">⇉ Transfer All (${all})</button><button onclick="printTracker()">🖨 Print</button></div>
  <p style="margin:0 0 10px;color:var(--mu);font-size:13px">Transferred subscribers are saved in the Municipal list as <b>Residential · Operational · IN-SERVICE</b> (everything else blank), in the barangay shown below. Red boxes = barangay is blank or not found in the Municipal list – fix it before transferring.</p>
  <datalist id="dlB">${[...MI.bm.values()].sort().map(b=>`<option value="${esc(b)}">`).join('')}</datalist>
  <div class="ctw"><table class="ct trk"><thead><tr><th>#</th><th>Name</th><th>Address (Water Meter)</th><th>Barangay in Municipal</th><th></th></tr></thead><tbody id="trkB">${rows||'<tr><td colspan="5" class="empty">🎉 Everyone is already in the Municipal list.</td></tr>'}</tbody></table></div>`;
 $('#m').classList.add('on');
 if(focusId){const e=$('#tb_'+focusId);if(e){e.scrollIntoView({block:'center'});e.focus()}}}
function trkFilter(){const{rows}=trkRows();$('#trkB').innerHTML=rows||'<tr><td colspan="5" class="empty">Nothing found.</td></tr>'}
function trkVal(id){const e=$('#tb_'+id);return e?e.value.trim():''}
function trkOne(id){
 const s=D.find(x=>x.id===id),b=trkVal(id);if(!s)return;
 if(!b)return toast('Type the barangay first','#dc2626');
 const dup=MI.names.get(nkName(s.name));
 if(dup&&!confirm(s.name+' already exists in the Municipal list ('+dup.join(', ')+').\n\nAdd another record anyway?'))return;
 const n=muniAdd([[s,b]]);if(n<0)return;
 delete TRK.edit[id];render();openTracker();toast('✔ '+s.name+' → Municipal list ('+b.toUpperCase()+')','#16a34a')}
function trkAll(){
 MI=muniIndex();const L=D.filter(s=>!inMuni(s)),go=[],skip=[];
 L.forEach(s=>{const g=guessBrgy(s),ed=TRK.edit[s.id],b=ed!==undefined?ed:g.b,dup=MI.names.has(nkName(s.name));
  if(b&&(ed!==undefined||g.ok)&&!dup)go.push([s,b]);else skip.push(s)});
 if(!L.length)return toast('Nothing to transfer','#d97706');
 if(!go.length)return toast('Nothing could be transferred automatically. Please check the red boxes first.','#d97706');
 if(!confirm(go.length+' subscriber(s) will be transferred to the Municipal list.'+(skip.length?'\n'+skip.length+' will be skipped (barangay blank / not found / same name already there) so you can check them one by one.':'')+'\n\nContinue?'))return;
 const n=muniAdd(go);if(n<0)return;
 go.forEach(([s])=>delete TRK.edit[s.id]);
 render();openTracker();toast('✔ '+n+' subscriber(s) transferred to the Municipal list'+(skip.length?' · '+skip.length+' need checking':''),'#16a34a')}
function printTracker(){
 MI=muniIndex();const L=D.filter(s=>!inMuni(s));
 if(!L.length)return toast('Nothing to print','#dc2626');
 $('#pa').innerHTML=`<h2 style="margin:0">Water Meter Subscribers NOT yet in the Municipal list</h2>
 <div style="color:#555;font-size:12px;margin:2px 0 8px">Office of the Administrator · Waterworks · Printed ${new Date().toLocaleDateString('en-PH',{year:'numeric',month:'long',day:'numeric'})}</div>
 <p style="margin:0 0 8px;font-weight:700">${L.length} subscriber(s)</p>
 <table class="pt"><thead><tr>${['#','Name','Address','Contact No.','Location','Meter #','Barangay (Municipal)'].map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${L.map((s,i)=>'<tr>'+[i+1,s.name,s.address||'—',s.contact||'—',s.location||'—',s.meter||'—',guessBrgy(s).b||'—'].map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')}</tbody></table>`;
 window.print()}

/* ---- full-system backup (water meter + municipal + complaints + register cards) ---- */
function markBackup(){try{localStorage.setItem(LBK,String(Date.now()))}catch(e){}}
function fullBackup(){
 const o={type:'wm-full-backup',version:1,exported:new Date().toISOString(),data:{}};
 FULL_KEYS.forEach(k=>o.data[k]=localStorage.getItem(k));
 dl(`water-system-FULL-BACKUP-${stamp()}.json`,JSON.stringify(o),'application/json');
 markBackup();bkBanner();toast('💾 Full backup saved (water meter, municipal, complaints, register cards)','#16a34a')}
function restoreFull(inp){
 const f=inp.files[0];if(!f)return;const r=new FileReader();
 r.onload=()=>{try{
  const o=JSON.parse(r.result);if(!o||o.type!=='wm-full-backup'||!o.data)throw 0;
  if(!confirm('RESTORE this full backup?\n\nEverything now in the system (water meter, municipal, complaints, register cards) will be REPLACED by the backup file.\n\nTip: press "Full Backup" first if you want to keep the current data.'))return;
  FULL_KEYS.forEach(k=>{if(o.data[k]!=null)localStorage.setItem(k,o.data[k]);else localStorage.removeItem(k)});
  alert('Backup restored. The page will now reload.');location.reload()
 }catch(e){toast('That is not a Full Backup file','#dc2626')}inp.value=''};
 r.readAsText(f)}
function bkBanner(){
 const e=$('#bk');if(!e)return;let t=0;try{t=+localStorage.getItem(LBK)||0}catch(x){}
 const d=t?Math.floor((Date.now()-t)/864e5):null;
 e.innerHTML=(d===null||d>=7)?`<div class="bkb"><span>💾 ${d===null?'No backup has been saved yet.':'Your last backup was '+d+' day(s) ago.'} Save one now so your data stays safe.</span><button class="sm p" onclick="fullBackup()">Backup now</button></div>`:''}
