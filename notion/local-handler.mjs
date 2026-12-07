// Loopback-only read-only endpoint. No credential or response logging.
export function createNotionHandler({clientFactory,origin='http://127.0.0.1:8766'}){
 let busy=false;
 const host=new URL(origin).host;
 const reply=(res,code,obj)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'});res.end(JSON.stringify(obj))};
 return async(req,res)=>{
   if(req.socket.remoteAddress!=='127.0.0.1'||req.headers.host!==host||req.headers.origin!==origin||req.method!=='POST'||req.headers['content-type']!=='application/json'||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')){return reply(res,403,{error:'Local same-origin request required'})}
   if(busy)return reply(res,429,{error:'Another preview is running'});
   busy=true;
   try{
     let body='',size=0;
     for await(const part of req){size+=part.length;if(size>4096){reply(res,413,{error:'Request too large'});return}body+=part.toString()}
     let parsed;try{parsed=JSON.parse(body)}catch{return reply(res,400,{error:'Invalid request'})}
     body='';
     const kind=parsed?.kind;
     let token=parsed?.token;parsed=null;
     if(!['tasks','ielts','sat'].includes(kind)||typeof token!=='string'||!token.trim()||token.length>1024||/[\r\n]/.test(token))return reply(res,400,{error:'Invalid database or token'});
     const client=clientFactory(token);token=undefined;
     const pages=await client.retrieve(kind);
     const result={pages};
     if(Buffer.byteLength(JSON.stringify(result))>2_000_000)return reply(res,413,{error:'Preview exceeds 2 MB'});
     reply(res,200,result);
   }catch(e){
     const msg=typeof e?.message==='string'&&/^Notion (?:returned|query returned) HTTP \d{3}/.test(e.message)?e.message.split(' — ')[0]:'Could not retrieve Notion preview. Check connection permissions and try again.';
     if(!res.headersSent)reply(res,502,{error:msg});
   }finally{busy=false}
 }
}
