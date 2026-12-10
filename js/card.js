/* Register Card of Water Subscriber (Mogpog, Marinduque)
   Opens from the Municipal list. Editable, viewable, printable. Data is saved in the browser (wm_cards_v1).
   Computation (from the sample card):
     Previous reading  = last present reading
     Cu. meter used    = present reading - previous reading
     Amount (Residential) = minimum charge for the first 10 cu.m (P50.00) + P12.50 for every cu.m above 10
                            e.g. 12 cu.m = 75.00 | 20 cu.m = 175.00 | 29 cu.m = 287.50
     Penalty (late)    = 15% of the amount (e.g. 137.50 -> 20.63)
     Total amount due  = amount + arrears/penalty
   Everything can still be typed over by hand; typed values are shown in blue. */
(function(){
'use strict';
const CK='wm_cards_v1',TK='wm_tariff_v1';
const MONTHS=['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const r2=n=>Math.round((+n+1e-9)*100)/100;
const f2=n=>n==null||n===''?'':(+n).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});
const fin=n=>n==null?'':Number.isInteger(n)?String(n):n.toFixed(2);
const num=v=>{if(v===''||v==null)return null;const n=parseFloat(String(v).replace(/,/g,''));return isFinite(n)?n:null};
const nk=s=>String(s||'').toLowerCase().replace(/[^a-z0-9ñ ]+/g,' ').split(/\s+/).filter(w=>w.length>1).sort().join(' ');
const mdy=d=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d||'');return m?(+m[2])+'/'+(+m[3])+'/'+m[1].slice(2):''};
function toast(t,c='#6d4bf0'){const e=$('#toast');if(!e)return;e.textContent=t;e.style.background=c;e.style.display='block';clearTimeout(e.t);e.t=setTimeout(()=>e.style.display='none',3800)}

/* ---------- storage ---------- */
let CARDS={};try{CARDS=JSON.parse(localStorage.getItem(CK))}catch(e){}if(!CARDS||typeof CARDS!=='object'||Array.isArray(CARDS))CARDS={};
const DEF_T={pen:15,Residential:{minCu:10,minAmt:50,rate:12.5},Commercial:{minCu:10,minAmt:50,rate:12.5}};
let T=JSON.parse(JSON.stringify(DEF_T));
try{const s=JSON.parse(localStorage.getItem(TK));if(s){T.pen=num(s.pen)??15;['Residential','Commercial'].forEach(k=>{if(s[k])T[k]={minCu:num(s[k].minCu)??10,minAmt:num(s[k].minAmt)??50,rate:num(s[k].rate)??12.5}})}}catch(e){}
function persist(){try{localStorage.setItem(CK,JSON.stringify(CARDS));localStorage.setItem(TK,JSON.stringify(T));const s=$('#rcSave');if(s)s.textContent='✔ Saved';return true}catch(e){toast('Browser storage is full - not saved. Make a backup now.','#dc2626');return false}}
let tm;const later=()=>{const s=$('#rcSave');if(s)s.textContent='Saving…';clearTimeout(tm);tm=setTimeout(persist,250)};

/* ---------- computation ---------- */
const kindOf=k=>/commercial/i.test(k||'')?'Commercial':'Residential';
const tariff=(kind,u)=>{const t=T[kindOf(kind)];return u==null||u<0?null:u<=t.minCu?r2(t.minAmt):r2(t.minAmt+(u-t.minCu)*t.rate)};
const penalty=a=>Math.round(a*T.pen+1e-9)/100;
function compute(c){
 const out={};let last=null;
 Object.keys(c.years).sort().forEach(y=>{out[y]=c.years[y].rows.map(r=>{
  const o={},pv=num(r.pv),pr=num(r.pr);
  o.prev=pv!=null?pv:last;o.pr=pr;
  if(pr!=null&&o.prev!=null){o.used=pr-o.prev;o.bad=o.used<0}
  const a=num(r.amt);o.amt=a!=null?a:(o.used!=null&&!o.bad?tariff(c.kind,o.used):null);
  const p=num(r.pen);o.pen=p!=null?p:(r.late&&o.amt!=null?penalty(o.amt):null);
  o.tot=o.amt!=null||o.pen!=null?r2((o.amt||0)+(o.pen||0)):null;
  o.paid=!!(r.orn||r.dp);
  if(pr!=null)last=pr;return o})});
 return out}
const sum=(R,f)=>r2(R.reduce((a,o)=>a+(f(o)||0),0));
function totals(R){return{amt:sum(R,o=>o.amt),pen:sum(R,o=>o.pen),tot:sum(R,o=>o.tot),paid:sum(R,o=>o.paid?o.tot:0),unpaid:sum(R,o=>!o.paid&&o.tot!=null?o.tot:0),unp:R.filter(o=>!o.paid&&o.tot!=null).length}}
const hasReadings=c=>Object.values(c.years).some(y=>y.rows.some(r=>r.pr||r.pv||r.amt||r.orn||r.dp));
const hasData=c=>hasReadings(c)||c.initial;
const blankYear=()=>({rows:Array.from({length:12},()=>({}))});

/* ---------- state ---------- */
let id=null,rec=null,cur=null,yr='',ro=true;
function mkCard(r){
 const c={kind:r.type||'Residential',addr:r.brgy||'',meter:'',installed:'',initial:'',years:{}};
 try{const W=JSON.parse(localStorage.getItem('wm_subscribers_v1'))||[],k=nk(r.name),w=W.find(x=>x.id===r.wmId)||W.find(x=>nk(x.name)===k);
  if(w){c.meter=w.meter||'';if(w.status==='Already Connected'&&w.statusDate)c.installed=w.statusDate}}catch(e){}
 return c}

function open(rid){
 rec=MUNI.get(rid);if(!rec)return;id=rid;
 cur=CARDS[id]||(CARDS[id]=mkCard(rec));
 const ys=Object.keys(cur.years).sort();yr=ys.length?ys[ys.length-1]:String(new Date().getFullYear());
 if(!cur.years[yr])cur.years[yr]=blankYear();
 ro=hasReadings(cur);draw()}

/* ---------- screen ---------- */
function draw(){
 const ys=Object.keys(cur.years).sort(),rows=cur.years[yr].rows;
 const H=(k,l,t)=>`<div><label>${l}</label><input ${t?`type="${t}"`:'type="text"'} data-h="${k}" value="${esc(cur[k])}"></div>`;
 const tin=(k,f,l,st)=>`<div><label>${l}</label><input type="number" step="${st||'0.01'}" data-t="${k}" data-tf="${f}" value="${T[k][f]}"></div>`;
 $('#mb').classList.add('wide');
 $('#mb').innerHTML=`<div class="rc ${ro?'ro':''}" id="rc">
 <div class="row" style="justify-content:space-between;align-items:flex-start"><div><h2>🧾 Register Card of Water Subscriber</h2><span style="color:var(--mu)">Mogpog, Marinduque</span></div>
  <div class="row"><span id="rcSave" class="rcs"></span><button id="rcLock" data-rc="lock" class="${ro?'o':'g'}">${ro?'✎ Edit':'🔒 Lock (view only)'}</button><button class="p" data-rc="print">🖨 Print</button><button data-rc="close">✕</button></div></div>
 <div class="rch">
  <div><label>Name of Subscriber</label><input type="text" value="${esc(rec.name)}" readonly style="font-weight:700" title="Change the name using ✎ Edit in the Municipal list"></div>
  ${H('addr','Address')}${H('kind','Kind (Residential / Commercial)')}${H('meter','Meter No.')}${H('installed','Date Installed','date')}${H('initial','Initial Reading')}
 </div>
 <div class="row rcb"><label style="font-weight:700">Period Covered (Year)</label><select id="rcy">${ys.map(y=>`<option ${y===yr?'selected':''}>${y}</option>`).join('')}</select>
  <button class="sm" data-rc="addyear">＋ Add Year</button><button class="sm" data-rc="tariff">⚙ Rates & Penalty</button><button class="sm g" data-rc="sync" title="Copy the unpaid total to the Remaining Balance in the Municipal list">↻ Update Municipal Balance</button></div>
 <div id="rcT" class="rct-set" style="display:none"><b>Rates (apply to all cards)</b>
  <div class="rch" style="margin:8px 0 0">${tin('Residential','minCu','Residential: first __ cu.m = minimum','1')}${tin('Residential','minAmt','Residential: minimum charge (₱)')}${tin('Residential','rate','Residential: ₱ per cu.m above minimum')}
  ${tin('Commercial','minCu','Commercial: first __ cu.m = minimum','1')}${tin('Commercial','minAmt','Commercial: minimum charge (₱)')}${tin('Commercial','rate','Commercial: ₱ per cu.m above minimum')}
  <div><label>Late penalty (%)</label><input type="number" step="0.01" data-tp="pen" value="${T.pen}"></div></div>
  <small style="color:var(--mu)">Commercial uses the same numbers as Residential until you give me its formula.</small></div>
 <div class="ctw" style="margin-top:10px"><table class="rct"><thead><tr><th>Month</th><th>Previous Reading</th><th>Present Reading</th><th>Cu. Meter Used</th><th>Amount</th><th>Arrears / Penalty</th><th>Total Amount Due</th><th>O.R. Number</th><th>Date Paid</th><th>Remarks</th></tr></thead><tbody>
 ${rows.map((r,i)=>`<tr data-i="${i}"><th class="mo">${MONTHS[i]}</th>
  <td><input data-f="pv" inputmode="decimal" value="${esc(r.pv)}"></td>
  <td><input data-f="pr" inputmode="decimal" value="${esc(r.pr)}"></td>
  <td class="u"></td>
  <td><input data-f="amt" inputmode="decimal"></td>
  <td class="pn"><input data-f="pen" inputmode="decimal"><button class="lt" data-rc="late" title="Late: add the penalty %">%</button></td>
  <td class="tt"></td>
  <td><input data-f="orn" class="l" value="${esc(r.orn)}"></td>
  <td><input data-f="dp" type="date" class="l" value="${esc(r.dp)}"></td>
  <td><input data-f="rem" class="l" value="${esc(r.rem)}"></td></tr>`).join('')}
 </tbody></table></div>
 <div class="rcsum" id="rcSum"></div>
 <p class="rchint">Type the <b>Present Reading</b> – the cu.m used, amount and total are computed for you. Press <b>%</b> on a month that was paid late to add the ${T.pen}% penalty. Enter the <b>O.R. Number / Date Paid</b> once paid; months with a bill but no payment count as <b>unpaid</b> (shown in red). Press <b>Enter</b> to jump to the next month.</p>
 <div class="foot"><button data-rc="close">Close</button><button class="p" data-rc="print">🖨 Print this year</button></div></div>`;
 $('#m').classList.add('on');applyRo();refresh()}
function applyRo(){document.querySelectorAll('#rc [data-f],#rc [data-h],#rc [data-t],#rc [data-tp]').forEach(i=>i.readOnly=ro)}

function refresh(){
 const K=compute(cur)[yr],rows=cur.years[yr].rows,rc=$('#rc');if(!rc)return;
 const setv=(el,v)=>{if(document.activeElement!==el)el.value=v};
 rc.querySelectorAll('tbody tr').forEach((tr,i)=>{
  const r=rows[i],o=K[i],q=f=>tr.querySelector(`[data-f="${f}"]`);
  q('pv').placeholder=r.pv?'':fin(o.prev);
  q('pv').classList.toggle('ov',!!r.pv);
  const u=tr.querySelector('.u');u.textContent=o.used!=null?o.used:'';u.classList.toggle('bad',!!o.bad);u.title=o.bad?'Present reading is lower than the previous reading - please check':'';
  const a=q('amt'),p=q('pen');
  setv(a,r.amt!==''&&r.amt!=null?r.amt:fin(o.amt));a.classList.toggle('ov',r.amt!==''&&r.amt!=null);
  setv(p,r.pen!==''&&r.pen!=null?r.pen:fin(o.pen));p.classList.toggle('ov',r.pen!==''&&r.pen!=null);
  tr.querySelector('.lt').classList.toggle('on',!!r.late);
  tr.querySelector('.tt').textContent=f2(o.tot);
  tr.classList.toggle('unp',o.tot!=null&&!o.paid);tr.classList.toggle('pd',o.tot!=null&&o.paid)});
 const S=totals(K);
 $('#rcSum').innerHTML=`<div><small>Total Amount (${yr})</small><b>${peso(S.amt)}</b></div><div><small>Penalties</small><b>${peso(S.pen)}</b></div><div><small>Total Billed</small><b>${peso(S.tot)}</b></div><div><small>Paid</small><b style="color:#16a34a">${peso(S.paid)}</b></div><div><small>Unpaid (${S.unp} month${S.unp==1?'':'s'})</small><b style="color:${S.unpaid?'#dc2626':'inherit'}">${peso(S.unpaid)}</b></div>`}
const peso=n=>'₱ '+f2(n||0);

/* ---------- editing ---------- */
document.addEventListener('input',e=>{
 const t=e.target;if(!t.closest||!t.closest('#rc'))return;
 if(t.dataset.f){const i=+t.closest('tr').dataset.i,r=cur.years[yr].rows[i];r[t.dataset.f]=t.value.trim();
  later();refresh()}
 else if(t.dataset.h){cur[t.dataset.h]=t.value.trim();later();refresh()}
 else if(t.dataset.t){const v=num(t.value);if(v!=null)T[t.dataset.t][t.dataset.tf]=v;later();refresh()}
 else if(t.dataset.tp){const v=num(t.value);if(v!=null)T.pen=v;later();refresh()}});
document.addEventListener('change',e=>{
 if(e.target.id==='rcy'){yr=e.target.value;draw()}});
document.addEventListener('keydown',e=>{
 if(e.key!=='Enter'||!e.target.dataset||!e.target.dataset.f)return;
 const tr=e.target.closest('tr'),nx=tr&&tr.nextElementSibling;if(nx){const n=nx.querySelector(`[data-f="${e.target.dataset.f}"]`);if(n){e.preventDefault();n.focus();n.select&&n.select()}}});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-rc]');if(!b||!b.closest('#rc'))return;
 const a=b.dataset.rc;
 if(a==='close'){persist();$('#m').classList.remove('on');$('#mb').classList.remove('wide')}
 else if(a==='lock'){ro=!ro;$('#rc').classList.toggle('ro',ro);applyRo();b.className=ro?'o':'g';b.textContent=ro?'✎ Edit':'🔒 Lock (view only)'}
 else if(a==='print'){printCard()}
 else if(a==='tariff'){const x=$('#rcT');x.style.display=x.style.display==='none'?'block':'none'}
 else if(a==='addyear'){
  const ys=Object.keys(cur.years).sort(),def=String(ys.length?+ys[ys.length-1]+1:new Date().getFullYear()),y=(prompt('Add which year? (e.g. '+def+')',def)||'').trim();
  if(!y)return;if(!/^\d{4}$/.test(y))return toast('Type a 4-digit year, e.g. '+def,'#dc2626');
  if(!cur.years[y])cur.years[y]=blankYear();yr=y;persist();draw()}
 else if(a==='late'){const i=+b.closest('tr').dataset.i,r=cur.years[yr].rows[i];r.late=!r.late;r.pen='';later();refresh()}
 else if(a==='sync'){sync()}});

function sync(){
 const K=compute(cur);let unpaid=0,n=0,last='';
 Object.keys(K).forEach(y=>{K[y].forEach((o,i)=>{if(!o.paid&&o.tot!=null){unpaid+=o.tot;n++}const dp=cur.years[y].rows[i].dp;if(dp&&dp>last)last=dp})});
 unpaid=r2(unpaid);
 const p={balance:unpaid};if(last){p.year=last.slice(0,4);p.month=MONTHS[+last.slice(5,7)-1]}
 if(!confirm(`Update the Municipal list for ${rec.name}?\n\nRemaining Balance: ${peso(unpaid)} (${n} unpaid month${n==1?'':'s'}, all years)`+(last?`\nLast Payment: ${p.month} ${p.year}`:'')+`\n\nThis replaces the balance now shown in the Municipal list.`))return;
 persist();MUNI.update(id,p);toast('✔ Municipal list updated · Remaining balance '+peso(unpaid),'#16a34a')}

/* ---------- print (looks like the paper card) ---------- */
function printCard(){
 persist();
 const K=compute(cur)[yr],rows=cur.years[yr].rows,S=totals(K);
 const body=rows.map((r,i)=>{const o=K[i],pv=(i===0&&o.prev!=null)||r.pv?fin(o.prev):'';
  return `<tr><td class="mo">${MONTHS[i]}</td><td class="n">${esc(pv)}</td><td class="n">${esc(r.pr||'')}</td><td class="n">${o.used!=null?o.used:''}</td><td class="n">${f2(o.amt)}</td><td class="n">${f2(o.pen)}</td><td class="n">${f2(o.tot)}</td><td class="orc">${esc(r.orn||'')}${r.dp?'<br><small>'+mdy(r.dp)+'</small>':''}</td><td>${esc(r.rem||'')}</td></tr>`}).join('');
 $('#pa').innerHTML=`<div class="rcp"><h1>REGISTER CARD OF WATER SUBSCRIBER</h1><h2>MOGPOG, MARINDUQUE</h2>
 <div class="rph"><div><div class="ln">${esc(rec.name)}</div><div class="cap">NAME OF SUBSCRIBER</div><div class="ln">${esc(cur.addr)}</div><div class="cap">ADDRESS</div><div class="ln">${esc(cur.kind)}</div><div class="cap">KIND</div></div>
 <div><div class="ln">${esc(cur.meter)}</div><div class="cap">METER NO.</div><div class="ln">${esc(mdy(cur.installed))}</div><div class="cap">DATE INSTALLED</div><div class="ln">${esc(cur.initial)}</div><div class="cap">INITIAL READING</div></div></div>
 <table class="rpt"><thead><tr><th>PERIOD COVERED<br>${yr}</th><th>PREVIOUS<br>READING</th><th>PRESENT<br>READING</th><th>CU. METER<br>USED</th><th>AMOUNT</th><th>ARREARS /<br>PENALTY</th><th>TOTAL<br>AMOUNT DUE</th><th>O.R. NUMBER /<br>DATE PAID</th><th>REMARKS</th></tr></thead><tbody>${body}</tbody>
 <tfoot><tr><td class="mo">TOTAL</td><td></td><td></td><td></td><td class="n">${f2(S.amt)}</td><td class="n">${f2(S.pen)}</td><td class="n">${f2(S.tot)}</td><td colspan="2" style="font-size:11px">Unpaid: <b>${peso(S.unpaid)}</b></td></tr></tfoot></table>
 <div class="rpf">Printed ${new Date().toLocaleDateString('en-PH',{year:'numeric',month:'long',day:'numeric'})} · Office of the Administrator · Waterworks</div></div>`;
 window.print()}

/* ---------- API for municipal.js ---------- */
window.RC={open,all:()=>CARDS,has:i=>!!CARDS[i]&&hasData(CARDS[i]),
 drop:i=>{if(CARDS[i]){delete CARDS[i];persist()}},
 merge:o=>{if(o&&typeof o==='object'){Object.keys(o).forEach(k=>CARDS[k]=o[k]);persist()}}};
})();
