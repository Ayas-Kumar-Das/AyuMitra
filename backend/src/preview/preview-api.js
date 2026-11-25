import {createVoiceLive,publicVoiceOrigin} from '../routes/voice-live.js';
/** Public, explicitly enabled demo API for serverless hosting.
 * Signed sessions and history receipts survive cold starts. No account, SQLite,
 * raw recording, transcript or health-profile database writes are performed.
 */
import {attachmentsSchema,validateAttachments} from '../ai/chat-attachments.js';
import {randomUUID,createHash} from 'node:crypto';
import {z} from 'zod';
import {ApiError} from '../routes/api-error.js';
import {createConversations} from '../conversations/conversation-manager.js';
import {userProfileSchema} from '../conversations/user-profile-context.js';
import {validateReply} from '../conversations/reply-validation.js';
import {safetyReply} from '../conversations/safety-checks.js';
import {requireHostedInput} from '../ai/hosted-input-policy.js';
import {createDevelopmentModel} from '../development/development-model.js';
import {createRetrieval} from '../knowledge/reference-note-search.js';
import {createMedicineGuides} from '../medicines/medicine-guides.js';
import {createPatientMedicineSearch} from '../medicines/patient-medicine-search.js';
import {createIndianMedicineCatalog} from '../medicines/indian-medicine-catalog.js';
import {createPreviewSigner} from './signed-preview-state.js';
import {previewRequestOrigin} from './preview-request-origin.js';
import {createGroqStt,sttLanguages,whisperModels} from '../speech/groq-stt.js';
import {inspectWav,maxAudioBytes} from '../speech/wav.js';
import {createNeonKnowledgeSearch} from '../knowledge/neon-knowledge-search.js';

const scope='/api/preview/ayu',cookieName='ayu_preview_identity',ttl=20*60_000;
const recentSchema=z.array(z.object({role:z.enum(['user','assistant']),text:z.string().trim().min(1).max(2000)}).strict()).max(6);
const messageSchema=z.object({attachments:attachmentsSchema,text:z.string().trim().min(1).max(2000),recentHistory:recentSchema.default([]),historyReceipt:z.string().max(2048).optional(),
  externalConsent:z.boolean().default(false),minorMode:z.boolean().default(false),userProfileContext:userProfileSchema.optional(),
  language:z.enum(['auto','en','hi','hinglish','hi-Latn','od','od-Latn']).optional(),turnId:z.string().uuid().optional()}).strict();

async function readJson(request){
  if(request.headers['content-type']?.split(';')[0].trim()!=='application/json')throw new ApiError(415,'content_type','Send application/json.');
  // Vercel may parse the body before invoking the Node handler.
  let text;
  if(request.body!==undefined)text=typeof request.body==='string'?request.body:Buffer.isBuffer(request.body)?request.body.toString('utf8'):JSON.stringify(request.body);
  else {const chunks=[];let length=0;for await(const chunk of request){length+=chunk.length;if(length>1500000)throw new ApiError(413,'body_limit','The preview request is too large.');chunks.push(chunk);}text=Buffer.concat(chunks).toString('utf8');}
  if(Buffer.byteLength(text)>1500000)throw new ApiError(413,'body_limit','The preview request is too large.');
  try{return JSON.parse(text);}catch{throw new ApiError(400,'invalid_json','The preview request is invalid.');}
}

export function createPreviewApi({env=process.env,now=Date.now,model,retrieval,medicines,clinicalRetrieval,stt=createGroqStt({env})}={}){
  let signer,notes,provider,medicineSearch,clinical;
  const buckets=new Map();let active=0;
  const getSigner=()=>signer??=createPreviewSigner(env.AYU_PREVIEW_SESSION_SECRET,now);
  const getNotes=()=>notes??=retrieval??createRetrieval();
  const getClinical=()=>clinical??=clinicalRetrieval??createNeonKnowledgeSearch({env,now});
  // The preview request has a 45s overall abort inside the 60s function ceiling.
  const getModel=()=>provider??=model??createDevelopmentModel({...env,AYU_DEV_LLM_PROVIDER:'gemini',AYU_MODEL_TIMEOUT_MS:'12000',AYU_MODEL_RETRIES:'0'});
  function limit(request){
    const address=env.VERCEL==='1'?request.headers['x-vercel-forwarded-for']??request.socket?.remoteAddress:request.socket?.remoteAddress;
    const key=createHash('sha256').update(String(address??'unknown')).digest('hex');
    const minute=Math.floor(now()/60000),entry=buckets.get(key);
    if(entry?.minute===minute&&entry.count>=30)throw new ApiError(429,'preview_limit','The preview is busy. Please try again shortly.');
    if(buckets.size>1000)for(const [id,value] of buckets)if(value.minute!==minute)buckets.delete(id);
    if(buckets.size>=2000&&!entry)throw new ApiError(429,'preview_limit','The preview is busy.');
    buckets.set(key,{minute,count:entry?.minute===minute?entry.count+1:1});
  }
  function identity(request,response){
    const value=request.headers.cookie?.match(/(?:^|;\s*)ayu_preview_identity=([\w.-]+)(?:;|$)/)?.[1];
    if(value){try{const claims=getSigner().verify('identity',value);if(z.string().uuid().safeParse(claims.sub).success)return claims;}catch{/* Expired or invalid cookie receives a fresh anonymous identity. */}}
    const claims={sub:randomUUID(),exp:now()+60*60_000};
    response.setHeader('Set-Cookie',cookieName+'='+getSigner().sign('identity',claims)+'; Path=/api/preview/ayu; HttpOnly; SameSite=Strict; Max-Age=3600'+(env.VERCEL==='1'||request.socket?.encrypted?'; Secure':''));
    return claims;
  }
  function historyFor(body,session,maxStaleMs=0){
    const history=body.recentHistory;
    if(!history.length)return [];
    if(history.length%2||history.some((turn,i)=>turn.role!==(i%2?'assistant':'user')))throw new ApiError(400,'invalid_history','Recent history must contain complete user and assistant pairs.');
    const receipt=getSigner().verify('history',body.historyReceipt,{maxStaleMs});
    if(receipt.session!==session.id||receipt.sub!==session.sub||receipt.hash!==getSigner().historyHash(history))throw new ApiError(400,'invalid_history','The previous turns could not be verified. Open a new chat.');
    return history;
  }
  async function searchMedicine(text){
    if(medicines)return medicines.search(text);
    if(!medicineSearch){
      // Public guides use only memory/read-only local cache. Catalog SQL is opt-in and read-only.
      const guides=createMedicineGuides({readOnly:true,env:{},sql:null,simplify:async()=>null});
      const catalog=createIndianMedicineCatalog({env:env.AYU_PREVIEW_CATALOG_ENABLED==='true'?env:{}});
      medicineSearch=createPatientMedicineSearch({env:{},guides,catalog});
    }
    return medicineSearch.search(text);
  }
  function approvedSources(module,text){return getNotes().search(module,text).filter(source=>source.permissions?.hostedGeneration==='google-synthetic'&&
    source.permissions.textSha256===createHash('sha256').update(source.excerpt).digest('hex'));}
  async function retrieve(module,text,options){
    if(module==='tann'&&getClinical().enabled){
      const sources=await getClinical().searchAsync(module,text,options);
      return {status:getClinical().embeddingStatus==='database_unavailable'?'unavailable':'ready',sources};
    }
    return {status:getNotes().count?'ready':'unavailable',sources:approvedSources(module,text)};
  }

  const dictationReady=Boolean(env.GROQ_API_KEY)&&env.GROQ_FREE_TIER_CONFIRMED==='true'&&
    (env.STT_PROVIDER||'groq')==='groq'&&whisperModels.includes(env.STT_MODEL||whisperModels[0]);
  const voiceLive=createVoiceLive({env,now,publicPreview:true,retrieve:async text=>(await retrieve('tann',text,{externalConsent:false})).sources});

  async function handle(request,response){
    response.setHeader('Content-Type','application/json; charset=utf-8');response.setHeader('Cache-Control','no-store');response.setHeader('X-Content-Type-Options','nosniff');
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000);
    const onClose=()=>controller.abort();response.once('close',onClose);
    let service,account,internal;let acquired=false;
    const send=value=>response.end(JSON.stringify(value));
    try{
      if(env.AYU_PREVIEW_DEMO!=='true')throw new ApiError(404,'not_found','Preview demo is disabled.');
      const origin=previewRequestOrigin(request,env);
      const url=new URL(request.url,origin);limit(request);
      if(url.pathname==='/api/voice/transcribe'&&request.method==='POST'){
        if(request.headers.origin!==origin||request.headers['x-ayu-dictation-consent']!=='1')
          throw new ApiError(403,'dictation_consent','Allow hosted dictation before recording.');
        if(!dictationReady)throw new ApiError(503,'stt_unavailable','Hosted dictation is not configured.');
        const language=url.searchParams.get('language')||'auto';
        if(request.headers['content-type']?.split(';')[0]!=='audio/wav'||!sttLanguages.includes(language))
          throw new ApiError(400,'invalid_audio','Send audio/wav with language auto, en or hi.');
        if(Number(request.headers['content-length'])>maxAudioBytes)throw new ApiError(413,'body_limit','The recording is too large.');
        if(active>=4)throw new ApiError(429,'preview_limit','Dictation is busy. Try again shortly.');
        active++;acquired=true;
        let body=request.body;
        if(body===undefined){
          const chunks=[];let size=0;
          for await(const chunk of request.iterator({destroyOnReturn:false})){
            size+=chunk.length;
            if(size>maxAudioBytes)throw new ApiError(413,'body_limit','The recording is too large.');
            chunks.push(chunk);
          }
          body=Buffer.concat(chunks,size);
        }
        if(!Buffer.isBuffer(body))throw new ApiError(400,'invalid_audio','Send a binary WAV recording.');
        const {audio}=inspectWav(body);
        const result=await stt({audio,language,signal:controller.signal});
        return send({text:result.text});
      }
      if(url.pathname.startsWith('/api/voice/live-'))return await voiceLive.handle(request,response);
      if(url.pathname==='/health'&&request.method==='GET')return send({status:'ok',mode:'preview',persistent:false});
      if(url.pathname==='/api/v1/emergency-guidance'&&request.method==='GET')return send({text:safetyReply({level:'immediate'},url.searchParams.get('language')??'en')});
      if(url.pathname==='/api/medicines/search'&&request.method==='GET'){
        const values=url.searchParams.getAll('q'),text=values[0]?.trim();
        if(values.length!==1||!text||text.length>100||/[\p{Cc}\uFFFD]/u.test(text))throw new ApiError(400,'invalid_search','Enter one medicine name of 1 to 100 characters.');
        return send({results:await searchMedicine(text),source:'Patient medicine guides · official references'});
      }
      if(!url.pathname.startsWith(scope+'/'))throw new ApiError(404,'not_found','Route not found.');
      // Accept the existing development-client marker for preview smoke checks too.
      if(request.headers['x-ayu-preview']!=='1'&&request.headers['x-ayu-development']!=='1')throw new ApiError(403,'preview_origin','Use the AyuMitra preview client.');
      const visitor=identity(request,response);
      const profile={id:visitor.sub,kind:'self',details:{},authorization:null};
      const hosted=env.AYU_ALLOW_HOSTED_PROFILE_CONTEXT!=='false';
      if(url.pathname===scope+'/status'&&request.method==='GET'){
        const ready=env.AYU_DEV_GOOGLE_SYNTHETIC==='true'&&env.GEMINI_FREE_TIER_CONFIRMED==='true';
        const rag=getClinical().enabled?await getClinical().stats():{ready:Boolean(getNotes().count),count:getNotes().count,passages:getNotes().count,vectors:0,documentVectors:0,method:'Reviewed reference notes · preview lexical search'};
        return send({enabled:true,preview:true,authRequired:false,persistent:false,profile,
          llm:{provider:'gemini',remote:true,hostedProfileContext:hosted,tann:ready&&Boolean(env.GEMINI_API_KEY_TANN||env.GEMINI_API_KEY),mann:ready&&Boolean(env.GEMINI_API_KEY_MANN||env.GEMINI_API_KEY)},
          rag,voice:{live:{tann:voiceLive.available('tann')&&origin===publicVoiceOrigin,mann:voiceLive.available('mann')&&origin===publicVoiceOrigin},hostedDictation:dictationReady,enabled:false,stt:false,edge:false,browserPlayback:false}});
      }
      if(url.pathname===scope+'/sessions'&&request.method==='POST'){
        const parsed=z.object({module:z.enum(['tann','mann'])}).strict().safeParse(await readJson(request));
        if(!parsed.success)throw new ApiError(400,'invalid_module','Choose AyuTann or AyuMann.');
        const claims={id:randomUUID(),sub:visitor.sub,module:parsed.data.module,exp:now()+ttl};
        return send({id:getSigner().sign('session',claims),module:claims.module,mode:'temporary',profileId:visitor.sub,expiresAt:new Date(claims.exp).toISOString()});
      }
      // Recovery requires the old signed capability and its exact signed history.
      // It transfers no database records and never accepts invented client history.
      if(url.pathname===scope+'/sessions/recover'&&request.method==='POST'){
        const data=z.object({sessionToken:z.string().max(2048),recentHistory:recentSchema.default([]),historyReceipt:z.string().max(2048).optional()}).strict().safeParse(await readJson(request));
        if(!data.success)throw new ApiError(400,'invalid_history','The recovery proof is invalid.');
        const old=getSigner().verify('session',data.data.sessionToken,{maxStaleMs:2*60*60_000});
        if(!['tann','mann'].includes(old.module)||!z.string().uuid().safeParse(old.sub).success)throw new ApiError(401,'preview_session','Invalid session proof.');
        const history=historyFor(data.data,old,2*60*60_000);
        const claims={id:randomUUID(),sub:visitor.sub,module:old.module,exp:now()+ttl};
        return send({session:{id:getSigner().sign('session',claims),module:claims.module,mode:'temporary',profileId:visitor.sub,expiresAt:new Date(claims.exp).toISOString()},recentHistory:history,historyReceipt:getSigner().sign('history',{session:claims.id,sub:claims.sub,exp:claims.exp,hash:getSigner().historyHash(history)})});
      }
      const match=/^\/api\/preview\/ayu\/sessions\/([\w.-]{1,2048})\/(messages|end)$/.exec(url.pathname);
      if(!match||request.method!=='POST')throw new ApiError(404,'not_found','Preview route not found.');
      const session=getSigner().verify('session',match[1]);
      if(session.sub!==visitor.sub||!['tann','mann'].includes(session.module))throw new ApiError(403,'preview_session','This chat belongs to another preview session.');
      if(match[2]==='end')return send({status:'ended'});
      const parsed=messageSchema.safeParse(await readJson(request));
      if(!parsed.success)throw new ApiError(400,'invalid_message','Use a short message and up to six bounded recent turns.');
      const body=parsed.data,history=historyFor(body,session);
      const attachments=validateAttachments(body.attachments,session.module,body.externalConsent);
      if(!body.externalConsent)throw new ApiError(403,'consent_required','Allow external processing before sending a preview question.');
      if(active>=2)throw new ApiError(429,'model_busy','Another preview response is processing. Try again shortly.');
      active++;acquired=true;
      service=createConversations({validateReply,ttl:Math.max(1,session.exp-now()),now,store:{profile:async()=>profile},medicationLookup:async()=>[],
        prepareTurn:(module,text,prior)=>requireHostedInput(module,text,{educationalContext:prior.length>0}),
        retrieve,
        generate:request=>getModel().generate({...request,previewProfilePermission:hosted,signal:controller.signal})});
      account=visitor.sub;internal=await service.start(account,{module:session.module,mode:'temporary',profileId:visitor.sub});
      service.restorePreviewHistory(account,internal.id,history);
      const reply=await service.send(account,internal.id,{text:body.text},{language:body.language??'auto'},
        {signal:controller.signal,attachments,externalConsent:true,userProfileContext:session.module==='tann'?body.userProfileContext:undefined,allowHostedProfileContext:hosted,minorMode:body.minorMode,turnId:body.turnId,
          onDelta:request.headers.accept==='application/x-ndjson'?delta=>{if(!response.headersSent)response.setHeader('Content-Type','application/x-ndjson; charset=utf-8');response.write(JSON.stringify({delta})+'\n');}:undefined});
      const recentHistory=reply.status==='safety_response'?[]:[...history,{role:'user',text:body.text},{role:'assistant',text:reply.text.slice(0,2000)}].slice(-6);
      const historyReceipt=getSigner().sign('history',{session:session.id,sub:visitor.sub,exp:session.exp,hash:getSigner().historyHash(recentHistory)});
      const result={...reply,recentHistory,historyReceipt};
      if(request.headers.accept==='application/x-ndjson'){if(!response.headersSent)response.setHeader('Content-Type','application/x-ndjson; charset=utf-8');response.end(JSON.stringify({reply:result})+'\n');}else send(result);
    }catch(error){
      if(response.destroyed)return;
      const issue=error instanceof ApiError?error:new ApiError(controller.signal.aborted?504:503,controller.signal.aborted?'provider_timeout':'preview_unavailable','The preview could not finish this request. Please try again.');
      if(response.headersSent)response.end(JSON.stringify({error:{code:issue.code,message:issue.message},status:issue.status})+'\n');
      else{response.statusCode=issue.status;send({error:{code:issue.code,message:issue.message}});}
    }finally{
      clearTimeout(timer);response.removeListener('close',onClose);if(acquired)active--;if(service)service.clear(account);
    }
  }
  return {handle,close(){notes?.close();clinical?.close();}};
}
