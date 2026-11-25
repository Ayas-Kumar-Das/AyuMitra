/** Checks local voice token scope and clinical tool authorization without Google traffic. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {createVoiceLive} from '../src/routes/voice-live.js';

const env={AYU_DEV_GEMINI_LIVE:'true',GEMINI_FREE_TIER_CONFIRMED:'true',
  GEMINI_API_KEY_TANN:'fixture-tann',GEMINI_API_KEY_MANN:'fixture-mann',GEMINI_API_KEY:'fixture-fallback'};

async function post(api,route,data,origin='http://localhost:5176'){
  const req=Object.assign(Readable.from([JSON.stringify(data)]),{method:'POST',url:'/api/voice/live-'+route,
    headers:{host:'localhost:5176',origin,'x-ayu-development':'1'}});
  let status;
  let body;
  await api.handle(req,{writeHead(code){status=code;return this},end(raw){body=JSON.parse(raw)}});
  return {status,body};
}

test('Live issues single-use credentials with persona keys, tool constraints and fallback',async()=>{
  const minted=[];
  const mint=async(key,config)=>{minted.push({key,config});return {name:'auth_tokens/fixture'}};
  const api=createVoiceLive({env,mint});
  for(const module of ['tann','mann']){
    const response=await post(api,'token',{module,consent:true,profileContext:{name:'never forward'}});
    assert.equal(response.status,200);
    assert.ok(response.body.session);
    assert.equal(minted.at(-1).key,'fixture-'+module);
    const {uses,liveConnectConstraints:{config}}=minted.at(-1).config;
    assert.equal(uses,1);
    assert.deepEqual(config.responseModalities,['AUDIO']);
    assert.equal(Boolean(config.tools),module==='tann');
    assert.doesNotMatch(JSON.stringify(config),/never forward/);
  }
  const fallback=createVoiceLive({env:{...env,GEMINI_API_KEY_MANN:''},mint});
  assert.equal((await post(fallback,'token',{module:'mann',consent:true})).status,200);
  assert.equal(minted.at(-1).key,'fixture-fallback');
  assert.equal((await post(api,'token',{module:'tann'},'http://example.test')).status,403);
  assert.equal((await post(api,'token',{module:'tann'})).status,400);
  assert.equal((await post(createVoiceLive({env:{...env,GEMINI_FREE_TIER_CONFIRMED:'false'},mint}),'token',{module:'tann',consent:true})).status,503);
});

test('Live tools require a scoped Tann session and return clinical citations separately',async()=>{
  const api=createVoiceLive({env,mint:async()=>({name:'auth_tokens/fixture'}),
    retrieve:async query=>[{id:'reference',title:query,excerpt:'Public clinical source',page:3,document:'doc'}],
    medicineLookup:async name=>({name,uses:'Reviewed fixture'})});
  const tann=(await post(api,'token',{module:'tann',consent:true})).body.session;
  const mann=(await post(api,'token',{module:'mann',consent:true})).body.session;
  const tool={name:'search_clinical_knowledge',query:'dengue warning signs'};
  assert.equal((await post(api,'tool',{session:mann,...tool})).status,403);
  assert.equal((await post(api,'tool',{session:'invalid',...tool})).status,403);
  assert.equal((await post(api,'tool',{session:tann,name:'other',query:'fixture'})).status,403);
  const result=await post(api,'tool',{session:tann,...tool});
  assert.equal(result.status,200);
  assert.equal(result.body.citations[0].documentId,'doc');
  assert.deepEqual(result.body.toolResponse.sources,result.body.citations);
  const meds=await post(api,'tool',{session:tann,name:'lookup_medicine_info',query:'Otrivin'});
  assert.equal(meds.body.toolResponse.medicine.name,'Otrivin');
  const safety=await post(api,'safety',{session:mann,text:'I want to hurt her'});
  assert.match(safety.body.message,/112/);
});
