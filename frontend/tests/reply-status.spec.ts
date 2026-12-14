/** AyuTann reply status: live progress steps, how-soon-to-get-care marker and source line. */
import { test, expect } from '@playwright/test';
for (const [name, size] of [
  ['desktop', { width: 1280, height: 800 }],
  ['phone', { width: 412, height: 839 }],
] as const) {
  test(
    'AyuTann shows live steps, the urgency marker, tap answers and a final answer, on ' + name,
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
            message: string,
            _c: boolean,
            _s: AbortSignal,
            update: any,
          ) => {
            if (message === 'On one side')
              return {
                text: '**What it looks like:** Most likely migraine.\n\n**What to do now:** Rest in a dark room.\n\n**See a doctor if:** It lasts three days.\n\n**Test or doctor:** None yet.',
                status: 'complete',
                language: 'en',
                urgency: 'home',
              };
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
              choices: ['On one side', 'Whole head', 'Not sure'],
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
      // Tapping an answer sends it, the choices go away, and the final answer has bold headings.
      const answers = page.getByRole('group', { name: 'Tap an answer' });
      await expect(answers.getByRole('button')).toHaveCount(3);
      await answers.getByRole('button', { name: 'On one side' }).click();
      await expect(page.locator('.user-message').last()).toContainText('On one side');
      const reply = page.locator('.ayu-message').last();
      await expect(reply.locator('strong')).toHaveText([
        'What it looks like:',
        'What to do now:',
        'See a doctor if:',
        'Test or doctor:',
      ]);
      await expect(reply).not.toContainText('**');
      await expect(answers).toHaveCount(0);
    },
  );
}
