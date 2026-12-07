// Local, read-only Notion schema verification. No credentials or records persisted.
const fields={
 tasks:{Task:'title',Area:'select',Due:'date',Minutes:'number',Status:'status'},
 ielts:{Mock:'title',Date:'date',Listening:'number',Reading:'number',Writing:'number',Speaking:'number'},
 sat:{Mock:'title',Date:'date','Reading & Writing':'number',Math:'number'}
};
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function createReadOnlyNotion({token,sources,fetcher=fetch}){
 if(typeof token!=='string'||!token.trim()||/[\r\n]/.test(token))throw Error('Missing or invalid authorization');
 if(!sources||Object.keys(sources).length!==3||Object.keys(fields).some(k=>!idPattern.test(sources[k]??''))||new Set(Object.values(sources)).size!==3)throw Error('Invalid data source configuration');
 const ids=Object.freeze({...sources});
 async function request(kind){
   if(!Object.hasOwn(fields,kind))throw Error('Unsupported source');
   let r;
   try{r=await fetcher('https://api.notion.com/v1/data_sources/'+ids[kind],{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,'Notion-Version':'2026-03-11',Accept:'application/json'},signal:AbortSignal.timeout(15000)})}
   catch{throw Error('Notion connection failed')}
   if(!r.ok)throw Error('Notion returned HTTP '+r.status+(r.status===401?' — check authorization':r.status===403||r.status===404?' — check database sharing':''));
   let body;try{body=await r.json()}catch{throw Error('Invalid Notion response')}
   if(body?.object!=='data_source'||body.id?.toLowerCase()!==ids[kind].toLowerCase())throw Error('Unexpected data source');
   const invalid=Object.entries(fields[kind]).filter(([key,type])=>body.properties?.[key]?.type!==type).map(([key])=>key);
   if(invalid.length)throw Error('Missing or changed fields: '+invalid.join(', '));
   return {kind,verified:true,fieldCount:Object.keys(fields[kind]).length};
 }

 async function retrieve(kind){
   await request(kind);
   const pages=[],seen=new Set();let cursor;
   do{
     const payload={page_size:100,...(cursor?{start_cursor:cursor}:{})};
     if(kind==='tasks')payload.filter={or:['IELTS','SAT','School','Applications'].map(name=>({property:'Area',select:{equals:name}}))};
     let r;try{r=await fetcher('https://api.notion.com/v1/data_sources/'+ids[kind]+'/query',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Notion-Version':'2026-03-11',Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)})}catch{throw Error('Notion query failed')}
     if(!r.ok)throw Error('Notion query returned HTTP '+r.status);
     const body=await r.json().catch(()=>null);
     if(body?.object!=='list'||!Array.isArray(body.results)||typeof body.has_more!=='boolean'||body.results.length>100)throw Error('Unexpected query response');
     for(const page of body.results){
       if(page?.object!=='page'||!idPattern.test(page.id??'')||page.archived||page.in_trash)continue;
       if(kind==='tasks'&&!['IELTS','SAT','School','Applications'].includes(page.properties?.Area?.select?.name))continue;
       const properties={};
       for(const key of Object.keys(fields[kind])){
         if(key==='Mock')continue;
         const p=page.properties?.[key];if(!p||p.type!==fields[kind][key])continue;
         const type=p.type,v=p[type];
         properties[key]={type,[type]:type==='title'?(Array.isArray(v)?v.map(x=>({plain_text:typeof x?.plain_text==='string'?x.plain_text:''})):null):type==='date'?(v?{start:v.start,end:v.end}:null):type==='status'||type==='select'?(v?{name:v.name}:null):v};
       }
       pages.push({object:'page',id:page.id,properties});
       if(pages.length>1000)throw Error('Too many pages for this preview');
     }
     if(!body.has_more)break;
     cursor=body.next_cursor;
     if(typeof cursor!=='string'||!cursor||cursor.length>512||seen.has(cursor)||seen.size>=10)throw Error('Incomplete or repeated pagination');
     seen.add(cursor);
   }while(true);
   return pages;
 }
 return Object.freeze({verify:request,retrieve});
}
