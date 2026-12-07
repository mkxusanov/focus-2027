import assert from 'node:assert/strict';
import http from 'node:http';
import {createNotionHandler} from './local-handler.mjs';
const port=18766,origin='http://127.0.0.1:'+port;
let calls=0;
const server=http.createServer(createNotionHandler({origin,clientFactory:token=>({retrieve:async kind=>{calls++;assert.equal(token,'synthetic');return [{object:'page',id:'demo',properties:{}}]}})}));
await new Promise(r=>server.listen(port,'127.0.0.1',r));
let n=0;
try{
 const send=(data,headers={})=>fetch(origin+'/notion/read-preview',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
 const good={kind:'tasks',token:'synthetic'};
 let r=await send(good);assert.equal(r.status,200);assert.equal((await r.json()).pages.length,1);assert.equal(r.headers.get('cache-control'),'no-store');console.log('Authorized local preview PASS');n++;
 r=await send(good,{Origin:'https://example.com'});assert.equal(r.status,403);console.log('Cross-origin rejected PASS');n++;
 r=await send({kind:'finance',token:'synthetic'});assert.equal(r.status,400);console.log('Unsupported database rejected PASS');n++;
 r=await send({...good,token:'x'.repeat(2000)});assert.equal(r.status,400);console.log('Oversized token rejected PASS');n++;
 r=await send(good,{'Content-Type':'text/plain'});assert.equal(r.status,403);console.log('Unexpected content type rejected PASS');n++;
 assert.equal(calls,1);console.log('Rejected requests made no upstream calls PASS');n++;
 console.log(n+' checks passed');
}finally{server.close()}
