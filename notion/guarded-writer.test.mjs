import assert from 'node:assert/strict';
import {createGuardedWriter} from './guarded-writer.mjs';
import {mapPage} from './mapping.mjs';
const id='11111111-1111-4111-8111-111111111111',sources={tasks:'22222222-2222-4222-8222-222222222222',ielts:'33333333-3333-4333-8333-333333333333',sat:'44444444-4444-4444-8444-444444444444'};
const p=(type,v)=>({type,[type]:v});
const initial={object:'page',id,parent:{type:'data_source_id',data_source_id:sources.tasks},last_edited_time:'2026-12-07T10:00:00.000Z',properties:{Task:p('title',[{plain_text:'Synthetic task'}]),Area:p('select',{name:'SAT'}),Due:p('date',{start:'2027-01-15',end:null}),Minutes:p('number',30),Status:p('status',{name:'To do'}),Priority:p('select',{name:'High'})}};
const local={...mapPage('tasks',initial),minutes:60};
let n=0;async function test(name,fn){await fn();n++;console.log(name+' PASS')}
function mock({enabled=true,patchFailure=false,badResult=false}={}){
 let page=structuredClone(initial),calls=[];
 const client=createGuardedWriter({sources,token:'synthetic',enableWrites:enabled,fetcher:async(url,opts)=>{
   assert.equal(url,'https://api.notion.com/v1/pages/'+id);assert.equal(opts.redirect,'error');calls.push(opts.method);
   if(opts.method==='PATCH'){
     const payload=JSON.parse(opts.body);assert.deepEqual(payload,{properties:{Minutes:{number:60}}});
     if(patchFailure)throw Error('network failure');
     if(!badResult)page.properties.Minutes.number=60;
     page.last_edited_time='2026-12-07T10:01:00.000Z';
   }
   return{ok:true,json:async()=>structuredClone(page)}
 }});
 return {client,calls,page};
}
await test('Preview only reads',async()=>{const m=mock();const a=await m.client.prepare('tasks',local);assert.deepEqual(a.properties,{Minutes:{number:60}});assert.deepEqual(m.calls,['GET'])});
await test('Write disabled by default',async()=>{const m=mock({enabled:false});const a=await m.client.prepare('tasks',local);await assert.rejects(m.client.apply({...a,confirmed:true}),/disabled/);assert.deepEqual(m.calls,['GET'])});
await test('Confirmation required',async()=>{const m=mock();const a=await m.client.prepare('tasks',local);await assert.rejects(m.client.apply(a),/approval/);assert.deepEqual(m.calls,['GET'])});
await test('Fresh read then only approved fields written',async()=>{const m=mock();const a=await m.client.prepare('tasks',local);const result=await m.client.apply({...a,confirmed:true});assert.equal(result.row.minutes,60);assert.deepEqual(m.calls,['GET','GET','PATCH']);assert.equal(m.page.properties.Priority.select.name,'High')});
await test('Changed revision blocks write',async()=>{const m=mock();const a=await m.client.prepare('tasks',local);m.page.last_edited_time='2026-12-07T10:02:00Z';await assert.rejects(m.client.apply({...a,confirmed:true}),/changed/);assert(!m.calls.includes('PATCH'))});
await test('Changed value blocks write even with same timestamp',async()=>{const m=mock();const a=await m.client.prepare('tasks',local);m.page.properties.Minutes.number=45;await assert.rejects(m.client.apply({...a,confirmed:true}),/changed/);assert(!m.calls.includes('PATCH'))});
await test('Wrong database blocks operation',async()=>{const m=mock();m.page.parent.data_source_id=sources.ielts;await assert.rejects(m.client.prepare('tasks',local),/verified/);assert(!m.calls.includes('PATCH'))});
await test('Archived page blocked',async()=>{const m=mock();m.page.in_trash=true;await assert.rejects(m.client.prepare('tasks',local),/verified/)});
await test('Locked page blocked',async()=>{const m=mock();m.page.is_locked=true;await assert.rejects(m.client.prepare('tasks',local),/verified/)});
await test('Tampered approval blocked',async()=>{const m=mock();const a=await m.client.prepare('tasks',local);a.properties.Minutes.number=99;await assert.rejects(m.client.apply({...a,confirmed:true}),/changed/);assert(!m.calls.includes('PATCH'))});
await test('Uncertain write not retried',async()=>{const m=mock({patchFailure:true});const a=await m.client.prepare('tasks',local);await assert.rejects(m.client.apply({...a,confirmed:true}),/uncertain/);assert.equal(m.calls.filter(x=>x==='PATCH').length,1)});
await test('Unexpected response flagged',async()=>{const m=mock({badResult:true});const a=await m.client.prepare('tasks',local);await assert.rejects(m.client.apply({...a,confirmed:true}),/differs/);assert.equal(m.calls.filter(x=>x==='PATCH').length,1)});
console.log(n+' checks passed');
