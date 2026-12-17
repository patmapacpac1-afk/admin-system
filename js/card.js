/* Register Card of Water Subscriber (Mogpog, Marinduque)
   Opens from the Municipal list. Editable, viewable, printable. Data is saved in the browser (wm_cards_v1).
   Computation (from the sample card):
     Previous reading  = last present reading
     Cu. meter used    = present reading - previous reading
     Amount (Residential) = minimum charge for the first 10 cu.m (P50.00) + P12.50 for every cu.m above 10
                            e.g. 12 cu.m = 75.00 | 20 cu.m = 175.00 | 29 cu.m = 287.50
     Penalty (late)    = 15% of the amount (e.g. 137.50 -> 20.63)
     Total amount due  = amount + arrears/penalty
     Balance brought forward (year CARRY_FROM and later): the unpaid balance of the earlier years is added
                            to the January Total Amount Due automatically. It is automatic and cannot be edited.
                            If January's Total Amount Due is typed by hand, it is NOT added, and a warning shows.
     Credit            = paid more than due; it is taken off the next January (the Municipal list gets 0, not a minus).
   Phone readings: readings sent from the meter readers' app (Supabase table "readings", not app_data) are put on the
     card AUTOMATICALLY (no Accept button) by an Admin's browser: when the Municipal page opens and every 5 minutes,
     only while no card is open. A month that already has a different present reading keeps the card's number (the
     card always wins) and shows "⚠ phone: N". Placed readings show a small 📱 mark until the number is typed over.
   Everything can still be typed over by hand (including Previous Reading and Total Amount Due);
   typed values are shown in blue, and clearing the box goes back to automatic. */
(function(){
'use strict';
const CK='wm_cards_v1',TK='wm_tariff_v1';
const CARRY_FROM=2027;   /* first year that takes over the unpaid balance of the earlier years; older years are calculated the old way so existing cards do not change */
const MONTHS=['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const r2=n=>Math.round((+n+1e-9)*100)/100;
const f2=n=>n==null||n===''?'':(+n).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});
const fin=n=>n==null?'':Number.isInteger(n)?String(n):n.toFixed(2);
const num=v=>{if(v===''||v==null)return null;const n=parseFloat(String(v).replace(/,/g,''));return isFinite(n)?n:null};
/* Amount Paid: 500+300 = two payments. Only numbers and + are allowed: anything else (e.g. 500-100) returns false,
   so a typing mistake is shown in red instead of being read as a different amount. */
const PAIDPART=/^(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$|^\.\d+$/;
const paidNum=v=>{if(v==null||String(v).trim()==='')return null;let t=0,any=false;
 for(const x of String(v).split('+').map(s=>s.trim())){if(!x)continue;if(!PAIDPART.test(x))return false;t+=num(x);any=true}
 return any?r2(t):false};
const nk=s=>String(s||'').toLowerCase().replace(/[^a-z0-9ñ ]+/g,' ').split(/\s+/).filter(w=>w.length>1).sort().join(' ');
const mdy=d=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d||'');return m?(+m[2])+'/'+(+m[3])+'/'+m[1].slice(2):''};
function toast(t,c='#0b57a4'){const e=$('#toast');if(!e)return;e.textContent=t;e.style.background=c;e.style.display='block';clearTimeout(e.t);e.t=setTimeout(()=>e.style.display='none',3800)}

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
 const out={};let last=null,acc=0,prevHad=false;   /* prevHad = the month before has a present reading */   /* last = last present reading, acc = unpaid balance so far */
 Object.keys(c.years).sort().forEach(y=>{
  const Y=c.years[y],cy=+y>=CARRY_FROM,bf=cy?acc:0;   /* always automatic: it cannot be typed over */
  const R=Y.rows.map((r,i)=>{
   const o={},pv=num(r.pv),pr=num(r.pr);
   o.prev=pv!=null?pv:last;o.pr=pr;
   o.showPrev=pv!=null||pr!=null||prevHad;prevHad=pr!=null;   /* the Previous Reading box is filled only for the month right after a reading */
   if(pr!=null&&o.prev!=null){o.used=pr-o.prev;o.bad=o.used<0}
   const a=num(r.amt);o.amt=a!=null?a:(o.used!=null&&!o.bad?tariff(c.kind,o.used):null);
   const p=num(r.pen);o.pen=p!=null?p:(r.late&&o.amt!=null?penalty(o.amt):null);
   o.bf=i===0?bf:0;   /* the brought-forward balance is added to January */
   const t=num(r.tot),own=o.amt!=null||o.pen!=null;
   o.tot=t!=null?t:(own||o.bf!==0?r2((o.amt||0)+(o.pen||0)+o.bf):null);
   o.bfIn=t!=null?0:o.bf;   /* brought forward really inside the total (a typed total replaces it) */
   o.bfLost=t!=null&&o.bf!==0;   /* typed January total: the brought-forward balance is NOT added - warned on screen */
   const ap=paidNum(r.ap);o.apBad=ap===false;
   const hasPay=!!(r.orn||r.dp)||typeof ap==='number';   /* O.R./date with no Amount Paid = paid in full */
   o.paidAmt=o.apBad?0:hasPay?(typeof ap==='number'?ap:(o.tot!=null?Math.max(o.tot,0):0)):0;   /* a mistyped Amount Paid counts as nothing paid until it is fixed */
   const d=r2((o.tot||0)-o.paidAmt);
   o.rem=o.tot!=null?Math.max(d,0):0;   /* what is still unpaid in this month */
   o.extra=Math.max(-d,0);   /* paid more than due (or a credit in January): carried forward as a credit */
   o.pay=hasPay;o.paid=hasPay&&o.rem===0;
   if(pr!=null)last=pr;return o});
  const un=r2(sum(R,o=>o.rem)-sum(R,o=>o.extra));   /* below zero = credit */
  acc=cy?un:r2(acc+un);   /* from CARRY_FROM on, January already holds the earlier balance, so it must not be added twice */
  R.bf={v:bf,on:cy};R.after=acc;   /* extra info for the screen: brought forward, balance after this year */
  out[y]=R});
 return out}
const sum=(R,f)=>r2(R.reduce((a,o)=>a+(f(o)||0),0));
function totals(R){return{amt:sum(R,o=>o.amt),pen:sum(R,o=>o.pen),tot:sum(R,o=>o.tot),paid:sum(R,o=>o.paidAmt),unpaid:sum(R,o=>o.rem),unp:R.filter(o=>o.rem>0).length,credit:sum(R,o=>o.extra)}}
const hasReadings=c=>Object.values(c.years).some(y=>y.rows.some(r=>r.pr||r.pv||r.amt||r.tot||r.ap||r.orn||r.dp));
const hasData=c=>hasReadings(c)||c.initial;
const blankYear=()=>({rows:Array.from({length:12},()=>({}))});

/* ---------- phone readings (Supabase table "readings") ---------- */
let PHONE={};   /* 'YYYY-MM' -> the newest phone reading not yet accepted, for the open card */
const pad2=n=>String(n).padStart(2,'0');
async function loadPhone(rid){
 PHONE={};const S=window.SB_REST,h=S&&S.headers();if(!h)return;
 try{
  const r=await fetch(S.url+'readings?select=uuid,month,present_reading,remark,notes,recorded_by,date_recorded,updated_at&web_id=eq.'+encodeURIComponent(rid)+'&deleted_at=is.null&accepted_at=is.null&order=updated_at.desc',{headers:h});
  if(!r.ok){console.warn('[card] phone readings',r.status);return}
  const P={};(await r.json()).forEach(x=>{if(!P[x.month])P[x.month]=x});
  if(id!==rid)return;   /* another card was opened meanwhile */
  PHONE=P;
  let add=false;Object.keys(P).forEach(m=>{const y=m.slice(0,4);if(!cur.years[y]){cur.years[y]=blankYear();add=true}});
  /* none of them in the year on screen: go to the newest year that has one, so they are not missed */
  const pys=[...new Set(Object.keys(P).map(m=>m.slice(0,4)))].sort();
  if(pys.length&&!pys.includes(yr)){yr=pys[pys.length-1];add=true;toast('📱 Phone reading(s) for '+yr+' - shown in this year','#7c3aed')}
  if(add)draw();else refresh();
 }catch(e){console.warn('[card] phone readings',e)}}
/* Put waiting phone readings on the cards (Admin only). Each reading is first "claimed" on the server
   (accepted_at set only if still empty), so two office computers never place the same one twice.
   Runs only while no card is open, after re-reading the cards from storage, so it never saves an old copy. */
const AUTO_EVERY=5*60*1000;let autoBusy=false;
const cardOpen=()=>{const m=$('#m');return !!(m&&m.classList.contains('on')&&$('#rc'))};
async function autoPlace(){
 if(autoBusy||cardOpen()||!(window.AUTH&&AUTH.isAdmin)||!window.MUNI)return;
 const S=window.SB_REST,h=S&&S.headers();if(!h)return;
 autoBusy=true;
 const claim=(u,v)=>fetch(S.url+'readings?uuid=eq.'+encodeURIComponent(u)+(v?'&accepted_at=is.null':''),{method:'PATCH',
  headers:{...h,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({accepted_at:v})}).then(r=>r.ok?r.json():[]).catch(()=>[]);
 try{
  const r=await fetch(S.url+'readings?select=uuid,web_id,month,present_reading,remark,notes,updated_at&deleted_at=is.null&accepted_at=is.null&present_reading=not.is.null&order=updated_at.desc&limit=1000',{headers:h});
  if(!r.ok){if(r.status!==404)console.warn('[card] phone readings',r.status);return}
  const list=await r.json();if(!list.length||cardOpen())return;
  try{const c=JSON.parse(localStorage.getItem(CK));if(c&&typeof c==='object'&&!Array.isArray(c))CARDS=c}catch(e){}
  const seen=new Set(),done=[],gone=[];
  for(const p of list){
   const k=p.web_id+'|'+p.month;if(seen.has(k))continue;seen.add(k);   /* the newest one per subscriber and month */
   const sub=MUNI.get(p.web_id);if(!sub){gone.push(p);continue}       /* subscriber no longer on the list: not placed */
   const y=p.month.slice(0,4),i=+p.month.slice(5,7)-1;if(!(i>=0&&i<12))continue;
   const c=CARDS[p.web_id]||mkCard(sub),row=c.years[y]&&c.years[y].rows[i],pv=+p.present_reading;
   const has=row&&row.pr!==''&&row.pr!=null;
   if(has&&num(row.pr)!==pv)continue;                                  /* card wins: shown as ⚠ on the card */
   if(!(await claim(p.uuid,new Date().toISOString())).length)continue; /* another computer took it */
   if(cardOpen()){await claim(p.uuid,null);break}                      /* a card was opened meanwhile: stop, try later */
   if(has)continue;                                                    /* same number already on the card: just marked */
   if(!CARDS[p.web_id])CARDS[p.web_id]=c;
   if(!c.years[y])c.years[y]=blankYear();
   const w=c.years[y].rows[i];w.pr=fin(pv);w.ph=1;
   const note=[p.remark&&p.remark!=='No issue'?p.remark:'',p.notes||''].filter(Boolean).join(' - ');
   if(note)w.rem=w.rem?w.rem+' / '+note:note;                         /* added to the office's remark, never replacing it */
   done.push(p)}
  if(!done.length)return;
  if(!persist()){for(const p of done)await claim(p.uuid,null);return}  /* not saved: give them back, tried again later */
  toast('📱 '+done.length+' phone reading'+(done.length==1?'':'s')+' added to the register cards','#16a34a');
  if(gone.length)console.warn('[card] phone readings for subscribers no longer on the list:',gone.map(p=>p.web_id+' '+p.month).join(', '));
 }catch(e){console.warn('[card] placing phone readings',e)}
 finally{autoBusy=false}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(autoPlace,1500));else setTimeout(autoPlace,1500);
setInterval(autoPlace,AUTO_EVERY);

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
 ro=hasReadings(cur);PHONE={};draw();loadPhone(rid)}

/* ---------- screen ---------- */
function draw(){
 const ys=Object.keys(cur.years).sort(),rows=cur.years[yr].rows;
 const H=(k,l,t)=>`<div><label>${l}</label><input ${t?`type="${t}"`:'type="text"'} data-h="${k}" value="${esc(cur[k])}"></div>`;
 const tin=(k,f,l,st)=>`<div><label>${l}</label><input type="number" step="${st||'0.01'}" data-t="${k}" data-tf="${f}" value="${T[k][f]}"></div>`;
 $('#mb').classList.add('wide');
 $('#mb').innerHTML=`<div class="rc ${ro?'ro':''}" id="rc">
 <div class="row" style="justify-content:space-between;align-items:flex-start"><div><h2>🧾 Register Card of Water Subscriber</h2><span style="color:var(--mu)">Mogpog, Marinduque</span></div>
  <div class="row"><span id="rcSave" class="rcs"></span><button id="rcLock" data-rc="lock" class="${ro?'o':'g'}">${ro?'✎ Edit':'🔒 Lock (view only)'}</button><button class="p" data-rc="print">Print</button><button data-rc="close">✕</button></div></div>
 <div class="rch">
  <div><label>Name of Subscriber</label><input type="text" value="${esc(rec.name)}" readonly style="font-weight:700" title="Change the name using ✎ Edit in the Municipal list"></div>
  ${H('addr','Address')}${H('kind','Kind (Residential / Commercial)')}${H('meter','Meter No.')}${H('installed','Date Installed','date')}${H('initial','Initial Reading')}
 </div>
 <div class="row rcb"><label style="font-weight:700">Period Covered (Year)</label><select id="rcy">${ys.map(y=>`<option ${y===yr?'selected':''}>${y}</option>`).join('')}</select>
  <button class="sm" data-rc="addyear">Add Year</button><button class="sm" data-rc="tariff">Rates & Penalty</button><button class="sm g" data-rc="sync" title="Copy the unpaid total to the Remaining Balance in the Municipal list">Update Municipal Balance</button></div>
 <div id="rcT" class="rct-set" style="display:none"><b>Rates (apply to all cards)</b>
  <div class="rch" style="margin:8px 0 0">${tin('Residential','minCu','Residential: first __ cu.m = minimum','1')}${tin('Residential','minAmt','Residential: minimum charge (₱)')}${tin('Residential','rate','Residential: ₱ per cu.m above minimum')}
  ${tin('Commercial','minCu','Commercial: first __ cu.m = minimum','1')}${tin('Commercial','minAmt','Commercial: minimum charge (₱)')}${tin('Commercial','rate','Commercial: ₱ per cu.m above minimum')}
  <div><label>Late penalty (%)</label><input type="number" step="0.01" data-tp="pen" value="${T.pen}"></div></div>
  <small style="color:var(--mu)">Commercial uses the same numbers as Residential until you give me its formula.</small></div>
 ${+yr>=CARRY_FROM?`<div class="bfbox"><label>Balance brought forward (₱)</label><input data-bf readonly tabindex="-1"><small id="bfNote"></small></div>`:''}
 <div class="ctw" style="margin-top:10px"><table class="rct"><thead><tr><th>Month</th><th>Previous Reading</th><th>Present Reading</th><th>Cu. Meter Used</th><th>Amount</th><th>Arrears / Penalty</th><th>Total Amount Due</th><th>O.R. Number</th><th>Date Paid</th><th>Amount Paid</th><th>Balance</th><th>Remarks</th></tr></thead><tbody>
 ${rows.map((r,i)=>`<tr data-i="${i}"><th class="mo">${MONTHS[i]}</th>
  <td><input data-f="pv" inputmode="decimal" value="${esc(r.pv)}"></td>
  <td><input data-f="pr" inputmode="decimal" value="${esc(r.pr)}"><small class="ph"></small></td>
  <td class="u"></td>
  <td><input data-f="amt" inputmode="decimal"></td>
  <td class="pn"><input data-f="pen" inputmode="decimal"><button class="lt" data-rc="late" title="Late: add the penalty %">%</button></td>
  <td class="tt"><input data-f="tot" inputmode="decimal"><small class="bfn"></small></td>
  <td><input data-f="orn" class="l" value="${esc(r.orn)}"></td>
  <td><input data-f="dp" type="date" class="l" value="${esc(r.dp)}"></td>
  <td><input data-f="ap" inputmode="decimal" title="Amount actually paid. Leave empty if paid in full. Several payments: 500+300"></td>
  <td class="bl"></td>
  <td><input data-f="rem" class="l" value="${esc(r.rem)}"></td></tr>`).join('')}
 </tbody></table></div>
 <div class="rcsum" id="rcSum"></div>
 <p class="rchint">Type the <b>Present Reading</b> – the cu.m used, amount and total are computed for you. Press <b>%</b> on a month that was paid late to add the ${T.pen}% penalty. Enter the <b>O.R. Number / Date Paid</b> once paid; months with a bill but no payment count as <b>unpaid</b> (shown in red). Press <b>Enter</b> to jump to the next month. The <b>Previous Reading</b> is filled in from the last present reading (even from December of last year). <b>Total Amount Due</b> can be typed over, e.g. to put in the exact unpaid balance in December; it carries into January of the next year. <b>Partial payment:</b> enter the O.R. Number and Date Paid, then type the amount really paid in <b>Amount Paid</b> (several payments: <b>500+300</b>); what is left shows in <b>Balance</b>, stays unpaid and carries forward. Leave Amount Paid empty if paid in full.</p>
 <div class="foot"><button data-rc="close">Close</button><button class="p" data-rc="print">Print this year</button></div></div>`;
 $('#m').classList.add('on');applyRo();refresh()}
function applyRo(){document.querySelectorAll('#rc [data-f],#rc [data-h],#rc [data-t],#rc [data-tp]').forEach(i=>i.readOnly=ro)}

function refresh(){
 const K=compute(cur)[yr],rows=cur.years[yr].rows,rc=$('#rc');if(!rc)return;
 const setv=(el,v)=>{if(document.activeElement!==el)el.value=v};
 rc.querySelectorAll('tbody tr').forEach((tr,i)=>{
  const r=rows[i],o=K[i],q=f=>tr.querySelector(`[data-f="${f}"]`);
  const v=q('pv');setv(v,r.pv?r.pv:(o.showPrev?fin(o.prev):''));v.classList.toggle('ov',!!r.pv);   /* automatic = last present reading */
  const u=tr.querySelector('.u');u.textContent=o.used!=null?o.used:'';u.classList.toggle('bad',!!o.bad);u.title=o.bad?'Present reading is lower than the previous reading - please check':'';
  const a=q('amt'),p=q('pen');
  setv(a,r.amt!==''&&r.amt!=null?r.amt:fin(o.amt));a.classList.toggle('ov',r.amt!==''&&r.amt!=null);
  setv(p,r.pen!==''&&r.pen!=null?r.pen:fin(o.pen));p.classList.toggle('ov',r.pen!==''&&r.pen!=null);
  tr.querySelector('.lt').classList.toggle('on',!!r.late);
  const tt=q('tot'),ty=r.tot!==''&&r.tot!=null;setv(tt,ty?r.tot:fin(o.tot));tt.classList.toggle('ov',ty);
  const bn=tr.querySelector('.bfn');bn.textContent=o.bfLost?'⚠ Typed by hand: the '+peso(o.bf)+(o.bf<0?' credit':' brought forward')+' is NOT included. Clear this box to add it.':o.bfIn!==0?'incl. '+peso(o.bfIn)+(o.bfIn<0?' credit':' brought forward'):'';bn.classList.toggle('w',o.bfLost);
  const ap=q('ap'),ay=r.ap!==''&&r.ap!=null;setv(ap,ay?r.ap:(o.pay?fin(o.paidAmt):''));ap.classList.toggle('ov',ay);
  ap.classList.toggle('bad',o.apBad);ap.title=o.apBad?'Use only numbers and + (e.g. 500+300). Counted as nothing paid until fixed.':'Amount actually paid. Leave empty if paid in full. Several payments: 500+300';
  const bl=tr.querySelector('.bl');bl.textContent=o.extra>0?'−'+f2(o.extra):o.tot!=null?f2(o.rem):'';bl.classList.toggle('r',o.rem>0);bl.classList.toggle('cr',o.extra>0);bl.title=o.extra>0?'Paid '+peso(o.extra)+' more than due: a credit, taken off next January':'';
  const ph=tr.querySelector('.ph'),pr=PHONE[yr+'-'+pad2(i+1)];let pt='';
  if(pr){const pv=pr.present_reading==null?null:+pr.present_reading,by=esc(pr.recorded_by||'phone'),note=pr.remark&&pr.remark!=='No issue'?' · '+esc(pr.remark):'';
   if(pv==null)pt=`<span title="From ${by}">📱 no reading${note}</span>`;
   else if(o.pr==null)pt=`<span title="From ${by}${pr.date_recorded?', '+esc(pr.date_recorded):''}. It is added to the card automatically by an Admin's browser (within 5 minutes, while no card is open).">📱 ${fin(pv)}${note} · waiting</span>`;
   else if(o.pr!==pv)pt=`<span class="w" title="The card keeps its own reading. Change it by hand if the phone is right.">⚠ phone: ${fin(pv)}</span>`}
  else if(r.ph&&o.pr!=null)pt='<span title="Sent from a meter reader\'s phone">📱 from phone</span>';
  ph.innerHTML=pt;
  tr.classList.toggle('unp',o.rem>0);tr.classList.toggle('pd',o.tot!=null&&o.rem===0&&o.pay)});
 const S=totals(K),B=K.bf,bx=rc.querySelector('[data-bf]');
 if(bx){bx.value=f2(B.v);
  const ys=Object.keys(cur.years).sort(),pyr=ys[ys.indexOf(yr)-1];
  $('#bfNote').textContent=(B.v<0?'A credit (paid ahead): it is taken off January. ':'')+(pyr?'Automatic, cannot be edited: the unpaid balance up to '+pyr+'. To change it, fix the unpaid amount in December '+pyr+'.':'Automatic, cannot be edited. Nothing to carry over yet.')+(K[0].bfLost?' ⚠ January Total Amount Due was typed by hand, so this amount is NOT in it.':'');
  $('#bfNote').classList.toggle('w',!!K[0].bfLost)}
 $('#rcSum').innerHTML=`<div><small>Total Amount (${yr})</small><b>${peso(S.amt)}</b></div><div><small>Penalties</small><b>${peso(S.pen)}</b></div>${B.on?`<div><small>Brought Forward${K[0].bfLost?' (not in January total)':''}</small><b>${peso(B.v)}</b></div>`:''}<div><small>Total Billed${B.on&&!K[0].bfLost?' (incl. brought forward)':''}</small><b>${peso(S.tot)}</b></div><div><small>Paid</small><b style="color:#16a34a">${peso(S.paid)}</b></div>${S.credit?`<div><small>Extra Paid (credit)</small><b style="color:#16a34a">${peso(S.credit)}</b></div>`:''}<div><small>Unpaid (${S.unp} month${S.unp==1?'':'s'})</small><b style="color:${S.unpaid?'#dc2626':'inherit'}">${peso(S.unpaid)}</b></div>`}
const peso=n=>'₱ '+f2(n||0);

/* ---------- editing ---------- */
document.addEventListener('input',e=>{
 const t=e.target;if(!t.closest||!t.closest('#rc'))return;
 if(t.dataset.f){const i=+t.closest('tr').dataset.i,r=cur.years[yr].rows[i];r[t.dataset.f]=t.value.trim();if(t.dataset.f==='pr')delete r.ph;   /* typed over: no longer the phone's */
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
 if(a==='close'){persist();$('#m').classList.remove('on');$('#mb').classList.remove('wide');setTimeout(autoPlace,500)}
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
 const K=compute(cur),ys=Object.keys(K).sort(),L=ys[ys.length-1];let last='';
 ys.forEach(y=>K[y].forEach((o,i)=>{const dp=cur.years[y].rows[i].dp;if(dp&&dp>last)last=dp}));
 /* before CARRY_FROM: every unpaid month of every year; from CARRY_FROM: the latest year, which already holds the earlier balance in January */
 const unp=o=>o.rem>0,carry=+L>=CARRY_FROM,n=carry?K[L].filter(unp).length:ys.reduce((a,y)=>a+K[y].filter(unp).length,0);
 const after=K[L].after,unpaid=Math.max(after,0),credit=after<0?-after:0;   /* the Municipal list shows no credits: a credit is sent as 0 and stays on the card */
 const p={balance:unpaid};if(last){p.year=last.slice(0,4);p.month=MONTHS[+last.slice(5,7)-1]}
 if(!confirm(`Update the Municipal list for ${rec.name}?\n\nRemaining Balance: ${peso(unpaid)} (${n} unpaid month${n==1?'':'s'}${carry?' in '+L:', all years'}${carry&&K[L][0].bfIn>0&&K[L][0].rem>0?', includes the balance brought forward':''})`+(credit?`\nCredit (paid ahead): ${peso(credit)} - kept on the card, taken off next January`:'')+(carry&&K[L][0].bfLost?`\n\n⚠ January ${L} Total Amount Due was typed by hand: the ${peso(K[L][0].bf)} brought forward is NOT included.`:'')+(last?`\nLast Payment: ${p.month} ${p.year}`:'')+`\n\nThis replaces the balance now shown in the Municipal list.`))return;
 persist();MUNI.update(id,p);toast('✔ Municipal list updated · Remaining balance '+peso(unpaid),'#16a34a')}

/* ---------- print (looks like the paper card) ---------- */
function printCard(){
 persist();
 const K=compute(cur)[yr],rows=cur.years[yr].rows,S=totals(K);
 const body=rows.map((r,i)=>{const o=K[i],pv=(i===0&&o.prev!=null)||r.pv?fin(o.prev):'';
  return `<tr><td class="mo">${MONTHS[i]}</td><td class="n">${esc(pv)}</td><td class="n">${esc(r.pr||'')}</td><td class="n">${o.used!=null?o.used:''}</td><td class="n">${f2(o.amt)}</td><td class="n">${f2(o.bfIn!==0?r2((o.pen||0)+o.bfIn):o.pen)}</td><td class="n">${f2(o.tot)}</td><td class="orc">${esc(r.orn||'')}${r.dp?'<br><small>'+mdy(r.dp)+'</small>':''}${o.pay&&o.rem>0?'<br><small>Paid '+f2(o.paidAmt)+' · Bal '+f2(o.rem)+'</small>':''}</td><td>${esc(r.rem||'')}</td></tr>`}).join('');
 $('#pa').innerHTML=`<div class="rcp"><h1>REGISTER CARD OF WATER SUBSCRIBER</h1><h2>MOGPOG, MARINDUQUE</h2>
 <div class="rph"><div><div class="ln">${esc(rec.name)}</div><div class="cap">NAME OF SUBSCRIBER</div><div class="ln">${esc(cur.addr)}</div><div class="cap">ADDRESS</div><div class="ln">${esc(cur.kind)}</div><div class="cap">KIND</div></div>
 <div><div class="ln">${esc(cur.meter)}</div><div class="cap">METER NO.</div><div class="ln">${esc(mdy(cur.installed))}</div><div class="cap">DATE INSTALLED</div><div class="ln">${esc(cur.initial)}</div><div class="cap">INITIAL READING</div></div></div>
 <table class="rpt"><thead><tr><th>PERIOD COVERED<br>${yr}</th><th>PREVIOUS<br>READING</th><th>PRESENT<br>READING</th><th>CU. METER<br>USED</th><th>AMOUNT</th><th>ARREARS /<br>PENALTY</th><th>TOTAL<br>AMOUNT DUE</th><th>O.R. NUMBER /<br>DATE PAID</th><th>REMARKS</th></tr></thead><tbody>${body}</tbody>
 <tfoot><tr><td class="mo">TOTAL</td><td></td><td></td><td></td><td class="n">${f2(S.amt)}</td><td class="n">${f2(K[0].bfIn!==0?r2(S.pen+K[0].bfIn):S.pen)}</td><td class="n">${f2(S.tot)}</td><td colspan="2" style="font-size:11px">Unpaid: <b>${peso(S.unpaid)}</b></td></tr></tfoot></table>
 <div class="rpf">Printed ${new Date().toLocaleDateString('en-PH',{year:'numeric',month:'long',day:'numeric'})} · Office of the Administrator · Waterworks</div></div>`;
 window.print()}

/* ---------- API for municipal.js ---------- */
window.RC={open,all:()=>CARDS,has:i=>!!CARDS[i]&&hasData(CARDS[i]),
 drop:i=>{if(CARDS[i]){delete CARDS[i];persist()}},
 merge:o=>{if(o&&typeof o==='object'){Object.keys(o).forEach(k=>CARDS[k]=o[k]);persist()}},
/* a phone edit of the opening reading (js/phone-edits.js): re-read the cards first so an old copy is never saved;
   never while a card is open. Returns true when saved. */
 setInitial:(i,v)=>{if(cardOpen())return false;const r=MUNI.get(i);if(!r)return false;
  try{const c=JSON.parse(localStorage.getItem(CK));if(c&&typeof c==='object'&&!Array.isArray(c))CARDS=c}catch(e){}
  const c=CARDS[i]||(CARDS[i]=mkCard(r));c.initial=v==null?'':String(v);return persist()},
 initial:i=>CARDS[i]?CARDS[i].initial:''};
})();
