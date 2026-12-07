// Isolated synthetic lab. No network, credentials, local storage, or real workspace access.
export function createSyncLab(createWriter){
 const id='11111111-1111-4111-8111-111111111111';
 const sources={tasks:'22222222-2222-4222-8222-222222222222',ielts:'33333333-3333-4333-8333-333333333333',sat:'44444444-4444-4444-8444-444444444444'};
 const p=(type,v)=>({type,[type]:v});
 let remote={object:'page',id,parent:{type:'data_source_id',data_source_id:sources.tasks},last_edited_time:'2026-12-07T10:00:00.000Z',properties:{Task:p('title',[{plain_text:'Synthetic SAT practice'}]),Area:p('select',{name:'SAT'}),Due:p('date',{start:'2027-01-15',end:null}),Minutes:p('number',30),Status:p('status',{name:'To do'})}};
 let revision=0,patches=0;
 const touch=()=>{remote.last_edited_time=new Date(Date.UTC(2026,11,7,10,0,++revision)).toISOString()};
 const local={id:'notion-'+id,name:'Synthetic SAT practice',area:'SAT',due:'2027-01-15',minutes:60,done:false};
 const writer=createWriter({sources,token:'synthetic-lab-only',enableWrites:true,fetcher:async(url,opts)=>{
   if(url!=='https://api.notion.com/v1/pages/'+id)throw Error('Unexpected synthetic URL');
   if(opts.method==='PATCH'){
     const payload=JSON.parse(opts.body);
     if(Object.keys(payload.properties).length!==1||payload.properties.Minutes?.number!==60)throw Error('Unexpected synthetic payload');
     remote.properties.Minutes.number=60;touch();patches++;
   }else if(opts.method!=='GET')throw Error('Unexpected method');
   return {ok:true,json:async()=>structuredClone(remote)};
 }});
 return {prepare:()=>writer.prepare('tasks',local),apply:approval=>writer.apply({...approval,confirmed:true}),simulateRemoteEdit:()=>{remote.properties.Minutes.number=45;touch()},state:()=>({local:local.minutes,remote:remote.properties.Minutes.number,patches})};
}
export function mountSyncLab({createWriter,doc=document}){
 const el=id=>doc.getElementById(id);
 const container=el('notion-sync-lab'),status=el('notion-lab-status'),state=el('notion-lab-state'),prepare=el('notion-lab-prepare'),apply=el('notion-lab-apply'),edit=el('notion-lab-edit'),reset=el('notion-lab-reset');
 let lab,approval,busy=false;
 function paint(){const s=lab.state();state.textContent='FOCUS: '+s.local+' min | simulated Notion: '+s.remote+' min | simulated writes: '+s.patches;apply.disabled=busy||!approval;prepare.disabled=edit.disabled=reset.disabled=busy}
 function start(){lab=createSyncLab(createWriter);approval=null;status.textContent='Ready to review a synthetic change. No real records are used.';paint()}
 prepare.onclick=async()=>{busy=true;approval=null;paint();try{const a=await lab.prepare();if(!a.changes.length)status.textContent='Already synchronized.';else{approval=a;status.textContent=a.changes.map(c=>c.field+': '+c.from+' → '+c.to).join('; ')+' — review before applying.'}}catch(e){status.textContent=e.message}finally{busy=false;paint()}};
 edit.onclick=()=>{lab.simulateRemoteEdit();status.textContent='Simulated concurrent edit: Notion now has 45 minutes. The old approval is stale.';paint()};
 apply.onclick=async()=>{if(!approval||busy||!window.confirm('Apply this change to the simulated Notion record only?'))return;busy=true;const approved=approval;approval=null;paint();try{await lab.apply(approved);status.textContent='Synthetic update verified. No real Notion request was made.'}catch(e){status.textContent=e.message}finally{busy=false;paint()}};
 reset.onclick=start;start();container.hidden=false;
}
