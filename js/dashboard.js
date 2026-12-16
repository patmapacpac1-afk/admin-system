/* Dashboard widgets (charts & summaries). They only READ the data in D - nothing is changed or deleted. */
(function(){
 let mode='amt',F=[];
 const isF=()=>!!(q||fs||fp||Object.keys(CF).length);
 const MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
 const mLabel=k=>MN[+k.slice(5,7)-1]+' '+k.slice(2,4), mFull=k=>MN[+k.slice(5,7)-1]+' '+k.slice(0,4);
 const compact=n=>n>=1e6?(n/1e6).toFixed(1)+'M':n>=1e3?(n/1e3).toFixed(n>=1e4?0:1).replace('.0','')+'k':String(Math.round(n));
 const nice=v=>{if(v<=0)return 1;const p=Math.pow(10,Math.floor(Math.log10(v))),f=v/p;return(f<=1?1:f<=2?2:f<=5?5:10)*p};
 const sum=a=>a.reduce((x,y)=>x+y,0);
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const tag=()=>isF()?' · <b style="color:var(--pur)">Filtered</b>':'';
 const set=(id,h)=>{const e=document.getElementById(id);if(e)e.innerHTML=h};
 const SV=(d,c)=>`<svg viewBox="0 0 24 24" aria-hidden="true" style="width:18px;height:18px;fill:none;stroke:${c};stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round">${d}</svg>`;
 const IC={pay:'<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h3"/>',ok:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',off:'<circle cx="12" cy="12" r="8"/><path d="M7 7l10 10"/>',sum:'<path d="M12 3v18M16.5 7.5c-.8-1.3-2.4-2-4.5-2-2.6 0-4.5 1.3-4.5 3.2 0 4.6 9 2.4 9 7 0 1.9-1.9 3.3-4.5 3.3-2.2 0-3.9-.8-4.7-2.3"/>',avg:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',pin:'<path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',time:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M10 2h4"/>'};
 const rel=d=>{const n=days(d);return n===null?'':n===0?'Today':n===1?'Yesterday':n>1?n+' days ago':fd(d)};

 function months(){
  const m={};F.forEach(s=>{if(/^\d{4}-\d{2}/.test(s.date||'')){const k=s.date.slice(0,7),o=m[k]||(m[k]={amt:0,cnt:0});o.amt+=+s.amount||0;o.cnt++}});
  const ks=Object.keys(m).sort();if(!ks.length)return[];
  let[y,mo]=ks[0].split('-').map(Number);const[ly,lm]=ks[ks.length-1].split('-').map(Number),out=[];
  while(y<ly||(y===ly&&mo<=lm)){const k=y+'-'+String(mo).padStart(2,'0');out.push({k,...(m[k]||{amt:0,cnt:0})});if(++mo>12){mo=1;y++}}
  return out.slice(-12)}

 function smooth(p,top,bot){
  let d='M'+p[0][0].toFixed(1)+','+p[0][1].toFixed(1);
  for(let i=0;i<p.length-1;i++){const a=p[i-1]||p[i],b=p[i],c=p[i+1],e=p[i+2]||c,t=.18;
   d+=`C${(b[0]+(c[0]-a[0])*t).toFixed(1)},${clamp(b[1]+(c[1]-a[1])*t,top,bot).toFixed(1)} ${(c[0]-(e[0]-b[0])*t).toFixed(1)},${clamp(c[1]-(e[1]-b[1])*t,top,bot).toFixed(1)} ${c[0].toFixed(1)},${c[1].toFixed(1)}`}
  return d}

 function chart(M){
  if(!M.length)return '<div class="empty">No payment dates yet.</div>';
  const cb=document.querySelector('#ovBox .chart'),W=Math.max(360,Math.round(cb&&cb.clientWidth||640)),H=260,L=48,R=30,T=14,B=34,w=W-L-R,h=H-T-B,col=mode==='amt'?'#0b57a4':'#e08a1e';
  const raw=Math.max(...M.map(m=>m[mode])),mx=mode==='cnt'?Math.max(4,Math.ceil(raw/4)*4):nice(raw);
  const X=i=>M.length===1?L+w/2:L+i*w/(M.length-1),Y=v=>T+h-v/mx*h;
  let g='';for(let i=0;i<=4;i++){const y=Y(mx*i/4);g+=`<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" style="stroke:var(--bd)" stroke-dasharray="4 4"/><text x="${L-8}" y="${y+4}" text-anchor="end">${compact(mx*i/4)}</text>`}
  const pts=M.map((m,i)=>[X(i),Y(m[mode])]),step=Math.ceil(M.length/8);
  const line=pts.length>1?`<path d="${smooth(pts,T,T+h)}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round"/>`:'';
  const area=pts.length>1?`<path d="${smooth(pts,T,T+h)} L${pts[pts.length-1][0]},${T+h} L${pts[0][0]},${T+h}Z" fill="url(#gOv)"/>`:'';
  const dots=M.map((m,i)=>`<circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="5" fill="#fff" stroke="${col}" stroke-width="3"><title>${mFull(m.k)}: ${peso(m.amt)} · ${m.cnt} payment(s)</title></circle>`).join('');
  const lab=M.map((m,i)=>i%step?'':`<text x="${X(i)}" y="${H-10}" text-anchor="middle">${mLabel(m.k)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}"><defs><linearGradient id="gOv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".35"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>${g}${area}${line}${dots}${lab}</svg>`}

 function overview(){
  const M=months(),now=new Date(),cm=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0'),cur=M.find(m=>m.k===cm)||{amt:0,cnt:0};
  const tot=sum(F.map(s=>+s.amount||0)),paid=F.filter(s=>+s.amount>0).length,geo=F.filter(s=>s.geo).length;
  const dd=F.filter(s=>s.status===ST[1]&&s.date&&s.statusDate).map(s=>days(s.date,s.statusDate)).filter(n=>n>=0);
  const ad=dd.length?Math.round(sum(dd)/dd.length)+' day'+(Math.round(sum(dd)/dd.length)===1?'':'s'):'—';
  return `<div class="ph2"><div><h3>Overview</h3><small>Payments by month (Date Paid)${tag()}</small></div>
   <div class="tabs"><a data-m="amt" class="${mode==='amt'?'on':''}">Collections</a><a data-m="cnt" class="${mode==='cnt'?'on':''}">Subscribers</a></div></div>
  <div class="ovgrid"><div class="kpi"><b>${peso(cur.amt)}</b><span>Collected in ${mFull(cm)}</span><b>${cur.cnt}</b><span>Payments in ${mFull(cm)}</span></div><div class="chart">${chart(M)}</div></div>
  <div class="strip">
   <div class="si"><i style="background:var(--acc-bg)">${SV(IC.sum,'var(--acc-tx)')}</i><div><small>Total Collected</small><b>${peso(tot)}</b></div></div>
   <div class="si"><i style="background:var(--acc-bg)">${SV(IC.avg,'var(--acc-tx)')}</i><div><small>Average Payment</small><b>${peso(paid?tot/paid:0)}</b></div></div>
   <div class="si"><i style="background:var(--acc-bg)">${SV(IC.pin,'var(--acc-tx)')}</i><div><small>Geotagged</small><b>${geo} of ${F.length}</b></div></div>
   <div class="si"><i style="background:var(--acc-bg)">${SV(IC.time,'var(--acc-tx)')}</i><div><small>Avg. Days to Connect</small><b>${ad}</b></div></div>
  </div>`}

 function donut(){
  const c=ST.map(s=>F.filter(x=>x.status===s).length),T=sum(c),cols=['#ffb02e','#22c55e','#ef4444'],R=70,C=2*Math.PI*R,gap=c.filter(n=>n>0).length>1?4:0;
  let off=0,seg='';
  [1,0,2].forEach(i=>{if(!c[i])return;const len=c[i]/T*C;
   seg+=`<circle cx="100" cy="100" r="${R}" fill="none" stroke="${cols[i]}" stroke-width="22" stroke-dasharray="${Math.max(len-gap,.1)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"><title>${ST[i]}: ${c[i]}</title></circle>`;off+=len});
  const pct=T?Math.round(c[1]/T*100):0;
  return `<div class="ph2"><div><h3>Analytics</h3><small>Subscribers by status${tag()}</small></div></div>
  <svg class="donut" viewBox="0 0 200 200"><circle cx="100" cy="100" r="${R}" fill="none" style="stroke:var(--bg)" stroke-width="22"/>${seg}
   <text class="big" x="100" y="106" text-anchor="middle">${pct}%</text><text class="sm2" x="100" y="126" text-anchor="middle">Connected</text></svg>
  <div class="lg">${[1,0,2].map(i=>`<div><i style="background:${cols[i]}"></i>${ST[i]}<b>${c[i]}</b><small>${T?Math.round(c[i]/T*100):0}%</small></div>`).join('')}</div>`}

 function activities(){
  const E=[];
  F.forEach(s=>{if(s.date)E.push({d:s.date,t:'Payment received',ic:SV(IC.pay,'var(--acc-tx)'),bg:'var(--acc-bg)',s});
   if(s.statusDate&&s.status!==ST[0])E.push({d:s.statusDate,t:s.status===ST[1]?'Marked Connected':'Marked Disconnected',ic:s.status===ST[1]?SV(IC.ok,'var(--ok)'):SV(IC.off,'var(--bad)'),bg:s.status===ST[1]?'var(--ok-bg)':'var(--bad-bg)',s})});
  E.sort((a,b)=>b.d.localeCompare(a.d));
  return `<div class="ph2"><div><h3>Recent Activities</h3><small>Latest payments and plumber updates${tag()}</small></div></div>`+
   (E.slice(0,5).map(e=>`<div class="act" onclick="view('${e.s.id}')"><i style="background:${e.bg}">${e.ic}</i><div><b>${e.t}</b><small>${esc(e.s.name)}</small></div><time>${rel(e.d)}</time></div>`).join('')||'<div class="empty">No activity yet.</div>')}

 function bars(list,click,colors){
  const mx=Math.max(1,...list.map(x=>x.c));
  return list.map((x,i)=>`<div class="br ${click?'click':''}" ${click?`data-a="${esc(x.n)}"`:''}><div class="t"><span>${esc(x.n)}</span><b>${x.c}</b></div><div class="tr"><i style="width:${x.c/mx*100}%${colors?';background:'+colors[i%colors.length]:''}"></i></div></div>`).join('')||'<div class="empty">No data yet.</div>'}

 function areas(){
  const m=new Map();F.forEach(s=>{const a=(s.address||'').trim();if(!a)return;const k=a.toLowerCase(),o=m.get(k)||{n:a,c:0};o.c++;m.set(k,o)});
  const A=[...m.values()].sort((a,b)=>b.c-a.c).slice(0,6);
  return `<div class="ph2"><div><h3>Top Addresses</h3><small>Click one to filter the list</small></div></div>`+bars(A,true)}

 function purposes(){
  return `<div class="ph2"><div><h3>Purpose of Application</h3><small>Number of subscribers${tag()}</small></div></div>`+
   bars(PUR.map(p=>({n:p,c:F.filter(s=>s.purpose===p).length})),false,['#0b57a4','#e08a1e','#3b82c4','#d64545'])}

 let rw=0;addEventListener('resize',()=>{clearTimeout(rw);rw=setTimeout(()=>{if(document.getElementById('ovBox'))draw()},200)});
 function draw(){try{
  F=filtered();
  set('ovBox',overview());{const cb=document.querySelector('#ovBox .chart svg');if(cb&&Math.abs(cb.viewBox.baseVal.width-cb.parentNode.clientWidth)>4)set('ovBox',overview())}set('anBox',donut());set('raBox',activities());set('taBox',areas());set('puBox',purposes());
  const t=document.getElementById('today');if(t)t.textContent=new Date().toLocaleDateString('en-PH',{weekday:'long',year:'numeric',month:'long',day:'numeric'});
 }catch(e){console.error('Dashboard error:',e)}}

 document.addEventListener('click',e=>{
  const t=e.target.closest('.tabs a');if(t){mode=t.dataset.m;draw();return}
  const b=e.target.closest('.br.click');if(b){q=b.dataset.a;document.getElementById('q').value=q;pg=1;render();document.getElementById('subs').scrollIntoView({behavior:'smooth'})}});

 const r0=render;render=function(){r0.apply(this,arguments);draw()};
 draw();
})();
