/** Uses the real local API, classifier, retrieval, gateway and citation validator with deterministic Google SSE. */
import { createServer } from 'node:http'
import { createLocalApi } from '../../backend/src/development/temporary-chat-api.js'
import { createDevelopmentModel } from '../../backend/src/development/development-model.js'
import { createRetrieval } from '../../backend/src/knowledge/reference-note-search.js'

const model=createDevelopmentModel({ GEMINI_API_KEY:'fixture', GEMINI_FREE_TIER_CONFIRMED:'true', AYU_DEV_GOOGLE_SYNTHETIC:'true', AYU_MODEL_RPM:'30' }, async (_url, options)=>{
  if (!options.method) return Response.json({models:[{name:'models/gemini-3.5-flash-lite',supportedGenerationMethods:['generateContent']}]})
  const body=JSON.parse(options.body)
  const question=body.contents.at(-1).parts[0].text
  const id=body.systemInstruction.parts[0].text.includes('nhs-ovulation-discharge')?'nhs-ovulation-discharge':'asrm-ovulation-hormones'
  const text=/estrogen/i.test(question)
    ? 'Rising estrogen before ovulation is associated with more cervical mucus. This explains a general cycle pattern, not an individual diagnosis.'
    : /signs/i.test(question)
      ? 'Changes in colour, smell or texture, itching, pelvic pain or bleeding are reasons for medical evaluation. A discharge description alone cannot rule out infection.'
      : 'Around ovulation, discharge can become more noticeable and wetter. Clear or white discharge can occur normally, but appearance alone cannot establish the cause of an individual change. Changes in smell, itching or pelvic pain warrant evaluation.'
  const reply=body.generationConfig.responseJsonSchema ? JSON.stringify({answer:text,citations:[id]}) : text
  return new Response('data: '+JSON.stringify({candidates:[{content:{parts:[{text:reply}]},finishReason:'STOP'}]})+'\n\n',{headers:{'Content-Type':'text/event-stream'}})
})
const api=createLocalApi({env:{PORT:'3192'},model,retrieval:createRetrieval()})
createServer((req,res)=>req.url==='/health'?res.end('ok'):api.handle(req,res)).listen(3192,'127.0.0.1')
