/** Exercises the public-mode UI against signed sessions with synthetic model replies. */
import {test,expect} from '@playwright/test'

test('preview text chat works without account auth and sends bounded verified history',async({page},info)=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  for(const route of ['/','/ayumann','/profile','/medicines']){
    await page.goto('http://localhost:5178'+route);await expect(page.locator('main')).toBeVisible();await page.reload();await expect(page.locator('main')).toBeVisible()
  }
  for(const route of ['/','/ayumann']){
    await page.goto('http://localhost:5178'+route)
    await page.getByRole('button',{name:'Talk with Ayu'}).click();await page.getByRole('button',{name:'Open text chat',exact:true}).click()
    await expect(page.getByRole('button',{name:'Sign in',exact:true})).toHaveCount(0)
    await expect(page.getByLabel('Allow external processing',{exact:true})).not.toBeChecked()
    await page.getByLabel('Allow external processing',{exact:true}).check()
    for(const [index,text] of ['Explain a general health example.','Explain that more simply.'].entries()){
      const request=page.waitForRequest('**/api/preview/ayu/sessions/*/messages')
      await page.getByPlaceholder('Write a message…').fill(text);await page.getByRole('button',{name:'Send message',exact:true}).click()
      const body=(await request).postDataJSON();expect(body.recentHistory).toHaveLength(index*2);if(index)expect(body.historyReceipt).toBeTruthy()
      await expect(page.getByText(index?'Synthetic preview follow-up.':'Synthetic preview first turn.',{exact:true}).first()).toBeVisible()
    }
    await expect(page.getByRole('button',{name:'Dictation, coming soon'})).toBeDisabled()
    await page.screenshot({path:info.outputPath(route==='/'?'preview-tann.png':'preview-mann.png')})
    if(route==='/ayumann'){
      await page.setViewportSize({width:390,height:844})
      await expect(page.getByLabel('Allow external processing',{exact:true})).toBeVisible()
      await page.screenshot({path:info.outputPath('preview-mobile.png')})
    }
    await page.getByRole('button',{name:'Close',exact:true}).click()
  }
})

test('preview profile export, safe medicine links and root recovery boundary remain usable',async({page})=>{
  await page.goto('http://localhost:5178/profile')
  await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.getByRole('button',{name:'Continue as Test User'}).click()
  await page.getByLabel('Age',{exact:true}).fill('30');await page.getByRole('button',{name:'Next',exact:true}).click();await page.getByRole('button',{name:'Next',exact:true}).click()
  await page.getByLabel('Personalize AyuTann with my health profile').uncheck();await page.getByRole('button',{name:'Save profile',exact:true}).click()
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Download Data (JSON)',exact:true}).click();expect((await download).suggestedFilename()).toBe('ayumitra-health-summary.json')
  const pdf=page.waitForEvent('download');await page.getByRole('button',{name:'Download Health Summary (FHIR PDF)',exact:true}).click();expect((await pdf).suggestedFilename()).toBe('ayumitra-fhir-health-summary.pdf')
  await page.goto('http://localhost:5178/medicines');await page.getByRole('searchbox').fill('para');await page.getByRole('searchbox').press('Enter');await expect(page.getByRole('heading',{name:'What it is used for',exact:true})).toBeVisible()
  const safe=await page.evaluate(async()=>{const module='/src/services/safe-web-url.ts';const {safeWebUrl}=await import(module);return [safeWebUrl('javascript:alert(1)'),safeWebUrl('data:text/html,test'),safeWebUrl('https://www.nhs.uk/medicines/')]});expect(safe).toEqual([null,null,'https://www.nhs.uk/medicines/'])
  await page.evaluate(async()=>{
    const reactModule=await import('/node_modules/.vite/deps/react.js' as string);const React=reactModule.default??reactModule;const rootModule=await import('/node_modules/.vite/deps/react-dom_client.js' as string);const {createRoot}=rootModule.default??rootModule;const module='/src/components/AppErrorBoundary.tsx';const {AppErrorBoundary}=await import(module)
    const target=document.createElement('div');target.id='test-recovery';document.body.append(target)
    function Broken():never{throw new Error('Synthetic rendering failure')}
    createRoot(target).render(React.createElement(AppErrorBoundary,null,React.createElement(Broken)))
  })
  await expect(page.getByRole('button',{name:'Reload page',exact:true})).toBeVisible()
})
