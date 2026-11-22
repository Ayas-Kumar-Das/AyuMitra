/** Checks public routes without credentials. Optional synthetic greetings verify
 * actual model responses while keeping replies, cookies and session IDs private.
 * Run from another network too when a local TLS failure prevents HTTP access.
 */
const origin=new URL(process.env.AYU_SMOKE_ORIGIN||'https://ayumitra-nine.vercel.app');
if(origin.protocol!=='https:'||origin.username||origin.password)throw new Error('Use an HTTPS preview origin without credentials.');
const base=origin.origin;
let failures=0;
async function check(path,kind){
  try{
    const response=await fetch(base+path,{redirect:'manual',signal:AbortSignal.timeout(20000),headers:{'X-Ayu-Development':'1',Origin:base}});
    const content=await response.text();
    const data=kind==='html'?null:JSON.parse(content);
    const valid=response.status===200&&(kind==='html'?response.headers.get('content-type')?.includes('text/html')&&/<html/i.test(content):
      kind==='health'?data.status==='ok':data.llm?.tann===true&&data.llm?.mann===true);
    console.log('GET '+path+': '+response.status+' '+(valid?'PASS':'FAIL'));
    if(!valid)failures++;
  }catch(error){console.log('GET '+path+': FAIL '+(error.cause?.code||error.name));failures++;}
}
for(const path of ['/','/profile','/ayumann','/medicines'])await check(path,'html');
await check('/health','health');await check('/api/preview/ayu/status','status');

if(process.env.AYU_SMOKE_CHAT==='true'&&!failures)await Promise.all(['tann','mann'].map(async module=>{
  let cookie='',session;
  const start=Date.now();
  async function call(path,body){
    const response=await fetch(base+'/api/preview/ayu/'+path,{method:'POST',signal:AbortSignal.timeout(55000),
      headers:{'X-Ayu-Preview':'1',Origin:base,Cookie:cookie,'Content-Type':'application/json',Accept:'application/x-ndjson'},body:JSON.stringify(body)});
    cookie=response.headers.get('set-cookie')?.split(';')[0]??cookie;
    const events=(await response.text()).trim().split('\n').map(line=>JSON.parse(line));
    return {status:response.status,events};
  }
  try{
    session=(await call('sessions',{module})).events[0]?.id;
    if(!session)throw new Error('session_unavailable');
    const result=await call('sessions/'+session+'/messages',{text:'Hi! Please say hello in one short sentence. This is a synthetic deployment check.',externalConsent:true});
    const final=result.events.at(-1),reply=final?.reply;
    const valid=result.status===200&&reply?.status==='complete'&&typeof reply.text==='string'&&reply.text.trim().length>0;
    console.log(module+' synthetic greeting: '+(valid?'PASS':'FAIL')+' HTTP '+result.status+' reply='+(reply?.status??final?.error?.code??'missing')+' elapsedMs='+(Date.now()-start));
    if(!valid)failures++;
  }catch(error){console.log(module+' synthetic greeting: FAIL '+(error.cause?.code||error.name));failures++;}
  finally{if(session)await call('sessions/'+session+'/end',{}).catch(()=>{});}
}));
process.exitCode=failures?1:0;
