/** Checks compiled styles, asset loading and live scene motion using local UI fixtures.
 * Zoom equivalents adjust CSS viewport and pixel density; no hosted providers are contacted.
 */
import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
const directory=fileURLToPath(new URL('../../work/tailwind-migration/runtime/',import.meta.url))
await mkdir(directory,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
const results={production:[],zoom:[],motion:[],errors:[],missingAssets:[]}
for(const [scale,width,height] of [[1,1440,900],[1.25,1152,720],[2,720,450]]){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:scale,reducedMotion:'reduce'})
  page.on('pageerror',error=>results.errors.push(error.message))
  page.on('console',message=>{if(message.type()==='error')results.errors.push(message.text())})
  page.on('response',response=>{if(response.status()>=400&&!response.url().includes('/api/'))results.missingAssets.push({url:response.url(),status:response.status()})})
  await page.route('**/api/**',route=>route.fulfill({json:{}}))
  for(const route of ['/','/ayumann','/profile','/medicines']){
    await page.goto('http://localhost:5182'+route)
    await page.locator('h1').waitFor()
    if(route==='/'||route==='/ayumann')await page.locator('.hero[data-phase="resting"]').waitFor()
    await page.evaluate(()=>document.fonts.ready)
    const data=await page.evaluate(()=>({
      viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,
      background:getComputedStyle(document.querySelector('.site-header')).backgroundColor,
      heading:getComputedStyle(document.querySelector('h1')).fontSize,
      font:getComputedStyle(document.querySelector('h1')).fontFamily,
      action:document.querySelector('.talk-trigger')?.getBoundingClientRect().toJSON(),
      stylesheets:[...document.styleSheets].map(s=>s.href).filter(Boolean),
    }))
    if(data.scrollWidth>width||data.background!=='rgba(0, 0, 0, 0)')throw Error('Production layout regression at '+route+' '+scale)
    if(data.action&&(data.action.x<0||data.action.right>width))throw Error('Off-screen action at '+route+' '+scale)
    const entry={scale,route,...data};results.production.push(entry)
    if(scale!==1)results.zoom.push(entry)
    await page.screenshot({path:directory+`production-${scale}-${route.replaceAll('/','')||'tann'}.png`})
  }
  await page.close()
}
const live=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'})
await live.route('**/api/**',route=>route.fulfill({json:{
  enabled:true,authRequired:false,persistent:false,profile:{id:'fixture',kind:'self',details:{name:'Preview'}},
  llm:{tann:true,mann:true,remote:false,provider:'fixture'},
  rag:{ready:false,count:0,passages:0,vectors:0,documentVectors:0,method:'fixture'},
  voice:{enabled:false,stt:false,localStt:false,edge:false,browserPlayback:false},
}}))
await live.goto('http://localhost:5177/ayumann')
await live.locator('.hero[data-phase="resting"]').waitFor()
const ring=live.locator('.rings')
const before=await ring.evaluate(el=>getComputedStyle(el).transform)
await live.waitForTimeout(350)
const after=await ring.evaluate(el=>({transform:getComputedStyle(el).transform,animation:getComputedStyle(el).animation}))
if(before===after.transform)throw Error('Live ring drift did not advance')
results.motion.push({state:'live',before,...after})
await live.getByRole('button',{name:'About',exact:true}).click()
results.motion.push({state:'obscured',animation:await ring.evaluate(el=>getComputedStyle(el).animationPlayState)})
await live.getByRole('button',{name:'Close',exact:true}).click()
await live.emulateMedia({reducedMotion:'reduce'})
results.motion.push({state:'reduced',duration:await ring.evaluate(el=>getComputedStyle(el).animationDuration)})
await writeFile(directory+'report.json',JSON.stringify(results,null,2))
await browser.close()
console.log(JSON.stringify({production:results.production.length,zoom:results.zoom.length,motion:results.motion,errors:results.errors,missingAssets:results.missingAssets},null,2))
