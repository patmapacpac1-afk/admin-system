/* Municipal Subscribers - master list of ALL water subscribers (every barangay).
   Self-contained page: it has its own storage and does not touch the Water Meter Subscriber data. */
(function(){
'use strict';
const KEY='wm_municipal_v1';
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const peso=n=>'₱ '+(+n||0).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const sum=a=>a.reduce((x,y)=>x+y,0);
const toast=(t,c='#772f37')=>{const e=$('#toast');e.textContent=t;e.style.background=c;e.style.display='block';clearTimeout(e.t);e.t=setTimeout(()=>e.style.display='none',4200)};
const fd=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')?new Date(d+'T00:00:00').toLocaleDateString('en-PH',{year:'numeric',month:'short',day:'numeric'}):(d||'—');
const MONTHS=['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];

/* the 15 columns of the master sheet */
const FIELDS=[['brgy','Barangay'],['name',"Subscriber's Name"],['type','Type'],['line','Line Status'],['meter','Water Meter Status'],['reader','Water Meter Reader'],
 ['issue','Issuance of Disconnection'],['issueDate','Date of Issuance'],['nodDate','NOD Date Received'],['discDate','Disconnection Date'],['discStatus','Disconnection Status'],
 ['year','Year of Last Payment'],['month','Month of Last Payment'],['balance','Remaining Balance'],['remarks','Remarks']];
const HDR=[['brgy',/^barangay/],['name',/subscriber|account name|^name/],['type',/^type/],['line',/line status/],['meter',/meter status/],['reader',/reader/],
 ['issue',/^issuance/],['issueDate',/date of iss/],['nodDate',/^nod/],['discDate',/^disconnection date/],['discStatus',/^disconnection status/],
 ['year',/^year/],['month',/^month/],['balance',/balance/],['remarks',/remark/]];
const DATEKEYS=['issueDate','nodDate','discDate'];

/* ---------------- data ---------------- */
let D=[];try{D=JSON.parse(localStorage.getItem(KEY))}catch(e){}if(!Array.isArray(D))D=[];
D=AUTH.scope(D);   /* Meter Readers only get the subscribers of their assigned barangays */
/* what gets written back: Admin = everything; Meter Reader = their barangays merged into the full list (others untouched) */
function fullList(){
 if(AUTH.isAdmin)return D;
 let cur=[];try{cur=JSON.parse(localStorage.getItem(KEY))}catch(e){}if(!Array.isArray(cur))cur=[];
 const dm=new Map(D.map(r=>[r.id,r])),have=new Set(cur.map(r=>r.id));
 return D.filter(r=>!have.has(r.id)).concat(cur.filter(r=>!AUTH.brgyOK(r.brgy)||dm.has(r.id)).map(r=>AUTH.brgyOK(r.brgy)?dm.get(r.id):r))}
function save(){try{localStorage.setItem(KEY,JSON.stringify(fullList()));return true}catch(e){toast('Browser storage is full - the change was NOT saved. Use ⬇ Backup (JSON) now.','#dc2626');return false}}
function compact(r){const o={};for(const k in r){const v=r[k];if(v===''||v==null)continue;o[k]=v}if(o.balance==null)o.balance=0;return o}

/* ---------------- filters / state ---------------- */
let q='',fb='',ft='',fl='',fm='',fq='all',so='file',bmin='',bmax='',pg=1,ps=50,mode='cnt',F=[];
const isF=()=>!!(q||fb||ft||fl||fm||fq!=='all'||bmin!==''||bmax!=='');
const tag=()=>isF()?' · <b style="color:var(--pur)">Filtered</b>':'';
const distinct=k=>[...new Set(D.map(r=>r[k]).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
function filtered(){
 const ql=q.trim().toLowerCase();
 let L=D.filter(r=>(!fb||r.brgy===fb)&&(!ft||r.type===ft)&&(!fl||r.line===fl)&&(!fm||r.meter===fm)&&
  (fq==='all'||(fq==='with'?(+r.balance||0)>0:!((+r.balance||0)>0)))&&(bmin===''||(+r.balance||0)>=+bmin)&&(bmax===''||(+r.balance||0)<=+bmax)&&
  (!ql||[r.name,r.brgy,r.remarks,r.type,r.line].some(v=>String(v||'').toLowerCase().includes(ql))));
 if(so==='name')L=L.slice().sort((a,b)=>a.name.localeCompare(b.name));
 else if(so==='brgy')L=L.slice().sort((a,b)=>(a.brgy||'').localeCompare(b.brgy||'')||a.name.localeCompare(b.name));
 else if(so==='bal')L=L.slice().sort((a,b)=>(+b.balance||0)-(+a.balance||0)||a.name.localeCompare(b.name));   /* highest -> lowest */
 else if(so==='balAsc')L=L.slice().sort((a,b)=>{const x=+a.balance||0,y=+b.balance||0;if(!x&&y)return 1;if(x&&!y)return -1;return x-y||a.name.localeCompare(b.name)});   /* lowest -> highest (no-balance accounts last) */
 return L}
function buildFilters(){
 const o=(id,label,k,cur)=>{const e=$(id),v=distinct(k);e.innerHTML=`<option value="">${label}</option>`+v.map(x=>`<option ${x===cur?'selected':''} value="${esc(x)}">${esc(x)}</option>`).join('')};
 o('#fb','Barangay: All','brgy',fb);o('#ft','Type: All','type',ft);o('#fl','Line Status: All','line',fl);o('#fm','Water Meter: All','meter',fm)}

/* ---------------- screen ---------------- */
const badge=(v,cls)=>v?`<span class="badge ${cls}">${esc(v)}</span>`:'';
const lineCls=v=>/operation/i.test(v||'')?'b-con':/pending/i.test(v||'')?'b-pen':'b-dis';
const lastPay=r=>[r.month,r.year].filter(Boolean).join(' ')||'—';
const balHtml=r=>{const b=+r.balance||0;return b>0?`<span class="bal r">${peso(b)}</span>`:`<span class="bal z">—</span>`};

function stats(){
 const bal=F.filter(r=>(+r.balance||0)>0);
 const items=[[F.length.toLocaleString(),'Total Subscribers'],[new Set(F.map(r=>r.brgy).filter(Boolean)).size,'Barangays'],
  [F.filter(r=>/operation/i.test(r.line||'')).length.toLocaleString(),'Operational'],[F.filter(r=>/pending/i.test(r.line||'')).length.toLocaleString(),'Pending Verification'],
  [bal.length.toLocaleString(),'With Remaining Balance'],[peso(sum(F.map(r=>+r.balance||0))),'Total Remaining Balance']];
 $('#stats').innerHTML=items.map(i=>`<div class="stat"><b>${i[0]}</b><span>${i[1]}</span></div>`).join('')}

function bars(list,opt){
 opt=opt||{};const mx=Math.max(1,...list.map(x=>x.v));
 return list.map((x,i)=>`<div class="br ${opt.click?'click':''}" ${opt.click?`data-v="${esc(x.n)}"`:''}><div class="t"><span>${esc(x.n)}</span><b>${x.label!=null?x.label:x.v.toLocaleString()}</b></div><div class="tr"><i style="width:${x.v/mx*100}%${opt.colors?';background:'+opt.colors[i%opt.colors.length]:''}"></i></div></div>`).join('')||'<div class="empty">No data yet.</div>'}
function group(k){const m=new Map();F.forEach(r=>{const key=r[k]||'(none)',o=m.get(key)||{n:key,c:0,b:0};o.c++;o.b+=+r.balance||0;m.set(key,o)});return[...m.values()]}

function widgets(){
 const G=group('brgy').sort((a,b)=>mode==='bal'?b.b-a.b:b.c-a.c).slice(0,24);
 $('#brBox').innerHTML=`<div class="ph2"><div><h3>Subscribers per Barangay</h3><small>Click a barangay to filter the list${tag()}</small></div>
  <div class="tabs"><a data-m="cnt" class="${mode==='cnt'?'on':''}">Subscribers</a><a data-m="bal" class="${mode==='bal'?'on':''}">Balance</a></div></div>
  <div class="cols2">${bars(G.map(g=>({n:g.n,v:mode==='bal'?g.b:g.c,label:mode==='bal'?peso(g.b):g.c.toLocaleString()})),{click:true})}</div>`;
 /* donut: line status */
 const L=group('line').sort((a,b)=>b.c-a.c),pal=['#22c55e','#ffb02e','#ef4444','#ab8258','#ab8258','#94a3b8'],T=F.length,R=70,C=2*Math.PI*R,gap=L.length>1?4:0;
 const col=(n,i)=>/operation/i.test(n)?'#22c55e':/pending/i.test(n)?'#ffb02e':pal[2+(i%4)];
 let off=0,seg='';L.forEach((g,i)=>{const len=g.c/T*C;seg+=`<circle cx="100" cy="100" r="${R}" fill="none" stroke="${col(g.n,i)}" stroke-width="22" stroke-dasharray="${Math.max(len-gap,.1)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"><title>${esc(g.n)}: ${g.c}</title></circle>`;off+=len});
 const op=F.filter(r=>/operation/i.test(r.line||'')).length;
 $('#lnBox').innerHTML=`<div class="ph2"><div><h3>Line Status</h3><small>Share of all subscribers${tag()}</small></div></div>
  <svg class="donut" viewBox="0 0 200 200"><circle cx="100" cy="100" r="${R}" fill="none" style="stroke:var(--bg)" stroke-width="22"/>${seg}
  <text class="big" x="100" y="106" text-anchor="middle">${T?Math.round(op/T*100):0}%</text><text class="sm2" x="100" y="126" text-anchor="middle">Operational</text></svg>
  <div class="lg">${L.slice(0,6).map((g,i)=>`<div><i style="background:${col(g.n,i)}"></i>${esc(g.n)}<b>${g.c.toLocaleString()}</b><small>${T?Math.round(g.c/T*100):0}%</small></div>`).join('')}</div>`;
 const cc=['linear-gradient(90deg,#772f37,#ab8258)','linear-gradient(90deg,#ff9a3c,#ffc07a)','linear-gradient(90deg,#3563d6,#ab8258)','linear-gradient(90deg,#16a34a,#58d68d)','linear-gradient(90deg,#f2544f,#ff8f86)'];
 $('#tyBox').innerHTML=`<div class="ph2"><div><h3>Type of Connection</h3><small>Number of subscribers${tag()}</small></div></div>`+bars(group('type').sort((a,b)=>b.c-a.c).slice(0,8).map(g=>({n:g.n,v:g.c})),{colors:cc});
 $('#meBox').innerHTML=`<div class="ph2"><div><h3>Water Meter Status</h3><small>Number of subscribers${tag()}</small></div></div>`+bars(group('meter').sort((a,b)=>b.c-a.c).slice(0,8).map(g=>({n:g.n,v:g.c})),{colors:cc.slice().reverse()});
 const H=F.filter(r=>(+r.balance||0)>0).sort((a,b)=>b.balance-a.balance).slice(0,6);
 $('#hiBox').innerHTML=`<div class="ph2"><div><h3>Highest Balances</h3><small>Top 6 accounts${tag()}</small></div></div>`+
  (H.map(r=>`<div class="act" data-id="${r.id}"><i style="background:#fde2e2">₱</i><div><b>${esc(r.name)}</b><small>${esc(r.brgy)}</small></div><time><b>${peso(r.balance)}</b></time></div>`).join('')||'<div class="empty">No remaining balances.</div>')}

function table(){
 const pages=Math.max(1,Math.ceil(F.length/ps));if(pg>pages)pg=pages;
 const from=(pg-1)*ps,rows=F.slice(from,from+ps);
 $('#tb').innerHTML=rows.map((r,i)=>`<tr data-id="${r.id}"><td>${from+i+1}</td><td>${esc(r.brgy)}</td><td><button class="sm cd" data-a="card" data-id="${r.id}" title="Open Register Card">🧾</button> <b class="nm" data-a="card" data-id="${r.id}" title="Open Register Card">${esc(r.name)}</b></td><td>${esc(r.type)}</td><td>${badge(r.line,lineCls(r.line))}</td><td>${badge(r.meter,'d-ok')}</td><td>${esc(r.discStatus)||'—'}</td><td>${esc(lastPay(r))}</td><td class="num">${balHtml(r)}</td><td>${esc(r.remarks)}</td>
  <td style="white-space:nowrap"><button class="sm" data-a="edit" data-id="${r.id}" title="Edit">✎</button> <button class="sm d" data-a="del" data-id="${r.id}" title="Delete">🗑</button></td></tr>`).join('')||`<tr><td colspan="11" class="empty">${D.length?'No subscribers match your filters.':AUTH.isAdmin?'No subscribers yet. Click “⬆ Import (Excel / CSV)” on the left.':'No subscribers in your assigned barangays.'}</td></tr>`;
 $('#info').textContent=F.length?`Showing ${from+1}–${Math.min(F.length,from+ps)} of ${F.length.toLocaleString()} subscriber(s)`:'0 subscribers';
 $('#pn').textContent=`Page ${pg} / ${pages}`;
 const ar=$('#balArrow');if(ar)ar.textContent=so==='bal'?' ▼':so==='balAsc'?' ▲':' ↕'}

function render(){
 F=filtered();
 $('#hint').innerHTML=D.length?'':!AUTH.isAdmin?'<div class="hint"><h3>🏘 No subscribers found</h3><p>There are no municipal subscribers in your assigned barangays yet.</p></div>':`<div class="hint"><h3>🏘 No municipal subscribers yet</h3><p>Import your master list: open it in Excel and keep the sheet <b>WATER SUBSCRIBERS</b>, then save the file as <b>.xlsx</b> (or as CSV) and import it.</p><button class="p" onclick="document.getElementById('imp').click()">⬆ Import (Excel / CSV)</button></div>`;
 stats();widgets();table();
 const t=$('#today');if(t)t.textContent=new Date().toLocaleDateString('en-PH',{weekday:'long',year:'numeric',month:'long',day:'numeric'})}

/* ---------------- records: view / add / edit / delete ---------------- */
const openM=h=>{$('#mb').classList.remove('wide');$('#mb').innerHTML=h;$('#m').classList.add('on')},closeM=()=>$('#m').classList.remove('on');
function view(id){
 const r=D.find(x=>x.id===id);if(!r)return;
 const b=+r.balance||0,cls=/operation/i.test(r.line||'')?'con':/pending/i.test(r.line||'')?'pen':'dis';
 openM(`<div class="row" style="justify-content:space-between"><div><h2>${esc(r.name)}</h2><span style="color:var(--mu)">${esc(r.brgy)} · ${esc(r.type)||'—'}</span></div><button id="mx">✕</button></div>
 <div class="banner ${cls}">${esc(r.line)||'No line status'}${b>0?' · Remaining balance '+peso(b):''}</div>
 <div class="grid">${FIELDS.filter(f=>f[0]!=='name'&&f[0]!=='brgy').map(f=>{const k=f[0],v=k==='balance'?peso(r.balance):DATEKEYS.includes(k)?fd(r[k]):(r[k]||'—');return`<div><label>${f[1]}</label><span>${esc(v)}</span></div>`}).join('')}</div>
 <div class="foot"><button id="mx2">Close</button><button class="g" data-a="card" data-id="${r.id}">🧾 Register Card</button><button class="p" data-a="edit" data-id="${r.id}">✎ Edit</button><button class="d" data-a="del" data-id="${r.id}">🗑 Delete</button></div>`)}

function form(id){
 const r=id?D.find(x=>x.id===id):{balance:0};if(!r)return;
 const dl={brgy:distinct('brgy'),type:distinct('type'),line:distinct('line'),meter:distinct('meter'),month:MONTHS,discStatus:distinct('discStatus'),issue:distinct('issue')};
 const inp=f=>{const k=f[0],v=r[k]==null?'':r[k],l=dl[k]?` list="dl_${k}"`:'';
  if(k==='remarks')return`<div style="grid-column:1/-1"><label>${f[1]}</label><textarea id="f_${k}" rows="3" style="width:100%;resize:vertical">${esc(v)}</textarea></div>`;
  return`<div><label>${f[1]}${k==='brgy'||k==='name'?' *':''}</label><input id="f_${k}" ${k==='balance'?'type="number" step="0.01"':'type="text"'}${l} value="${esc(v)}" ${DATEKEYS.includes(k)?'placeholder="YYYY-MM-DD"':''}></div>`};
 openM(`<h2>${id?'Edit Subscriber':'Add Subscriber'}</h2><p style="color:var(--mu);margin:4px 0 0">Fields marked * are required.</p>
 <div class="f">${FIELDS.map(inp).join('')}</div>${Object.keys(dl).map(k=>`<datalist id="dl_${k}">${dl[k].map(x=>`<option value="${esc(x)}">`).join('')}</datalist>`).join('')}
 <div class="foot"><button id="mx2">Cancel</button><button class="p" id="fsave" data-id="${id||''}">💾 Save</button></div>`);
 $('#f_brgy').focus()}
function saveForm(id){
 const g=k=>{const e=$('#f_'+k);return e?e.value.trim():''};
 if(!g('brgy')||!g('name'))return toast('Barangay and Name are required','#dc2626');
 if(!AUTH.isAdmin&&!AUTH.brgyOK(g('brgy')))return toast('You can only use the barangays assigned to you','#dc2626');
 const rec={id:id||uid()};FIELDS.forEach(f=>{rec[f[0]]=f[0]==='balance'?(parseFloat(g('balance'))||0):f[0]==='brgy'?g('brgy').toUpperCase():g(f[0])});
 const c=compact(rec);if(id){const i=D.findIndex(x=>x.id===id);D[i]=c}else D.unshift(c);
 save();buildFilters();closeM();render();toast(id?'Subscriber updated':'Subscriber added','#16a34a')}
function del(id){const r=D.find(x=>x.id===id);
 if(r&&AUTH.needsApproval()){if(confirm('Ask the Admin to delete '+r.name+' ('+r.brgy+')?\n\nThe record stays until the Admin confirms.')){AUTH.requestDelete({kind:'municipal',id,label:r.name,detail:r.brgy+(r.type?' · '+r.type:'')});closeM()}return}
 if(r&&confirm('Delete '+r.name+' ('+r.brgy+')? This cannot be undone.'+(window.RC&&RC.has(id)?'\n\nHis/her Register Card will also be deleted.':''))){D=D.filter(x=>x.id!==id);window.RC&&RC.drop(id);save();buildFilters();closeM();render();toast('Deleted','#dc2626')}}

/* ---------------- import: Excel (.xlsx), CSV, JSON ---------------- */
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
function mapHeader(row){const ix={};row.forEach((c,i)=>{const h=norm(c&&c.s);if(!h)return;for(const[k,re]of HDR){if(ix[k]===undefined&&re.test(h)){ix[k]=i;break}}});return ix.brgy!==undefined&&ix.name!==undefined?ix:null}
function findHeader(grid){for(let i=0;i<Math.min(grid.length,40);i++){const r=grid[i]||[];if(!r.some(c=>c&&/^barangay/.test(norm(c.s))))continue;const ix=mapHeader(r);if(ix)return{hi:i,ix}}return null}
const serialISO=n=>new Date(Date.UTC(1899,11,30)+Math.floor(n)*864e5).toISOString().slice(0,10);
function dateStr(s){s=String(s||'').trim();let m;if(/^\d{4}-\d{2}-\d{2}/.test(s))return s.slice(0,10);
 if((m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)))return m[3]+'-'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0');return s}
function rowsToRecs(grid){
 const h=findHeader(grid);if(!h)return null;const{hi,ix}=h,out=[];
 for(let i=hi+1;i<grid.length;i++){
  const r=grid[i]||[],c=k=>ix[k]===undefined?null:(r[ix[k]]||null),sv=k=>{const x=c(k);return x?String(x.s).trim():''};
  const name=sv('name');if(!name||/^(total|subscriber)/i.test(name))continue;
  const rec={id:uid(),brgy:sv('brgy').toUpperCase(),name};
  ['type','line','meter','reader','issue','discStatus','month','remarks'].forEach(k=>rec[k]=sv(k));
  DATEKEYS.forEach(k=>{const x=c(k);rec[k]=!x?'':(x.n!==null&&x.n>20000&&x.n<80000)?serialISO(x.n):dateStr(x.s)});
  const y=c('year');rec.year=!y?'':y.n!==null?String(Math.round(y.n)):String(y.s).trim();
  const b=c('balance');rec.balance=!b?0:Math.round((b.n!==null?b.n:(parseFloat(String(b.s).replace(/[^0-9.\-]/g,''))||0))*100)/100;
  out.push(compact(rec))}
 return out}

const u16=(v,o)=>v.getUint16(o,true),u32=(v,o)=>v.getUint32(o,true);
async function inflate(u8){const ds=new DecompressionStream('deflate-raw'),w=ds.writable.getWriter();w.write(u8);w.close();return new Uint8Array(await new Response(ds.readable).arrayBuffer())}
async function unzip(buf){
 const u8=new Uint8Array(buf),v=new DataView(buf);let e=u8.length-22;while(e>=0&&u32(v,e)!==0x06054b50)e--;if(e<0)throw new Error('not a zip');
 const n=u16(v,e+10);let p=u32(v,e+16);const out={},td=new TextDecoder();
 for(let i=0;i<n;i++){const m=u16(v,p+10),cs=u32(v,p+20),nl=u16(v,p+28),xl=u16(v,p+30),cl=u16(v,p+32),lo=u32(v,p+42),name=td.decode(u8.subarray(p+46,p+46+nl)),ls=lo+30+u16(v,lo+26)+u16(v,lo+28);out[name]={m,raw:u8.subarray(ls,ls+cs)};p+=46+nl+xl+cl}
 return{names:Object.keys(out),get:async nm=>{const f=out[nm];if(!f)return null;return td.decode(f.m===0?f.raw:await inflate(f.raw))}}}
const xml=s=>new DOMParser().parseFromString(s,'application/xml');
const colNo=r=>{let n=0;for(const ch of r.replace(/\d+/g,''))n=n*26+ch.charCodeAt(0)-64;return n-1};
async function fromXlsx(file){
 if(typeof DecompressionStream==='undefined')throw new Error('Please use Microsoft Edge or Google Chrome to import .xlsx');
 const z=await unzip(await file.arrayBuffer()),SS=[],ssx=await z.get('xl/sharedStrings.xml');
 if(ssx)[...xml(ssx).getElementsByTagName('si')].forEach(si=>SS.push([...si.getElementsByTagName('t')].map(t=>t.textContent).join('')));
 /* list the sheets (name -> file) */
 const sheets=[];try{const wb=xml(await z.get('xl/workbook.xml')),rel=xml(await z.get('xl/_rels/workbook.xml.rels')),R=[...rel.getElementsByTagName('Relationship')];
  [...wb.getElementsByTagName('sheet')].forEach(s=>{const r=R.find(x=>x.getAttribute('Id')===s.getAttribute('r:id'));if(r){let t=r.getAttribute('Target');sheets.push({name:s.getAttribute('name'),path:t[0]==='/'?t.slice(1):'xl/'+t.replace(/^\.\//,'')})}})}catch(e){}
 if(!sheets.length)z.names.filter(n=>/xl\/worksheets\/sheet\d+\.xml$/.test(n)).forEach(n=>sheets.push({name:n,path:n}));
 sheets.sort((a,b)=>(/water\s*subscriber/i.test(b.name)?1:0)-(/water\s*subscriber/i.test(a.name)?1:0));
 for(const sh of sheets){
  const txt=await z.get(sh.path);if(!txt)continue;const grid=[];
  [...xml(txt).getElementsByTagName('row')].forEach(r=>{const row=[];let pos=0;
   [...r.getElementsByTagName('c')].forEach(c=>{const ref=c.getAttribute('r'),ci=ref?colNo(ref):pos,t=c.getAttribute('t'),vE=c.getElementsByTagName('v')[0],raw=vE?vE.textContent:'';let s='',n=null;
    if(t==='s')s=SS[+raw]||'';else if(t==='inlineStr')s=[...c.getElementsByTagName('t')].map(x=>x.textContent).join('');else if(t==='str'||t==='e')s=raw;else if(t==='b')s=raw==='1'?'TRUE':'FALSE';
    else if(raw!==''){n=parseFloat(raw);s=Number.isInteger(n)&&Math.abs(n)<1e15?String(n):raw}
    row[ci]={s:s.trim(),n};pos=ci+1});grid.push(row)});
  const recs=rowsToRecs(grid);if(recs)return{recs,sheet:sh.name}}
 throw new Error('No sheet with BARANGAY and SUBSCRIBER\'S NAME columns was found.')}
function parseCSV(t){t=t.replace(/^\uFEFF/,'');const rows=[];let row=[],f='',qt=false;
 for(let i=0;i<t.length;i++){const c=t[i];if(qt){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else qt=false}else f+=c}else if(c==='"')qt=true;else if(c===','){row.push(f);f=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f=''}else f+=c}
 if(f!==''||row.length){row.push(f);rows.push(row)}return rows}
function fromCsv(t){const grid=parseCSV(t).map(r=>r.map(s=>({s:s.trim(),n:null})));const recs=rowsToRecs(grid);if(!recs)throw new Error('The CSV needs BARANGAY and SUBSCRIBER\'S NAME columns.');return{recs,sheet:'CSV'}}
function fromJson(t){let a=JSON.parse(t),cards=a&&a.cards;if(a&&Array.isArray(a.data))a=a.data;if(!Array.isArray(a))throw new Error('Not a backup file');return{recs:a.filter(r=>r&&r.name).map(r=>compact({...r,id:r.id||uid()})),sheet:'Backup',cards}}

async function doImport(file){
 if(!AUTH.can('import'))return toast('Only the Admin can import data','#dc2626');
 try{
  const n=file.name.toLowerCase();toast('Reading '+file.name+' ...');
  const res=n.endsWith('.xlsx')?await fromXlsx(file):n.endsWith('.json')?fromJson(await file.text()):fromCsv(await file.text());
  const recs=res.recs;if(!recs.length)return toast('No subscribers were found in that file.','#dc2626');
  const nb=new Set(recs.map(r=>r.brgy).filter(Boolean)).size,bal=sum(recs.map(r=>+r.balance||0));
  const rep=!D.length||confirm(`${recs.length.toLocaleString()} subscriber(s) found in ${nb} barangay(s). Total remaining balance ${peso(bal)}.\n\nOK = REPLACE the whole municipal list\nCancel = ADD to the current list (skips ones already there)`);
  let add=recs;
  if(rep)D=recs;else{const have=new Set(D.map(r=>(r.brgy+'|'+r.name).toLowerCase()));add=recs.filter(r=>!have.has((r.brgy+'|'+r.name).toLowerCase()));D=D.concat(add)}
  fb=ft=fl=fm='';q='';$('#q').value='';fq='all';$('#fq').value='all';pg=1;
  const ok=save();if(res.cards&&window.RC)RC.merge(res.cards);buildFilters();render();
  if(ok)toast(`${(rep?recs:add).length.toLocaleString()} subscriber(s) imported · ${nb} barangay(s)`,'#16a34a')
 }catch(e){console.error(e);toast('Could not read the file: '+e.message,'#dc2626')}}

/* ---------------- export / print ---------------- */
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
const stamp=()=>new Date().toISOString().slice(0,10);
function exportCSV(){
 const cell=v=>{v=String(v==null?'':v);return/[",\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
 const head=FIELDS.map(f=>cell(f[1].toUpperCase())).join(',');
 download(`municipal-subscribers-${isF()?'filtered':'all'}-${stamp()}.csv`,'\uFEFF'+[head].concat(F.map(r=>FIELDS.map(f=>cell(f[0]==='balance'?(+r.balance||0).toFixed(2):r[f[0]])).join(','))).join('\r\n'),'text/csv;charset=utf-8');
 toast(F.length.toLocaleString()+' row(s) exported','#16a34a')}
function exportJSON(){if(!AUTH.isAdmin)return;download(`municipal-subscribers-backup-${stamp()}.json`,JSON.stringify({exported:new Date().toISOString(),data:D,cards:window.RC?RC.all():{}}),'application/json');toast('Backup saved: '+D.length.toLocaleString()+' subscriber(s) + register cards','#16a34a')}
function printList(){
 if(!F.length)return toast('Nothing to print','#dc2626');
 $('#pa').innerHTML=`<h2 style="margin:0">Municipal Water Subscribers</h2>
 <div style="color:#555;font-size:12px;margin:2px 0 6px">Office of the Administrator · Waterworks · Printed ${new Date().toLocaleDateString('en-PH',{year:'numeric',month:'long',day:'numeric'})}${isF()?' · Filtered list':''}</div>
 <p style="margin:0 0 8px;font-weight:700">${F.length.toLocaleString()} subscriber(s) · Total remaining balance ${peso(sum(F.map(r=>+r.balance||0)))}</p>
 <table class="ptm"><thead><tr>${['#','Barangay',"Subscriber's Name",'Type','Line Status','Water Meter','Last Payment','Remaining Balance','Remarks'].map(h=>'<th>'+h+'</th>').join('')}</tr></thead>
 <tbody>${F.map((r,i)=>`<tr><td>${i+1}</td><td>${esc(r.brgy)}</td><td>${esc(r.name)}</td><td>${esc(r.type)}</td><td>${esc(r.line)}</td><td>${esc(r.meter)}</td><td>${esc(lastPay(r)==='—'?'':lastPay(r))}</td><td class="num">${(+r.balance||0)>0?peso(r.balance):''}</td><td>${esc(r.remarks)}</td></tr>`).join('')}</tbody></table>`;
 window.print()}

/* ---------------- dark mode (same switch as the Water Meter page) ---------------- */
function setDark(on){document.body.classList.toggle('dark',on);$('#dk').textContent=on?'☀ Light Mode':'🌙 Dark Mode';try{localStorage.setItem('wm_dark',on?'1':'0')}catch(e){}}
try{setDark(localStorage.getItem('wm_dark')==='1')}catch(e){}

/* ---------------- wiring ---------------- */
const on=(id,ev,fn)=>$(id).addEventListener(ev,fn);
on('#bAdd','click',()=>form());on('#bPrint','click',printList);on('#bImp','click',()=>$('#imp').click());on('#bCsv','click',exportCSV);on('#bJson','click',exportJSON);
on('#dk','click',()=>setDark(!document.body.classList.contains('dark')));
on('#bDel','click',()=>{if(!AUTH.isAdmin)return;if(!D.length)return toast('The municipal list is already empty');if(confirm('Delete ALL '+D.length.toLocaleString()+' municipal subscribers?\n\nThis cannot be undone. (Your Water Meter Subscriber system is not affected.)')&&confirm('Last warning: really delete everything in the municipal list?')){D=[];save();fb=ft=fl=fm='';buildFilters();render();toast('Municipal list deleted','#dc2626')}});
on('#imp','change',e=>{const f=e.target.files[0];e.target.value='';if(f)doImport(f)});
let tmr;on('#q','input',e=>{q=e.target.value;clearTimeout(tmr);tmr=setTimeout(()=>{pg=1;render()},150)});
[['#fb',v=>fb=v],['#ft',v=>ft=v],['#fl',v=>fl=v],['#fm',v=>fm=v],['#fq',v=>fq=v],['#so',v=>so=v]].forEach(([id,fn])=>on(id,'change',e=>{fn(e.target.value);pg=1;render()}));
on('#ps','change',e=>{ps=+e.target.value;pg=1;render()});
on('#bClr','click',()=>{q=fb=ft=fl=fm='';fq='all';so='file';bmin=bmax='';$('#q').value='';$('#fq').value='all';$('#so').value='file';$('#bmin').value='';$('#bmax').value='';buildFilters();pg=1;render()});
[['#bmin',v=>bmin=v],['#bmax',v=>bmax=v]].forEach(([id,fn])=>on(id,'input',e=>{fn(e.target.value.trim());clearTimeout(tmr);tmr=setTimeout(()=>{pg=1;render()},250)}));
on('#bPrev','click',()=>{if(pg>1){pg--;table()}});on('#bNext','click',()=>{if(pg<Math.ceil(F.length/ps)){pg++;table()}});
$('#m').addEventListener('mousedown',e=>{if(e.target.id==='m')closeM()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeM()});
document.addEventListener('click',e=>{
 const t=e.target;
 if(t.id==='mx'||t.id==='mx2')return closeM();
 if(t.id==='fsave')return saveForm(t.dataset.id);
 const a=t.closest('[data-a]');if(a){e.stopPropagation();const k=a.dataset.a;return k==='card'?(closeM(),RC.open(a.dataset.id)):k==='edit'?form(a.dataset.id):del(a.dataset.id)}
 if(t.closest('#thBal')){so=so==='bal'?'balAsc':so==='balAsc'?'file':'bal';$('#so').value=so;pg=1;return render()}
 const tab=t.closest('.tabs a');if(tab){mode=tab.dataset.m;return widgets()}
 const b=t.closest('.br.click');if(b){fb=b.dataset.v==='(none)'?'':b.dataset.v;buildFilters();pg=1;render();return document.getElementById('subs').scrollIntoView({behavior:'smooth'})}
 const act=t.closest('.act[data-id]');if(act)return view(act.dataset.id);
 const tr=t.closest('#tb tr[data-id]');if(tr)view(tr.dataset.id)});

window.MUNI={get:i=>D.find(r=>r.id===i),update(i,p){const k=D.findIndex(r=>r.id===i);if(k<0)return;D[k]=compact({...D[k],...p});save();buildFilters();render()}};
buildFilters();render();
})();
