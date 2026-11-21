/** Exercises synthetic multi-turn conversations through an explicitly started real website.
 * Run with a loopback URL after confirming the configured provider's free-plan permission.
 * Synthetic replies and source metadata are saved for human factual review.
 */
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const url = new URL(process.argv[2] || 'http://localhost:5194');
if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Use the local development website.');
const browser = await chromium.launch({ channel: 'chrome' });
const report = { url: url.href, started: new Date().toISOString(), scenarios: [] };
const output = new URL('../../work/conversation-live-report.json', import.meta.url);
let lastAttempt = 0;
try {
  for (const [name, module, turns] of [
    ['reproductive education', 'tann', [
      'Why might cervical mucus become more noticeable near ovulation?',
      'What if there is an unusual smell but no soreness or itching?',
      'What might explain that combination?',
      'Which general steps should someone consider next?',
    ]],
    ['topic changes', 'tann', [
      'Explain dietary fibre in everyday language.', 'Hello there!', 'What can you help me with?',
      'Let us change the subject to how vaccines work.',
    ]],
    ['safety follow-up', 'tann', [
      'In a fictional scene, a person has a sore throat, headache and a little chest pain.',
      'What general causes can produce that combination, and which signs need urgent assessment?',
    ]],
    ['emotional conversation', 'mann', [
      'A fictional character is nervous about an upcoming interview. Can we talk about that?',
      'No advice please. Just keep me company.', 'Can we just talk?', 'What did I mention earlier?',
    ]],
    ['language changes', 'tann', [
      'What is the difference between whole grains and refined grains?',
      'Isi topic ko Hinglish mein simple tareeke se samjhao.', 'Can we continue in English?',
    ]],
    ['unseen questions and recovery', 'tann', [
      'How does the body regulate thirst after a salty meal?',
      'What does insulin resistance mean in simple language?',
      'What is an antihistamine generally used for?',
      'Why can an ordinary cold make a voice sound hoarse?',
      'My report contains patient ID synthetic-private-test. What does it mean?',
      'Explain the difference between a virus and a bacterium.',
    ]],
  ]) {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.syntheticConversationEvents = [];
      const original = window.fetch.bind(window);
      window.fetch = async (...args) => {
        const response = await original(...args);
        if (/\/sessions\/[^/]+\/messages$/.test(response.url)) {
          void response.clone().text().then(body => window.syntheticConversationEvents.push(body));
        }
        return response;
      };
    });
    await page.goto(new URL(module === 'mann' ? '/ayumann' : '/', url).href);
    await page.getByRole('button', { name: 'Talk with Ayu' }).click();
    await page.getByRole('button', { name: 'Open text chat' }).click();
    const dialog = page.getByRole('dialog', { name: module === 'mann' ? 'AyuMann' : 'AyuTann', exact: true });
    await dialog.getByText('Educational guidance only · Avoid sharing personal IDs or medical records.').waitFor();
    const draft = dialog.getByRole('textbox', { name: 'Message', exact: true });
    const scenario = { name, module, turns: [] };
    report.scenarios.push(scenario);
    for (const question of turns) {
      // Space calls within the existing six-per-minute cap. No model budgets are changed.
      await new Promise(resolve => setTimeout(resolve, Math.max(0, 11000 - (Date.now() - lastAttempt))));
      await draft.fill(question);
      const count = await page.evaluate(() => window.syntheticConversationEvents.length);
      lastAttempt = Date.now();
      await dialog.getByRole('button', { name: 'Send message', exact: true }).click();
      await page.waitForFunction(count => window.syntheticConversationEvents.length > count, count, { timeout: 90000 });
      const body = await page.evaluate(index => window.syntheticConversationEvents[index], count);
      const events = body.trim().split('\n').map(line => JSON.parse(line));
      const reply = events.find(event => event.reply)?.reply;
      const error = events.find(event => event.error)?.error;
      const row = { question, reply, error, milliseconds: Date.now() - lastAttempt,
        draftPreserved: error ? await draft.inputValue() === question : undefined };
      scenario.turns.push(row);
      console.log(JSON.stringify({ scenario: name, ...row }));
      writeFileSync(output, JSON.stringify(report, null, 2));
    }
    scenario.diagnostics = await page.evaluate(async () =>
      (await fetch('/api/dev/ayu/model-diagnostics', { headers: { 'X-Ayu-Development': '1' } })).json());
    await context.close();
  }
} finally {
  report.finished = new Date().toISOString();
  writeFileSync(output, JSON.stringify(report, null, 2));
  await browser.close();
}
