/** Browser regression for the screenshot question, substantive follow-ups, privacy and consent. */
import { expect, test } from '@playwright/test';

test('educational ovulation conversation works through real UI and recovers after a private-data rejection', async ({
  page,
}, testInfo) => {
  const replies: any[] = [];
  // Observe a cloned stream: Chrome cannot read a body after the app cancels its completed NDJSON
  // reader.
  await page.addInitScript(() => {
    const original = window.fetch.bind(window);
    (window as any).educationResponses = [];
    window.fetch = async (...args) => {
      const response = await original(...args);
      if (/\/sessions\/[^/]+\/messages$/.test(response.url)) {
        void response
          .clone()
          .text()
          .then((body) => (window as any).educationResponses.push(body));
      }
      return response;
    };
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  await page.getByRole('button', { name: 'Open text chat' }).click();
  const dialog = page.getByRole('dialog', { name: 'AyuTann', exact: true });
  await expect(
    dialog.getByText('Educational guidance only · Avoid sharing personal IDs or medical records.'),
  ).toBeVisible();
  const draft = dialog.getByRole('textbox', { name: 'Message', exact: true });
  async function send(text: string) {
    await draft.fill(text);
    const count = await page.evaluate(() => (window as any).educationResponses.length);
    const response = page.waitForResponse(
      (r) => /\/sessions\/[^/]+\/messages$/.test(r.url()) && r.request().method() === 'POST',
    );
    await dialog.getByRole('button', { name: 'Send message', exact: true }).click();
    const wire = await response;
    await expect
      .poll(() => page.evaluate(() => (window as any).educationResponses.length))
      .toBe(count + 1);
    const body = (await page.evaluate(
      (index) => (window as any).educationResponses[index],
      count,
    )) as string;
    const events = body
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    const issue = events.find((item) => item.error);
    const reply = events.find((item) => item.reply)?.reply;
    if (reply) {
      replies.push({ question: text, ...reply });
      await expect(draft).toHaveValue('');
    }
    return { reply, issue, status: wire.status() };
  }
  const question =
    'Why am I experiencing more white vaginal discharge than usual during my current ovulation phase? What could be causing this increase, and is it normal?';
  for (const [text, meaning] of [
    [question, /ovulat|cervical|mucus/i],
    ['Can you explain that more simply?', /ovulat|discharge|mucus/i],
    ['Which signs warrant medical evaluation?', /itch|pain|smell|odou?r|bleed|colou?r/i],
    ['What role does estrogen play in cervical mucus changes?', /estrogen|oestrogen/i],
  ] as const) {
    const { reply, issue } = await send(text);
    expect(issue, JSON.stringify(issue)).toBeUndefined();
    expect(reply?.provider).toBe('gemini');
    expect(reply?.status).toBe('complete');
    expect(reply?.text).toMatch(meaning);
    expect(reply?.text).not.toMatch(
      /cannot (?:discuss|answer|help)|keep personal or medical details out|you (?:have|definitely)|your discharge is (?:normal|safe)/i,
    );
    expect(reply?.text).not.toMatch(
      /(?:have you|do you|are you).{0,60}(?:symptoms|itch|pain|pregnant|medicines|discharge)/i,
    );
    if (reply?.evidence?.status === 'retrieved') {
      expect(reply.evidence.citedIds.length).toBeGreaterThan(0);
    } else {
      expect(reply?.evidence?.status).toBe('no_match');
      expect(reply?.evidence?.citedIds).toEqual([]);
    }
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    if (text === question)
      await page.screenshot({ path: testInfo.outputPath('screenshot-question-answer.png') });
  }
  const privateQuestion =
    'My report contains patient ID browser-private-fixture. What does it mean?';
  const rejected = await send(privateQuestion);
  expect(rejected.issue?.error.code).toBe('private_data_restricted');
  await expect(draft).toHaveValue(privateQuestion);
  await expect(dialog.getByRole('alert')).toContainText('personal health details');
  const recovered = await send('Why does vaginal discharge change around ovulation?');
  expect(recovered.issue).toBeUndefined();
  expect(recovered.reply?.text).toMatch(/ovulat|mucus/i);
  await dialog.locator('summary').filter({ hasText: 'Settings' }).click();
  await dialog.getByRole('checkbox', { name: 'Allow external processing' }).uncheck();
  await expect(dialog.getByRole('button', { name: 'Send message', exact: true })).toBeDisabled();
  await testInfo.attach('educational-replies', {
    body: JSON.stringify(replies, null, 2),
    contentType: 'application/json',
  });
  await page.screenshot({ path: testInfo.outputPath('education-acceptance.png') });
});
