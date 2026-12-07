// Read-only, local preview. Does not write to FOCUS, Notion or Supabase.
export function mountNotionPreview({snapshot,preview,canImport,importRecords,resolveRecord,planOutgoing,doc=document}){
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
  let controller=null;const deferred=new Map();
  function clear(){deferred.clear();controller?.abort();controller=null;secret.value='';fetchButton.disabled=false;generation++;result.replaceChildren();source.textContent='No preview generated.';file.value=''}
  function line(parent,text,tag='p',cls=''){const n=doc.createElement(tag);n.textContent=text;if(cls)n.className=cls;parent.append(n);return n}
  function describe(k,r){if(k==='tasks')return r.name+' · '+r.area+' · '+r.due+' · '+r.minutes+' min · '+(r.done?'Done':'Open');if(k==='ielts')return r.date+' · Band '+r.overall+' (L '+r.listening+', R '+r.reading+', W '+r.writing+', S '+r.speaking+')';return r.date+' · '+r.total+' (R&W '+r.rw+', Math '+r.math+')'}
  function show(pages,label,k=kind.value,liveResult=false){
    const labelForPreview=label;
    const existing=snapshot()[k];
    const report=preview(k,pages,existing);
    result.replaceChildren();
    source.textContent=label+' · Read-only, nothing imported';
    const summary=doc.createElement('div');summary.className='grid';
    for(const [title,key] of [['New','new'],['Unchanged','unchanged'],['Conflicts','conflicts'],['Skipped','skipped']]){
      const box=doc.createElement('div');box.className='card';line(box,title,'small','muted');line(box,String(report[key].length),'h2');summary.append(box)
    }
    result.append(summary);
    if(liveResult&&report.new.length){
      if(!canImport())line(result,'Import is available only in your local guest workspace. Sign out of cloud first, then fetch again.');
      else{
        const expected=JSON.stringify(existing),selected=new Set(),controls=doc.createElement('div');
        line(controls,'Choose records to save locally','h3');
        line(controls,'Selected records stay in this browser. No changes are sent to Notion or Supabase. Matching existing records are skipped.','p','muted');
        const all=doc.createElement('button'),none=doc.createElement('button'),apply=doc.createElement('button');
        all.type=none.type=apply.type='button';all.textContent='Select all';none.textContent='Clear selection';apply.className='primary';apply.id='notion-import';all.id='notion-select-all';none.id='notion-select-none';
        const list=doc.createElement('div'),checks=[];
        function update(){apply.disabled=!selected.size;apply.textContent='Import '+selected.size+' selected'}
        for(const r of report.new){const label=doc.createElement('label');label.style.display='flex';label.style.gap='10px';label.style.alignItems='center';label.style.padding='7px 0';const cb=doc.createElement('input');cb.type='checkbox';cb.style.width='auto';cb.className='notion-choice';cb.addEventListener('change',()=>{if(cb.checked)selected.add(r.id);else selected.delete(r.id);update()});checks.push([cb,r.id]);label.append(cb,doc.createTextNode(describe(k,r)));list.append(label)}
        all.onclick=()=>{for(const [cb,id] of checks){cb.checked=true;selected.add(id)}update()};
        none.onclick=()=>{for(const [cb] of checks)cb.checked=false;selected.clear();update()};
        apply.onclick=()=>{
          if(!selected.size||!window.confirm('Import '+selected.size+' selected records into this browser only? Existing records will not be overwritten.'))return;
          try{const done=importRecords({kind:k,pages,selected:[...selected],expected});
            show(pages,label,k,true);source.textContent='Imported '+done.added+' locally; '+done.duplicates+' matching records skipped. No cloud upload.';
          }catch(e){source.textContent=e.message}
        };
        controls.append(all,none,list,apply);result.append(controls);update();
      }
    }
    if(liveResult&&canImport()&&report.conflicts.length){
      const expected=JSON.stringify(existing);
      line(result,'Changed records — review individually','h3');
      line(result,'Keep FOCUS or Skip leaves both copies unchanged. Use Notion replaces only the matching local record after confirmation. Nothing is written to Notion or Supabase.','p','muted');
      for(const c of report.conflicts){
        const card=doc.createElement('div');card.className='card notion-conflict';
        line(card,'FOCUS: '+describe(k,c.local));line(card,'Notion: '+describe(k,c.notion));
        const status=line(card,deferred.get(c.id)||'Choose an action','p','muted');
        for(const [label,action] of [['Keep FOCUS','keep'],['Use Notion','use'],['Skip for now','skip']]){
          const btn=doc.createElement('button');btn.type='button';btn.textContent=label;btn.className='notion-resolve-'+action;
          btn.onclick=()=>{
            if(action!=='use'){const message=action==='keep'?'Local copy kept for this preview.':'Skipped for this preview.';deferred.set(c.id,message);status.textContent=message;return}
            if(!window.confirm('Replace this local FOCUS record with the Notion version? Notion and cloud storage will not change.'))return;
            try{resolveRecord({kind:k,pages,id:c.id,expected});deferred.delete(c.id);show(pages,labelForPreview,k,true);source.textContent='Updated one local record from Notion. No cloud upload.'}
            catch(e){source.textContent=e.message}
          };
          card.append(btn);
        }
        const previewButton=doc.createElement('button');previewButton.type='button';previewButton.textContent='Preview FOCUS → Notion';previewButton.className='notion-preview-outgoing';
        const outgoing=doc.createElement('div');outgoing.className='notion-outgoing-plan';
        previewButton.onclick=()=>{
          outgoing.replaceChildren();
          try{
            const page=pages.find(p=>'notion-'+p.id.toLowerCase()===c.id);
            if(!page||JSON.stringify(snapshot()[k])!==expected)throw Error('Workspace changed. Fetch a fresh preview.');
            const plan=planOutgoing(k,c.local,page);
            line(outgoing,'Outgoing preview only — no changes sent','h4');
            if(!plan.changes.length)line(outgoing,'No supported fields to update.');
            for(const change of plan.changes)line(outgoing,change.field+': '+String(change.from)+' → '+String(change.to));
            line(outgoing,'Notion write access remains disabled.','small','muted');
          }catch(e){line(outgoing,e.message)}
        };
        card.append(previewButton,outgoing);
        result.append(card)
      }
    }
    for(const [title,items] of [['Proposed new records',liveResult&&canImport()?[]:report.new.map(r=>describe(k,r))],['Conflicts — review only',liveResult&&canImport()?[]:report.conflicts.map(r=>'FOCUS: '+describe(k,r.local)+' | Notion: '+describe(k,r.notion))],['Skipped records',report.skipped.map(r=>r.reason)]]){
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
      show(data.pages,'Live Notion · local preview',k,true);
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
