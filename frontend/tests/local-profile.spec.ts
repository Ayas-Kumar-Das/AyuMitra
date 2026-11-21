/** Exercises local profile consent and storage through the real app, with synthetic chat transport. */
import {test,expect,type Page} from '@playwright/test'
async function fixture(page:Page){
 await page.emulateMedia({reducedMotion:'reduce'})
 await page.route('**/api/dev/ayu/status',r=>r.fulfill({json:{enabled:true,profile:{id:'local',kind:'self',details:{name:'Visitor'}},llm:{provider:'local',tann:true,mann:true,remote:false},voice:{enabled:false}}}))
 await page.route('**/api/dev/ayu/sessions',r=>r.fulfill({json:{id:crypto.randomUUID(),module:r.request().postDataJSON().module,profileId:'local',mode:'temporary',expiresAt:new Date(Date.now()+1800000).toISOString()}}))
 await page.route('**/api/dev/ayu/sessions/*/end',r=>r.fulfill({json:{status:'ended'}}))
 await page.route('**/api/dev/ayu/sessions/*/messages',r=>r.fulfill({contentType:'application/x-ndjson',body:JSON.stringify({reply:{text:'A synthetic test response.',status:'complete',language:'en',evidence:{sources:[],citedIds:['fixture-reference']}}})+'\n'}))
 await page.goto('http://localhost:5177/profile')
}
async function signIn(page:Page,age='28'){
 await page.getByRole('button',{name:'Sign in',exact:true}).click()
 await page.getByRole('button',{name:'Continue as Test User'}).click()
 await page.getByLabel('Preferred name',{exact:true}).fill('Priya')
 await page.getByLabel('Age',{exact:true}).fill(age)
 await page.getByLabel('Gender',{exact:true}).selectOption('Female')
 await page.getByRole('button',{name:'Next',exact:true}).click()
}
async function chat(page:Page){await page.goto('http://localhost:5177/');await page.getByRole('button',{name:'Talk with Ayu'}).click();await page.getByRole('button',{name:'Open text chat',exact:true}).click()}
test('adult onboarding enables health by default while saved history remains optional',async({page})=>{
 await fixture(page);await signIn(page);await page.getByRole('button',{name:'Penicillin allergy',exact:true}).click();await page.getByRole('button',{name:'Next',exact:true}).click()
 await expect(page.getByLabel('Personalize AyuTann with my health profile')).toBeChecked()
 await page.getByLabel('Save chat history locally').check();await page.getByRole('button',{name:'Save profile',exact:true}).click()
 await chat(page);await page.getByPlaceholder('Write a message…').fill('Explain a general example.');await page.getByRole('button',{name:'Send message',exact:true}).click();await expect(page.getByText('A synthetic test response.',{exact:true}).first()).toBeVisible()
 const state=await page.evaluate(()=>({profile:JSON.parse(localStorage.getItem('ayu-local-profile-v1')!),chats:JSON.parse(localStorage.getItem('ayu-local-chats-v1')!)}));expect(state.profile.healthConsent).toBe(true);expect(state.profile.allergies).toEqual(['Penicillin allergy']);expect(state.chats[0].messages).toHaveLength(2)
 await page.goto('http://localhost:5177/profile');await expect(page.getByText('Saved chats on this device',{exact:true})).toHaveCount(0)
 await page.getByLabel('Save chat history on this device').uncheck();await page.getByRole('button',{name:'Save changes',exact:true}).click();expect(await page.evaluate(()=>localStorage.getItem('ayu-local-chats-v1'))).toBeNull()
})
test('under-18 profiles cannot save clinical context or chat archives',async({page})=>{
 await fixture(page);await signIn(page,'16');await expect(page.getByText('Health snapshot storage is unavailable for under-18 or unknown-age profiles.')).toBeVisible();await page.getByRole('button',{name:'Next',exact:true}).click();await expect(page.getByLabel('Save chat history locally')).toBeDisabled();await page.getByRole('button',{name:'Save profile',exact:true}).click()
 await page.goto('http://localhost:5177/profile');await expect(page.getByRole('button',{name:'Add family member'})).toBeDisabled()
 const p=await page.evaluate(()=>JSON.parse(localStorage.getItem('ayu-local-profile-v1')!));expect(p.healthConsent).toBe(false);expect(p.familyMembers).toEqual([])
})
test('delete data clears device profile and archives',async({page})=>{
 await fixture(page);await signIn(page);await page.getByRole('button',{name:'Skip remaining',exact:true}).click();await page.goto('http://localhost:5177/profile')
 page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Delete Data',exact:true}).click();expect(await page.evaluate(()=>localStorage.getItem('ayu-local-profile-v1'))).toBeNull()
})
test('profile edits preserve manual appearance and archives retain their 20-message bound',async({page})=>{
 await fixture(page);await signIn(page);await page.getByRole('button',{name:'Skip remaining',exact:true}).click();await page.evaluate(()=>sessionStorage.setItem('ayu-appearance','masculine'));await page.goto('http://localhost:5177/profile');await page.getByRole('button',{name:'Save changes',exact:true}).click();expect(await page.evaluate(()=>sessionStorage.getItem('ayu-appearance'))).toBe('masculine')
 const result=await page.evaluate(async()=>{const path='/src/features/profile/local-profile-store.ts';const store=await import(/* @vite-ignore */ path);const p={...store.newLocalProfile(),age:25,historyConsent:true};store.saveLocalThread(p,{id:'bounded',module:'mann',updatedAt:Date.now(),messages:Array.from({length:30},(_,i)=>({role:i%2?'assistant':'user',text:String(i)}))});return store.readLocalChats().find((r:{id:string})=>r.id==='bounded')});expect(result.messages).toHaveLength(20);expect(result.messages[0].text).toBe('10')
})
test('hosted adult context excludes identifying fields and isolates Mann clinical data',async({page})=>{
 await fixture(page);await signIn(page);await page.getByRole('button',{name:'Asthma',exact:true}).click();await page.getByRole('button',{name:'Next',exact:true}).click();await page.getByRole('button',{name:'Save profile',exact:true}).click()
 await page.route('**/api/dev/ayu/status',r=>r.fulfill({json:{enabled:true,profile:{id:'local',kind:'self',details:{}},llm:{provider:'gemini',tann:true,mann:true,remote:true,hostedProfileContext:true},voice:{enabled:false}}}))
 for(const module of ['tann','mann']){await page.goto('http://localhost:5177/'+(module==='mann'?'ayumann':''));await page.getByRole('button',{name:'Talk with Ayu'}).click();await page.getByRole('button',{name:'Open text chat',exact:true}).click();const sent=page.waitForRequest('**/api/dev/ayu/sessions/*/messages');await page.getByPlaceholder('Write a message…').fill('Explain a general example.');await page.getByRole('button',{name:'Send message',exact:true}).click();const body=(await sent).postDataJSON();expect(body.userProfileContext.age).toBe(28);for(const key of ['name','email','password','id'])expect(body.userProfileContext).not.toHaveProperty(key);if(module==='tann')expect(body.userProfileContext.conditions).toEqual(['Asthma']);else expect(Object.keys(body.userProfileContext).sort()).toEqual(['age','gender','healthConsent','language'])}
})


test('health consent can be withdrawn and sign-out preserves the saved profile',async({page})=>{
 await fixture(page);await signIn(page);await page.getByRole('button',{name:'Asthma',exact:true}).click();await page.getByRole('button',{name:'Next',exact:true}).click();await page.getByRole('button',{name:'Save profile',exact:true}).click()
 await page.goto('http://localhost:5177/profile');await page.getByLabel('Personalize AyuTann with my health profile').uncheck();await page.getByRole('button',{name:'Save changes',exact:true}).click()
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ayu-local-profile-v1')!));expect(saved.healthConsent).toBe(false);expect(saved.conditions).toEqual(['Asthma'])
 await page.getByRole('button',{name:'Sign out',exact:true}).click();await expect(page.getByRole('button',{name:'Sign in',exact:true})).toBeVisible();await page.reload();await expect(page.getByRole('button',{name:'Sign in',exact:true})).toBeVisible()
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ayu-local-profile-v1')!).conditions)).toEqual(['Asthma'])
 await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.getByRole('button',{name:'Continue as Priya',exact:true}).click();await expect(page.getByLabel('Personalize AyuTann with my health profile')).not.toBeChecked()
})
