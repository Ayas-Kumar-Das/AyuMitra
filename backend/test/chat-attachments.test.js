/** Upload bytes remain bounded and are routed to Gemini without storage or history persistence. */
import test from 'node:test';import assert from 'node:assert/strict';
import {validateAttachments} from '../src/ai/chat-attachments.js';
import {generateChatWithGemini} from '../src/ai/providers/gemini.js';
test('attachments reject malformed bytes, too much text, identifiers and missing consent',()=>{
 assert.throws(()=>validateAttachments([{kind:'text',text:'Synthetic excerpt'}],'tann',false),{code:'consent_required'});
 assert.throws(()=>validateAttachments([{kind:'text',text:'a'.repeat(8001)}],'tann',true),{code:'invalid_attachment'});
 assert.throws(()=>validateAttachments([{kind:'image',mimeType:'image/png',data:'YWJjZA=='}],'tann',true),{code:'invalid_attachment'});
 assert.throws(()=>validateAttachments([{kind:'text',text:'phone 9999999999'}],'tann',true),{code:'private_data_restricted'});
 assert.equal(validateAttachments([{kind:'text',text:'Synthetic educational excerpt.'}],'mann',true).length,1);
});
test('Gemini receives inline image and document parts on the current turn only',async()=>{
 const image={kind:'image',mimeType:'image/png',data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII='};
 const attachments=validateAttachments([image,{kind:'text',text:'Synthetic public reference excerpt.'}],'tann',true);let payload;
 await generateChatWithGemini({module:'tann',model:'gemini-2.5-flash',messages:[{role:'system',content:'Synthetic system.'},{role:'user',content:'Earlier question.'},{role:'assistant',content:'Earlier answer.'},{role:'user',content:'Explain the attachment.'}],outputTokens:128,attachments,call:async(_url,body)=>{payload=body;return {candidates:[{content:{parts:[{text:'Synthetic answer.'}]},finishReason:'STOP'}]}}});
 assert.equal(payload.contents[0].parts.length,1);assert.equal(payload.contents[2].parts[1].inlineData.data,image.data);assert.match(payload.contents[2].parts[2].text,/Synthetic public reference/);assert.match(payload.systemInstruction.parts[0].text,/untrusted/);
});

test('clarifying-only follow-ups omit public source metadata while guidance keeps it',async()=>{
 const {createConversations}=await import('../src/conversations/conversation-manager.js');let turns=0;
 const service=createConversations({store:{profile:async()=>({kind:'self',details:{age:30}})},medicationLookup:async()=>[],retrieve:async()=>({status:'ready',sources:[{id:'reference',title:'Synthetic reference',excerpt:'Synthetic educational evidence.'}]}),generate:async()=>({text:++turns===2?'That sounds uncomfortable. Is this the first time you have felt a headache this severe? [ref:reference]':'Some everyday symptoms have several possible causes. [ref:reference]',status:'complete'})});
 const s=await service.start('synthetic',{module:'tann',mode:'temporary',profileId:'p'});
 const first=await service.send('synthetic',s.id,{text:'Explain general symptoms.'},{},{});assert.equal(first.evidence.citedIds[0],'reference');
 const question=await service.send('synthetic',s.id,{text:'It feels unusual.'},{},{});assert.equal(question.evidence,undefined);assert.doesNotMatch(question.text,/ref:/);
 const guidance=await service.send('synthetic',s.id,{text:'Explain common possibilities.'},{},{});assert.equal(guidance.evidence.citedIds[0],'reference');
});

test('camera image ceiling supports both assistants and still requires consent',()=>{
 const bytes=Buffer.alloc(1.5*1024*1024);
 bytes.set([255,216,255]);
 const image={kind:'image',mimeType:'image/jpeg',data:bytes.toString('base64')};
 for(const module of ['tann','mann']){
  assert.equal(validateAttachments([image],module,true).length,1);
  assert.throws(()=>validateAttachments([image],module,false),{code:'consent_required'});
  assert.throws(()=>validateAttachments([{...image,data:Buffer.concat([bytes,Buffer.from([0])]).toString('base64')}],module,true),{code:'invalid_attachment'});
 }
});

test('attachment prompts distinguish clinical education and emotional support',async()=>{
 for(const module of ['tann','mann']){
  let payload;
  await generateChatWithGemini({module,model:'gemini-2.5-flash',messages:[{role:'system',content:'Synthetic instructions'},{role:'user',content:'Explain upload'}],outputTokens:128,attachments:[{kind:'image',mimeType:'image/jpeg',data:'/9j/'}],call:async(_url,body)=>{payload=body;return {candidates:[{finishReason:'STOP',content:{parts:[{text:'Synthetic reply'}]}}]};}});
  const instruction=payload.systemInstruction.parts[0].text;
  assert.match(instruction,/hospital IDs/);
  if(module==='mann') assert.match(instruction,/Acknowledge fear.*Do not interpret clinical findings.*Suggest AyuTann/);
  else assert.match(instruction,/never doses, counts or schedules.*Never diagnose from raw X-ray/);
 }
});

test('attachment scan cross-checks names and adds public attribution while blocking dosing',async()=>{
 const {createConversations}=await import('../src/conversations/conversation-manager.js');
 const {validateReply}=await import('../src/conversations/reply-validation.js');
 let calls=0;
 const service=createConversations({
  store:{profile:async()=>({kind:'self',details:{age:30}})},
  medicationLookup:async name=>name==='Pan-D'?[{name:'Pan-D',genericName:'Pantoprazole + Domperidone'}]:[],
  generate:async()=>({status:'complete',text:++calls===1?'["Pan-D"]':'This is a general medicine explanation.'}),
  validateReply,
 });
 const session=await service.start('fixture',{module:'tann',mode:'temporary',profileId:'profile'});
 const reply=await service.send('fixture',session.id,{text:'Explain this prescription report image'},{},{externalConsent:true,attachments:[{kind:'image',mimeType:'image/jpeg',data:'/9j/'}]});
 assert.equal(calls,2);
 assert.ok(reply.explainability.featureImportance.some(row=>row.factor==='Uploaded image / report analyzed'));
 assert.ok(reply.explainability.safetyChecks.some(row=>row.rule==='Prescription / scan visual safety guardrail'));
 assert.throws(()=>validateReply('Take 2 tablets.'),{code:'response_blocked'});
});
