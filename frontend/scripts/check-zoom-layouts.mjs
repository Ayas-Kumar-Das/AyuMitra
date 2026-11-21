// Checks local layouts at larger text sizes and saves screenshots for review.
import { chromium } from '@playwright/test'
const browser = await chromium.launch({channel:'chrome'})
const scenarios = [
  ['landscape', '/', {width:844,height:390}, 100],
  ['zoom-tann', '/', {width:683,height:550}, 160],
  ['zoom-mann', '/ayumann', {width:683,height:550}, 160],
  ['large-type-tann', '/', {width:320,height:640}, 200],
  ['large-type-mann', '/ayumann', {width:320,height:640}, 200],
]
for (const [name, path, viewport, scale] of scenarios) {
  const page=await browser.newPage({ viewport, reducedMotion:'reduce' })
  await page.goto('http://localhost:5173'+path)
  await page.locator('[data-phase="resting"]').waitFor()
  await page.evaluate(scale=>document.documentElement.style.fontSize=scale+'%',scale)
  console.log(name, await page.evaluate(() => {
    const talk = document.querySelector('.talk-trigger').getBoundingClientRect()
    const footer = document.querySelector('.hero-footer').getBoundingClientRect()
    return {x:talk.x,right:talk.right, bottom:talk.bottom, footerY:footer.y,width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight}
  }))
  await page.screenshot({path:'.reference/final-'+name+'.png',fullPage:true})
  await page.close()
}
await browser.close()
