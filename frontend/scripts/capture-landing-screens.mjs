// Captures local screenshots of both assistants and the appearance menu.
import { chromium } from '@playwright/test'
const browser = await chromium.launch({ channel: 'chrome' })
for (const [name, path, size] of [
 ['tann','/',{width:1366,height:768}],
 ['mann','/ayumann',{width:1366,height:768}],
 ['mobile-tann','/',{width:390,height:844}],
 ['mobile-mann','/ayumann',{width:390,height:844}],
 ['tablet','/ayumann',{width:768,height:1024}],
]) {
  const page = await browser.newPage({ viewport: size, reducedMotion: 'reduce' })
  page.on('pageerror', error => console.error('page error', error.message))
  await page.goto('http://localhost:5173'+path)
  await page.locator('[data-phase="resting"]').waitFor({timeout:12000})
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({path:'.reference/current-'+name+'.png',fullPage:true})
  console.log(name, await page.evaluate(() => ({width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,font:getComputedStyle(document.querySelector('h1')).fontFamily})))
  if (name === 'mann') {
    await page.getByRole('button', {name: /Change Ayu appearance/}).hover()
    await page.getByRole('button', {name: 'Switch to Feminine Ayu'}).click()
    await page.locator('[data-persona="feminine"]').waitFor()
    await page.screenshot({path:'.reference/current-feminine.png'})
  }
  await page.close()
}
await browser.close()
