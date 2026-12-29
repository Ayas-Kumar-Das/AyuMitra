/** Component regressions exercise the real chat and conversation hook with synthetic replies. */
import { expect, test, type Page } from '@playwright/test';

async function renderChat(
  page: Page,
  module: 'tann' | 'mann',
  citedIds: string[],
  url = 'https://www.icmr.gov.in/guide.PDF?download=1',
  documentId?: string,
  localMode = false,
  rights?: string,
) {
  await page.goto('/');
  await page.evaluate(
    async ({ module, citedIds, url, documentId, localMode, rights }) => {
      const load = (path: string) => import(/* @vite-ignore */ path);
      const reactModule = await load('/node_modules/.vite/deps/react.js');
      const React = reactModule.default ?? reactModule;
      const clientModule = await load('/node_modules/.vite/deps/react-dom_client.js');
      const { createRoot } = clientModule.default ?? clientModule;
      const { ChatDialog } = await load('/src/features/chat/ChatDialog.tsx');
      const { useConversation } = await load('/src/features/chat/useConversation.ts');
      const profile = {
        id: 'synthetic-profile',
        kind: 'self',
        details: { name: 'Test reader' },
        authorization: null,
      };
      const reply = {
        text: 'Synthetic test answer. It explains the guideline in plain words. [ref:source-1]',
        status: 'complete',
        language: 'en',
        evidence: {
          status: 'retrieved',
          citedIds,
          sources: [
            {
              id: 'source-1',
              title: 'ICMR clinical workflow',
              publisher: 'ICMR',
              url,
              section: 'Section 1.3',
              page: 12,
              documentId,
              rights,
              excerpt:
                'Synthetic reference excerpt for interface testing.\nThis is not medical advice.',
            },
            {
              id: 'uncited',
              title: 'Uncited source',
              publisher: 'ICMR',
              url: '',
              excerpt: 'Must not appear.',
            },
          ],
        },
      };
      const client = {
        startSession: async () => ({
          id: 'test-session',
          module,
          profileId: profile.id,
          mode: 'temporary',
          expiresAt: new Date(Date.now() + 3600000).toISOString(),
        }),
        endSession: async () => ({ status: 'ended' }),
        sendMessage: async () => reply,
      };
      function Harness() {
        const conversation = useConversation(client);
        const [visible, setVisible] = React.useState(true);
        const [consent, setConsent] = React.useState(true);
        React.useEffect(() => {
          void conversation.start(module, profile.id, 'temporary');
        }, []);
        React.useEffect(() => {
          (window as any).storedReplyText = conversation.turns.at(-1)?.reply.text;
        }, [conversation.turns]);
        return visible
          ? React.createElement(ChatDialog, {
              module,
              profiles: [profile],
              settings: null,
              conversation,
              online: true,
              onDismiss() {
                setVisible(false);
              },
              onEnded() {},
              onUrgent() {},
              onProfile() {},
              ...(localMode
                ? {
                    local: {
                      llm: { tann: true, mann: true, remote: true },
                      voice: { enabled: false },
                    },
                    externalConsent: consent,
                    onExternalConsent: setConsent,
                  }
                : {}),
            })
          : null;
      }
      const host = document.createElement('div');
      document.body.replaceChildren(host);
      createRoot(host).render(React.createElement(Harness));
    },
    { module, citedIds, url, documentId, localMode, rights },
  );
  const dialog = page.getByRole('dialog', {
    name: module === 'tann' ? 'AyuTann' : 'AyuMann',
    exact: true,
  });
  await dialog
    .getByRole('textbox', { name: 'Message', exact: true })
    .fill('Synthetic test question');
  await dialog.getByRole('button', { name: 'Send message', exact: true }).click();
  await expect(
    dialog
      .locator('.ayu-message [aria-hidden="true"]')
      .filter({ hasText: 'Synthetic test answer.' }),
  ).toBeVisible();
  return dialog;
}

test('text copied from the NHS shows its date, link and licence, and no NHS badge', async ({
  page,
}) => {
  const url = 'https://www.nhs.uk/conditions/heartburn-and-acid-reflux/';
  const rights =
    'Information from the NHS website as at 291226. Information from the NHS website is licensed under the Open Government Licence v3.0.';
  const dialog = await renderChat(page, 'tann', ['source-1'], url, undefined, false, rights);
  await expect(dialog.getByText(/^Based on/)).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Sources (1)', exact: true }).click();
  await expect(dialog.locator('blockquote')).toContainText('This is not medical advice.');
  await expect(
    dialog.getByRole('link', { name: 'Information from the NHS website as at 291226' }),
  ).toHaveAttribute('href', url);
  await expect(dialog.getByRole('link', { name: 'Open Government Licence v3.0' })).toBeVisible();
});

test('cited Tann sources expand below the answer with compact citation and PDF page link', async ({
  page,
}, testInfo) => {
  const dialog = await renderChat(page, 'tann', ['source-1']);
  const bubble = dialog.locator('.ayu-message').filter({ hasText: 'Synthetic test answer.' });
  const toggle = bubble.getByRole('button', { name: 'Sources (1)', exact: true });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.getByText('ICMR clinical workflow', { exact: true })).toBeHidden();
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(dialog.getByText('ICMR clinical workflow', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Page 12', { exact: true })).toBeVisible();
  await expect(dialog.locator('blockquote')).toHaveCount(0);
  const link = dialog.getByRole('link', { name: 'Open source PDF (Page 12) ↗' });
  await expect(link).toHaveAttribute(
    'href',
    'https://www.icmr.gov.in/guide.PDF?download=1#page=12',
  );
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).not.toHaveAttribute('download');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(dialog.getByText('Uncited source', { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).storedReplyText)).toBe(
    'Synthetic test answer. It explains the guideline in plain words.',
  );
  await page.screenshot({ path: testInfo.outputPath('sources-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  // Shrinking to phone size closes the history drawer by itself; phones show it on demand.
  await expect(dialog.getByRole('complementary', { name: 'Chat history' })).toHaveCSS(
    'width',
    '0px',
  );
  await expect(dialog.locator('.chat-main')).toHaveCSS('transform', 'none');
  await expect(link).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('sources-mobile.png') });
  await toggle.click();
  await expect(dialog.getByText('ICMR clinical workflow', { exact: true })).toBeHidden();
});

test('chat keeps its current dimensions, composer and SVG controls across viewport sizes', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [320, 375, 430, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const dialog = await renderChat(page, 'tann', []);
    const bounds = await dialog.boundingBox();
    expect(bounds).not.toBeNull();
    // Phones open chat full screen; wider screens keep the centred card.
    expect(bounds!.width).toBeCloseTo(
      width <= 760 ? width : Math.min(1152, width - (width >= 640 ? 48 : 32)),
      0,
    );
    expect(bounds!.height).toBeCloseTo(width <= 760 ? 900 : 774, 0);
    expect(bounds!.x + bounds!.width / 2).toBeCloseTo(width / 2, 0);
    expect(bounds!.y + bounds!.height / 2).toBeCloseTo(450, 0);
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    const composer = dialog.getByRole('form', { name: 'Message composer' });
    const input = dialog.getByRole('textbox', { name: 'Message', exact: true });
    const send = dialog.getByRole('button', { name: 'Send message' });
    await input.fill('A long synthetic draft. '.repeat(70));
    const composerBounds = await composer.boundingBox();
    const sendBounds = await send.boundingBox();
    expect(composerBounds!.y + composerBounds!.height).toBeLessThanOrEqual(
      bounds!.y + bounds!.height,
    );
    expect(sendBounds!.x + sendBounds!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width);
    expect(sendBounds!.width).toBeGreaterThanOrEqual(36);
    const micBounds = await dialog
      .getByRole('button', { name: /Dictat(?:e message|ion, coming soon)/ })
      .boundingBox();
    expect(sendBounds!.x - micBounds!.x - micBounds!.width).toBeGreaterThanOrEqual(10);
    expect(
      await send.locator('svg').evaluate((el) => ({
        width: el.getBoundingClientRect().width,
        fill: getComputedStyle(el).fill,
        stroke: getComputedStyle(el).strokeWidth,
      })),
    ).toEqual({ width: 19, fill: 'none', stroke: '2px' });
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    if (width >= 900) {
      const history = dialog.getByRole('complementary', { name: 'Chat history' });
      await expect(history).toHaveCSS('width', '240px');
      await expect(history.getByText('Temporary chat is on', { exact: false })).toBeVisible();
      await expect(history.getByRole('button', { name: 'Switch to AyuMann' })).toHaveCount(0);
      // The existing Escape behavior dismisses the open sidebar before the dialog.
      await page.keyboard.press('Escape');
      await expect(history).toHaveCSS('width', '56px');
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Close this chat?', { exact: true })).toHaveCount(0);
  }
});

for (const module of ['tann', 'mann'] as const) {
  test(module + ' hides sources when uncited or outside Tann', async ({ page }) => {
    const dialog = await renderChat(page, module, module === 'mann' ? ['source-1'] : []);
    await expect(dialog.getByRole('button', { name: /^Sources/ })).toHaveCount(0);
  });
}

test('existing PDF fragments are preserved, web links stay unchanged and unsafe links are omitted', async ({
  page,
}) => {
  let dialog = await renderChat(
    page,
    'tann',
    ['source-1'],
    'https://www.icmr.gov.in/guide.pdf#section',
  );
  await dialog.getByRole('button', { name: 'Sources (1)' }).click();
  await expect(dialog.getByRole('link', { name: 'Open source PDF (Page 12) ↗' })).toHaveAttribute(
    'href',
    'https://www.icmr.gov.in/guide.pdf#section',
  );
  dialog = await renderChat(page, 'tann', ['source-1'], 'https://www.who.int/guideline');
  await dialog.getByRole('button', { name: 'Sources (1)' }).click();
  await expect(dialog.getByRole('link', { name: 'Open source PDF (Page 12) ↗' })).toHaveAttribute(
    'href',
    'https://www.who.int/guideline#page=12',
  );
  dialog = await renderChat(page, 'tann', ['source-1'], 'javascript:alert(1)', 'bulk-icmr-fixture');
  await dialog.getByRole('button', { name: 'Sources (1)' }).click();
  await expect(dialog.locator('.sources-panel a')).toHaveCount(0);
});

test('indexed citations prefer the public URL and fall back to a local PDF only without a URL', async ({
  page,
}, testInfo) => {
  const dialog = await renderChat(
    page,
    'tann',
    ['source-1'],
    'https://www.icmr.gov.in/landing',
    'bulk-icmr-fixture',
  );
  await dialog.getByRole('button', { name: 'Sources (1)' }).click();
  const link = dialog.getByRole('link', { name: 'Open source PDF (Page 12) ↗' });
  await expect(link).toHaveAttribute('href', 'https://www.icmr.gov.in/landing#page=12');
  const local = await renderChat(page, 'tann', ['source-1'], '', 'bulk-icmr-fixture');
  await local.getByRole('button', { name: 'Sources (1)' }).click();
  await expect(local.getByRole('link', { name: 'Open source PDF (Page 12) ↗' })).toHaveAttribute(
    'href',
    '/api/dev/ayu/documents/bulk-icmr-fixture/pdf#page=12',
  );
  await page.screenshot({ path: testInfo.outputPath('local-pdf-source.png') });
});

test('local chat uses a quiet caption and keeps Settings outside the conversation header', async ({
  page,
}, testInfo) => {
  const dialog = await renderChat(page, 'mann', [], undefined, undefined, true);
  await expect(
    dialog.getByText('Educational guidance only · Avoid sharing personal IDs or medical records.'),
  ).toBeVisible();
  await expect(dialog.getByText(/This preview is for adult developers/)).toHaveCount(0);
  await dialog.getByRole('textbox', { name: 'Message', exact: true }).fill('Synthetic follow-up');
  await expect(dialog.getByRole('button', { name: 'Send message', exact: true })).toBeEnabled();
  await expect(dialog.locator('.chat-settings')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('quiet-consent-caption.png') });
});
