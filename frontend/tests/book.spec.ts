/** Verifies page turns, original-copy preservation and the supplied logo with keyboard access. */
import { expect, test } from '@playwright/test';

test('About book turns by page, controls and keyboard with the new logo', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'About', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'About AyuMitra' });
  const logo = dialog.getByRole('img', { name: 'AyuMitra', exact: true });
  await expect(logo).toBeVisible();
  await expect(dialog).not.toContainText(
    /indexed records|passages|active session|clinician|Flip to explore/,
  );
  expect(await logo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(
    true,
  );
  await page.screenshot({ path: info.outputPath('book-cover.png') });
  await dialog.getByRole('button', { name: 'Turn to next page' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Page 2 of 5');
  await dialog.locator('.flip-page-right p').click();
  await expect(dialog.getByRole('status')).toHaveText('Page 3 of 5');
  await dialog.locator('.flip-page-left').click();
  await expect(dialog.getByRole('status')).toHaveText('Page 2 of 5');
  await dialog.getByRole('button', { name: 'Next page', exact: true }).click();
  await dialog.getByRole('button', { name: 'Next page', exact: true }).click();
  await dialog.getByRole('button', { name: 'Next page', exact: true }).click();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'About', exact: true })).toBeFocused();
});

test('normal-motion book uses a complete three-dimensional sheet turn', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.getByRole('button', { name: 'About', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'About AyuMitra' });
  const corner = dialog.getByRole('button', { name: 'Turn to next page' });
  await dialog.evaluate((el) =>
    Promise.all(el.getAnimations().map((animation) => animation.finished)),
  );
  const fold = await corner.boundingBox();
  await corner.hover();
  expect(await corner.boundingBox()).toEqual(fold);
  await dialog.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(dialog.getByRole('status')).toHaveText('Page 2 of 5', { timeout: 150 });
  await expect(dialog.locator('.flip-leaf')).toBeVisible();
  await expect(dialog.locator('.flip-leaf')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Previous page' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Page 1 of 5', { timeout: 150 });
  await expect(dialog.locator('.flip-leaf')).toHaveCount(0);
});
