/* Water Meter page (index.html): role rules on top of app.js / complaints.js. Loaded LAST.
   - Maintenance: a delete becomes a request the Admin must confirm.
   - Only the Admin can import, back up, restore or delete everything. */
(function(){
 if(!window.AUTH||!AUTH.user)return;
 const A=AUTH,T=(m,c)=>A.toast(m,c||'#dc2626');
 if(A.needsApproval()){
  const delSub=window.del;
  window.del=function(id){
   const s=D.find(x=>x.id===id);if(!s)return delSub(id);
   if(confirm('Ask the Admin to delete '+s.name+'?\n\nThe record stays until the Admin confirms.'))
    A.requestDelete({kind:'subscriber',id,label:s.name,detail:[s.address,s.meter&&'Meter '+s.meter].filter(Boolean).join(' · ')})};
  window.delComplaint=function(id){
   const c=C.find(x=>x.id===id);if(!c)return;
   if(confirm('Ask the Admin to delete the complaint of '+c.name+'?\n\nThe record stays until the Admin confirms.'))
    A.requestDelete({kind:'complaint',id,label:c.name+(c.no?' ('+c.no+')':''),detail:c.type||''})};
 }
 ['exportJSON','fullBackup','restoreFull','importFile','deleteAll','exportExcel'].forEach(n=>{
  if(typeof window[n]==='function'&&!A.can('backup'))window[n]=()=>T('Only the Admin can do this.')});
})();
