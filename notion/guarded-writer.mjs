// Staged write transaction; deliberately not mounted on the live server.
import {planNotionUpdate} from './outgoing.mjs';
import {mapPage} from './mapping.mjs';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const timestamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function checkPage(kind,page,id,source){
 if(page?.object!=='page'||page.id?.toLowerCase()!==id.toLowerCase()||page.parent?.type!=='data_source_id'||page.parent.data_source_id?.toLowerCase()!==source.toLowerCase()||page.archived||page.in_trash||page.is_archived||page.is_locked||!timestamp(page.last_edited_time))throw Error('Page identity, database, state or revision could not be verified.');
 return mapPage(kind,page);
}
export function createGuardedWriter({sources,token,fetcher,enableWrites=false}){
 // An injected transport is mandatory; there is no default live fetch.
 if(!['tasks','ielts','sat'].every(k=>uuid(sources?.[k]))||new Set(Object.values(sources)).size!==3||typeof token!=='string'||!token.trim()||/[\r\n]/.test(token)||typeof fetcher!=='function')throw Error('Invalid writer configuration');
 const ids=Object.freeze({...sources});let busy=false;
 async function req(method,id,properties){
   const options={method,redirect:'error',headers:{Authorization:'Bearer '+token,'Notion-Version':'2026-03-11',Accept:'application/json','Content-Type':'application/json'},signal:AbortSignal.timeout(15000)};
   if(method==='PATCH')options.body=JSON.stringify({properties});
   let res;try{res=await fetcher('https://api.notion.com/v1/pages/'+id,options)}catch{throw Error(method==='PATCH'?'Write outcome uncertain. Re-fetch before retrying.':'Unable to read current Notion page.')}
   if(!res.ok)throw Error('Notion '+method+' returned HTTP '+res.status+(method==='PATCH'?' — re-fetch before retrying.':''));
   try{return await res.json()}catch{throw Error(method==='PATCH'?'Write outcome uncertain. Re-fetch before retrying.':'Invalid page response.')}
 }
 async function prepare(kind,local){
   if(!['tasks','ielts','sat'].includes(kind)||!local||typeof local.id!=='string'||!local.id.startsWith('notion-')||!uuid(local.id.slice(7)))throw Error('Only linked academic records are supported.');
   const id=local.id.slice(7);
   const page=await req('GET',id);
   const remote=checkPage(kind,page,id,ids[kind]);
   const plan=planNotionUpdate(kind,local,page);
   return {kind,pageId:id,lastEdited:page.last_edited_time,remote,local:structuredClone(local),changes:plan.changes,properties:plan.properties};
 }
 async function apply(approval){
   if(enableWrites!==true)throw Error('Write mode disabled.');
   if(!approval||approval.confirmed!==true||!Array.isArray(approval.changes)||!approval.changes.length)throw Error('Explicit reviewed approval required.');
   if(busy)throw Error('Another write is in progress.');
   busy=true;
   try{
     const fresh=await prepare(approval.kind,approval.local);
     if(fresh.pageId!==approval.pageId||fresh.lastEdited!==approval.lastEdited||!same(fresh.remote,approval.remote)||!same(fresh.changes,approval.changes)||!same(fresh.properties,approval.properties))throw Error('Notion changed since review. Refresh and review again.');
     const updated=await req('PATCH',fresh.pageId,fresh.properties);
     const row=checkPage(fresh.kind,updated,fresh.pageId,ids[fresh.kind]);
     if(planNotionUpdate(fresh.kind,fresh.local,updated).changes.length)throw Error('Write result differs from approved values. Re-fetch before retrying.');
     return {status:'verified',row};
   }finally{busy=false}
 }
 return Object.freeze({prepare,apply});
}
