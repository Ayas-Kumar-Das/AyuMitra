/** Captures the current UI with synthetic data, without sending model or speech requests.
 * Pass a capture name and optionally AYU_CAPTURE_URL to compare the same states after edits.
 */
import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const label = process.argv[2] || 'baseline'
const output = fileURLToPath(new URL(`../../work/tailwind-migration/${label}/`, import.meta.url))
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
const page = await context.newPage()
const base = process.env.AYU_CAPTURE_URL || 'http://localhost:5173'
const errors = []
page.on('pageerror', error => errors.push(error.message))
// UI fixtures only: no identity, database, model or voice-provider access.
await page.route('**/api/**', async route => {
  const path = new URL(route.request().url()).pathname
  const medicine = { id: 'fixture', name: 'Paracetamol 500 mg', price: '20', composition: 'Paracetamol (500mg)', commonUses: 'Fixture medicine information.', precautions: 'Follow professional advice.' }
  let body = path.includes('medicine') ? { medicines: [medicine], total: 1, results: [medicine] }
    : path.includes('emergency') ? { text: 'Local fixture guidance.' } : {}
  await route.fulfill({ json: body })
})
const measurements = {}
async function capture(name) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(90)
  measurements[name] = await page.evaluate(() => [...document.querySelectorAll('body *')]
    .filter(el => el instanceof HTMLElement || el instanceof SVGElement)
    .filter(el => el.getBoundingClientRect().width && el.getBoundingClientRect().height)
    .map(el => {
      const rect = el.getBoundingClientRect(), css = getComputedStyle(el)
      const properties = ['display','position','width','height','minWidth','minHeight','maxWidth','maxHeight','padding','margin','gap','fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','color','backgroundColor','border','borderRadius','boxShadow','backdropFilter','overflowX','overflowY','transform','translate','scale','opacity','transition','animation','zIndex','flex','gridTemplateColumns','gridTemplateRows','alignItems','justifyContent','fill','stroke','strokeWidth']
      return { tag: el.tagName, text: el.textContent?.trim().slice(0, 50), classes: el.getAttribute('class'), rect: [rect.x,rect.y,rect.width,rect.height].map(n => Math.round(n*100)/100), css: Object.fromEntries(properties.map(p => [p, css[p]])) }
    }))
  await page.screenshot({ path: `${output}/${name}.png`, animations: 'disabled', caret: 'hide' })
}
async function visit(path) {
  await page.goto(base + path)
  await page.locator('main').waitFor()
  if (path === '/' || path === '/ayumann') await page.locator('.hero[data-phase="resting"]').waitFor()
  await page.evaluate(() => document.fonts.ready)
}

for (const [width,height] of [[320,640],[375,812],[430,932],[768,1024],[1024,768],[1440,900],[1920,1080],[844,390]]) {
  await page.setViewportSize({ width,height })
  for (const [name,path] of [['tann','/'],['mann','/ayumann'],['profile','/profile'],['medicines','/medicines']]) {
    await visit(path)
    await capture(`${name}-${width}`)
  }
}
await page.setViewportSize({width:1440,height:900})
await visit('/')
await page.getByRole('button',{name:'Talk with Ayu'}).click()
await capture('talk-options')
await page.getByRole('button',{name:'About',exact:true}).click()
await capture('about-cover')
await page.getByRole('button',{name:'Next',exact:true}).click()
await capture('about-spread')
await page.getByRole('button',{name:'Close',exact:true}).click()
await page.getByRole('button',{name:'Open text chat'}).click()
if (await page.locator('dialog').count()) await capture('auth-or-chat-entry')
await visit('/ayumann')
await page.getByRole('button',{name:/Change Ayu appearance/}).click()
await capture('appearance-popover')
await page.setViewportSize({width:375,height:812})
await visit('/')
await page.getByRole('button',{name:'Open menu'}).click()
await capture('mobile-navigation')

// Mount the real shared chat component with in-memory conversations for stable captures.
async function chat(module, width = 1440, height = 900, state = 'empty') {
  await page.setViewportSize({width,height})
  await visit('/')
  await page.evaluate(async ({module,state}) => {
    const rm = await import('/node_modules/.vite/deps/react.js'), R = rm.default ?? rm
    const cm = await import('/node_modules/.vite/deps/react-dom_client.js'), {createRoot} = cm.default ?? cm
    const {ChatDialog} = await import('/src/features/chat/ChatDialog.tsx')
    const {useConversation} = await import('/src/features/chat/useConversation.ts')
    function Harness() {
      const [voice,setVoice] = R.useState(false)
      const c = useConversation({
        startSession: async () => ({id:'fixture',module,profileId:'p',mode:'temporary',expiresAt:new Date(Date.now()+3600000).toISOString()}),
        endSession: async () => ({status:'ended'}),
        sendMessage: async () => ({text:'Let’s take this one step at a time. What would you like to understand together?',status:'complete',language:'en'}),
      })
      R.useEffect(() => { void c.start(module,'p','temporary') }, [])
      const conversation = state === 'streaming' ? {...c,pending:'send',submitted:'A question for Ayu',partial:'Let’s take this one step at a time.'}
        : state === 'error' ? {...c,problem:{message:'Fixture connection failure. Please try again.',retry:true}} : c
      return R.createElement(ChatDialog,{module,profiles:[{id:'p',kind:'self',details:{name:'Preview'}}],settings:null,
        conversation,online:true,voiceOpen:voice,onVoice:()=>setVoice(v=>!v),persona:'masculine',onDismiss(){},onEnded(){},onUrgent(){},onProfile(){}})
    }
    const host = document.createElement('div'); document.body.replaceChildren(host); createRoot(host).render(R.createElement(Harness))
  }, {module,state})
  await page.getByRole('textbox',{name:'Message',exact:true}).waitFor()
}
for (const module of ['tann','mann']) {
  await chat(module)
  await capture(`${module}-chat-empty`)
  await page.getByRole('textbox',{name:'Message',exact:true}).fill('What can you help me understand?')
  await capture(`${module}-chat-draft`)
  await page.getByRole('button',{name:'Send message'}).click()
  await page.locator('.ayu-message').first().waitFor()
  await capture(`${module}-chat-reply`)
  const upload = page.getByRole('button',{name:'Attachment options'}).first()
  if (await upload.count()) { await upload.click(); await capture(`${module}-chat-attachments`); await page.keyboard.press('Escape') }
  await page.getByRole('button',{name:'Close',exact:true}).click()
  await capture(`${module}-chat-confirmation`)
}
for (const width of [320,375,430,768,1024,1920]) {
  await chat('tann',width,width<500?740:900)
  await capture(`chat-${width}`)
  await page.getByRole('button',{name:width>=900?'Collapse chat history':'Toggle chat history'}).click()
  await capture(`chat-sidebar-${width}`)
}
await chat('tann',1440,900,'streaming'); await capture('chat-streaming')
await chat('tann',1440,900,'error'); await capture('chat-error')
await visit('/medicines')
await page.getByRole('searchbox').fill('Para')
await page.getByText('Paracetamol 500 mg').first().waitFor()
await capture('medicine-suggestions')
await page.getByRole('button',{name:'Search',exact:true}).click()
await capture('medicine-results')
for (const kind of ['settings','history','terms','urgent','profile-editor','voice']) {
  await visit('/')
  await page.evaluate(async kind => {
    const rm = await import('/node_modules/.vite/deps/react.js'), R = rm.default ?? rm
    const cm = await import('/node_modules/.vite/deps/react-dom_client.js'), {createRoot} = cm.default ?? cm
    const dialogs = await import('/src/features/InfoDialogs.tsx')
    const {Modal} = await import('/src/components/Modal.tsx')
    const {ProfileEditor} = await import('/src/features/profile/ProfileEditor.tsx')
    const {ConversationVoice} = await import('/src/features/speech/ConversationVoice.tsx')
    let view
    const noop=()=>{}
    if(kind==='settings') view=R.createElement(dialogs.LanguageDialog,{language:'auto',save:async()=>{},close:noop,externalConsent:false,onExternalConsent:noop})
    if(kind==='history') view=R.createElement(dialogs.HistoryDialog,{conversation:{session:null},signedIn:false,openChat:noop,signIn:noop,close:noop})
    if(kind==='terms') view=R.createElement(dialogs.InfoDialog,{kind:'terms',close:noop,onUrgent:noop})
    if(kind==='urgent') view=R.createElement(dialogs.UrgentDialog,{language:'en',close:noop})
    if(kind==='profile-editor') view=R.createElement(Modal,{title:'Profile',onClose:noop},R.createElement('div',{className:'dialog-body'},R.createElement(ProfileEditor,{details:{},onSave:async()=>{},onCancel:noop})))
    if(kind==='voice') view=R.createElement(Modal,{title:'Voice',onClose:noop},R.createElement('div',{className:'dialog-body chat-workspace'},R.createElement(ConversationVoice,{capability:{enabled:true,stt:false,localStt:false,edge:false,browserPlayback:false},module:'mann',persona:'masculine',consent:false,setDraft:noop,pending:false})))
    const host=document.createElement('div');document.body.replaceChildren(host);createRoot(host).render(view)
  },kind)
  await page.locator('dialog[open]').waitFor()
  await capture(kind)
}
await writeFile(`${output}/measurements.json`,JSON.stringify(measurements))
await writeFile(`${output}/errors.json`,JSON.stringify(errors,null,2))
await browser.close()
console.log(`Captured ${Object.keys(measurements).length} states in ${output}; runtime errors: ${errors.length}`)
