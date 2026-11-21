import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const resting = (page: Page) => page.locator('.hero[data-phase="resting"]')
async function openTalk(page: Page) {
  await expect(resting(page)).toBeVisible()
  await page.getByRole('button', { name: 'Talk with Ayu' }).click()
  await expect(page.getByRole('button', { name: 'Voice chat, coming soon' })).toBeDisabled()
  await page.getByRole('button', { name: 'Open text chat' }).click()
}

test('default route plays its entrance and both module routes survive a reload', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.hero')).toHaveAttribute('data-phase', 'entering')
  await expect(resting(page)).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Namaste.*Mitra!/)
  await expect(page.getByRole('contentinfo').getByRole('button', { name: 'Urgent help' })).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: 'AyuMann' }).click()
  await expect(page).toHaveURL(/ayumann$/)
  await expect(resting(page)).toHaveClass(/hero--mann/)
  await page.reload()
  await expect(resting(page)).toHaveClass(/hero--mann/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/I Listen.*I Don't.*Judge/)
})

test('rapid module requests keep the last destination', async ({ page }) => {
  await page.setViewportSize({ width: 850, height: 660 })
  await page.goto('/')
  await expect(resting(page)).toBeVisible()
  await page.getByRole('main').getByRole('link', {name:'AyuMann'}).click()
  await expect(page.locator('.hero')).toHaveAttribute('data-phase','exiting')
  await page.evaluate(()=>{history.pushState({},'', '/');dispatchEvent(new PopStateEvent('popstate'))})
  await expect(resting(page)).toHaveClass(/hero--tann/)

})

test('hover and keyboard select synchronized appearances', async ({ page }) => {
  await page.goto('/ayumann')
  await expect(resting(page)).toBeVisible()
  const head = page.getByRole('button', { name: /Change Ayu appearance/ })
  await head.hover()
  await page.getByRole('button', { name: 'Switch to Feminine Ayu' }).click()
  await expect(resting(page).locator('.avatar-box')).toHaveAttribute('data-persona', 'feminine')
  await expect(page.locator('.rings')).toHaveAttribute('src', /rings-brown\.png/)
  await head.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Switch to Masculine Ayu' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(resting(page).locator('.avatar-box')).toHaveAttribute('data-persona', 'masculine')
  await expect(page.locator('.rings')).toHaveAttribute('src', /blue/)
})

test('touch selection and compact layouts keep both actions inside the viewport', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 640 }, reducedMotion: 'reduce', baseURL })
  const page = await ctx.newPage()
  for (const path of ['/', '/ayumann']) {
    await page.goto(path)
    await expect(resting(page)).toBeVisible()
    const chat = page.getByRole('button', { name: 'Talk with Ayu' })
    const box = await chat.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(320)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  }
  await page.getByRole('button', { name: /Change Ayu appearance/ }).tap()
  await expect(page.locator('.avatar-choice')).toHaveCount(1)
  await page.getByRole('button', { name: 'Switch to Feminine Ayu' }).tap()
  await expect(resting(page).locator('.avatar-box')).toHaveAttribute('data-persona', 'feminine')
  await page.reload()
  await expect(resting(page).locator('.avatar-box')).toHaveAttribute('data-persona', 'feminine')
  await ctx.close()
})

test('visitor access, motion preference, public urgent guidance and focus return', async ({ page }) => {
  await page.goto('/profile')
  await expect(page.getByLabel('Animation')).toHaveCount(0)
  await page.evaluate(()=>localStorage.setItem('ayu-motion','off'))
  await page.goto('/')
  await expect(resting(page)).toBeVisible()
  await expect(page.locator('.site-shell')).toHaveAttribute('data-motion-off', 'true')
  const urgent = page.getByRole('button', { name: 'Urgent help', exact: true })
  await urgent.click()
  await expect(page.getByRole('dialog')).toContainText(/call emergency services/i)
  await page.keyboard.press('Escape')
  await expect(urgent).toBeFocused()
  await openTalk(page)
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Sign in to AyuMitra')
  await expect(page.getByRole('heading', { name: 'Sign in to AyuMitra' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Talk with Ayu' })).toBeFocused()
})

test('patient medicine guides hide catalog noise and recover from errors and empty results', async ({ page }) => {
  let calls = 0
  await page.route('**/api/medicines/search?*', async route => {
    if (++calls === 1) return route.fulfill({ status: 503, json: { error: 'Medicine search is temporarily unavailable.' } })
    const q = new URL(route.request().url()).searchParams.get('q')
    await route.fulfill({ json: { results: q?.toLowerCase().startsWith('para') ? [
      { id: 10, name: 'Paracetamol', uses:'Helps ease pain and fever.',sideEffects:['Side effects are uncommon.'],precautions:'Check other products for the same ingredient.',sourceUrl:'https://www.nhs.uk/medicines/paracetamol-for-adults/',manufacturer: 'Catalog manufacturer', salt_composition: 'Catalog composition', pack_size: 'Catalog pack', price: '20.00' },
    ] : [] } })
  })
  await page.goto('/medicines')
  await expect(page.getByRole('heading', { name: 'Medicines', exact: true })).toBeVisible()
  await page.getByRole('searchbox').fill('  para  ')
  await expect(page.getByRole('alert')).toHaveText('Medicine search is temporarily unavailable.')
  await page.getByRole('button', { name: 'Retry' }).click()
  await page.getByRole('searchbox').click()
  await expect(page.getByLabel('Medicine suggestions')).toBeVisible()
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByRole('heading', { name: 'Paracetamol' })).toBeVisible()
  await expect(page.getByText('Helps ease pain and fever.')).toBeVisible()
  await expect(page.getByText('Side effects are uncommon.')).toBeVisible()
  await expect(page.getByText('Check other products for the same ingredient.')).toBeVisible()
  await expect(page.getByText('Catalog composition')).toHaveCount(0)
  await expect(page.getByText('Catalog manufacturer')).toHaveCount(0)
  await expect(page.locator('.medicine-price')).toHaveCount(0)
  await expect(page.getByRole('link',{name:'Official medicine reference'})).toHaveAttribute('rel','noopener noreferrer')
  await page.getByRole('searchbox').fill('unmatched')
  await expect(page.getByRole('status')).toContainText('No matches')
})

test('key guest surfaces pass automated WCAG A/AA checks', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const path of ['/', '/ayumann', '/medicines', '/profile']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect((await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()).violations,
      'Violations on ' + path).toEqual([])
  }
})
