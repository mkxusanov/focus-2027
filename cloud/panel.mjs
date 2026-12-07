import {createCloudWorkspace,CloudConflict} from './workspace.mjs';
export function mountCloudPanel({bridge,clientFactory,doc=document,ask=message=>window.confirm(message)}){
  const dialog=doc.getElementById('cloud-dialog'),open=doc.getElementById('cloud-btn'),status=doc.getElementById('cloud-status'),form=doc.getElementById('cloud-login'),actions=doc.getElementById('cloud-actions'),badge=doc.getElementById('cloud-mode'),close=doc.getElementById('cloud-close');
  if(!dialog||!open||!status||!form||!actions||!badge||!close)throw Error('Missing cloud panel');
  let cloud=null,owner=null,remote=null,busy=false,configured=false,loaded=false,dirty=false;
  const setStatus=message=>{status.textContent=message};
  function render(){
    open.textContent=owner?'☁ Account':'☁ Cloud preview';
    badge.textContent=owner?'Account workspace · memory only':'Guest preview · local browser';
    form.hidden=!!owner||!configured;
    actions.hidden=!owner;
    for(const b of dialog.querySelectorAll('button,input'))b.disabled=busy;
    close.disabled=busy;
    const upload=doc.getElementById('cloud-upload'),pull=doc.getElementById('cloud-pull'),clear=doc.getElementById('cloud-clear');
    upload.disabled=busy||!owner||cloud?.revision==null;
    pull.disabled=busy||!owner||!remote?.state;
    clear.disabled=busy||!owner||cloud?.revision==null||remote?.state==null;
    doc.getElementById('cloud-revision').textContent=owner&&cloud?.revision!=null?'Cloud revision '+cloud.revision+(dirty?' · local edits not uploaded':''):'Cloud revision not loaded';
  }
  async function run(operation){
    if(busy)return;
    busy=true;render();
    try{await operation()}catch(e){
      remote=null;
      setStatus(e instanceof CloudConflict?'Another device changed the cloud copy. Your current edits remain in memory. Check cloud revision before choosing which copy to keep.':'Operation unsuccessful. Your current workspace was not replaced. Check the connection and retry.');
    }finally{busy=false;render()}
  }
  async function configure(){
    if(loaded)return;
    await run(async()=>{
      const client=await clientFactory();
      loaded=true;
      if(!client){setStatus('Cloud service is disabled in this development build. Guest features still work.');return}
      cloud=createCloudWorkspace(client,bridge.validate);
      configured=true;setStatus('Sign in with an approved test account. No guest data is uploaded automatically.');
    });
  }
  open.addEventListener('click',()=>{dialog.showModal();configure()});
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if(!configured||owner||busy)return;
    const email=form.elements.email.value.trim(),password=form.elements.password.value;
    form.elements.password.value='';
    run(async()=>{
      try{
        const id=await cloud.signIn(email,password);
        bridge.enterAccount(id);owner=id;dirty=false;
        setStatus('Signed in. Guest data remains separate. Check the cloud copy before uploading.');
        remote=await cloud.read();
        setStatus(remote.state?'Cloud copy found. Load it explicitly, or keep this blank account workspace.':'No cloud copy yet. Create sample records and upload only when ready.');
      }catch(e){if(!owner){try{await cloud.signOut()}catch{} }throw e}
      finally{form.reset()}
    });
  });
  doc.getElementById('cloud-check').addEventListener('click',()=>run(async()=>{
    remote=await cloud.read();
    setStatus(remote.state?'Cloud copy is available. Use Load cloud copy to replace the current account workspace.':'No cloud snapshot is available.');
  }));
  doc.getElementById('cloud-pull').addEventListener('click',()=>run(async()=>{
    if(!remote?.state)return;
    if(!ask('Replace only the current account workspace with the checked cloud snapshot? Export any unsaved edits first.'))return;
    bridge.replace(bridge.validate(structuredClone(remote.state)));dirty=false;
    setStatus('Cloud snapshot loaded. Guest records were not changed.');
  }));
  doc.getElementById('cloud-upload').addEventListener('click',()=>run(async()=>{
    if(cloud.revision==null)return;
    if(!ask('Upload this account workspace to the cloud, replacing the checked revision? This transfers the records in this account workspace, not the guest workspace.'))return;
    const snapshot=bridge.snapshot();
    const saved=await cloud.save(snapshot,{confirmed:true});
    remote={state:snapshot,revision:saved.revision};
    dirty=false;setStatus('Cloud snapshot saved. Other signed-in devices can check and load this revision.');
  }));
  doc.getElementById('cloud-clear').addEventListener('click',()=>run(async()=>{
    if(!ask('Delete this account’s cloud snapshot? The current in-memory workspace remains available for export.'))return;
    const saved=await cloud.clear({confirmed:true});
    remote={state:null,revision:saved.revision};dirty=true;
    setStatus('Cloud snapshot cleared. The local account copy was not deleted.');
  }));
  doc.getElementById('cloud-logout').addEventListener('click',()=>run(async()=>{
    if(dirty&&!ask('Unsaved account changes will be discarded from this tab. Export or upload first if needed. Sign out?'))return;
    await cloud.signOut();bridge.leaveAccount();owner=null;remote=null;dirty=false;
    setStatus('Signed out. Returned to the separate guest preview workspace.');
  }));
  bridge.onEdit(()=>{if(owner){dirty=true;render()}});
  render();
  return {configure};
}
