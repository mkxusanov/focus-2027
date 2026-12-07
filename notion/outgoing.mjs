// Outgoing change plan only. Never calls Notion or stores credentials.
import {mapPage} from './mapping.mjs';
const validDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(Date.parse(x))&&new Date(Date.parse(x)).toISOString().slice(0,10)===x;
const validNum=(x,min,max,step=1)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max&&Number.isInteger(x/step);
export function planNotionUpdate(kind,local,page){
  const remote=mapPage(kind,page);
  if(!local||local.id!==remote.id)throw Error('Only an existing linked record can be updated.');
  const changes=[],properties={};
  const add=(key,field,value,payload)=>{if(value!==remote[key]){changes.push({field,from:remote[key],to:value});properties[field]=payload}};
  const date=(key,field)=>{if(!validDay(local[key]))throw Error('Invalid local date');add(key,field,local[key],{date:{start:local[key]}})};
  const num=(key,field,min,max,step=1)=>{if(!validNum(local[key],min,max,step))throw Error('Invalid local '+field);add(key,field,local[key],{number:local[key]})};
  if(kind==='tasks'){
    if(typeof local.done!=='boolean'||!['IELTS','SAT','School','Applications'].includes(local.area))throw Error('Invalid or excluded local task');
    // Title edits are not supported: rich-text links/formatting must not be lost.
    if(local.name!==remote.name)throw Error('Task title changed. Edit the title in Notion; rich text is protected.');
    add('area','Area',local.area,{select:{name:local.area}});
    date('due','Due');num('minutes','Minutes',1,600);
    // A false boolean cannot distinguish To do from In progress. Preserve that state unless explicitly reopening Done.
    add('done','Status',local.done,{status:{name:local.done?'Done':'To do'}});
  }else if(kind==='ielts'){
    date('date','Date');
    for(const key of ['listening','reading','writing','speaking'])num(key,key[0].toUpperCase()+key.slice(1),0,9,.5);
  }else if(kind==='sat'){
    date('date','Date');num('rw','Reading & Writing',200,800,10);num('math','Math',200,800,10);
  }else throw Error('Unsupported database');
  return {pageId:page.id,changes,properties};
}
