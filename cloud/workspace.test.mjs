import test from 'node:test';
import assert from 'node:assert/strict';
import {createCloudWorkspace,CloudConflict} from './workspace.mjs';
function fixture(){
  let owner='a'; const rows=new Map(); let calls=0,fail=false;
  const auth={getUser:async()=>({data:{user:owner?{id:owner}:null}}),signInWithPassword:async({email})=>{owner=email;return{}},signOut:async()=>{owner=null;return{}}};
  const client={auth,from:()=>({select:()=>({eq:(_,id)=>({maybeSingle:async()=>({data:owner===id?structuredClone(rows.get(id)??null):null})})})}),rpc:async(_,p)=>{calls++;if(p.p_owner!==owner)return{error:true};let revision=rows.get(owner)?.revision??0;if(p.p_expected!==revision)return{data:{status:'conflict',revision}};rows.set(owner,{owner_id:owner,revision:revision+1,state:structuredClone(p.p_state)});if(fail)return{error:true};return{data:{status:'saved',revision:revision+1}}}};
  const validate=x=>{if(!x||x.version!==1||!Array.isArray(x.tasks))throw Error('Bad state');return x};
  return {newClient:()=>createCloudWorkspace(client,validate),rows,calls:()=>calls,owner:v=>owner=v,fail:()=>fail=true};
}
const state={version:1,tasks:[{name:'Sample task'}]};
test('no read or write without authentication',async()=>{const f=fixture();f.owner(null);await assert.rejects(f.newClient().read(),/Sign in/);assert.equal(f.calls(),0)});
test('new workspace and explicit upload',async()=>{const f=fixture(),c=f.newClient();assert.deepEqual(await c.read(),{revision:0,state:null,updatedAt:null});await assert.rejects(c.save(state),/confirmation/);assert.equal(f.calls(),0);assert.equal((await c.save(state,{confirmed:true})).revision,1);assert.deepEqual((await c.read()).state,state)});
test('requires a fresh read',async()=>{const f=fixture();await assert.rejects(f.newClient().save(state,{confirmed:true}),/Read/);assert.equal(f.calls(),0)});
test('stale device cannot overwrite',async()=>{const f=fixture(),a=f.newClient(),b=f.newClient();await a.read();await b.read();await a.save(state,{confirmed:true});await assert.rejects(b.save({version:1,tasks:[]},{confirmed:true}),CloudConflict);assert.deepEqual((await b.read()).state,state)});
test('account change invalidates write context',async()=>{const f=fixture(),a=f.newClient();await a.read();f.owner('b');await assert.rejects(a.save(state,{confirmed:true}),/Account changed/);assert.equal(f.calls(),0)});
test('read is isolated in mock backend',async()=>{const f=fixture(),a=f.newClient();await a.read();await a.save(state,{confirmed:true});f.owner('b');assert.equal((await a.read()).state,null)});
test('deletion requires confirmation and prevents stale resurrection',async()=>{const f=fixture(),a=f.newClient(),b=f.newClient();await a.read();await a.save(state,{confirmed:true});await b.read();await assert.rejects(a.clear(),/confirmation/);await a.clear({confirmed:true});await assert.rejects(b.save(state,{confirmed:true}),CloudConflict);assert.equal((await b.read()).state,null)});
test('invalid backup rejected before network write',async()=>{const f=fixture(),a=f.newClient();await a.read();await assert.rejects(a.save({version:99},{confirmed:true}),/Bad state/);assert.equal(f.calls(),0)});
test('ambiguous failure forces reread',async()=>{const f=fixture(),a=f.newClient();await a.read();f.fail();await assert.rejects(a.save(state,{confirmed:true}),/not confirmed/);await assert.rejects(a.save(state,{confirmed:true}),/Read/);assert.equal(f.calls(),1);assert.deepEqual((await a.read()).state,state)});
test('sign-out resets cloud context',async()=>{const f=fixture(),a=f.newClient();await a.read();await a.signOut();assert.equal(a.revision,null);await assert.rejects(a.read(),/Sign in/)});
