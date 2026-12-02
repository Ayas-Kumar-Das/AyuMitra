/** Delays local readiness to protect usable startup controls without pretending services are healthy. */
import { expect, test } from '@playwright/test';

test('local voice remains available during startup and a failed check is recoverable', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  let ready = false;
  await page.route('**/api/dev/ayu/status', async (route) => {
    if (!ready) {
      await waiting;
      return route.fulfill({
        status: 503,
        json: { error: { message: 'Synthetic startup delay' } },
      });
    }
    await route.fulfill({
      json: {
        enabled: true,
        profile: { id: 'local', kind: 'self', details: { name: 'Visitor' } },
        llm: { tann: true, mann: true, remote: false },
        voice: { enabled: true, stt: false, localStt: false, edge: false, browserPlayback: true },
      },
    });
  });
  await page.route('**/api/dev/ayu/sessions', (route) =>
    route.fulfill({
      json: {
        id: 'startup',
        module: 'tann',
        profileId: 'local',
        mode: 'temporary',
        expiresAt: new Date(Date.now() + 1800000).toISOString(),
      },
    }),
  );
  await page.goto('http://localhost:5177/');
  await expect(page.locator('.hero[data-phase="resting"]')).toBeVisible();

  const voice = page.getByRole('button', { name: 'Tap to Speak', exact: true });
  await expect(voice).toBeEnabled();
  await expect(page.getByText(/coming soon/i)).toHaveCount(0);
  await voice.click();
  await expect(page.locator('dialog.chat-workspace')).toBeVisible();
  await expect(page.getByText('Connecting voice chat…')).toBeVisible();
  release();
  await expect(page.getByText('Chat is temporarily unavailable. Try again.')).toBeVisible();
  ready = true;

  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.locator('.voice-stage')).toBeVisible();
  await expect(page.getByRole('button', { name: 'End voice call' })).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('.site-shell')).toHaveAttribute('data-motion-off', 'false');
  const workspace = page.locator('dialog.chat-workspace');
  const closesWithMotion = await workspace.evaluate((dialog) => {
    dialog.querySelector<HTMLButtonElement>('[aria-label=Close]')?.click();
    return new Promise<boolean>((resolve) =>
      requestAnimationFrame(() => resolve(dialog.classList.contains('chat-closing'))),
    );
  });
  expect(closesWithMotion).toBe(true);
  await expect(workspace).toHaveCount(0);
});
