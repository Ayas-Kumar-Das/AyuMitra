/** Exercises the real chat with in-memory conversations and synthetic microphone data. */
import { expect, test, type Page } from '@playwright/test'

test.use({ launchOptions:{args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']} })

async function mountChat(page: Page, reduced = true) {
  await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'})
  await page.route('**/api/dev/ayu/speech/transcribe?*', route=>route.fulfill({json:{text:'Synthetic voice draft'}}))
  await page.addInitScript(()=>{
    const get=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices),tracks:MediaStreamTrack[]=[]
    ;(window as any).voiceTracks=tracks
    navigator.mediaDevices.getUserMedia=async options=>{
      const permission=await get(options);permission.getTracks().forEach(track=>track.stop())
      const context=new AudioContext(),destination=context.createMediaStreamDestination(),oscillator=context.createOscillator(),gain=context.createGain()
      gain.gain.value=.08;oscillator.connect(gain).connect(destination);oscillator.start();await context.resume()
      for(const track of destination.stream.getTracks()){
        const stop=track.stop.bind(track);track.stop=()=>{stop();oscillator.stop();void context.close().catch(()=>{})};tracks.push(track)
      }
      return destination.stream
    }
  })
  await page.goto('/')
  await page.evaluate(async()=>{
    const load=(path:string)=>import(/* @vite-ignore */ path)
    const rm=await load('/node_modules/.vite/deps/react.js'),R=rm.default??rm
    const cm=await load('/node_modules/.vite/deps/react-dom_client.js'),{createRoot}=cm.default??cm
    const {ChatDialog}=await load('/src/features/chat/ChatDialog.tsx')
    const {useConversation}=await load('/src/features/chat/useConversation.ts')
    let nextSession=0
    const client={startSession:async()=>{if((window as any).delayStart)await new Promise(resolve=>setTimeout(resolve,800));return {id:'synthetic-'+(++nextSession),module:'tann',profileId:'p',mode:'temporary',expiresAt:new Date(Date.now()+1800000).toISOString()}},endSession:async()=>({status:'ended'}),
      sendMessage:async(_id:string,text:string,_context:boolean,signal:AbortSignal)=>{
        if(text==='Wait')await new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('Stopped','AbortError')),{once:true}))
        if(text==='Voice response')await new Promise(resolve=>{(window as any).finishVoiceReply=resolve})
        return {text:'Synthetic answer for '+text,status:'complete',language:'en'}
      }}
    function Harness(){
      const conversation=useConversation(client,true)
      const [visible,setVisible]=R.useState(true),[voice,setVoice]=R.useState(false)
      R.useEffect(()=>{void conversation.start('tann','p','temporary')},[])
      if(!visible)return R.createElement('button',{onClick:()=>setVisible(true)},'Reopen chat')
      return R.createElement(ChatDialog,{module:'tann',conversation,profiles:[{id:'p',kind:'self',details:{name:'Synthetic reader'}}],settings:null,online:true,
        local:{llm:{tann:true,mann:true,remote:false},voice:{enabled:true,stt:true,localStt:true,edge:false,browserPlayback:false}},
        voiceOpen:voice,onVoice:()=>setVoice((value:boolean)=>!value),onDismiss:()=>setVisible(false),onEnded(){},onUrgent(){},onProfile(){}})
    }
    const host=document.createElement('div');document.body.replaceChildren(host);createRoot(host).render(R.createElement(Harness))
  })
  await expect(page.getByRole('textbox',{name:'Message',exact:true})).toBeVisible()
}

test('attachment menu dismisses outside and Escape leaves the chat open',async({page})=>{
  await mountChat(page)
  const trigger=page.getByRole('button',{name:'Attachment options',exact:true})
  await trigger.click();await expect(page.locator('.attachment-menu')).toBeVisible()
  await page.getByRole('textbox',{name:'Message',exact:true}).click();await expect(page.locator('.attachment-menu')).toBeHidden()
  await trigger.click();await page.keyboard.press('Escape');await expect(page.locator('.attachment-menu')).toBeHidden()
  await expect(trigger).toBeFocused();await expect(page.getByRole('dialog')).toBeVisible()
})

test('morphs Voice to Send to Stop, closes instantly and restores tab-only threads',async({page},info)=>{
  await mountChat(page)
  await expect(page.getByRole('button',{name:'Voice chat',exact:true})).toBeEnabled()
  const draft=page.getByRole('textbox',{name:'Message',exact:true})
  await draft.fill('First thread')
  await page.getByRole('button',{name:'Send message'}).click()
  await expect(page.locator('.ayu-message')).toContainText('Synthetic answer for First thread')
  await page.evaluate(()=>{(window as any).delayStart=true})
  await page.getByRole('button',{name:'New Chat',exact:true}).click()
  await expect(page.locator('.thread-link').first()).toContainText('New chat')
  await expect(page.getByRole('button',{name:'New Chat',exact:true})).toBeEnabled()
  await expect(page.locator('.ayu-message')).toHaveCount(0)
  await expect(page.locator('.thread-link').first()).toContainText('New chat')
  await expect(page.getByRole('button',{name:/New conversation/})).toHaveCount(0)
  await draft.fill('Second thread')
  await page.getByRole('button',{name:'Send message'}).click()
  await expect(page.locator('.ayu-message')).toContainText('Synthetic answer for Second thread')
  await draft.fill('Second draft')
  const order=await page.locator('.thread-link').allTextContents()
  const dimensions=await page.locator('.thread-link').evaluateAll(items=>items.map(el=>el.getBoundingClientRect().height))
  await page.getByRole('button',{name:'First thread',exact:true}).click()
  expect(await page.locator('.thread-link').allTextContents()).toEqual(order)
  expect(await page.locator('.thread-link').evaluateAll(items=>items.map(el=>el.getBoundingClientRect().height))).toEqual(dimensions)
  await expect(page.locator('.thread-link[aria-current=true]')).toHaveCSS('color','rgb(7, 69, 106)')
  await expect(page.locator('.ayu-message')).toContainText('Synthetic answer for First thread')
  await page.getByRole('button',{name:'Second thread',exact:true}).click()
  await expect(draft).toHaveValue('Second draft')
  await draft.fill('Wait')
  await page.getByRole('button',{name:'Send message'}).click()
  await page.getByRole('button',{name:'Stop response'}).click()
  await expect(draft).toHaveValue('Wait')
  await expect(page.getByRole('button',{name:'Stop waiting'})).toHaveCount(0)
  await page.getByRole('button',{name:'Close',exact:true}).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Close this chat?',{exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'Reopen chat'}).click()
  await expect(draft).toHaveValue('Wait')
  expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).not.toMatch(/First thread|Second draft/)
  await page.getByRole('button',{name:'Second thread',exact:true}).dblclick()
  await page.getByRole('textbox',{name:'Chat title'}).fill('My explicit title')
  await page.getByRole('textbox',{name:'Chat title'}).press('Enter')
  await expect(page.getByRole('button',{name:'My explicit title',exact:true})).toBeVisible()
  expect(await page.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('ayu-local-chat-titles-v1')||'{}')))).toContain('My explicit title')
  await page.getByRole('button',{name:'My explicit title',exact:true}).dblclick()
  await page.getByRole('textbox',{name:'Chat title'}).fill('Discard this edit')
  await page.getByRole('textbox',{name:'Chat title'}).press('Escape')
  await expect(page.getByRole('button',{name:'My explicit title',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'My explicit title',exact:true}).dblclick()
  await page.getByRole('textbox',{name:'Chat title'}).fill('Saved on blur')
  await page.getByRole('textbox',{name:'Message',exact:true}).focus()
  await expect(page.getByRole('button',{name:'Saved on blur',exact:true})).toBeVisible()


  await page.screenshot({path:info.outputPath('chat-desktop.png')})
})

test('voice shows thinking and speaking, with working playback pause/resume',async({page,context})=>{
  await context.grantPermissions(['microphone'])
  await page.addInitScript(()=>{
    const voice={name:'David fixture',lang:'en-US',localService:true,voiceURI:'fixture'}
    let utterance:SpeechSynthesisUtterance|undefined
    const engine={paused:false,getVoices:()=>[voice],addEventListener(){},removeEventListener(){},
      speak:(value:SpeechSynthesisUtterance)=>{utterance=value;value.onstart?.(new Event('start') as SpeechSynthesisEvent)},
      pause:()=>{engine.paused=true},resume:()=>{engine.paused=false},cancel:()=>{utterance=undefined}}
    Object.defineProperty(window,'speechSynthesis',{value:engine,configurable:true})
    // Pair the synthetic voice with a synthetic utterance; native setters reject plain fixtures.
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:function(text:string){return {text,voice:null,lang:'',rate:1}},configurable:true})
  })
  await mountChat(page)
  await page.getByRole('button',{name:'Voice chat',exact:true}).click()
  await expect(page.getByRole('button',{name:'Pause microphone'})).toBeEnabled({timeout:15000})
  await page.route('**/api/dev/ayu/speech/transcribe?*',route=>route.fulfill({json:{text:'Voice response'}}))
  await page.waitForTimeout(650)
  await page.evaluate(()=>(window as any).voiceTracks.forEach((track:MediaStreamTrack)=>{track.enabled=false}))
  await expect(page.locator('.voice-stage-caption')).toHaveText('Thinking…')
  await page.evaluate(()=>(window as any).finishVoiceReply())
  await expect(page.locator('.voice-stage-caption')).toHaveText('Speaking…')
  await page.getByRole('button',{name:'Pause playback'}).click()
  await expect(page.locator('.voice-stage-caption')).toHaveText('Paused')
  await page.getByRole('button',{name:'Resume playback'}).click()
  await expect(page.locator('.voice-stage-caption')).toHaveText('Speaking…')
  await page.getByRole('button',{name:'End voice call'}).click()
  await expect(page.locator('.ayu-message')).toContainText('Synthetic answer for Voice response')
})

test('dictation splits into three pills, pauses/resumes and transcribes on Stop',async({page,context},info)=>{
  await context.grantPermissions(['microphone'])
  await page.setViewportSize({width:375,height:812})
  await mountChat(page)
  await page.getByRole('button',{name:'Dictate message',exact:true}).click()
  const split=page.getByRole('region',{name:'Dictation',exact:true})
  await expect(split.locator(':scope > *')).toHaveCount(3)
  await expect(page.getByRole('button',{name:'Pause dictation'})).toBeEnabled({timeout:15000})
  await page.getByRole('button',{name:'Pause dictation'}).click()
  await expect(page.getByRole('button',{name:'Resume dictation'})).toBeVisible()
  await page.getByRole('button',{name:'Resume dictation'}).click()
  await expect(page.getByRole('textbox',{name:'Message',exact:true})).toHaveCount(0)
  await page.waitForTimeout(650)
  await page.screenshot({path:info.outputPath('dictation-phone.png')})
  await page.getByRole('button',{name:'Stop and transcribe'}).click()
  await expect(page.getByRole('textbox',{name:'Message',exact:true})).toHaveValue('Synthetic voice draft')
  await expect(split).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Cancel',exact:true})).toHaveCount(0)
})

test('voice replaces welcome content with orb-ui bars and exits cleanly',async({page,context},info)=>{
  await context.grantPermissions(['microphone'])
  await mountChat(page)
  await page.getByRole('button',{name:'Voice chat',exact:true}).click()
  await expect(page.locator('[data-orb-ui-theme="bars"]')).toBeVisible()
  await expect(page.getByRole('heading',{name:'What would you like to understand?'})).toHaveCount(0)
  await expect(page.locator('.chat-suggestions')).toHaveCount(0)
  await expect(page.getByRole('region',{name:'Voice controls'}).locator(':scope > *')).toHaveCount(2)
  await expect(page.getByRole('textbox',{name:'Message',exact:true})).toHaveCount(0)
  await expect(page.locator('[data-orb-ui-slot="bar"]')).toHaveCount(5)
  await expect(page.getByRole('button',{name:'Pause microphone'})).toBeEnabled({timeout:15000})
  await page.screenshot({path:info.outputPath('voice-desktop.png')})
  await page.setViewportSize({width:320,height:740})
  await page.screenshot({path:info.outputPath('voice-phone.png')})
  expect(await page.getByRole('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  await page.getByRole('button',{name:'End voice call'}).click()
  await expect(page.locator('.voice-bars-orb')).toHaveCount(0)
  await expect(page.getByRole('heading',{name:'What would you like to understand?'})).toBeVisible()
})

test('visualizer module failure stays inside voice recovery and preserves the conversation',async({page})=>{
  await page.route('**/src/features/speech/VoiceOrb.tsx*',route=>route.fulfill({contentType:'application/javascript',body:'throw new Error("Synthetic visualizer failure")'}))
  await mountChat(page)
  await page.getByRole('textbox',{name:'Message',exact:true}).fill('Preserved conversation')
  await page.getByRole('button',{name:'Send message'}).click()
  await expect(page.locator('.ayu-message')).toContainText('Synthetic answer for Preserved conversation')
  await page.getByRole('button',{name:'Voice chat',exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('Your chat and draft are still here')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button',{name:'Return to text chat'}).click()
  await expect(page.locator('.ayu-message')).toContainText('Synthetic answer for Preserved conversation')
  await expect(page.getByRole('textbox',{name:'Message',exact:true})).toBeVisible()
})

test('sidebar contents keep a fixed width and icon paths move without tilting',async({page})=>{
  await mountChat(page,false)
  await page.getByRole('button',{name:'Toggle chat history'}).click()
  const rail=page.getByRole('complementary',{name:'Chat history'})
  await expect(rail).toHaveCSS('width','56px')
  await expect(rail.getByRole('button',{name:'New Chat'})).toBeVisible()
  await expect(rail.getByRole('button',{name:'Chat History'})).toBeVisible()
  const upload=page.getByRole('button',{name:'Attachment options'})
  const resting=await upload.locator('svg > g').boundingBox()
  const bounds=await upload.boundingBox()
  await page.mouse.move(bounds!.x+2,bounds!.y+bounds!.height/2)
  await expect.poll(async()=>(await upload.locator('svg > g').boundingBox())!.y).toBeLessThan(resting!.y-.5)
  expect(await upload.locator('svg path').first().evaluate(el=>getComputedStyle(el).transform)).toBe('none')
  const arrow=await upload.locator('svg > g').evaluate(el=>{const m=new DOMMatrix(getComputedStyle(el).transform);return [m.a,m.b,m.c,m.d]})
  expect(arrow).toEqual([1,0,0,1])
})

test('multiline composer expands above its controls while the feed stays full-height',async({page},info)=>{
  await mountChat(page)
  const input=page.getByRole('textbox',{name:'Message',exact:true})
  await input.fill('A short first line.\n'+('A longer editable draft line.\n'.repeat(14)))
  const send=page.getByRole('button',{name:'Send message'})
  await expect.poll(async()=>(await input.boundingBox())!.height).toBeGreaterThan(80)
  const field=await input.boundingBox(),action=await send.boundingBox()
  expect(field!.height).toBeLessThanOrEqual(160)
  expect(action!.y).toBeGreaterThanOrEqual(field!.y+field!.height)
  const feed=await page.getByRole('log',{name:'Conversation'}).boundingBox()
  const panel=await page.locator('.chat-main').boundingBox()
  expect(feed!.y).toBeCloseTo(panel!.y+1)
  const dock=await page.getByRole('form',{name:'Message composer'}).boundingBox()
  expect(feed!.height).toBeCloseTo(panel!.height-2)
  expect(feed!.y+feed!.height).toBeGreaterThan(dock!.y)
  expect(dock!.y+dock!.height).toBeLessThan(panel!.y+panel!.height-1)
  await page.screenshot({path:info.outputPath('multiline-composer.png')})
  await input.fill('')
  await expect(page.locator('.input-capsule')).toHaveAttribute('data-multiline','false')
  expect((await input.boundingBox())!.height).toBeLessThanOrEqual(48)
})

test('hands-free call sends after silence, speaks the reply, then listens again',async({page,context})=>{
  await context.grantPermissions(['microphone'])
  await page.addInitScript(()=>{
    const voice={name:'David fixture',lang:'en-US',localService:true,voiceURI:'fixture'}
    const engine={paused:false,getVoices:()=>[voice],addEventListener(){},removeEventListener(){},
      speak:(value:SpeechSynthesisUtterance)=>{value.onstart?.(new Event('start') as SpeechSynthesisEvent);setTimeout(()=>value.onend?.(new Event('end') as SpeechSynthesisEvent),100)},
      pause:()=>{engine.paused=true},resume:()=>{engine.paused=false},cancel(){}}
    Object.defineProperty(window,'speechSynthesis',{value:engine,configurable:true})
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:function(text:string){return {text,voice:null,lang:'',rate:1}},configurable:true})
  })
  await mountChat(page)
  await page.getByRole('button',{name:'Voice chat',exact:true}).click()
  await expect(page.locator('.voice-stage-caption')).toHaveText('Listening…')
  await page.waitForTimeout(700)
  await page.evaluate(()=>(window as any).voiceTracks.forEach((track:MediaStreamTrack)=>{track.enabled=false}))
  await page.waitForFunction(()=>(window as any).voiceTracks.length>=2)
  await expect(page.locator('.voice-stage-caption')).toHaveText('Listening…')
  await expect(page.getByRole('textbox',{name:'Message',exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'End voice call'}).click()
  await expect(page.locator('.ayu-message')).toContainText('Synthetic answer for Synthetic voice draft')
  expect(await page.evaluate(()=>(window as any).voiceTracks.every((track:MediaStreamTrack)=>track.readyState==='ended'))).toBe(true)
})

test('sending a photo moves its thumbnail into the optimistic and completed message',async({page})=>{
 await mountChat(page)
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=','base64')
 await page.locator('input[type=file]').setInputFiles({name:'skin.png',mimeType:'image/png',buffer:png})
 await expect(page.getByRole('button',{name:'Remove attachment skin.png'})).toBeVisible()
 await page.getByRole('textbox',{name:'Message',exact:true}).fill('Voice response')
 await page.getByRole('button',{name:'Send message',exact:true}).click()
 await expect(page.getByRole('button',{name:'Remove attachment skin.png'})).toHaveCount(0)
 await expect(page.locator('.pending-message img')).toBeVisible()
 await page.evaluate(()=>(window as any).finishVoiceReply())
 await expect(page.locator('.user-message img')).toBeVisible()
 await expect(page.locator('.pending-message')).toHaveCount(0)
})
