/* Inventory of Admin Office, Waterworks, Slaughterhouse and Cemetery.
   CSV format (same as your files):  Item No.,Unit,Description,Quantity   (+ optional 5th column: Remarks) */
(function(){
'use strict';
const KEY='wm_inventory_v1',OKEY='wm_inv_office';
const OFFS=[['admin','Admin Office','🏛','Office of the Administrator'],['waterworks','Waterworks','💧','Waterworks'],['slaughterhouse','Slaughterhouse','🐖','Slaughterhouse'],['cemetery','Cemetery','🪦','Cemetery']];
const UNITS=['pcs','Unit','set','pairs','rolls','meters','gal','box','kg','liters'];
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const stamp=()=>new Date().toISOString().slice(0,10);
const today=()=>new Date().toLocaleDateString('en-PH',{year:'numeric',month:'long',day:'numeric'});
const toast=(t,c='#772f37')=>{const e=$('#toast');e.textContent=t;e.style.background=c;e.style.display='block';clearTimeout(e.t);e.t=setTimeout(()=>e.style.display='none',4200)};
const qn=v=>{const n=parseFloat(String(v==null?'':v).replace(/,/g,''));return isFinite(n)?n:0};
const fq=n=>Number.isInteger(+n)?String(+n):(+n).toFixed(2).replace(/0+$/,'').replace(/\.$/,'');

/* ---------------- data ---------------- */
let INV=null;
/* AUTOMATIC ITEM NUMBERS: the number is always the position in the list (1, 2, 3 ...).
   After adding, deleting or importing, every office is renumbered so there are never gaps or duplicates. */
function renumber(k){INV[k].forEach((r,i)=>r.no=i+1)}
function sortByNo(k){const A=INV[k],ix=new Map(A.map((r,i)=>[r,i])),v=r=>qn(r.no)>0?qn(r.no):1e9;A.sort((a,b)=>v(a)-v(b)||ix.get(a)-ix.get(b))}
function fixAll(){OFFS.forEach(x=>{sortByNo(x[0]);renumber(x[0])})}
function load(){
 let o=null;try{o=JSON.parse(localStorage.getItem(KEY))}catch(e){}
 if(!o||typeof o!=='object'||Array.isArray(o)){
  o={};OFFS.forEach(x=>o[x[0]]=[]);
  if(typeof INV_SEED!=='undefined')for(const k in INV_SEED)o[k]=INV_SEED[k].map(a=>({id:uid(),no:a[0],unit:a[1],desc:a[2],qty:a[3],remarks:''}));
  INV=o;fixAll();save();return}
 OFFS.forEach(x=>{if(!Array.isArray(o[x[0]]))o[x[0]]=[]});INV=o;fixAll();save()}
function save(){try{localStorage.setItem(KEY,JSON.stringify(INV));return true}catch(e){toast('Browser storage is full - NOT saved. Use 💾 Backup now.','#dc2626');return false}}

/* ---------------- state ---------------- */
let cur=null;try{cur=localStorage.getItem(OKEY)}catch(e){}if(!OFFS.some(o=>o[0]===cur))cur='waterworks';
let q='',fu='',fk='all',pg=1,ps=50,SORT={k:'no',d:1},L=[];
const off=()=>OFFS.find(o=>o[0]===cur),items=()=>INV[cur];
const isF=()=>!!(q||fu||fk!=='all');
function filtered(){
 const t=q.trim().toLowerCase();
 const A=items().filter(r=>(!fu||r.unit===fu)&&(fk==='all'||(fk==='out'?qn(r.qty)<=0:qn(r.qty)>0))&&(!t||[r.no,r.desc,r.unit,r.remarks].some(v=>String(v==null?'':v).toLowerCase().includes(t))));
 const k=SORT.k,d=SORT.d;
 return A.sort((a,b)=>d*(k==='no'?(qn(a.no)-qn(b.no)):k==='qty'?(qn(a.qty)-qn(b.qty)):String(a[k]||'').localeCompare(String(b[k]||''),undefined,{numeric:true}))||qn(a.no)-qn(b.no))}
/* Item numbers that are skipped (e.g. list goes 26, 28) - these are NOT counted as items because they are not in the list */
function gaps(key){const A=INV[key],ns=new Set(A.map(r=>qn(r.no)).filter(n=>n>0&&Number.isInteger(n))),mx=ns.size?Math.max(...ns):0,g=[];for(let i=1;i<=mx;i++)if(!ns.has(i))g.push(i);return{g,mx}}
const gtxt=g=>g.slice(0,12).join(', ')+(g.length>12?' +'+(g.length-12)+' more':'');
let FILL=false;
const nextNo=()=>items().length+1;

/* ---------------- screen ---------------- */
function render(){
 L=filtered();dashboard();
 $('#offs').innerHTML=OFFS.map(o=>{const a=INV[o[0]],out=a.filter(r=>qn(r.qty)<=0).length;
  return `<button class="off o-${o[0]} ${o[0]===cur?'on':''}" data-o="${o[0]}"><i>${o[2]}</i><b>${o[1]}</b><span>${a.length.toLocaleString()} item${a.length==1?'':'s'}${out?' · '+out+' out of stock':''}${gaps(o[0]).g.length?' · '+gaps(o[0]).g.length+' No. missing':''}</span></button>`}).join('');
 const o=off(),A=items(),out=A.filter(r=>qn(r.qty)<=0).length;
 $('#oname').textContent=o[2]+' '+o[1]+' Inventory';
 $('#osub').textContent=`${A.length.toLocaleString()} item(s) in the list${gaps(cur).mx>A.length?' (highest Item No. is '+gaps(cur).mx+')':''} · ${new Set(A.map(r=>r.unit).filter(Boolean)).size} kind(s) of unit${out?' · '+out+' out of stock':''}${isF()?' · showing '+L.length.toLocaleString()+' filtered':''} · Click a row to edit`;
 const us=[...new Set(A.map(r=>r.unit).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 $('#fu').innerHTML='<option value="">Unit: All</option>'+us.map(u=>`<option ${u===fu?'selected':''} value="${esc(u)}">${esc(u)}</option>`).join('');
 document.querySelectorAll('.it th[data-s]').forEach(th=>th.querySelector('span').textContent=SORT.k===th.dataset.s?(SORT.d>0?' ▲':' ▼'):'');
 const pages=Math.max(1,Math.ceil(L.length/ps));if(pg>pages)pg=pages;
 const from=(pg-1)*ps,rows=L.slice(from,from+ps);
 $('#tb').innerHTML=rows.map(r=>{const z=qn(r.qty)<=0;
  return `<tr data-id="${r.id}"><td>${esc(r.no)}</td><td><b>${esc(r.desc)}</b></td><td>${esc(r.unit)}</td>
  <td class="num"><button class="sm qb" data-a="dec" data-id="${r.id}" title="Minus 1">−</button><b class="${z?'z':''}">${fq(r.qty)}</b><button class="sm qb" data-a="inc" data-id="${r.id}" title="Plus 1">＋</button></td>
  <td>${esc(r.remarks)}</td>
  <td style="white-space:nowrap"><button class="sm" data-a="edit" data-id="${r.id}" title="Edit">✎</button> <button class="sm d" data-a="del" data-id="${r.id}" title="Delete">🗑</button></td></tr>`}).join('')
  ||`<tr><td colspan="6" class="empty">${A.length?'No items match your filters.':'No items yet in '+esc(o[1])+'. Press “＋ Add Item” or “⬆ Import CSV”.'}</td></tr>`;
 $('#info').textContent=L.length?`Showing ${from+1}–${Math.min(L.length,from+ps)} of ${L.length.toLocaleString()} item(s)`:'0 items';
 $('#pn').textContent=`Page ${pg} / ${pages}`;
 const t=$('#today');if(t)t.textContent=new Date().toLocaleDateString('en-PH',{weekday:'long',year:'numeric',month:'long',day:'numeric'})}


/* ---------------- dashboard of the four offices ---------------- */
const OCOL={admin:'#7f63e6',waterworks:'#ab8258',slaughterhouse:'#f2544f',cemetery:'#98a2b8'};
function dashboard(){
 const C=OFFS.map(o=>({k:o[0],n:o[1],i:o[2],c:INV[o[0]].length,out:INV[o[0]].filter(r=>qn(r.qty)<=0).length,...(()=>{const q=gaps(o[0]);return{g:q.g,mx:q.mx}})()}));
 const T=C.reduce((a,x)=>a+x.c,0),OUT=C.reduce((a,x)=>a+x.out,0),mx=Math.max(1,...C.map(x=>x.c));
 const R=70,Cc=2*Math.PI*R,gap=C.filter(x=>x.c>0).length>1?4:0;let off=0,seg='';
 C.forEach(x=>{if(!x.c)return;const len=x.c/T*Cc;seg+=`<circle cx="100" cy="100" r="${R}" fill="none" stroke="${OCOL[x.k]}" stroke-width="22" stroke-dasharray="${Math.max(len-gap,.1)} ${Cc}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"><title>${esc(x.n)}: ${x.c}</title></circle>`;off+=len});
 $('#dash').innerHTML=`<div class="ph2"><div><h3>Inventory Dashboard</h3><small>Total items of every office · click an office to open its list</small></div></div>
 <div class="idash">
  <div class="idn"><svg class="donut" viewBox="0 0 200 200"><circle cx="100" cy="100" r="${R}" fill="none" style="stroke:var(--bg)" stroke-width="22"/>${seg}<text class="big" x="100" y="106" text-anchor="middle">${T.toLocaleString()}</text><text class="sm2" x="100" y="126" text-anchor="middle">Total Items</text></svg></div>
  <div class="idb">${C.map(x=>`<div class="br click" data-o="${x.k}"><div class="t"><span>${x.i} ${esc(x.n)}</span><b>${x.c.toLocaleString()} item${x.c==1?'':'s'}${x.out?' · <span style="color:#dc2626">'+x.out+' out of stock</span>':''}</b></div><div class="tr"><i style="width:${x.c/mx*100}%;background:${OCOL[x.k]}"></i></div></div>${x.g.length?`<div class="gp">⚠ Item No. <b>${gtxt(x.g)}</b> ${x.g.length==1?'is':'are'} not in the list (highest No. is ${x.mx}). <button class="sm p" data-fill="${x.k}">＋ Add No. ${x.g[0]}</button></div>`:''}`).join('')}</div>
  <div class="ids"><div><small>Total Items (all offices)</small><b>${T.toLocaleString()}</b></div><div><small>Offices with items</small><b>${C.filter(x=>x.c).length} of ${C.length}</b></div><div><small>Skipped Item Nos.</small><b style="color:${C.some(x=>x.g.length)?'#d97706':'inherit'}">${C.reduce((a,x)=>a+x.g.length,0)}</b></div><div><small>Out of stock (0)</small><b style="color:${OUT?'#dc2626':'inherit'}">${OUT}</b></div></div>
 </div>`}

/* ---------------- add / edit / delete ---------------- */
const openM=h=>{$('#mb').innerHTML=h;$('#m').classList.add('on')},closeM=()=>$('#m').classList.remove('on');
function form(id,pre,fill){
 FILL=!!fill;
 const r=id?items().find(x=>x.id===id):{no:pre!=null?pre:nextNo(),unit:'pcs',desc:'',qty:1,remarks:''};if(!r)return;
 const units=[...new Set(UNITS.concat(OFFS.flatMap(o=>INV[o[0]].map(x=>x.unit)).filter(Boolean)))];
 openM(`<h2>${id?'Edit Item':'Add Item'} <small style="font-size:14px;color:var(--mu)">· ${esc(off()[1])}</small></h2><p style="color:var(--mu);margin:4px 0 0">Description is required.</p>
 <div class="f">
  <div><label>Item No. (automatic)</label><input id="f_no" value="${esc(r.no)}" readonly style="opacity:.7;cursor:not-allowed" title="The Item No. is counted automatically"></div>
  <div><label>Unit</label><input id="f_unit" list="dl_u" value="${esc(r.unit)}" placeholder="pcs, set, Unit, gal..."><datalist id="dl_u">${units.map(u=>`<option value="${esc(u)}">`).join('')}</datalist></div>
  <div style="grid-column:1/-1"><label>Description</label><textarea id="f_desc" rows="2" style="width:100%;resize:vertical">${esc(r.desc)}</textarea></div>
  <div><label>Quantity</label><input id="f_qty" type="number" step="any" min="0" value="${esc(r.qty)}"></div>
  <div><label>Remarks (optional: condition, location, serial no.)</label><input id="f_rem" value="${esc(r.remarks)}"></div>
 </div>
 <div class="foot"><button id="mx2">Cancel</button>${id?'':`<button id="fsave2" data-id="">💾 Save &amp; Add Another</button>`}<button class="p" id="fsave" data-id="${id||''}">💾 Save</button></div>`);
 $('#f_desc').focus()}
function saveForm(id,again){
 const g=k=>$('#f_'+k).value.trim();
 if(!g('desc'))return toast('Description is required','#dc2626');
 const old=id?items().find(x=>x.id===id):null;
 const rec={id:id||uid(),no:old?old.no:0,unit:g('unit'),desc:g('desc'),qty:qn(g('qty')),remarks:g('rem')};
 if(id){const i=items().findIndex(x=>x.id===id);INV[cur][i]=rec}else INV[cur].push(rec);
 renumber(cur);save();render();toast(id?'Item updated':'Item added','#16a34a');
 if(again)form();else closeM()}
function del(id){const r=items().find(x=>x.id===id);if(r&&confirm('Delete item '+r.no+': '+r.desc+'?\n\nThis cannot be undone.')){INV[cur]=items().filter(x=>x.id!==id);renumber(cur);save();render();toast('Deleted. Item numbers were adjusted automatically.','#dc2626')}}
function adj(id,n){const r=items().find(x=>x.id===id);if(!r)return;r.qty=Math.max(0,qn(r.qty)+n);save();render()}

/* ---------------- CSV ---------------- */
function parseCSV(t){t=t.replace(/^\uFEFF/,'');const rows=[];let row=[],f='',qt=false;
 for(let i=0;i<t.length;i++){const c=t[i];if(qt){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else qt=false}else f+=c}else if(c==='"')qt=true;else if(c===','){row.push(f);f=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f=''}else f+=c}
 if(f!==''||row.length){row.push(f);rows.push(row)}return rows.filter(r=>r.join('').trim())}
function fromCsv(text){
 const g=parseCSV(text);if(!g.length)throw new Error('The file is empty.');
 const H=g[0].map(x=>String(x).toLowerCase().trim()),has=H.some(h=>/desc|item name|particular/.test(h));
 let ix={no:0,unit:1,desc:2,qty:3,remarks:4},body=g;
 if(has){ix={no:H.findIndex(h=>/^item\s*no|^no\.?$|^#$|item number/.test(h)),unit:H.findIndex(h=>/unit/.test(h)),desc:H.findIndex(h=>/desc|item name|particular/.test(h)),qty:H.findIndex(h=>/qty|quant/.test(h)),remarks:H.findIndex(h=>/remark|note|condition/.test(h))};body=g.slice(1)}
 const v=(a,k)=>ix[k]<0||ix[k]==null?'':String(a[ix[k]]==null?'':a[ix[k]]).trim();
 const out=body.map(a=>({id:uid(),no:v(a,'no'),unit:v(a,'unit'),desc:v(a,'desc'),qty:qn(v(a,'qty')),remarks:v(a,'remarks')})).filter(r=>r.desc);
 if(!out.length)throw new Error('No items found. The file needs the columns: Item No., Unit, Description, Quantity');
 out.forEach(r=>{if(/^\d+$/.test(r.no))r.no=+r.no});return out}
async function doImport(file){
 try{
  const recs=fromCsv(await file.text()),A=items(),name=off()[1];
  let rep=false;
  if(A.length)rep=confirm(`${recs.length} item(s) found in the file for ${name}.\n\nOK = REPLACE the ${A.length} item(s) now in ${name} (a backup file is saved first)\nCancel = ADD them to the list (items with the same Unit + Description are skipped)\n\nItem numbers are counted automatically.`);
  if(rep){exportJSON(true);INV[cur]=recs;renumber(cur)}
  else{const have=new Set(A.map(r=>(r.unit+'|'+r.desc).toLowerCase())),used=new Set(A.map(r=>String(r.no)));let add=0;
   recs.forEach(r=>{if(have.has((r.unit+'|'+r.desc).toLowerCase()))return;INV[cur].push(r);add++});renumber(cur);
   toast(add+' item(s) added to '+name+(recs.length-add?' · '+(recs.length-add)+' skipped (already there)':''),'#16a34a');save();q='';fu='';fk='all';$('#q').value='';pg=1;return render()}
  save();q='';fu='';fk='all';$('#q').value='';pg=1;render();toast(recs.length+' item(s) imported to '+name,'#16a34a')
 }catch(e){toast('Could not read the file: '+e.message,'#dc2626')}}
const cell=v=>{v=String(v==null?'':v);return/[",\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
const HEAD='Item No.,Unit,Description,Quantity,Remarks';
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
function exportCSV(){
 const A=items().slice().sort((a,b)=>qn(a.no)-qn(b.no));if(!A.length)return toast('Nothing to export','#dc2626');
 download(`${cur}-inventory-${stamp()}.csv`,'\uFEFF'+[HEAD].concat(A.map(r=>[r.no,r.unit,r.desc,fq(r.qty),r.remarks].map(cell).join(','))).join('\r\n'),'text/csv;charset=utf-8');
 toast(A.length+' item(s) exported','#16a34a')}
function template(){
 download('inventory-template.csv','\uFEFF'+[HEAD,'1,pcs,"Sample item (delete this row)",5,','2,set,"Pipe Wrench 24""",1,"Good condition"'].join('\r\n'),'text/csv;charset=utf-8');
 toast('Template saved. Fill it in Excel, Save As CSV, then Import.','#16a34a')}
function exportJSON(quiet){
 download(`inventory-BACKUP-${stamp()}.json`,JSON.stringify({type:'wm-inventory-backup',exported:new Date().toISOString(),data:INV}),'application/json');
 if(!quiet)toast('💾 Backup saved (all four offices)','#16a34a')}
function restore(file){
 const r=new FileReader();r.onload=()=>{try{
  const o=JSON.parse(r.result),d=o&&o.type==='wm-inventory-backup'?o.data:null;if(!d)throw 0;
  if(!confirm('RESTORE this backup?\n\nAll inventory now in the system (all four offices) will be REPLACED by the backup.'))return;
  OFFS.forEach(x=>{if(!Array.isArray(d[x[0]]))d[x[0]]=[]});INV=d;fixAll();save();render();toast('Backup restored','#16a34a')
 }catch(e){toast('That is not an Inventory backup file','#dc2626')}};r.readAsText(file)}

/* ---------------- print ---------------- */
function sheet(key){
 const o=OFFS.find(x=>x[0]===key),A=INV[key].slice().sort((a,b)=>qn(a.no)-qn(b.no));
 return `<div class="invp"><div class="ihd"><img src="${LGU_LOGO}" alt="Logo"><div><h2>INVENTORY OF ${esc(o[3]).toUpperCase()}</h2><div class="s">Office of the Administrator · As of ${today()} · ${A.length} item(s)</div></div></div>
 <table><thead><tr><th style="width:48px">Item No.</th><th>Description</th><th style="width:70px">Unit</th><th style="width:70px">Quantity</th></tr></thead>
 <tbody>${A.map(r=>`<tr><td>${esc(r.no)}</td><td>${esc(r.desc)}</td><td>${esc(r.unit)}</td><td class="n">${fq(r.qty)}</td></tr>`).join('')||'<tr><td colspan="4" style="text-align:center;padding:16px">No items.</td></tr>'}</tbody></table></div>`}
function printOne(){if(!items().length)return toast('Nothing to print','#dc2626');$('#pa').innerHTML=sheet(cur);window.print()}
function printAll(){$('#pa').innerHTML=OFFS.filter(o=>INV[o[0]].length).map(o=>sheet(o[0])).join('');if(!$('#pa').innerHTML)return toast('Nothing to print','#dc2626');window.print()}

/* ---------------- dark mode ---------------- */
function setDark(on){document.body.classList.toggle('dark',on);$('#dk').textContent=on?'☀ Light Mode':'🌙 Dark Mode';try{localStorage.setItem('wm_dark',on?'1':'0')}catch(e){}}
try{setDark(localStorage.getItem('wm_dark')==='1')}catch(e){}

/* ---------------- wiring ---------------- */
const on=(id,ev,fn)=>$(id).addEventListener(ev,fn);
on('#bAdd','click',()=>form());on('#bAdd2','click',()=>form());on('#bPrint','click',printOne);on('#bPrintAll','click',printAll);
on('#bImp','click',()=>$('#imp').click());on('#bCsv','click',exportCSV);on('#bTpl','click',template);on('#bJson','click',()=>exportJSON());on('#bRst','click',()=>$('#rst').click());
on('#dk','click',()=>setDark(!document.body.classList.contains('dark')));
on('#imp','change',e=>{const f=e.target.files[0];e.target.value='';if(f)doImport(f)});
on('#rst','change',e=>{const f=e.target.files[0];e.target.value='';if(f)restore(f)});
on('#bDel','click',()=>{const n=items().length;if(!n)return toast('This office has no items');
 if(confirm('Delete ALL '+n+' item(s) of '+off()[1]+'?\n\nA backup file is saved first.')&&confirm('Last warning: really delete everything in '+off()[1]+'?')){exportJSON(true);INV[cur]=[];save();render();toast('All items of '+off()[1]+' deleted. A backup file was saved.','#dc2626')}});
let tmr;on('#q','input',e=>{q=e.target.value;clearTimeout(tmr);tmr=setTimeout(()=>{pg=1;render()},150)});
on('#fu','change',e=>{fu=e.target.value;pg=1;render()});on('#fk','change',e=>{fk=e.target.value;pg=1;render()});
on('#ps','change',e=>{ps=+e.target.value;pg=1;render()});
on('#bClr','click',()=>{q=fu='';fk='all';$('#q').value='';$('#fk').value='all';pg=1;render()});
on('#bPrev','click',()=>{if(pg>1){pg--;render()}});on('#bNext','click',()=>{if(pg<Math.ceil(L.length/ps)){pg++;render()}});
$('#m').addEventListener('mousedown',e=>{if(e.target.id==='m')closeM()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeM()});
document.addEventListener('click',e=>{
 const t=e.target;
 if(t.id==='mx2')return closeM();
 if(t.id==='fsave')return saveForm(t.dataset.id,false);
 if(t.id==='fsave2')return saveForm('',true);
 const fl=t.closest('[data-fill]');if(fl){cur=fl.dataset.fill;try{localStorage.setItem(OKEY,cur)}catch(x){}q=fu='';fk='all';$('#q').value='';$('#fk').value='all';pg=1;render();return form(null,gaps(cur).g[0],true)}
 const o=t.closest('.off[data-o],.br[data-o]');if(o){cur=o.dataset.o;try{localStorage.setItem(OKEY,cur)}catch(x){}q=fu='';fk='all';$('#q').value='';$('#fk').value='all';pg=1;return render()}
 const th=t.closest('.it th[data-s]');if(th){const k=th.dataset.s;SORT=SORT.k===k?{k,d:-SORT.d}:{k,d:1};return render()}
 const a=t.closest('[data-a]');if(a){e.stopPropagation();const k=a.dataset.a,id=a.dataset.id;return k==='edit'?form(id):k==='del'?del(id):adj(id,k==='inc'?1:-1)}
 const tr=t.closest('#tb tr[data-id]');if(tr)form(tr.dataset.id)});

load();render();
})();
