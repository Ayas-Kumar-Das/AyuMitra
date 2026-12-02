/** Protects the user's transparent navigation and practical mobile menu behavior. */
import { expect, test } from '@playwright/test';

test('Tann mockup keeps a shared left edge, one action row and transparent profile', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.locator('.hero[data-phase="resting"]')).toBeVisible();
  for (const selector of ['.hero-title-left', '.hero-intro', '.hero-controls']) {
    expect((await page.locator(selector).boundingBox())!.x).toBeCloseTo(1366 * 0.055, 0);
  }
  const paragraph = await page.locator('.hero-intro').boundingBox();
  expect(paragraph!.y).toBeGreaterThan(768 * 0.34);
  const other = await page.getByRole('link', { name: 'AyuMann', exact: true }).boundingBox();
  const talk = await page.getByRole('button', { name: 'Open text chat' }).boundingBox();
  expect(other!.y).toBeCloseTo(talk!.y, 0);
  const voice = await page.getByRole('button', { name: 'Tap to Speak' }).boundingBox();
  expect([other!.height, talk!.height, voice!.height]).toEqual([44, 44, 44]);
  expect(voice!.y).toBeCloseTo(talk!.y, 0);
  const profile = page.getByRole('link', { name: 'Profile', exact: true });
  const profileBounds = await profile.boundingBox();
  expect([profileBounds!.width, profileBounds!.height]).toEqual([40, 40]);
  expect(
    await page
      .getByRole('link', { name: 'Profile', exact: true })
      .evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe('rgba(0, 0, 0, 0)');
  await profile.hover();
  const tooltip = page.getByRole('tooltip');
  await expect(tooltip).toHaveText('Profile');
  const tipBounds = await tooltip.boundingBox();
  expect(tipBounds!.x + tipBounds!.width / 2).toBeCloseTo(profileBounds!.x + 20, 0);

  expect(talk!.x - other!.x - other!.width).toBeCloseTo(12, 0);
});

test('navigation is transparent on wider screens, solid with a bottom tab bar on phones, and menus stay on screen', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [320, 375, 430, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ['/', '/ayumann', '/medicines', '/profile']) {
      await page.goto(route);
      const header = page.getByRole('banner');
      await expect(header).toBeVisible();
      const style = await header.evaluate((el) => ({
        background: getComputedStyle(el).backgroundColor,
        border: getComputedStyle(el).borderBottomWidth,
      }));
      if (width <= 760) {
        // Phones: a solid bar so content never shows through while scrolling.
        expect(style.background).not.toBe('rgba(0, 0, 0, 0)');
        await expect(page.locator('.mobile-tabbar')).toBeVisible();
      } else {
        expect(style).toEqual({ background: 'rgba(0, 0, 0, 0)', border: '0px' });
        await expect(page.locator('.mobile-tabbar')).toBeHidden();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    if (width <= 760) {
      // The tab bar reaches Profile directly and the More sheet holds the rest.
      const profile = page
        .locator('.mobile-tabbar')
        .getByRole('link', { name: 'Profile', exact: true });
      const box = await profile.boundingBox();
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      const more = page.getByRole('button', { name: 'More' });
      await more.click();
      await expect(
        page.getByRole('dialog', { name: 'More' }).getByRole('button', { name: 'FAQs' }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(more).toBeFocused();
    } else if (width <= 940) {
      const menu = page.getByRole('button', { name: 'Open menu' });
      await menu.click();
      const profile = page.getByRole('link', { name: 'Profile', exact: true });
      await expect(profile).toBeVisible();
      const box = await profile.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      await page.keyboard.press('Escape');
      await expect(menu).toBeFocused();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
    }
  }
});
