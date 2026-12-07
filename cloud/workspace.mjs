// V3 preview: pass a configured Supabase JS v2 client, never a secret key.
// No automatic uploads. Callers must explicitly choose which local snapshot to send.
const MAX_BYTES=2_000_000;
const revisionOK=n=>Number.isSafeInteger(n)&&n>=0;
export class CloudConflict extends Error {
  constructor(revision){super('Workspace changed on another device. Reload the cloud copy before retrying.');this.name='CloudConflict';this.revision=revision;}
}
export function createCloudWorkspace(client,validate){
  if(typeof validate!=='function')throw new Error('Workspace validator required');
  let busy=false;
  let context=null;
  async function getUser(){
    const {data,error}=await client.auth.getUser();
    if(error||!data?.user?.id)throw new Error('Sign in required');
    return data.user.id;
  }
  async function exclusive(operation){
    if(busy)throw new Error('Another cloud operation is in progress');
    busy=true;
    try{return await operation()}finally{busy=false}
  }
  async function verify(owner){
    if(await getUser()!==owner){context=null;throw new Error('Account changed. Reload cloud workspace.')}
  }
  return {
    get revision(){return context?.revision??null},
    async signIn(email,password){
      return exclusive(async()=>{
        context=null;
        const {error}=await client.auth.signInWithPassword({email,password});
        if(error)throw new Error('Sign-in unsuccessful');
        return getUser();
      });
    },
    async signOut(){
      return exclusive(async()=>{
        context=null;
        const {error}=await client.auth.signOut({scope:'local'});
        if(error)throw new Error('Sign-out failed; close this session before switching accounts');
      });
    },
    async read(){
      return exclusive(async()=>{
        context=null;
        const owner=await getUser();
        const {data,error}=await client.from('focus_workspaces').select('owner_id,revision,state,updated_at').eq('owner_id',owner).maybeSingle();
        if(error)throw new Error('Could not read cloud workspace');
        await verify(owner);
        if(data&&(!revisionOK(data.revision)||data.revision<1||data.owner_id!==owner))throw new Error('Invalid server response');
        const state=data?.state===null||!data?null:validate(structuredClone(data.state));
        context={owner,revision:data?.revision??0};
        return {revision:context.revision,state,updatedAt:data?.updated_at??null};
      });
    },
    async save(snapshot,{confirmed=false}={}){
      if(!confirmed)throw new Error('Explicit upload confirmation required');
      // Copy before awaiting; later UI changes cannot alter the upload payload.
      const state=validate(structuredClone(snapshot));
      if(new TextEncoder().encode(JSON.stringify(state)).length>MAX_BYTES)throw new Error('Workspace too large');
      return exclusive(async()=>{
        if(!context)throw new Error('Read the current cloud workspace first');
        const {owner,revision}=context;
        await verify(owner);
        const {data,error}=await client.rpc('focus_save',{p_owner:owner,p_expected:revision,p_state:state});
        if(error){context=null;throw new Error('Cloud write not confirmed; read again before retrying')}
        await verify(owner);
        if(data?.status==='conflict'&&revisionOK(data.revision)){context=null;throw new CloudConflict(data.revision)}
        if(data?.status!=='saved'||data.revision!==revision+1){context=null;throw new Error('Invalid server response; read again')}
        context={owner,revision:data.revision};
        return {revision:data.revision};
      });
    },
    async clear({confirmed=false}={}){
      if(!confirmed)throw new Error('Explicit cloud deletion confirmation required');
      return exclusive(async()=>{
        if(!context)throw new Error('Read the current cloud workspace first');
        const {owner,revision}=context;
        await verify(owner);
        const {data,error}=await client.rpc('focus_save',{p_owner:owner,p_expected:revision,p_state:null});
        if(error){context=null;throw new Error('Deletion not confirmed; read again')}
        await verify(owner);
        if(data?.status==='conflict'&&revisionOK(data.revision)){context=null;throw new CloudConflict(data.revision)}
        if(data?.status!=='saved'||data.revision!==revision+1){context=null;throw new Error('Invalid server response; read again')}
        context={owner,revision:data.revision};
        return {revision:data.revision};
      });
    }
  };
}
