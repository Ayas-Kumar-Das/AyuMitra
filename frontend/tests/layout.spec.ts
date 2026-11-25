/** Protects the user's transparent navigation and practical mobile menu behavior. */
import { expect, test } from '@playwright/test'

test('Tann mockup keeps a shared left edge, one action row and transparent profile',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.setViewportSize({width:1366,height:768})
  await page.goto('/')
  await expect(page.locator('.hero[data-phase="resting"]')).toBeVisible()
  for(const selector of ['.hero-title-left','.hero-intro','.hero-controls']){
    expect((await page.locator(selector).boundingBox())!.x).toBeCloseTo(1366*.055,0)
  }
  const paragraph=await page.locator('.hero-intro').boundingBox()
  expect(paragraph!.y).toBeGreaterThan(768*.34)
  const other=await page.getByRole('link',{name:'AyuMann',exact:true}).boundingBox()
  const talk=await page.getByRole('button',{name:'Open text chat'}).boundingBox()
  expect(other!.y).toBeCloseTo(talk!.y,0)
  const voice=await page.getByRole('button',{name:'Open voice chat'}).boundingBox()
  expect([other!.height,talk!.height,voice!.height]).toEqual([44,44,44])
  expect(voice!.y).toBeCloseTo(talk!.y,0)
  const profile=page.getByRole('link',{name:'Profile',exact:true})
  const profileBounds=await profile.boundingBox()
  expect([profileBounds!.width,profileBounds!.height]).toEqual([40,40])
  expect(await page.getByRole('link',{name:'Profile',exact:true}).evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)')
  await profile.hover()
  const tooltip=page.getByRole('tooltip')
  await expect(tooltip).toHaveText('Profile')
  const tipBounds=await tooltip.boundingBox()
  expect(tipBounds!.x+tipBounds!.width/2).toBeCloseTo(profileBounds!.x+20,0)

  expect(talk!.x-other!.x-other!.width).toBeCloseTo(12,0)
})

test('navigation remains transparent on every public route and the compact menu stays on screen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const width of [320, 375, 430, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    for (const route of ['/', '/ayumann', '/medicines', '/profile']) {
      await page.goto(route)
      const header = page.getByRole('banner')
      await expect(header).toBeVisible()
      expect(await header.evaluate(el => ({ background: getComputedStyle(el).backgroundColor, border: getComputedStyle(el).borderBottomWidth })))
        .toEqual({ background: 'rgba(0, 0, 0, 0)', border: '0px' })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
    if (width <= 940) {
      const menu = page.getByRole('button', { name: 'Open menu' })
      await menu.click()
      const profile = page.getByRole('link', { name: 'Profile', exact: true })
      await expect(profile).toBeVisible()
      const box = await profile.boundingBox()
      expect(box!.x).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width).toBeLessThanOrEqual(width)
      await page.keyboard.press('Escape')
      await expect(menu).toBeFocused()
      await expect(menu).toHaveAttribute('aria-expanded', 'false')
    }
  }
})
