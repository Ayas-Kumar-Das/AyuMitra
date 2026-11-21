// Captures local layout review screenshots across screen sizes and the medicine page.
import { chromium } from '@playwright/test'
const browser = await chromium.launch({ channel: 'chrome' })
for (const [name, path, width, height] of [
  ['wide','/',1920,1080], ['laptop','/ayumann',1280,720], ['landscape','/',844,390],
  ['zoom','/ayumann',640,450], ['phone','/',390,844], ['phone-mann','/ayumann',390,844],
  ['tablet','/ayumann',768,1024], ['form','/profile',390,844]
]) {
  const page = await browser.newPage({viewport:{width,height}, reducedMotion:'reduce'})
  await page.goto('http://localhost:5173'+path)
  await page.getByRole('heading',{level:1}).waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({path:'.reference/qa-'+name+'.png',fullPage:true})
  console.log(name, await page.evaluate(() => [document.documentElement.scrollWidth,document.documentElement.scrollHeight]))
  await page.close()
}
const page = await browser.newPage({viewport:{width:1366,height:768}})
await page.goto('http://localhost:5173/medicines')
await page.getByRole('searchbox').fill('paracetamol')
await page.getByText('2 matches', {exact:true}).waitFor({timeout:15000})
await page.screenshot({path:'.reference/qa-medicines.png',fullPage:true})
console.log('Live medicine matches rendered')
await browser.close()
