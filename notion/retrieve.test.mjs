import assert from 'node:assert/strict';
import {createReadOnlyNotion} from './connection.mjs';
const sources={tasks:'11111111-1111-4111-8111-111111111111',ielts:'22222222-2222-4222-8222-222222222222',sat:'33333333-3333-4333-8333-333333333333'};
const prop=(type,value)=>({type,[type]:value});
const properties={Task:prop('title',[{plain_text:'Sample',href:'https://example.com'}]),Area:prop('select',{name:'SAT'}),Due:prop('date',{start:'2027-01-15',end:null}),Minutes:prop('number',30),Status:prop('status',{name:'Done'}),Private:prop('rich_text',[{plain_text:'excluded'}])};
const page={object:'page',id:sources.tasks,properties};
const ok=body=>({ok:true,json:async()=>body});
const schema=ok({object:'data_source',id:sources.tasks,properties});
let n=0;async function test(name,fn){await fn();console.log(name+' PASS');n++}
const client=fetcher=>createReadOnlyNotion({token:'synthetic',sources,fetcher});
await test('Pagination, exact query route and filter',async()=>{let count=0;const c=client(async(url,opts)=>{if(opts.method==='GET')return schema;assert.equal(url,'https://api.notion.com/v1/data_sources/'+sources.tasks+'/query');const b=JSON.parse(opts.body);assert.equal(b.filter.or.length,4);assert.equal(opts.redirect,'error');count++;if(count===2)assert.equal(b.start_cursor,'next');return ok({object:'list',results:[page],has_more:count===1,next_cursor:'next'})});assert.equal((await c.retrieve('tasks')).length,2)});
await test('Privacy minimization',async()=>{const rows=await client(async(u,o)=>o.method==='GET'?schema:ok({object:'list',results:[page,{...page,properties:{...properties,Area:prop('select',{name:'Finance'})}}],has_more:false})).retrieve('tasks');assert.equal(rows.length,1);assert.equal(rows[0].properties.Private,undefined);assert.equal(rows[0].properties.Task.title[0].href,undefined)});
await test('Repeated pagination rejected',async()=>await assert.rejects(client(async(u,o)=>o.method==='GET'?schema:ok({object:'list',results:[],has_more:true,next_cursor:'repeat'})).retrieve('tasks'),/pagination/));
await test('No partial data on API failure',async()=>await assert.rejects(client(async(u,o)=>o.method==='GET'?schema:{ok:false,status:429}).retrieve('tasks'),/429/));
await test('Invalid response rejected',async()=>await assert.rejects(client(async(u,o)=>o.method==='GET'?schema:ok({results:[page]})).retrieve('tasks'),/Unexpected/));
console.log(n+' checks passed');
