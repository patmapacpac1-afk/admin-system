/* Water Meter Subscriber System - logic (data, filters, print, export/import) */
const K='wm_subscribers_v1',SIZE=10,WARN=7,LATE=15;
const PUR=['Apply for Water Service Connection','Apply for Reconnection','Change of Water Meter','Transfer of Water Meter'];
const ST=['Pending Installation','Already Connected','Already Disconnected'];
const $=s=>document.querySelector(s);
let D=null,q='',fp='',fs='',pg=1,ALL=false,cur=null;

const seed=[
['Roziel Montalban','Nangka 2','','','4712505','2026-07-27','20251201319',1,1900],
['Marjorie Barros','','','','4712587','2026-07-28','20251201366',0,2700],
['Irma Malabayabas','Nangka II','','','4712595','2026-07-28','20251201322',1,1900],
['Marlon M. Milambiling','Nangka I','','Purok Orchids','4712582','2026-07-29','20251201314',0,2700],
['Edsel Jacob','Ulong','','Ulong','','','',1,1378.13],
['April Palapag','Sumangga','9632812883','Sitio Tibag','4712702','2026-07-29','',1,2641.65],
['Leonia Medenilla','Bintakay','9106865058','Sitio Proper II','4712364','2026-07-30','20251201463',0,2700],
['Jennifer V. Dayao','Dulong Bayan','9702563028','Dulong Bayan','4712959','2026-08-03','20251201504',0,2700],
['Analiza A. Macababad','Magapua','9385564570','Purok Loob B','4713004','2026-08-03','20251201345',0,2700],
['Victor Liyag','Candahon','','','4713041','2026-08-04','20251201282',2,1900],
['Pilar Narvaez','Sumangga','','National Road','4004905','','',0,1600],
['Cheery L. Lagrana','Capayang','9100394528','Sitio Embargo','4713397','2026-08-04','20251205716',0,2700],
['William Malabana','Candahon','9190036082','Candahon Riverside A','4713459','2026-08-06','20251205624',2,1900],
['Preciosa Larracas','Candahon','9304401673','Candahon Riverside B','4713482','2026-08-06','20251205749',0,1900],
['Preciosa Larracas 2','Candahon','9304401673','Candahon Riverside B','4713482','2026-08-06','20251205668',0,1900],
['Buenaventura Logdat','Sumangga','9701283736','Sumangga','4713828','2026-08-10','',3,1836.88],
['Shiela Malimata','Candahon','9855558523','Candahon Riverside B','4713133','2026-08-10','20251205775',0,2700]];

const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const peso=n=>'₱ '+(+n||0).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});
const fd=d=>d?new Date(d+'T00:00:00').toLocaleDateString('en-PH',{year:'numeric',month:'short',day:'numeric'}):'—';
const days=(a,b)=>a?Math.floor(((b?new Date(b+'T00:00:00'):new Date().setHours(0,0,0,0))-new Date(a+'T00:00:00'))/864e5):null;
const mk=a=>({id:uid(),name:a[0],address:a[1],contact:a[2],location:a[3],receipt:a[4],date:a[5],meter:a[6],purpose:PUR[a[7]],amount:a[8],status:ST[0],statusDate:'',geo:'',photos:[]});

function load(){try{D=JSON.parse(localStorage.getItem(K))}catch(e){D=null}if(!Array.isArray(D)){D=seed.map(mk);save()}}
function save(){try{localStorage.setItem(K,JSON.stringify(D))}catch(e){toast('Storage full. Export your data and remove some photos.','#dc2626')}}
function toast(t,c='#0e7fc0'){const e=$('#toast');e.textContent=t;e.style.background=c;e.style.display='block';clearTimeout(e.t);e.t=setTimeout(()=>e.style.display='none',3200)}

function dayBadge(s){
 if(s.status!==ST[0])return s.status===ST[1]&&s.date&&s.statusDate?`<span class="badge d-ok">Done in ${days(s.date,s.statusDate)} days</span>`:'—';
 const n=days(s.date);if(n===null)return '<span class="badge d-w">No date</span>';
 return `<span class="badge ${n>LATE?'d-r':n>WARN?'d-w':'d-ok'}">${n} day${n==1?'':'s'}</span>`}
const stBadge=s=>`<span class="badge ${['b-pen','b-con','b-dis'][ST.indexOf(s.status)]}">${s.status}</span>`;

let PALL=false,CF={},SORT={k:'date',d:-1},cfKey=null,cfTmp=null;
const L=x=>String(x??'').toLowerCase();
const colV=(s,k)=>String(s[k]??'');
const colLabel=(k,v)=>v===''?'(Blanks)':k==='date'?fd(v):k==='amount'?peso(v):v;
const cmp=(k,x,y)=>k==='amount'?(+x)-(+y):x.localeCompare(y,undefined,{numeric:true});
const srt=(a,b)=>{if(!SORT)return 0;const x=colV(a,SORT.k),y=colV(b,SORT.k);if(SORT.k==='date'){if(!x&&y)return 1;if(x&&!y)return -1}return SORT.d*cmp(SORT.k,x,y)};
const fl=s=>Object.keys(CF).every(k=>CF[k].has(colV(s,k)));
const uniq=k=>[...new Set(D.map(s=>colV(s,k)))].sort((a,b)=>cmp(k,a,b));
function openCF(e,k){e.stopPropagation();closeCF();cfKey=k;cfTmp=new Set(CF[k]||uniq(k));
 const b=e.currentTarget.getBoundingClientRect(),c=$('#cf');c.style.display='block';c.style.top=(b.bottom+6)+'px';c.style.left=Math.max(8,Math.min(b.left,innerWidth-280))+'px';
 c.innerHTML=`<div class="row" style="gap:6px"><button class="sm" onclick="sortBy('${k}',1)">↑ Sort A→Z</button><button class="sm" onclick="sortBy('${k}',-1)">↓ Sort Z→A</button></div>
 <input id="cfq" placeholder="Search..." oninput="cfList()"><div id="cfl"></div>
 <div class="row" style="justify-content:flex-end"><button class="sm" onclick="closeCF()">Cancel</button><button class="sm p" onclick="applyCF()">OK</button></div>`;cfList();$('#cfq').focus()}
function cfVis(){const t=L($('#cfq').value);return uniq(cfKey).filter(v=>L(colLabel(cfKey,v)).includes(t))}
function cfList(){const vis=cfVis(),t=$('#cfq').value;
 $('#cfl').innerHTML=`<label><input type="checkbox" ${vis.length&&vis.every(v=>cfTmp.has(v))?'checked':''} onchange="cfAll(this.checked)"><b>(Select All${t?' Search Results':''})</b></label>`+vis.map(v=>`<label><input type="checkbox" ${cfTmp.has(v)?'checked':''} data-v="${esc(v)}" onchange="cfTmp[this.checked?'add':'delete'](this.dataset.v)">${esc(colLabel(cfKey,v))}</label>`).join('')}
function cfAll(ch){cfVis().forEach(v=>cfTmp[ch?'add':'delete'](v));cfList()}
function applyCF(){if(uniq(cfKey).every(v=>cfTmp.has(v)))delete CF[cfKey];else CF[cfKey]=new Set(cfTmp);closeCF();pg=1;render()}
function sortBy(k,d){SORT={k,d};closeCF();render()}
function closeCF(){$('#cf').style.display='none'}
function clearF(){CF={};SORT={k:'date',d:-1};q='';fp='';fs='';$('#q').value='';pg=1;render()}
document.addEventListener('click',e=>{if(!e.target.closest('#cf'))closeCF()});
addEventListener('scroll',closeCF);document.addEventListener('DOMContentLoaded',()=>$('.tw').addEventListener('scroll',closeCF));
function filtered(){if(PALL)return D.slice().sort(srt);const t=q.toLowerCase();
 return D.filter(s=>(!fp||s.purpose===fp)&&(!fs||s.status===fs)&&(!t||[s.name,s.address,s.location,s.receipt,s.meter,s.contact].join(' ').toLowerCase().includes(t))&&fl(s)).sort(srt)}

function render(){
 MI=muniIndex();
 const S=filtered(),act=q||fs||Object.keys(CF).length,tag=act?' (filtered)':'';
 const pend=S.filter(s=>s.status===ST[0]);
 $('#stats').innerHTML=`<div class="stat"><b>${S.length}</b><span>Total Subscribers${tag}</span></div>
 <div class="stat w"><b>${pend.length}</b><span>Pending Installation</span></div>
 <div class="stat r"><b>${pend.filter(s=>days(s.date)>LATE).length}</b><span>Waiting over ${LATE} days</span></div>
 <div class="stat g"><b>${S.filter(s=>s.status===ST[1]).length}</b><span>Already Connected</span></div>
 <div class="stat r"><b>${S.filter(s=>s.status===ST[2]).length}</b><span>Already Disconnected</span></div>
 <div class="stat"><b>${peso(S.reduce((a,s)=>a+(+s.amount||0),0))}</b><span>Total Collected${tag}</span></div>`;
 $('#fs').innerHTML='<option value="">All statuses</option>'+ST.map(p=>`<option ${p==fs?'selected':''}>${p}</option>`).join('');
 const L=filtered(),pages=Math.max(1,Math.ceil(L.length/SIZE));if(pg>pages)pg=pages;
 const v=ALL?L:L.slice((pg-1)*SIZE,pg*SIZE),off=ALL?0:(pg-1)*SIZE;
 $('#tb').innerHTML=v.length?v.map((s,i)=>`<tr onclick="view('${s.id}')">
  <td>${off+i+1}</td><td><b>${esc(s.name)}</b> ${muBtn(s)}</td>
  <td>${esc(s.address)||'—'}</td><td>${esc(s.contact)||'—'}</td><td>${esc(s.location)||'—'}</td><td>${esc(s.receipt)||'—'}</td><td>${fd(s.date)}</td>
  <td>${esc(s.meter)||'—'}</td><td>${esc(s.purpose)}</td><td>${peso(s.amount)}</td><td>${dayBadge(s)}</td><td>${stBadge(s)}</td>
  <td class="np" style="white-space:nowrap">${s.geo?`<button class="sm g" title="Locate" onclick="event.stopPropagation();maps('${s.id}')">📍</button> `:''}<button class="sm" onclick="event.stopPropagation();openForm('${s.id}')">✎</button> <button class="sm d" onclick="event.stopPropagation();del('${s.id}')">🗑</button></td></tr>`).join('')
  :'<tr><td colspan="13" class="empty">No subscribers found.</td></tr>';
 document.querySelectorAll('.fb').forEach(b=>b.classList.toggle('on',!!CF[b.dataset.k]||!!(SORT&&SORT.k===b.dataset.k)));
 $('#info').textContent=`Showing ${v.length} of ${L.length} record(s)`;$('#pn').textContent=` Page ${pg} / ${pages} `;
 $('#pt').textContent='Water Meter Subscribers as of '+new Date().toLocaleDateString('en-PH',{year:'numeric',month:'long',day:'numeric'});
 updTrk();bkBanner();
}
function go(n){pg=Math.max(1,pg+n);render()}

/* ---------- detail view ---------- */
function view(id){cur=D.find(s=>s.id===id);if(!cur)return;const s=cur,i=ST.indexOf(s.status);
 const n=days(s.date);
 const msg=i==1?'✔ ALREADY CONNECTED'+(s.statusDate?' · '+fd(s.statusDate):''):i==2?'✖ ALREADY DISCONNECTED'+(s.statusDate?' · '+fd(s.statusDate):''):'⏳ PENDING INSTALLATION'+(n!==null?` · ${n} day(s) since payment`:' · no payment date');
 $('#mb').innerHTML=`<div class="row" style="justify-content:space-between"><div><h2>${esc(s.name)}</h2><span style="color:var(--mu)">${esc(s.purpose)}</span></div><button class="np" onclick="closeM()">✕</button></div>
 <div class="banner ${['pen','con','dis'][i]}">${msg}</div>
 <div class="grid">
  <div><label>Address</label><span>${esc(s.address)||'—'}</span></div><div><label>Contact Number</label><span>${esc(s.contact)||'—'}</span></div>
  <div><label>Location</label><span>${esc(s.location)||'—'}</span></div><div><label>Receipt No.</label><span>${esc(s.receipt)||'—'}</span></div>
  <div><label>Date Paid</label><span>${fd(s.date)}</span></div><div><label>Water Meter No.</label><span>${esc(s.meter)||'—'}</span></div>
  <div><label>Amount</label><span>${peso(s.amount)}</span></div><div><label>Days Passed</label><span>${dayBadge(s)}</span></div></div>
 <div class="sec np"><h3>🔧 Plumber Update</h3><div class="row">
  <button class="g" onclick="setSt(1)">✔ Mark Already Connected</button><button class="d" onclick="setSt(2)">✖ Mark Already Disconnected</button><button class="o" onclick="setSt(0)">↺ Back to Pending</button></div></div>
 <div class="sec"><h3>📍 Geotag / Location</h3><div class="np" style="margin-bottom:12px"><label class="row"><span class="badge b-con" style="cursor:pointer;padding:10px 16px;font-size:14px">📍 Upload Picture with Geotag</span><input type="file" accept="image/*" hidden onchange="addGeoPhoto(this)"></label><small style="color:var(--mu)">The location is read from the photo automatically.</small></div>
  <div class="row np"><input type="text" id="geo" value="${esc(s.geo)}" placeholder="Latitude, Longitude  (or paste a Google Maps link)">
  <button class="p" onclick="saveGeo()">Save</button></div>
  <div class="row" style="margin-top:8px">${s.geo?`${s.geoPhoto?`<img src="${s.geoPhoto}" title="Click to open in Google Maps" onclick="maps('${s.id}')" style="width:90px;height:70px;object-fit:cover;border-radius:10px;cursor:pointer">`:''}<button class="g" onclick="maps('${s.id}')">🗺 Open in Google Maps</button><a href="#" onclick="maps('${s.id}');return false" style="font-weight:600">${esc(s.geo)}</a>`:'<span style="color:var(--mu)">No geotag yet. Save coordinates or upload a geotagged photo.</span>'}</div></div>
 <div class="sec"><h3>📷 Photos</h3>
  <div class="np"><label class="row"><span class="badge d-ok" style="cursor:pointer;padding:9px 14px">⬆ Upload Picture</span><input type="file" accept="image/*" multiple hidden onchange="addPhotos(this)"></label>
  <small style="color:var(--mu)">Regular pictures only. No location is read from these.</small></div>
  <div class="gal">${s.photos.map((p,k)=>`<div><img src="${p}" onclick="window.open(this.src)"><b class="np" onclick="rmPhoto(${k})">×</b></div>`).join('')}</div></div>
 <div class="foot np"><button onclick="printOne()">🖨 Print Record</button><button class="p" onclick="openForm('${s.id}')">✎ Edit</button><button class="d" onclick="del('${s.id}')">🗑 Delete</button></div>`;
 $('#m').classList.add('on')}
function closeM(){$('#m').classList.remove('on');cur=null}
$('#m').addEventListener('mousedown',e=>{if(e.target.id==='m')closeM()});

function setSt(i){cur.status=ST[i];cur.statusDate=i?new Date().toISOString().slice(0,10):'';save();render();view(cur.id);
 toast(['⏳ Pending Installation','✔ Already Connected','✖ Already Disconnected'][i],['#d97706','#16a34a','#dc2626'][i])}

/* ---------- geotag & photos ---------- */
function parseGeo(t){t=String(t);
 const d=t.match(/(\d+)\s*°\s*(\d+)\s*['′]\s*([\d.]+)\s*["″]?\s*([NS])\D*?(\d+)\s*°\s*(\d+)\s*['′]\s*([\d.]+)\s*["″]?\s*([EW])/i);
 let la,lo;
 if(d){la=+d[1]+d[2]/60+d[3]/3600;lo=+d[5]+d[6]/60+d[7]/3600;if(/s/i.test(d[4]))la=-la;if(/w/i.test(d[8]))lo=-lo}
 else{const m=t.match(/(-?\d{1,3}\.\d+)\s*°?\s*([NS])?[\s,;]*(-?\d{1,3}\.\d+)\s*°?\s*([EW])?/i);if(!m)return '';
  la=+m[1];lo=+m[3];if(/s/i.test(m[2]||''))la=-Math.abs(la);if(/w/i.test(m[4]||''))lo=-Math.abs(lo)}
 return isFinite(la)&&isFinite(lo)&&Math.abs(la)<=90&&Math.abs(lo)<=180?la.toFixed(6)+','+lo.toFixed(6):''}
function saveGeo(){const v=$('#geo').value.trim(),g=v?parseGeo(v):'';if(v&&!g)return toast('Use format: 14.3294, 120.9367','#dc2626');cur.geo=g;if(!g)cur.geoPhoto='';save();render();view(cur.id);toast(g?'Geotag saved':'Geotag cleared')}
function maps(id){const s=D.find(x=>x.id===id);if(s&&s.geo&&/NaN/.test(s.geo))return toast('This geotag is invalid. Clear the box, press Save, and upload the picture again.','#dc2626');if(s&&s.geo)window.open('https://www.google.com/maps?q='+encodeURIComponent(s.geo),'_blank')}
function exifGPS(buf){const v=new DataView(buf);if(v.getUint16(0)!==0xFFD8)return null;let o=2;
 while(o<v.byteLength-4){const m=v.getUint16(o);if(m===0xFFE1){const r=tiff(v,o+4);if(r)return r}if((m&0xFF00)!==0xFF00)break;o+=2+v.getUint16(o+2)}return null}
function tiff(v,s){if(v.getUint32(s)!==0x45786966)return null;const t=s+6,le=v.getUint16(t)===0x4949;
 const a=o=>v.getUint16(o,le),b=o=>v.getUint32(o,le);
 const ifd=o=>{const n=a(o),r={};for(let i=0;i<n;i++){const e=o+2+i*12;r[a(e)]=e}return r};
 const i0=ifd(t+b(t+4));if(!i0[0x8825])return null;const g=ifd(t+b(i0[0x8825]+8));if(!g[2]||!g[4])return null;
 const rat=e=>{const p=t+b(e+8),r=[0,1,2].map(i=>{if(i>=b(e+4))return 0;const n=b(p+i*8),d=b(p+i*8+4);return d?n/d:0});return r[0]+r[1]/60+r[2]/3600};
 let la=rat(g[2]),lo=rat(g[4]);if(String.fromCharCode(v.getUint8(g[1]+8))==='S')la=-la;if(String.fromCharCode(v.getUint8(g[3]+8))==='W')lo=-lo;
 return[la,lo]}
function shrink(f){return new Promise(r=>{const im=new Image();im.onload=()=>{const k=Math.min(1,900/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);r(c.toDataURL('image/jpeg',.7))};im.src=URL.createObjectURL(f)})}
async function addPhotos(inp){const s=cur;let found=false;
 for(const f of inp.files)s.photos.push(await shrink(f));
 save();render();view(s.id);toast('Picture uploaded','#16a34a')}
async function addGeoPhoto(inp){const s=cur,f=inp.files[0];if(!f)return;let g=null;
 try{g=exifGPS(await f.arrayBuffer())}catch(e){}
 if(!g){inp.value='';return toast('No geotag found in this picture. Turn ON the camera location and use the original photo (not one sent through Messenger/Viber).','#dc2626')}
 if(!(isFinite(g[0])&&isFinite(g[1])&&Math.abs(g[0])<=90&&Math.abs(g[1])<=180&&(g[0]||g[1]))){inp.value='';return toast('This picture has an EMPTY location (the phone had no GPS signal when the photo was taken). Take the photo again outside, wait for GPS, then upload the original.','#dc2626')}
 s.geo=g[0].toFixed(6)+','+g[1].toFixed(6);s.geoPhoto=await shrink(f);save();render();view(s.id);toast('📍 Geotag read! Click it to open Google Maps','#16a34a')}
function rmPhoto(k){if(confirm('Remove this photo?')){cur.photos.splice(k,1);save();view(cur.id)}}

/* ---------- add / edit / delete ---------- */
function openForm(id){const s=id?D.find(x=>x.id===id):{name:'',address:'',contact:'',location:'',receipt:'',date:new Date().toISOString().slice(0,10),meter:'',purpose:PUR[0],amount:2700,status:ST[0]};
 const I=(k,l,t='text')=>`<div><label>${l}</label><input type="${t}" id="f_${k}" value="${esc(s[k])}" ${t=='number'?'step="0.01"':''}></div>`;
 const S=(k,l,o)=>`<div><label>${l}</label><select id="f_${k}">${o.map(x=>`<option ${x==s[k]?'selected':''}>${x}</option>`).join('')}</select></div>`;
 $('#mb').innerHTML=`<h2>${id?'Edit Information':'Add Information'}</h2><p style="color:var(--mu);margin:4px 0 0">${id?'Update the subscriber details below.':'Fill in the subscriber details below. Only the name is required.'}</p><div class="f">${I('name','1. Subscriber’s Name')}${I('address','2. Address')}${I('location','3. Location (where the water meter will be installed)')}${I('receipt','4. Receipt No.')}${I('date','5. Date Paid','date')}${I('meter','6. Meter No.')}${S('purpose','7. Purpose',PUR)}${I('amount','8. Amount (₱)','number')}${I('contact','Contact Number (optional)')}${id?S('status','Status',ST):''}</div>
 <div class="foot"><button onclick="${id?`view('${id}')`:'closeM()'}">Cancel</button><button class="p" onclick="saveForm('${id||''}')">💾 Save</button></div>`;
 $('#m').classList.add('on')}
function saveForm(id){const g=k=>$('#f_'+k).value.trim();if(!g('name'))return toast('Name is required','#dc2626');
 let s=id?D.find(x=>x.id===id):mk(['','','','','','','',0,0]);if(!id)D.unshift(s);
 ['name','address','contact','location','receipt','date','meter','purpose'].forEach(k=>s[k]=g(k));s.amount=+g('amount')||0;
 const sf=$('#f_status');if(sf&&sf.value!==s.status){s.status=sf.value;s.statusDate=s.status===ST[0]?'':new Date().toISOString().slice(0,10)}
 save();render();view(s.id);toast('Saved','#16a34a')}
function del(id){const s=D.find(x=>x.id===id);if(s&&confirm('Delete '+s.name+'? This cannot be undone.')){D=D.filter(x=>x.id!==id);save();closeM();render();toast('Deleted','#dc2626')}}

/* ---------- print ---------- */
function filterDesc(){const p=[],N={name:'Name',address:'Address',contact:'Contact No.',location:'Location',receipt:'Receipt No.',date:'Date Paid',meter:'Meter #',purpose:'Purpose',amount:'Amount',status:'Status'};
 if(q)p.push('Search "'+q+'"');if(fs)p.push('Status: '+fs);
 for(const k in CF){const v=[...CF[k]].map(x=>colLabel(k,x));p.push(N[k]+': '+(v.length>4?v.slice(0,4).join(', ')+' +'+(v.length-4)+' more':v.join(', ')))}
 return p.length?p.join(' | '):'none (showing everything)'}
function printList(all){
 const R=all?D.slice().sort(srt):filtered(),tot=R.reduce((a,s)=>a+(+s.amount||0),0),T=h=>String(h).replace(/<[^>]+>/g,'');
 const H=['#','Name','Address','Contact No.','Location','Receipt No.','Date Paid','Meter #','Purpose','Amount','Days Passed','Status'];
 $('#pa').innerHTML=`<h2 style="margin:0">Water Meter Subscribers</h2>
 <div style="color:#555;font-size:12px;margin:2px 0 8px">Office of the Administrator · Waterworks · Printed ${new Date().toLocaleDateString('en-PH',{year:'numeric',month:'long',day:'numeric'})}</div>
 <p style="margin:0 0 8px;font-weight:700">${all?'ALL INFORMATION (filters ignored)':'FILTERED: '+esc(filterDesc())} · ${R.length} record(s) · Total ${peso(tot)}</p>
 <table class="pt"><thead><tr>${H.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${R.length?R.map((s,i)=>'<tr'+(s.status===ST[1]?' class="con"':'')+'>'+[i+1,s.name,s.address||'—',s.contact||'—',s.location||'—',s.receipt||'—',fd(s.date),s.meter||'—',s.purpose,peso(s.amount),T(dayBadge(s)),s.status].map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="12" style="text-align:center;padding:20px">No records to print.</td></tr>'}</tbody></table>`;
 window.print()}
function printOne(){document.body.classList.add('pr1');window.print();document.body.classList.remove('pr1')}

/* ---------- export / import ---------- */
function dl(name,txt,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type}));a.download=name;a.click()}
const stamp=()=>new Date().toISOString().slice(0,10);
function exportJSON(){dl(`water-meter-subscribers-BACKUP-${stamp()}.json`,JSON.stringify({type:'wm-subscribers-backup',exported:new Date().toISOString(),count:D.length,data:D},null,1),'application/json');markBackup();bkBanner();toast('💾 Backup saved: '+D.length+' subscriber(s) (includes photos & geotags)','#16a34a')}
function exportCSV(all){const R=all?D.slice().sort(srt):filtered();if(!R.length)return toast("No records to export","#dc2626");const h=['Name','Address','Contact Number','Location','Receipt','Date','Water Meter No.','Purpose','Amount','Status','Geotag'];
 const c=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 dl(`water-meter-subscribers-${all?"all":"filtered"}-${stamp()}.csv`,'\ufeff'+[h.map(c).join(',')].concat(R.map(s=>[s.name,s.address,s.contact,s.location,s.receipt,s.date,s.meter,s.purpose,s.amount,s.status,s.geo].map(c).join(','))).join('\r\n'),'text/csv');toast(R.length+' record(s) saved as CSV'+(all?'':' (filtered)'),'#16a34a')}
/* ---------- Excel (.xlsx) export: same columns and yellow rows as your Excel sheet (works offline) ---------- */
const crcT=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=b=>{let c=-1;for(let i=0;i<b.length;i++)c=crcT[(c^b[i])&255]^(c>>>8);return(c^-1)>>>0};
function makeZip(files){
 const enc=new TextEncoder(),parts=[],cd=[],u16=n=>[n&255,n>>8&255],u32=n=>[n&255,n>>8&255,n>>16&255,n>>24&255];let off=0;
 for(const [name,txt] of files){const nb=enc.encode(name),d=enc.encode(txt),c=crc32(d);
  const lh=[0x50,0x4b,3,4,...u16(20),...u16(0),...u16(0),...u16(0),...u16(33),...u32(c),...u32(d.length),...u32(d.length),...u16(nb.length),...u16(0)];
  parts.push(new Uint8Array(lh),nb,d);
  cd.push(new Uint8Array([0x50,0x4b,1,2,...u16(20),...u16(20),...u16(0),...u16(0),...u16(0),...u16(33),...u32(c),...u32(d.length),...u32(d.length),...u16(nb.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(off)]),nb);
  off+=lh.length+nb.length+d.length}
 const cs=cd.reduce((a,x)=>a+x.length,0);
 const end=new Uint8Array([0x50,0x4b,5,6,...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(cs),...u32(off),...u16(0)]);
 return new Blob([...parts,...cd,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}
function exportExcel(all){
 const R=all?D.slice().sort(srt):filtered();if(!R.length)return toast('No records to export','#dc2626');
 const X=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const HEAD=['ACCOUNT NAME','ADDRESS','CONTACT NUMBER','LOCATION','OR NUMBER','DATE ISSUED','METER SERIAL NUMBER','PURPOSE','Amount Paid'];
 const WID=[30,18,18,26,14,14,22,36,14],col=i=>String.fromCharCode(65+i);
 const txt=(r,i,v,s)=>v===''||v==null?`<c r="${col(i)}${r}" s="${s}"/>`:`<c r="${col(i)}${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
 let rows=`<row r="1" ht="24" customHeight="1">${HEAD.map((h,i)=>txt(1,i,h,1)).join('')}</row>`;
 R.forEach((s,k)=>{const r=k+2,y=s.status===ST[1],t=y?3:2;
  let dt='';if(s.date){const p=s.date.split('-');dt=`<c r="F${r}" s="${y?7:6}"><v>${Math.round((Date.UTC(+p[0],+p[1]-1,+p[2])-Date.UTC(1899,11,30))/864e5)}</v></c>`}else dt=txt(r,5,'',t);
  rows+=`<row r="${r}">${txt(r,0,s.name,t)}${txt(r,1,s.address,t)}${txt(r,2,s.contact,t)}${txt(r,3,s.location,t)}${txt(r,4,s.receipt,t)}${dt}${txt(r,6,s.meter,t)}${txt(r,7,s.purpose,t)}<c r="I${r}" s="${y?5:4}"><v>${+s.amount||0}</v></c></row>`});
 const NS='xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"',H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
 const B='<border><left style="thin"><color rgb="FF999999"/></left><right style="thin"><color rgb="FF999999"/></right><top style="thin"><color rgb="FF999999"/></top><bottom style="thin"><color rgb="FF999999"/></bottom><diagonal/></border>';
 const xf=(n,f,fi,al)=>`<xf numFmtId="${n}" fontId="${f}" fillId="${fi}" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${al?' applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>':'/>'}`;
 const files=[
 ['[Content_Types].xml',H+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
 ['_rels/.rels',H+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
 ['xl/workbook.xml',H+`<workbook ${NS} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Subscribers" sheetId="1" r:id="rId1"/></sheets></workbook>`],
 ['xl/_rels/workbook.xml.rels',H+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
 ['xl/styles.xml',H+`<styleSheet ${NS}><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;₱&quot;#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F5C8B"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${B}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf(0,1,2,1)}${xf(0,0,0)}${xf(0,0,3)}${xf(164,0,0)}${xf(164,0,3)}${xf(14,0,0)}${xf(14,0,3)}</cellXfs></styleSheet>`],
 ['xl/worksheets/sheet1.xml',H+`<worksheet ${NS}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${WID.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData><autoFilter ref="A1:I${R.length+1}"/></worksheet>`]];
 const a=document.createElement('a');a.href=URL.createObjectURL(makeZip(files));a.download=`water-meter-subscribers-${all?'all':'filtered'}-${stamp()}.xlsx`;a.click();
 toast(R.length+' record(s) saved to Excel'+(all?'':' (filtered)'),'#16a34a')}

function csv(t){const r=[];let row=[],c='',u=0;for(let i=0;i<t.length;i++){const h=t[i];if(u){if(h=='"'){if(t[i+1]=='"'){c+='"';i++}else u=0}else c+=h}else if(h=='"')u=1;else if(h==',' ){row.push(c);c=''}else if(h=='\n'||h=='\r'){if(h=='\r'&&t[i+1]=='\n')i++;row.push(c);r.push(row);row=[];c=''}else c+=h}if(c||row.length){row.push(c);r.push(row)}return r.filter(x=>x.join('').trim())}
const iso=s=>{if(!s)return'';const d=new Date(s);return isNaN(d)?'':new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const normP=s=>{s=String(s).toLowerCase();return s.includes('reconn')?PUR[1]:s.includes('change')?PUR[2]:s.includes('transfer')?PUR[3]:PUR[0]};
function importFile(inp){const f=inp.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{
  let rows;if(/\.json$/i.test(f.name)){let J=JSON.parse(r.result);if(J&&J.type==='wm-full-backup'){inp.value='';return toast('That is a FULL backup. Use "Restore Full Backup" instead.','#dc2626')}if(J&&Array.isArray(J.data))J=J.data;rows=J.map(s=>({...mk(['','','','','','','',0,0]),...s,id:uid(),photos:s.photos||[]}))}
  else{let t=csv(r.result.replace(/^\ufeff/,''));t=t.slice(Math.max(0,t.findIndex(a=>a.some(c=>/name/i.test(c)))));const H=t[0].map(x=>x.toLowerCase()),
   X={name:/name/,address:/address/,contact:/contact|ntact/,location:/location/,receipt:/receipt|or num|^or$/,date:/date/,meter:/meter/,purpose:/pur|pup/,amount:/amount/,status:/status/,geo:/geo/},
   ix={};for(const k in X)ix[k]=H.findIndex(h=>X[k].test(h));
   rows=t.slice(1).map(a=>{const g=k=>ix[k]<0?'':(a[ix[k]]||'').trim(),s=mk(['','','','','','','',0,0]);
    s.name=g('name');s.address=g('address');s.contact=g('contact');s.location=g('location');s.receipt=g('receipt');s.date=iso(g('date'));s.meter=g('meter');s.purpose=normP(g('purpose'));s.amount=parseFloat(g('amount').replace(/[^\d.]/g,''))||0;
    const st=g('status').toLowerCase();s.status=/disconn|cut/.test(st)?ST[2]:/pending/.test(st)?ST[0]:/connect|install|done|yes/.test(st)?ST[1]:ST[0];s.geo=parseGeo(g('geo'));return s}).filter(s=>s.name)}
  const rep=confirm(`${rows.length} record(s) found.\n\nOK = REPLACE all current data\nCancel = ADD to current data`);
  if(rep&&D.length)exportJSON();
  D=rep?rows:rows.concat(D);save();render();toast(rows.length+' record(s) imported','#16a34a')}catch(e){toast('Could not read file','#dc2626')}inp.value=''};r.readAsText(f)}

function deleteAll(){
 if(!D.length)return toast('There is no data to delete','#dc2626');
 if(!confirm('Delete ALL '+D.length+' subscribers, including their photos and geotags?\n\nA backup file will be saved to your computer first.'))return;
 const t=prompt('Type MAYCEL (in capital letters) to confirm:');
 if(t===null)return;
 if(t.trim()!=='MAYCEL')return toast('Cancelled. Nothing was deleted.','#d97706');
  exportJSON();D=[];save();CF={};SORT={k:'date',d:-1};q='';fs='';$('#q').value='';pg=1;closeM();render();
 toast('All data deleted. A backup file was saved.','#dc2626')}

/* ---------- dark mode ---------- */
function setDark(on){document.body.classList.toggle('dark',on);const b=$('#dk');if(b)b.textContent=on?'☀ Light Mode':'🌙 Dark Mode';try{localStorage.setItem('wm_dark',on?'1':'0')}catch(e){}}
function toggleDark(){setDark(!document.body.classList.contains('dark'))}
try{setDark(localStorage.getItem('wm_dark')==='1')}catch(e){}

load();D.forEach(s=>{if(/NaN/.test(s.geo||'')){s.geo='';s.geoPhoto=''}});save();render();