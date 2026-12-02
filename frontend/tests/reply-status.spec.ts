/** AyuTann reply status: live progress steps, how-soon-to-get-care marker and source line. */
import { test, expect } from '@playwright/test';
for (const [name, size] of [
  ['desktop', { width: 1280, height: 800 }],
  ['phone', { width: 412, height: 839 }],
] as const) {
  test(
    'AyuTann shows live steps, then the urgency marker and guideline line, on ' + name,
    async ({ page }) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await page.evaluate(async () => {
        const load = (path: string) => import(/* @vite-ignore */ path);
        const rm = await load('/node_modules/.vite/deps/react.js'),
          R = rm.default ?? rm;
        const cm = await load('/node_modules/.vite/deps/react-dom_client.js'),
          { createRoot } = cm.default ?? cm;
        const { ChatDialog } = await load('/src/features/chat/ChatDialog.tsx');
        const { useConversation } = await load('/src/features/chat/useConversation.ts');
        const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
        const client = {
          startSession: async () => ({
            id: 's1',
            module: 'tann',
            profileId: 'p',
            mode: 'temporary',
            expiresAt: new Date(Date.now() + 1800000).toISOString(),
          }),
          endSession: async () => ({ status: 'ended' }),
          sendMessage: async (
            _i: string,
            _t: string,
            _c: boolean,
            _s: AbortSignal,
            update: any,
          ) => {
            update?.('', { stage: 'understanding' });
            await wait(400);
            update?.('', { stage: 'searching' });
            await wait(400);
            update?.('', {
              stage: 'found',
              count: 2,
              publishers: [
                'Indian Council of Medical Research (ICMR)',
                'World Health Organization',
              ],
            });
            update?.('', { stage: 'writing' });
            await wait(1500);
            return {
              text: 'A headache with fever for two days is most often a viral infection, and rest with plenty of fluids usually helps. Watch for a stiff neck, confusion or a rash, which need a doctor quickly. [ref:a] [ref:b] [urgency:soon]',
              status: 'complete',
              language: 'en',
              urgency: 'soon',
              citations: [
                {
                  id: 'a',
                  title: 'Standard Treatment Workflow: Fever',
                  publisher: 'Indian Council of Medical Research (ICMR)',
                  url: 'https://www.icmr.gov.in/x.pdf',
                  excerpt: 'x',
                  page: 4,
                },
                {
                  id: 'b',
                  title: 'Fever guidance',
                  publisher: 'World Health Organization',
                  url: 'https://www.who.int/x',
                  excerpt: 'y',
                },
              ],
            };
          },
        };
        function Harness() {
          const conversation = useConversation(client, true);
          R.useEffect(() => {
            void conversation.start('tann', 'p', 'temporary');
          }, []);
          return R.createElement(ChatDialog, {
            module: 'tann',
            conversation,
            profiles: [{ id: 'p', kind: 'self', details: { name: 'Reader' } }],
            settings: null,
            online: true,
            local: { llm: { tann: true, mann: true, remote: false }, voice: { enabled: false } },
            voiceOpen: false,
            onVoice() {},
            onDismiss() {},
            onEnded() {},
            onUrgent() {},
            onProfile() {},
          });
        }
        const host = document.createElement('div');
        document.body.replaceChildren(host);
        createRoot(host).render(R.createElement(Harness));
      });
      const input = page.getByRole('textbox', { name: 'Message', exact: true });
      await input.fill('Headache and fever since two days');
      await page.getByRole('button', { name: 'Send message' }).click();
      await expect(page.getByText('Writing your answer')).toBeVisible();
      await expect(page.getByText('See a doctor in 1–2 days')).toBeVisible();
      await expect(page.getByText('Based on ICMR and WHO guidelines')).toBeVisible();
      await expect(page.locator('.ayu-message').last()).not.toContainText('urgency');
      await page.waitForTimeout(800);
    },
  );
}
