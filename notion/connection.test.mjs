import assert from 'node:assert/strict';
import {createReadOnlyNotion} from './connection.mjs';
const sources={tasks:'11111111-1111-4111-8111-111111111111',ielts:'22222222-2222-4222-8222-222222222222',sat:'33333333-3333-4333-8333-333333333333'};
const schema={Task:'title',Area:'select',Due:'date',Minutes:'number',Status:'status'};
const body={object:'data_source',id:sources.tasks,properties:Object.fromEntries(Object.entries(schema).map(([k,type])=>[k,{type}]))};
let n=0;async function test(name,fn){await fn();console.log(name+' PASS');n++}
const create=fetcher=>createReadOnlyNotion({token:'synthetic-test-token',sources,fetcher});
await test('Fixed API origin and read-only method',async()=>{const c=create(async(url,opts)=>{assert.equal(url,'https://api.notion.com/v1/data_sources/'+sources.tasks);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');return{ok:true,json:async()=>body}});assert.equal((await c.verify('tasks')).verified,true)});
await test('Unknown sources rejected before network',async()=>{await assert.rejects(create(()=>{throw Error('should not run')}).verify('finance'),/Unsupported source/)});
await test('Authorization failures sanitized',async()=>await assert.rejects(create(async()=>({ok:false,status:401})).verify('tasks'),/HTTP 401/));
await test('Missing database access handled',async()=>await assert.rejects(create(async()=>({ok:false,status:404})).verify('tasks'),/database sharing/));
await test('Schema drift detected',async()=>await assert.rejects(create(async()=>({ok:true,json:async()=>({...body,properties:{}})})).verify('tasks'),/Missing or changed fields/));
await test('Wrong source rejected',async()=>await assert.rejects(create(async()=>({ok:true,json:async()=>({...body,id:sources.sat})})).verify('tasks'),/Unexpected data source/));
await test('Network failures sanitized',async()=>await assert.rejects(create(async()=>{throw Error('sensitive text')}).verify('tasks'),/^Error: Notion connection failed$/));
await test('Untrusted identifiers blocked',async()=>assert.throws(()=>createReadOnlyNotion({token:'test',sources:{...sources,tasks:'https://example.com'}}),/Invalid data source/));
console.log(n+' checks passed');
