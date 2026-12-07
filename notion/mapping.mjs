// Notion V3.1 read-only preview. No credentials, network calls or workspace mutations.
export const sourceFields=Object.freeze({
  tasks:{Task:'title',Area:'select',Due:'date',Minutes:'number',Priority:'select',Status:'status'},
  ielts:{Mock:'title',Date:'date',Listening:'number',Reading:'number',Writing:'number',Speaking:'number',Notes:'rich_text',Overall:'formula'},
  sat:{Mock:'title',Date:'date','Reading & Writing':'number',Math:'number',Notes:'rich_text',Total:'formula','Gap to 1500':'formula'}
});
const allowedAreas=new Set(['IELTS','SAT','School','Applications']);
const statuses=new Set(['To do','In progress','Done']);
const finite=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(Date.parse(x))&&new Date(Date.parse(x)).toISOString().slice(0,10)===x;
function property(page,key,type){const p=page.properties?.[key];if(p?.type!==type)throw Error('Missing or changed property: '+key);return p[type]}
function textValue(page,key,type){const arr=property(page,key,type);if(!Array.isArray(arr))throw Error('Invalid text: '+key);const t=arr.map(v=>{if(typeof v?.plain_text!=='string')throw Error('Invalid rich text');return v.plain_text}).join('');if(!t.trim()||t.length>10000)throw Error('Missing or oversized title');return t}
function dateValue(page,key){const d=property(page,key,'date');if(!d||d.end!=null||!day(d.start))throw Error('Date must be a single calendar date: '+key);return d.start}
function numberValue(page,key,min,max,step=1){const n=property(page,key,'number');if(!finite(n,min,max)||Math.abs(n/step-Math.round(n/step))>1e-8)throw Error('Missing or invalid number: '+key);return n}
export function mapPage(kind,page){
  if(!Object.hasOwn(sourceFields,kind)||page?.object!=='page'||!uuid(page.id)||page.archived||page.in_trash)throw Error('Unsupported or archived page');
  const id='notion-'+page.id.toLowerCase();
  if(kind==='tasks'){
    const area=property(page,'Area','select')?.name;
    if(!allowedAreas.has(area))throw Error('Area missing or excluded from academic preview');
    const status=property(page,'Status','status')?.name;
    if(!statuses.has(status))throw Error('Unknown task status');
    return {id,name:textValue(page,'Task','title'),area,due:dateValue(page,'Due'),minutes:numberValue(page,'Minutes',1,600),done:status==='Done'};
  }
  // Titles/notes stay in Notion. Derived totals are calculated as in FOCUS.
  const date=dateValue(page,'Date');
  if(kind==='ielts'){
    const [listening,reading,writing,speaking]=['Listening','Reading','Writing','Speaking'].map(k=>numberValue(page,k,0,9,.5));
    return {id,date,listening,reading,writing,speaking,overall:Math.round((listening+reading+writing+speaking)/2)/2};
  }
  const rw=numberValue(page,'Reading & Writing',200,800,10),math=numberValue(page,'Math',200,800,10);
  return {id,date,rw,math,total:rw+math};
}
export function previewNotionImport(kind,pages,existing=[]){
  if(!Object.hasOwn(sourceFields,kind)||!Array.isArray(pages)||pages.length>1000||!Array.isArray(existing))throw Error('Invalid preview input');
  const current=new Map(existing.map(r=>[r.id,r])),seen=new Set(),report={new:[],unchanged:[],conflicts:[],skipped:[]};
  for(const page of pages){
    try{
      const row=mapPage(kind,page);
      if(seen.has(row.id))throw Error('Duplicate Notion page');
      seen.add(row.id);
      const old=current.get(row.id);
      if(!old)report.new.push(row);
      else if(Object.keys(row).every(k=>old[k]===row[k]))report.unchanged.push(row.id);
      else report.conflicts.push({id:row.id,local:structuredClone(old),notion:row});
    }catch(e){report.skipped.push({id:uuid(page?.id)?page.id:null,reason:e.message})}
  }
  return report;
}
