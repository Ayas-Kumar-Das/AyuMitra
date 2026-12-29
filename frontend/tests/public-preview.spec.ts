/** Exercises the public-mode UI against signed sessions with synthetic model replies. */
import { test, expect } from '@playwright/test';
// These layout checks exercise unsupported browsers; native speech has separate mocks.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true });
    Object.defineProperty(window, 'webkitSpeechRecognition', {
      value: undefined,
      configurable: true,
    });
  });
});

test('local and preview text-only chats share the supplied font and modal geometry', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/dev/ayu/status', (route) =>
    route.fulfill({
      json: {
        enabled: true,
        profile: { id: 'local', kind: 'self', details: { name: 'Visitor' } },
        llm: { provider: 'local', tann: true, mann: true, remote: false },
        voice: { enabled: false },
      },
    }),
  );
  await page.route('**/api/preview/ayu/status', async (route) => {
    const response = await route.fetch(),
      status = await response.json();
    await route.fulfill({
      response,
      json: {
        ...status,
        voice: { ...status.voice, stt: false, sttByModule: { tann: false, mann: false } },
      },
    });
  });
  await page.route('**/api/dev/ayu/sessions', (route) =>
    route.fulfill({
      json: {
        id: crypto.randomUUID(),
        module: 'tann',
        profileId: 'local',
        mode: 'temporary',
        expiresAt: new Date(Date.now() + 1200000).toISOString(),
      },
    }),
  );
  await page.route('**/api/dev/ayu/sessions/*/end', (route) =>
    route.fulfill({ json: { status: 'ended' } }),
  );
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    const layouts = [];
    for (const [mode, port] of [
      ['local', 5177],
      ['preview', 5178],
    ] as const) {
      await page.goto('http://localhost:' + port + '/');

      await page.getByRole('button', { name: 'Open text chat', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'AyuTann', exact: true });
      await expect(dialog.getByPlaceholder('Write a message…')).toBeVisible();
      expect(
        await page.evaluate(async () => {
          await document.fonts.ready;
          return document.fonts.check('16px "The Seasons"');
        }),
      ).toBe(true);
      await expect(dialog.getByRole('button', { name: 'Voice chat', exact: true })).toHaveCount(0);
      layouts.push({
        dialog: await dialog.boundingBox(),
        composer: await dialog.locator('.input-capsule').boundingBox(),
      });
      await page.screenshot({
        path: info.outputPath('parity-' + mode + '-' + viewport.width + '.png'),
      });
      await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    }
    for (const part of ['dialog', 'composer'] as const)
      for (const dimension of ['x', 'y', 'width', 'height'] as const) {
        expect(
          Math.abs(layouts[0][part]![dimension] - layouts[1][part]![dimension]),
        ).toBeLessThanOrEqual(1);
      }
  }
});

test('preview text chat works without account auth and sends bounded verified history', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const route of ['/', '/ayumann', '/profile', '/medicines']) {
    await page.goto('http://localhost:5178' + route);
    await expect(page.locator('main')).toBeVisible();
    await page.reload();
    await expect(page.locator('main')).toBeVisible();
  }
  for (const route of ['/', '/ayumann']) {
    await page.goto('http://localhost:5178' + route);
    await page.getByRole('button', { name: 'Open text chat', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Allow external processing', { exact: true })).toHaveCount(0);
    await expect(
      page.getByText('This public demo sends messages to an AI provider.', { exact: false }),
    ).toHaveCount(0);
    for (const [index, text] of [
      'Explain a general health example.',
      'Explain that more simply.',
    ].entries()) {
      const request = page.waitForRequest('**/api/preview/ayu/sessions/*/messages');
      await page.getByPlaceholder('Write a message…').fill(text);
      await page.getByRole('button', { name: 'Send message', exact: true }).click();
      const body = (await request).postDataJSON();
      expect(body.externalConsent).toBe(true);
      expect(body.recentHistory).toHaveLength(index * 2);
      if (index) expect(body.historyReceipt).toBeTruthy();
      await expect(
        page
          .getByText(index ? 'Synthetic preview follow-up.' : 'Synthetic preview first turn.', {
            exact: true,
          })
          .first(),
      ).toBeVisible();
    }
    await expect(page.getByRole('button', { name: 'Dictation, coming soon' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Voice chat', exact: true })).toBeVisible();
    await page.screenshot({
      path: info.outputPath(route === '/' ? 'preview-tann.png' : 'preview-mann.png'),
    });
    if (route === '/ayumann') {
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.getByLabel('Allow external processing', { exact: true })).toHaveCount(0);
      await page.screenshot({ path: info.outputPath('preview-mobile.png') });
    }
    await page.getByRole('button', { name: 'Close', exact: true }).click();
  }
});

test('preview profile export, safe medicine links and root recovery boundary remain usable', async ({
  page,
}) => {
  await page.goto('http://localhost:5178/profile');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic reader');
  await page.getByLabel('Age', { exact: true }).fill('28');
  await page.getByRole('tab', { name: 'Privacy & Exports' }).click();
  await expect(page.getByLabel('Use my health profile in AyuTann answers')).not.toBeChecked();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a copy of my data', exact: true }).click();
  expect((await download).suggestedFilename()).toBe('ayumitra-my-data.json');
  const pdf = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download summary for doctor', exact: true }).click();
  expect((await pdf).suggestedFilename()).toBe('ayumitra-summary.pdf');
  await page.route('**/api/medicines/everyday', (r) => r.fulfill({ json: { groups: [] } }));
  await page.route('**/api/medicines/suggest?*', (r) =>
    r.fulfill({
      json: {
        results: [
          { key: 'paracetamol', name: 'Paracetamol', category: 'Pain relief', brandCount: 1 },
        ],
        fuzzy: false,
      },
    }),
  );
  await page.route('**/api/medicines/generic?*', (r) =>
    r.fulfill({
      json: {
        medicine: {
          key: 'paracetamol',
          name: 'Paracetamol',
          ingredients: ['Paracetamol'],
          category: 'Pain relief',
          uses: ['Fever'],
          howItWorks: null,
          howToTake: [],
          foodTiming: null,
          foodNote: null,
          sideEffects: [],
          seriousSigns: null,
          warnings: {},
          strengths: [],
          forms: [],
          habitForming: false,
          brandCount: 1,
          brands: [],
          imageUrl: null,
          sources: [],
        },
      },
    }),
  );
  await page.goto('http://localhost:5178/medicines');
  await page
    .getByRole('combobox', { name: 'Search medicines by brand or generic name' })
    .fill('para');
  await page
    .getByRole('combobox', { name: 'Search medicines by brand or generic name' })
    .press('Enter');
  await expect(page.getByRole('heading', { name: 'Commonly used for', exact: true })).toBeVisible();
  const safe = await page.evaluate(async () => {
    const module = '/src/services/safe-web-url.ts';
    const { safeWebUrl } = await import(module);
    return [
      safeWebUrl('javascript:alert(1)'),
      safeWebUrl('data:text/html,test'),
      safeWebUrl('https://www.nhs.uk/medicines/'),
    ];
  });
  expect(safe).toEqual([null, null, 'https://www.nhs.uk/medicines/']);
  await page.evaluate(async () => {
    const reactModule = await import('/node_modules/.vite/deps/react.js' as string);
    const React = reactModule.default ?? reactModule;
    const rootModule = await import('/node_modules/.vite/deps/react-dom_client.js' as string);
    const { createRoot } = rootModule.default ?? rootModule;
    const module = '/src/components/AppErrorBoundary.tsx';
    const { AppErrorBoundary } = await import(module);
    const target = document.createElement('div');
    target.id = 'test-recovery';
    document.body.append(target);
    function Broken(): never {
      throw new Error('Synthetic rendering failure');
    }
    createRoot(target).render(
      React.createElement(AppErrorBoundary, null, React.createElement(Broken)),
    );
  });
  await expect(page.getByRole('button', { name: 'Reload page', exact: true })).toBeVisible();
});

test('both hero scenes have one clean voice pill and no starter chips', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 });
    for (const route of ['/', '/ayumann']) {
      await page.goto('http://localhost:5178' + route);
      await expect(page.locator('.hero[data-phase="resting"]')).toBeVisible();
      const voice = page.getByRole('button', { name: 'Tap to Speak', exact: true });
      await expect(voice).toHaveCount(1);
      await expect(voice).toContainText('Tap to Speak');
      await expect(page.locator('.voice-starters')).toHaveCount(0);
      expect(await voice.evaluate((node) => getComputedStyle(node, '::before').content)).toBe(
        'none',
      );
      expect(await voice.evaluate((node) => node.closest('[data-tooltip]'))).toBeNull();
      const box = (await voice.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      const switchBox = (await page.locator('.hero-controls .other-action').boundingBox())!;
      const chatBox = (await page
        .getByRole('button', { name: 'Open text chat', exact: true })
        .boundingBox())!;
      expect(
        switchBox.y + switchBox.height <= chatBox.y || switchBox.x + switchBox.width <= chatBox.x,
      ).toBe(true);
      await voice.hover();
      await page.waitForTimeout(200);
      await expect(page.getByRole('tooltip')).toHaveCount(0);
      await page.screenshot({
        path: info.outputPath('hero-' + (route === '/' ? 'tann' : 'mann') + '-' + width + '.png'),
      });
    }
  }
});
