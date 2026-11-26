/** Browser-speech lifecycle checks use deterministic API mocks, never real microphones or providers. */
import {test,expect,type Page} from '@playwright/test'
test.use({launchOptions:{args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}})
async function speechMock(page:Page){
 await page.addInitScript(()=>{
  const state:any={instances:[],utterances:[],cancelled:0,started:0,aborted:0,stopped:0,paused:0,resumed:0}
  class Recognition{
   lang='';continuous=false;interimResults=false;onresult:any;onerror:any;onend:any;active=false
   constructor(){state.instances.push(this)}
   start(){this.active=true;state.started++}
   stop(){state.stopped++;this.active=false;this.onend?.()}
   abort(){state.aborted++;this.active=false}
   emit(text:string,final=true){this.onresult?.({resultIndex:0,results:[Object.assign([{transcript:text}],{isFinal:final})]});if(final){this.active=false;this.onend?.()}}
   fail(error:string){this.onerror?.({error})}
  }
  class Utterance{onstart:any;onend:any;onerror:any;lang='';voice:any;constructor(public text:string){}}
  const synthesis={getVoices:()=>[{name:'Synthetic Zira',lang:'en-IN'},{name:'Synthetic Ravi',lang:'en-IN'},{name:'Synthetic Swara',lang:'hi-IN'},{name:'Synthetic Madhur',lang:'hi-IN'}],cancel(){state.cancelled++;state.current=null},speak(utterance:any){state.utterances.push(utterance);state.current=utterance;utterance.onstart?.()},pause(){state.paused++},resume(){state.resumed++}}
  Object.defineProperty(window,'SpeechRecognition',{value:Recognition,configurable:true})
  Object.defineProperty(window,'webkitSpeechRecognition',{value:Recognition,configurable:true})
  Object.defineProperty(window,'SpeechSynthesisUtterance',{value:Utterance,configurable:true})
  Object.defineProperty(window,'speechSynthesis',{value:synthesis,configurable:true})
  ;(window as any).__speech=state
 })
 await page.emulateMedia({reducedMotion:'reduce'})
}
async function mockUnavailableCloud(page:Page){
 await page.route('**/api/preview/ayu/status',async route=>{
  const response=await route.fetch(),status=await response.json()
  await route.fulfill({response,json:{...status,voice:{...status.voice,stt:false,sttByModule:{tann:false,mann:false}}}})
 })
}
async function openChat(page:Page,module='tann'){
 await page.goto('http://localhost:5178/'+(module==='mann'?'ayumann':''))

 await page.getByRole('button',{name:'Open text chat',exact:true}).click()
 await expect(page.getByRole('button',{name:'Dictate message',exact:true})).toBeVisible()
}
test('fallback dictation is explicit, editable, handles denial/no-speech and releases recognition',async({page})=>{
 await speechMock(page);await mockUnavailableCloud(page);await openChat(page)
 expect(await page.evaluate(()=>(window as any).__speech.started)).toBe(0)
 let messages=0;page.on('request',request=>{if(request.url().endsWith('/messages'))messages++})
 await page.getByPlaceholder('Write a message…').fill('Existing draft')
 await page.getByRole('button',{name:'Dictate message',exact:true}).click()
 expect(await page.evaluate(()=>(window as any).__speech.instances.at(-1).continuous)).toBe(true)
 await page.evaluate(()=>(window as any).__speech.instances.at(-1).emit('interim speech',false))
 await expect(page.getByRole('region',{name:'Dictation'}).getByRole('button')).toHaveCount(2)
 await page.evaluate(()=>(window as any).__speech.instances.at(-1).emit('final speech'))
 await expect(page.getByPlaceholder('Write a message…')).toHaveValue('Existing draft final speech');expect(messages).toBe(0)
 for(const [code,copy]of [['not-allowed','Microphone permission was not granted.'],['no-speech','No speech was heard.']]){
  await page.getByRole('button',{name:'Dictate message',exact:true}).click();await page.evaluate(code=>(window as any).__speech.instances.at(-1).fail(code),code)
  await expect(page.getByRole('status').filter({hasText:copy})).toBeVisible()
 }
 await page.getByRole('button',{name:'Dictate message',exact:true}).click()
 await page.getByRole('button',{name:'Stop dictation',exact:true}).click()
 expect(await page.evaluate(()=>(window as any).__speech.stopped)).toBeGreaterThan(0)
 await page.getByRole('button',{name:'Dictate message',exact:true}).click()
 await page.getByRole('button',{name:'Close',exact:true}).click()
 expect(await page.evaluate(()=>(window as any).__speech.instances.some((x:any)=>x.active))).toBe(false)
})
test('continuous Odia dictation retries in English after unsupported language without acquiring another stream',async({page})=>{
 await speechMock(page);await page.goto('http://localhost:5178/')
 const result=await page.evaluate(async()=>{
  const path='/src/services/browserSpeech.ts';const {createBrowserDictation}=await import(path)
  const speech=(window as any).__speech,capture=createBrowserDictation(),final:string[]=[],errors:string[]=[]
  let ended=0
  capture.start({lang:'od',continuous:true,onFinal:(text:string)=>final.push(text),onError:(message:string)=>errors.push(message),onEnd:()=>{ended++}})
  const first=speech.instances.at(-1)
  first.fail('language-not-supported')
  first.active=false;first.onend()
  const second=speech.instances.at(-1)
  second.onresult({resultIndex:0,results:[Object.assign([{transcript:'synthetic'}],{isFinal:true})]})
  capture.stop()
  return {tags:speech.instances.map((item:any)=>item.lang),continuous:second.continuous,final,errors,ended,stopped:speech.stopped}
 })
 expect(result).toEqual({tags:['or-IN','en-IN'],continuous:true,final:['synthetic'],errors:[],ended:1,stopped:1})
})
test.describe('cloud dictation',()=>{
 test('prefers a WAV recording to browser recognition and returns an editable draft',async({page})=>{
  await speechMock(page)
  let uploads=0
  await page.route('**/api/preview/ayu/speech/transcribe?*',async route=>{
   const request=route.request(),url=new URL(request.url())
   expect(url.searchParams.get('module')).toBe('mann')
   expect(url.searchParams.get('language')).toBe('auto')
   expect(request.headers()['x-ayu-speech-consent']).toBe('1')
   expect(request.headers()['content-type']).toBe('audio/wav')
   expect(request.postDataBuffer()?.subarray(0,4).toString()).toBe('RIFF')
   uploads++
   await route.fulfill({json:{text:'Synthetic cloud transcript'}})
  })
  await openChat(page,'mann')
  await page.getByPlaceholder('Write a message…').fill('Existing draft')
  await page.getByRole('button',{name:'Dictate message',exact:true}).click()
  await expect(page.getByRole('button',{name:'Pause dictation',exact:true})).toBeEnabled()
  await page.waitForTimeout(600) // A valid WAV needs at least a quarter-second of captured samples.
  await page.getByRole('button',{name:'Stop and transcribe',exact:true}).click()
  await expect(page.getByPlaceholder('Write a message…')).toHaveValue('Existing draft Synthetic cloud transcript')
  expect(uploads).toBe(1)
  expect(await page.evaluate(()=>({started:(window as any).__speech.started,spoken:(window as any).__speech.utterances.length}))).toEqual({started:0,spoken:0})
 })
})
test('browser call sends normal text, speaks, pauses/resumes, listens again and cancels on close',async({page},info)=>{
 await speechMock(page)
 await mockUnavailableCloud(page)
 let sent:any,calls=0
 await page.route('**/api/preview/ayu/sessions/*/messages',async route=>{
  calls++;sent=route.request().postDataJSON();await new Promise(resolve=>setTimeout(resolve,150))
  await route.fulfill({contentType:'application/x-ndjson',body:JSON.stringify({reply:{text:'**Synthetic** reply [ref:fixture].',status:'complete',language:'en',evidence:{sources:[],citedIds:[]}}})+'\n'})
 })
 await openChat(page,'mann')
 await page.getByRole('button',{name:'Voice chat',exact:true}).click()
 await expect(page.getByRole('status').filter({hasText:'Listening…'})).toBeVisible()
 await page.evaluate(()=>(window as any).__speech.instances.at(-1).emit('A synthetic spoken greeting'))
 await expect.poll(()=>sent?.text).toBe('A synthetic spoken greeting');expect(sent.externalConsent).toBe(true)
 await expect(page.getByRole('status').filter({hasText:'Speaking…'})).toBeVisible()
 expect(calls).toBe(1)
 expect(await page.evaluate(()=>(window as any).__speech.utterances.at(-1).text)).toBe('Synthetic reply.')
 await page.getByRole('button',{name:'Pause playback',exact:true}).click()
 await page.getByRole('button',{name:'Resume playback',exact:true}).click()
 expect(await page.evaluate(()=>(window as any).__speech.resumed)).toBe(1)
 await page.screenshot({path:info.outputPath('browser-voice-speaking.png')})
 const started=await page.evaluate(()=>(window as any).__speech.started)
 await page.evaluate(()=>(window as any).__speech.current.onend())
 await expect.poll(()=>page.evaluate(()=>(window as any).__speech.started)).toBe(started+1)
 await page.getByRole('button',{name:'Pause microphone',exact:true}).click()
 await expect(page.getByRole('status').filter({hasText:'Microphone paused'})).toBeVisible()
 await page.getByRole('button',{name:'Resume microphone',exact:true}).click()
 await page.evaluate(()=>(window as any).__speech.instances.at(-1).emit('Another synthetic greeting'))
 await expect(page.getByRole('region',{name:'Voice controls'}).getByRole('button',{name:'End voice call'})).toBeVisible()
 await expect(page.getByRole('status').filter({hasText:'Speaking…'})).toBeVisible()
 await page.getByRole('button',{name:'End voice call',exact:true}).click()
 await expect(page.getByRole('log')).toContainText('Another synthetic greeting')
 expect(await page.evaluate(()=>(window as any).__speech.current)).toBeNull()
 await page.getByRole('button',{name:'Close',exact:true}).click()
 expect(await page.evaluate(()=>(window as any).__speech.instances.some((x:any)=>x.active))).toBe(false)
 expect(await page.evaluate(()=>(window as any).__speech.current)).toBeNull()
})
test('helpers map languages, select voice hints, strip references and settle cancelled playback',async({page})=>{
 await speechMock(page);await page.goto('http://localhost:5178/')
 const result=await page.evaluate(async()=>{
  const path='/src/services/browserSpeech.ts';const speech=await import(path)
  const playback=speech.speakWithBrowserTts('**Hello** [ref:abc]',{lang:'Hindi',persona:'masculine'})
  const utterance=(window as any).__speech.current
  const selected={lang:utterance.lang,voice:utterance.voice.name,text:utterance.text}
  speech.stopBrowserTts()
  const cancelled=await playback
  const failed=speech.speakWithBrowserTts('Synthetic failed playback').catch((error:Error)=>error.message)
  ;(window as any).__speech.current.onerror({error:'synthesis-failed'})
  const error=await failed
  Object.defineProperty(window,'SpeechRecognition',{value:undefined,configurable:true})
  const webkit=speech.isBrowserSttSupported()
  Object.defineProperty(window,'webkitSpeechRecognition',{value:undefined,configurable:true})
  return {selected,result:cancelled,languages:['English','Hinglish','Hindi','Odia'].map(speech.browserSpeechLanguage),error,webkit,unsupported:speech.isBrowserSttSupported()}
 })
 expect(result).toMatchObject({selected:{lang:'hi-IN',voice:'Synthetic Madhur',text:'Hello'},result:'cancelled',languages:['en-IN','en-IN','hi-IN','or-IN'],webkit:true,unsupported:false})
 expect(result.error).toContain('could not play')
})
test('voice ignores silence and reconnects interrupted streams with the same turn ID',async({page})=>{
 await speechMock(page)
 await mockUnavailableCloud(page)
 const turnIds:string[]=[]
 await page.route('**/api/preview/ayu/sessions/*/messages',async route=>{
  turnIds.push(route.request().postDataJSON().turnId)
  await route.fulfill({contentType:'application/x-ndjson',body:turnIds.length<3
   ? '{"delta":"Interrupted"}\n'
   : '{"reply":{"text":"Recovered reply.","status":"complete","language":"en"}}\n'})
 })
 await openChat(page,'mann')
 await page.getByRole('button',{name:'Voice chat',exact:true}).click()
 await expect.poll(()=>page.evaluate(()=>(window as any).__speech.started)).toBe(1)
 await page.evaluate(()=>(window as any).__speech.instances.at(-1).emit('   '))
 await expect.poll(()=>page.evaluate(()=>(window as any).__speech.started)).toBe(2)
 await page.evaluate(()=>(window as any).__speech.instances.at(-1).fail('network'))
 await expect.poll(()=>page.evaluate(()=>(window as any).__speech.started)).toBe(3)
 expect(turnIds).toEqual([])
 await page.evaluate(()=>(window as any).__speech.instances.at(-1).emit('Reconnect this spoken turn'))
 await expect(page.getByRole('status').filter({hasText:'Speaking…'})).toBeVisible()
 expect(turnIds).toHaveLength(3)
 expect(turnIds[0]).toBeTruthy()
 expect(new Set(turnIds).size).toBe(1)
})
