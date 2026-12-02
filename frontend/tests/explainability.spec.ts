import { test, expect } from '@playwright/test';

test('Tann explanation hides generic turns and shows concrete source excerpts', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const rm = await load('/node_modules/.vite/deps/react.js'),
      R = rm.default ?? rm;
    const cm = await load('/node_modules/.vite/deps/react-dom_client.js'),
      { createRoot } = cm.default ?? cm;
    const { MessageExplainability } = await load('/src/features/chat/MessageExplainability.tsx');
    const host = document.createElement('div');
    document.body.replaceChildren(host);
    host.style.cssText = 'padding:24px;max-width:600px;background:#fffaf2';
    const root = createRoot(host);
    (window as any).showEvidence = (present: boolean) =>
      root.render(
        R.createElement(MessageExplainability, {
          reply: {
            text: 'Watch for warning signs.',
            language: 'en',
            explainability: {
              mode: 'general_education',
              languageLabel: 'English',
              hasSupportingContext: present,
              featureImportance: [],
              safetyChecks: [],
              evidence: present
                ? [
                    {
                      id: 'fever',
                      title: 'ICMR Fever guideline',
                      publisher: 'ICMR',
                      page: 12,
                      excerpt: 'Persistent fever with warning signs needs clinical assessment.',
                    },
                  ]
                : [],
            },
          },
        }),
      );
    (window as any).showEvidence(false);
  });
  await expect(page.getByRole('button', { name: 'Sources & reasoning' })).toHaveCount(0);
  await page.evaluate(() => (window as any).showEvidence(true));
  const toggle = page.getByRole('button', { name: 'Sources & reasoning' });
  await toggle.click();
  await expect(page.getByText('ICMR Fever guideline')).toBeVisible();
  await expect(
    page.getByText('Persistent fever with warning signs needs clinical assessment.'),
  ).toBeVisible();
  await expect(page.getByText('Reply language · English')).toBeVisible();
  await expect(page.getByText('Safety Checks Applied')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('explanation-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath('explanation-mobile.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await toggle.click();
  await expect(page.getByText('ICMR Fever guideline')).toBeHidden();
});
