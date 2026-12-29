/** Regression checks for direct hero controls, transient uploads and signed preview recovery. */
import { test, expect, type Page } from '@playwright/test';
import { jsPDF } from 'jspdf';
async function chatFixture(page: Page, preview = false) {
  const base = preview ? 'preview' : 'dev';
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/' + base + '/ayu/status', (r) =>
    r.fulfill({
      json: {
        enabled: true,
        profile: { id: 'local', kind: 'self', details: {} },
        llm: { tann: true, mann: true, provider: 'gemini', remote: true },
        voice: { enabled: false },
      },
    }),
  );
  await page.route('**/api/' + base + '/ayu/sessions', (r) =>
    r.fulfill({
      json: {
        id: 'old-session',
        module: 'tann',
        profileId: 'local',
        mode: 'temporary',
        expiresAt: new Date(Date.now() + 1200000).toISOString(),
      },
    }),
  );
  await page.goto('http://localhost:' + (preview ? '5178' : '5177') + '/');
  await page.getByRole('button', { name: 'Open text chat', exact: true }).click();
}
test('custom hero tooltips, supplied artwork and favicon replace native titles', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.hero[data-phase="resting"]')).toBeVisible();
  await expect(page.locator('.switch-button-art img')).toHaveAttribute(
    'src',
    /ayumann-button(?:-[\w-]+)?\.png$/,
  );
  // Every icon the page names must really be there, not the app page in its place.
  const icons = await page
    .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href));
  expect(icons).toHaveLength(4);
  for (const icon of icons)
    expect((await page.request.get(icon)).headers()['content-type']).toMatch(/^image\//);
  await page.getByRole('button', { name: 'Open text chat', exact: true }).hover();
  await expect(page.getByRole('tooltip')).toHaveText('Chat with AyuTann');
  await expect(page.locator('[title]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('hero-desktop.png') });
  await page.goto('/ayumann');
  await expect(page.locator('.hero[data-phase="resting"]')).toBeVisible();
  await expect(page.locator('.switch-button-art img')).toHaveAttribute(
    'src',
    /ayutann-button(?:-[\w-]+)?\.png$/,
  );
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({ path: info.outputPath('hero-phone.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});
test('image and PDF attachments are removable and travel with only their selected turn', async ({
  page,
}, info) => {
  const bodies: any[] = [];
  await page.route('**/api/dev/ayu/sessions/*/messages', async (r) => {
    bodies.push(r.request().postDataJSON());
    await r.fulfill({
      contentType: 'application/x-ndjson',
      body:
        JSON.stringify({
          reply: { text: 'Synthetic attachment answer.', status: 'complete', language: 'en' },
        }) + '\n',
    });
  });
  await chatFixture(page);
  await page.getByRole('button', { name: 'Attachment options' }).hover();
  await expect(page.getByRole('tooltip')).toContainText('Attachment options');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Attachment options' }).click();
  await page.getByRole('button', { name: /^Image/ }).click();
  await (
    await chooser
  ).setFiles({
    name: 'synthetic.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  await expect(page.getByRole('button', { name: 'Remove attachment synthetic.png' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove attachment synthetic.png' }).click();
  await expect(page.locator('.attachment-previews')).toHaveCount(0);
  const pdf = new jsPDF();
  pdf.text('Synthetic public education excerpt.', 10, 10);
  await page.getByLabel('Choose chat attachment').setInputFiles({
    name: 'synthetic.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(pdf.output('arraybuffer')),
  });
  await expect(page.getByRole('button', { name: 'Remove attachment synthetic.pdf' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('attachment-chip.png') });
  await page
    .getByRole('textbox', { name: 'Message', exact: true })
    .fill('Explain the attached excerpt.');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await expect(page.locator('.ayu-message')).toContainText('Synthetic attachment answer.');
  expect(bodies[0].attachments).toEqual(
    expect.arrayContaining([
      { kind: 'text', text: expect.stringContaining('Synthetic public education excerpt.') },
      {
        kind: 'image',
        mimeType: 'image/jpeg',
        data: expect.any(String),
        sourceType: 'document',
        isDocument: true,
      },
    ]),
  );
  await expect(page.locator('.attachment-previews')).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Thank you');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await expect.poll(() => bodies.length).toBe(2);
  expect(bodies[1].attachments).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    'Synthetic public education excerpt.',
  );
});
test('preview cookie rotation transparently recovers verified history before retrying once', async ({
  page,
}) => {
  let oldAttempts = 0,
    recovered = false,
    newAttempts = 0;
  const history = [
    { role: 'user', text: 'First question.' },
    { role: 'assistant', text: 'First answer.' },
  ];
  await page.route('**/api/preview/ayu/sessions/old-session/messages', async (r) => {
    oldAttempts++;
    if (oldAttempts === 1)
      return r.fulfill({
        contentType: 'application/x-ndjson',
        body:
          JSON.stringify({
            reply: {
              text: 'First answer.',
              status: 'complete',
              language: 'en',
              recentHistory: history,
              historyReceipt: 'old-proof',
            },
          }) + '\n',
      });
    await r.fulfill({
      status: 403,
      json: { error: { code: 'preview_session', message: 'Synthetic cookie rotation' } },
    });
  });
  await page.route('**/api/preview/ayu/sessions/recover', (r) => {
    const b = r.request().postDataJSON();
    expect(b.recentHistory).toEqual(history);
    expect(b.historyReceipt).toBe('old-proof');
    recovered = true;
    return r.fulfill({
      json: {
        session: { id: 'renewed-session' },
        recentHistory: history,
        historyReceipt: 'renewed-proof',
      },
    });
  });
  await page.route('**/api/preview/ayu/sessions/renewed-session/messages', (r) => {
    newAttempts++;
    expect(r.request().postDataJSON().historyReceipt).toBe('renewed-proof');
    return r.fulfill({
      contentType: 'application/x-ndjson',
      body:
        JSON.stringify({
          reply: {
            text: 'Recovered answer.',
            status: 'complete',
            language: 'en',
            recentHistory: [],
            historyReceipt: 'next-proof',
          },
        }) + '\n',
    });
  });
  await chatFixture(page, true);
  for (const [question, answer] of [
    ['First question.', 'First answer.'],
    ['Continue the explanation.', 'Recovered answer.'],
  ]) {
    await page.getByRole('textbox', { name: 'Message', exact: true }).fill(question);
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByText(answer, { exact: true }).first()).toBeVisible();
  }
  expect(recovered).toBe(true);
  expect(oldAttempts).toBe(2);
  expect(newAttempts).toBe(1);
  await expect(page.getByText(/another preview session/i)).toHaveCount(0);
});

test('pending document shows its filename and replies show no reasoning panel', async ({
  page,
}) => {
  let release: () => void = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/dev/ayu/sessions/*/messages', async (route) => {
    await pending;
    await route.fulfill({
      contentType: 'application/x-ndjson',
      body:
        JSON.stringify({
          reply: {
            text: 'The uploaded report contains an HCT measurement.',
            status: 'complete',
            language: 'en',
            explainability: {
              hasSupportingContext: true,
              languageLabel: 'English',
              featureImportance: [{ factor: 'Lab markers', detail: 'HCT' }],
              safetyChecks: [{ rule: 'Safety screening', status: 'Passed' }],
            },
          },
        }) + '\n',
    });
  });
  try {
    await chatFixture(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByLabel('Choose chat attachment').setInputFiles({
      name: 'synthetic-cbc.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('CBC report HCT 36.5%, reference range 37.0–54.0%.'),
    });
    await expect(
      page.getByRole('button', { name: 'Remove attachment synthetic-cbc.txt' }),
    ).toBeVisible();
    await page
      .getByRole('textbox', { name: 'Message', exact: true })
      .fill('Explain the uploaded report.');
    await page.getByRole('button', { name: 'Send message', exact: true }).click();
    await expect(page.locator('.chat-welcome')).toHaveCount(0);
    await expect(page.locator('.pending-message')).toContainText('synthetic-cbc.txt');
    await expect(page.locator('.pending-message')).toHaveCSS('flex-direction', 'column');
    await expect(page.locator('.thinking-message')).toContainText('Reviewing synthetic-cbc.txt…');
  } finally {
    release();
  }
  await expect(page.locator('.chat-turn .user-message')).toHaveCSS('flex-direction', 'column');
  await expect(page.getByRole('button', { name: 'Save takeaway' })).toHaveCount(0);
  // Everyday users see only the Sources list when a reply cites something; the reasoning panel is
  // gone.
  await expect(page.getByRole('button', { name: 'Sources & reasoning' })).toHaveCount(0);
});

test('local chat retries one connection failure with the original turn ID', async ({ page }) => {
  const turnIds: string[] = [];
  await page.route('**/api/dev/ayu/sessions/*/messages', async (route) => {
    turnIds.push(route.request().postDataJSON().turnId);
    if (turnIds.length === 1) return route.abort('failed');
    await route.fulfill({
      contentType: 'application/x-ndjson',
      body:
        JSON.stringify({
          reply: { text: 'Recovered answer.', status: 'complete', language: 'en' },
        }) + '\n',
    });
  });
  await chatFixture(page);
  await page
    .getByRole('textbox', { name: 'Message', exact: true })
    .fill('Please explain the result.');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await expect(page.locator('.chat-turn .ayu-message')).toContainText('Recovered answer.');
  expect(turnIds).toHaveLength(2);
  expect(turnIds[0]).toBeTruthy();
  expect(turnIds[1]).toBe(turnIds[0]);
});
