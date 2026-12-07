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
 return Object.freeze({verify:request});
}
