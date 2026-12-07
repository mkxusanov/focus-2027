// Read-only, local preview. Does not write to FOCUS, Notion or Supabase.
export function mountNotionPreview({snapshot,preview,doc=document}){
  const $=id=>doc.getElementById(id);
  const dialog=$('notion-preview'),kind=$('notion-kind'),result=$('notion-result'),source=$('notion-source'),file=$('notion-file');
  if(!dialog||!kind||!result||!source||!file)throw Error('Missing Notion preview UI');
  const prop=(type,v)=>({type,[type]:v});
  const id='11111111-1111-4111-8111-111111111111';
  const date='2027-01-15';
  function sample(k){
    const p={object:'page',id,properties:{}};
    if(k==='tasks')p.properties={Task:prop('title',[{plain_text:'Synthetic study task'}]),Area:prop('select',{name:'SAT'}),Due:prop('date',{start:date,end:null}),Minutes:prop('number',45),Status:prop('status',{name:'To do'})};
    if(k==='ielts')p.properties={Date:prop('date',{start:date,end:null}),Listening:prop('number',7.5),Reading:prop('number',7),Writing:prop('number',6.5),Speaking:prop('number',7)};
    if(k==='sat')p.properties={Date:prop('date',{start:date,end:null}),'Reading & Writing':prop('number',710),Math:prop('number',740)};
    return [p];
  }
  let generation=0;
  const live=$('notion-live'),secret=$('notion-secret'),fetchButton=$('notion-fetch');
  const local=location.origin==='http://127.0.0.1:8766';
  if(local)live.hidden=false;
  let controller=null;
  function clear(){controller?.abort();controller=null;secret.value='';fetchButton.disabled=false;generation++;result.replaceChildren();source.textContent='No preview generated.';file.value=''}
  function line(parent,text,tag='p',cls=''){const n=doc.createElement(tag);n.textContent=text;if(cls)n.className=cls;parent.append(n);return n}
  function describe(k,r){if(k==='tasks')return r.name+' · '+r.area+' · '+r.due+' · '+r.minutes+' min · '+(r.done?'Done':'Open');if(k==='ielts')return r.date+' · Band '+r.overall+' (L '+r.listening+', R '+r.reading+', W '+r.writing+', S '+r.speaking+')';return r.date+' · '+r.total+' (R&W '+r.rw+', Math '+r.math+')'}
  function show(pages,label,k=kind.value){
    const existing=snapshot()[k];
    const report=preview(k,pages,existing);
    result.replaceChildren();
    source.textContent=label+' · Read-only, nothing imported';
    const summary=doc.createElement('div');summary.className='grid';
    for(const [title,key] of [['New','new'],['Unchanged','unchanged'],['Conflicts','conflicts'],['Skipped','skipped']]){
      const box=doc.createElement('div');box.className='card';line(box,title,'small','muted');line(box,String(report[key].length),'h2');summary.append(box)
    }
    result.append(summary);
    for(const [title,items] of [['Proposed new records',report.new.map(r=>describe(k,r))],['Conflicts — review only',report.conflicts.map(r=>'FOCUS: '+describe(k,r.local)+' | Notion: '+describe(k,r.notion))],['Skipped records',report.skipped.map(r=>r.reason)]]){
      if(!items.length)continue;
      line(result,title,'h3');const list=doc.createElement('ul');for(const t of items.slice(0,30))line(list,t,'li');result.append(list);if(items.length>30)line(result,'Showing first 30 of '+items.length)
    }
    if(!pages.length)line(result,'No records in this preview.');
  }
  $('notion-btn').addEventListener('click',()=>{clear();dialog.showModal()});
  $('notion-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',clear);
  kind.addEventListener('change',clear);
  $('notion-sample').addEventListener('click',()=>{clear();show(sample(kind.value),'Synthetic demonstration')});
  fetchButton.addEventListener('click',async()=>{
    if(!local||!secret.value.trim())return;
    const token=secret.value.trim(),k=kind.value;
    clear();const stamp=generation;
    controller=new AbortController();fetchButton.disabled=true;
    source.textContent='Reading selected Notion database…';
    try{
      const res=await fetch('/notion/read-preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:k,token}),cache:'no-store',credentials:'omit',signal:controller.signal});
      const data=await res.json();
      if(stamp!==generation||!dialog.open)return;
      if(!res.ok||!Array.isArray(data.pages))throw Error(data.error||'Unable to retrieve preview');
      show(data.pages,'Live Notion · local preview',k);
    }catch(e){if(stamp===generation&&dialog.open)source.textContent='Could not retrieve preview: '+(e.name==='SyntaxError'?'Local server needs updating.':e.message)}
    finally{if(stamp===generation){controller=null;fetchButton.disabled=false}}
  });
  file.addEventListener('change',async()=>{
    const f=file.files?.[0],k=kind.value;const token=++generation;
    result.replaceChildren();
    if(!f)return;
    if(f.size>2_000_000){source.textContent='Preview file exceeds 2 MB.';return}
    try{const json=JSON.parse(await f.text());if(token!==generation||!dialog.open)return;
      const pages=Array.isArray(json)?json:json?.results;
      if(!Array.isArray(pages)||json?.has_more===true)throw Error('Use a complete JSON page list, maximum 1,000 pages.');
      show(pages,'Local JSON preview',k);
    }catch(e){if(token===generation){result.replaceChildren();source.textContent='Could not preview: '+(e instanceof SyntaxError?'Invalid JSON.':e.message)}}
  });
}
