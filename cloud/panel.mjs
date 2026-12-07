import {createCloudWorkspace,CloudConflict} from './workspace.mjs';
export function mountCloudPanel({bridge,clientFactory,doc=document,ask=message=>window.confirm(message)}){
  const dialog=doc.getElementById('cloud-dialog'),open=doc.getElementById('cloud-btn'),status=doc.getElementById('cloud-status'),form=doc.getElementById('cloud-login'),actions=doc.getElementById('cloud-actions'),badge=doc.getElementById('cloud-mode'),close=doc.getElementById('cloud-close');
  if(!dialog||!open||!status||!form||!actions||!badge||!close)throw Error('Missing cloud panel');
  let cloud=null,owner=null,remote=null,busy=false,configured=false,loaded=false,dirty=false;
  let auto=false,baseline=false,editVersion=0,syncTimer=null,remoteChanged=false;
  const autoBox=doc.getElementById('cloud-auto'),autoLabel=doc.getElementById('cloud-auto-status');
  const cancelTimer=()=>{if(syncTimer!==null){clearTimeout(syncTimer);syncTimer=null}};
  function stopAuto(){auto=false;cancelTimer()}
  async function checkForRemoteChange(){
    if(!auto||!owner||!baseline||dirty||busy||doc.visibilityState==='hidden'||cloud?.revision==null)return;
    await run(async()=>{
      const previous=cloud.revision;
      const current=await cloud.read();
      if(current.revision!==previous){
        remote=current;baseline=false;remoteChanged=true;stopAuto();
        setStatus('A newer cloud revision is available. Automatic backup is paused. Review your local copy before loading the cloud version or explicitly uploading your current copy.');
      }
    });
  }
  function schedule(){cancelTimer();if(!auto||!owner||!baseline||!dirty||busy||cloud?.revision==null)return;syncTimer=setTimeout(()=>{syncTimer=null;run(async()=>{if(auto&&owner&&baseline&&dirty)await uploadSnapshot(true)})},1200)}
  async function uploadSnapshot(automatic){
    if(cloud.revision==null)return;
    const version=editVersion,snapshot=bridge.snapshot();
    const saved=await cloud.save(snapshot,{confirmed:true});
    remote={state:snapshot,revision:saved.revision};baseline=true;remoteChanged=false;
    dirty=version!==editVersion;
    setStatus((automatic?'Automatic backup saved.':'Cloud snapshot saved.')+(dirty?' More edits are waiting.':' Other signed-in devices can check and load this revision.'));
  }
  const setStatus=message=>{status.textContent=message};
  function render(){
    open.textContent=owner?(remoteChanged?'☁ Account · Review':dirty?'☁ Account · Unsaved':auto?'☁ Account · Auto':'☁ Account'):'☁ Cloud preview';
    badge.textContent=owner?'Account workspace · memory only':'Guest preview · local browser';
    form.hidden=!!owner||!configured;
    actions.hidden=!owner;
    for(const b of dialog.querySelectorAll('button,input'))b.disabled=busy;
    close.disabled=busy;
    const upload=doc.getElementById('cloud-upload'),pull=doc.getElementById('cloud-pull'),clear=doc.getElementById('cloud-clear');
    upload.disabled=busy||!owner||cloud?.revision==null;
    pull.disabled=busy||!owner||!remote?.state;
    clear.disabled=busy||!owner||cloud?.revision==null||remote?.state==null;
    autoBox.checked=auto;
    autoBox.disabled=busy||!owner||!baseline||cloud?.revision==null;
    autoLabel.textContent=!baseline?'Load an existing cloud copy or upload a reviewed sample snapshot first.':auto?'Automatic backup enabled for this session. Changes are uploaded after a short pause.':'Automatic backup is off. Your changes remain local until you upload.';
    doc.getElementById('cloud-revision').textContent=owner&&cloud?.revision!=null?'Cloud revision '+cloud.revision+(dirty?' · local edits not uploaded':''):'Cloud revision not loaded';
  }
  async function run(operation){
    if(busy)return;
    busy=true;cancelTimer();render();
    try{await operation()}catch(e){
      remote=null;baseline=false;remoteChanged=e instanceof CloudConflict;stopAuto();
      setStatus(e instanceof CloudConflict?'Another device changed the cloud copy. Your current edits remain in memory. Check cloud revision before choosing which copy to keep.':'Operation unsuccessful. Your current workspace was not replaced. Check the connection and retry.');
    }finally{busy=false;render();schedule()}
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
        bridge.enterAccount(id);owner=id;dirty=false;baseline=false;remoteChanged=false;editVersion=0;stopAuto();
        setStatus('Signed in. Guest data remains separate. Check the cloud copy before uploading.');
        remote=await cloud.read();
        setStatus(remote.state?'Cloud copy found. Load it explicitly, or keep this blank account workspace.':'No cloud copy yet. Create sample records and upload only when ready.');
      }catch(e){if(!owner){try{await cloud.signOut()}catch{} }throw e}
      finally{form.reset()}
    });
  });
  doc.getElementById('cloud-check').addEventListener('click',()=>run(async()=>{
    stopAuto();baseline=false;remote=await cloud.read();
    setStatus(remote.state?'Cloud copy is available. Use Load cloud copy to replace the current account workspace.':'No cloud snapshot is available.');
  }));
  doc.getElementById('cloud-pull').addEventListener('click',()=>run(async()=>{
    if(!remote?.state)return;
    if(!ask('Replace only the current account workspace with the checked cloud snapshot? Export any unsaved edits first.'))return;
    stopAuto();bridge.replace(bridge.validate(structuredClone(remote.state)));dirty=false;baseline=true;remoteChanged=false;editVersion++;
    setStatus('Cloud snapshot loaded. Guest records were not changed.');
  }));
  doc.getElementById('cloud-upload').addEventListener('click',()=>run(async()=>{
    if(cloud.revision==null)return;
    if(!ask('Upload this account workspace to the cloud, replacing the checked revision? This transfers the records in this account workspace, not the guest workspace.'))return;
    await uploadSnapshot(false);
  }));
  doc.getElementById('cloud-clear').addEventListener('click',()=>run(async()=>{
    if(!ask('Delete this account’s cloud snapshot? The current in-memory workspace remains available for export.'))return;
    stopAuto();baseline=false;const saved=await cloud.clear({confirmed:true});
    remote={state:null,revision:saved.revision};dirty=true;remoteChanged=false;
    setStatus('Cloud snapshot cleared. The local account copy was not deleted.');
  }));
  doc.getElementById('cloud-logout').addEventListener('click',()=>run(async()=>{
    if(dirty&&!ask('Unsaved account changes will be discarded from this tab. Export or upload first if needed. Sign out?'))return;
    stopAuto();baseline=false;await cloud.signOut();bridge.leaveAccount();owner=null;remote=null;dirty=false;remoteChanged=false;editVersion=0;
    setStatus('Signed out. Returned to the separate guest preview workspace.');
  }));
  autoBox.addEventListener('change',()=>{
    if(!autoBox.checked){stopAuto();render();return}
    if(!owner||!baseline||busy||cloud.revision==null||!ask('Enable automatic cloud backup for this test session? All future edits in this account workspace will be uploaded to Supabase. Use synthetic records only. You can switch it off at any time.')){stopAuto();render();return}
    auto=true;render();schedule();
  });
  bridge.onEdit(()=>{if(owner){editVersion++;dirty=true;render();schedule()}});
  doc.defaultView?.addEventListener('focus',checkForRemoteChange);
  doc.addEventListener('visibilitychange',()=>{if(doc.visibilityState==='visible')checkForRemoteChange()});
  const remoteTimer=setInterval(checkForRemoteChange,30000);
  doc.defaultView?.addEventListener('pagehide',()=>{clearInterval(remoteTimer);cancelTimer()},{once:true});
  doc.defaultView?.addEventListener('beforeunload',e=>{if(owner&&dirty){e.preventDefault();e.returnValue=''}});
  render();
  return {configure};
}
