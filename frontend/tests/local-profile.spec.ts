/** Exercises local profile consent and storage through the real app, with synthetic chat transport. */
import { test, expect, type Page } from '@playwright/test';
async function fixture(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/dev/ayu/status', (r) =>
    r.fulfill({
      json: {
        enabled: true,
        profile: { id: 'local', kind: 'self', details: { name: 'Visitor' } },
        llm: { provider: 'local', tann: true, mann: true, remote: false },
        voice: { enabled: false },
      },
    }),
  );
  await page.route('**/api/dev/ayu/sessions', (r) =>
    r.fulfill({
      json: {
        id: crypto.randomUUID(),
        module: r.request().postDataJSON().module,
        profileId: 'local',
        mode: 'temporary',
        expiresAt: new Date(Date.now() + 1800000).toISOString(),
      },
    }),
  );
  await page.route('**/api/dev/ayu/sessions/*/end', (r) =>
    r.fulfill({ json: { status: 'ended' } }),
  );
  await page.route('**/api/dev/ayu/sessions/*/messages', (r) =>
    r.fulfill({
      contentType: 'application/x-ndjson',
      body:
        JSON.stringify({
          reply: {
            text: 'A synthetic test response.',
            status: 'complete',
            language: 'en',
            evidence: { sources: [], citedIds: ['fixture-reference'] },
          },
        }) + '\n',
    }),
  );
  await page.goto('http://localhost:5177/profile');
}
async function signIn(page: Page, age = '28') {
  await page.getByLabel('Name', { exact: true }).fill('Priya');
  await page.getByLabel('Age', { exact: true }).fill(age);
  await page.getByLabel('Gender', { exact: true }).selectOption('Female');
}
async function chat(page: Page) {
  await page.goto('http://localhost:5177/');
  await page.getByRole('button', { name: 'Open text chat', exact: true }).click();
}
test('adult onboarding enables health by default while saved history remains optional', async ({
  page,
}) => {
  await fixture(page);
  await signIn(page);
  await page.getByRole('tab', { name: 'Health Snapshot' }).click();
  await page.getByRole('button', { name: 'Penicillin allergy', exact: true }).click();
  await page.getByRole('tab', { name: 'Privacy & Exports' }).click();
  await expect(page.getByLabel('Personalize AyuTann with my health profile')).toBeChecked();
  await page.getByLabel('Save chat history on this device').check();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await chat(page);
  await page.getByPlaceholder('Write a message…').fill('Explain a general example.');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await expect(page.getByText('A synthetic test response.', { exact: true }).first()).toBeVisible();
  const state = await page.evaluate(() => ({
    profile: JSON.parse(localStorage.getItem('ayu-local-profile-v1')!),
    chats: JSON.parse(localStorage.getItem('ayu-local-chats-v1')!),
  }));
  expect(state.profile.healthConsent).toBe(true);
  expect(state.profile.allergies).toEqual(['Penicillin allergy']);
  expect(state.chats[0].messages).toHaveLength(2);
  const temporary = page.getByRole('checkbox', { name: 'Temporary Chat', exact: true });
  await expect(temporary).not.toBeChecked();
  await temporary.click();
  await expect(temporary).toBeChecked();
  await expect(page.getByText('Temporary Chat is active', { exact: false })).toBeVisible();
  const history = page.getByRole('complementary', { name: 'Chat history' });
  await expect(history.getByText('Temporary chat is on', { exact: false })).toBeVisible();
  await expect(history.locator('.thread-row')).toHaveCount(0);
  await page.getByPlaceholder('Write a message…').fill('A temporary test question.');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await expect(page.getByText('A synthetic test response.', { exact: true }).first()).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('ayu-local-chats-v1')!)),
  ).toEqual(state.chats);
  await page.goto('http://localhost:5177/profile');
  await expect(page.getByText('Saved chats on this device', { exact: true })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Privacy & Exports' }).click();
  await page.getByLabel('Save chat history on this device').uncheck();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  expect(await page.evaluate(() => localStorage.getItem('ayu-local-chats-v1'))).toBeNull();
});
test('under-18 profiles cannot save clinical context or chat archives', async ({ page }) => {
  await fixture(page);
  await signIn(page, '16');
  await page.getByRole('tab', { name: 'Health Snapshot' }).click();
  await expect(page.getByText('Enter an age of 18 or older', { exact: false })).toBeVisible();
  await page.getByRole('tab', { name: 'Privacy & Exports' }).click();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByLabel('Save chat history on this device')).toBeDisabled();
  await page.goto('http://localhost:5177/profile');
  await expect(page.getByRole('button', { name: 'Add family member' })).toBeDisabled();
  const p = await page.evaluate(() => JSON.parse(localStorage.getItem('ayu-local-profile-v1')!));
  expect(p.healthConsent).toBe(false);
  expect(p.familyMembers).toEqual([]);
});
test('delete data clears device profile and archives', async ({ page }) => {
  await fixture(page);
  await signIn(page);
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await page.getByRole('tab', { name: 'Privacy & Exports' }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Clear local profile', exact: true }).click();
  expect(await page.evaluate(() => localStorage.getItem('ayu-local-profile-v1'))).toBeNull();
});
test('profile edits preserve manual appearance and archives keep all messages', async ({
  page,
}) => {
  await fixture(page);
  await signIn(page);
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await page.evaluate(() => sessionStorage.setItem('ayu-appearance', 'masculine'));
  await page.goto('http://localhost:5177/profile');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  expect(await page.evaluate(() => sessionStorage.getItem('ayu-appearance'))).toBe('masculine');
  const result = await page.evaluate(async () => {
    const path = '/src/features/profile/local-profile-store.ts';
    const store = await import(/* @vite-ignore */ path);
    const p = { ...store.newLocalProfile(), age: 25, historyConsent: true };
    store.saveLocalThread(p, {
      id: 'bounded',
      module: 'mann',
      updatedAt: Date.now(),
      messages: Array.from({ length: 30 }, (_, i) => ({
        role: i % 2 ? 'assistant' : 'user',
        text: String(i),
      })),
    });
    return store.readLocalChats().find((r: { id: string }) => r.id === 'bounded');
  });
  expect(result.messages).toHaveLength(30);
  expect(result.messages[0].text).toBe('0');
});

test('preview restores a device chat on click and appends new turns to the same archive', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem(
      'ayu-local-profile-v1',
      JSON.stringify({
        version: 1,
        id: 'fixture',
        name: 'Synthetic owner',
        email: 'owner@example.invalid',
        age: 28,
        gender: 'Female',
        language: 'en',
        onboarded: true,
        historyConsent: true,
      }),
    );
  });
  await page.route('**/api/preview/ayu/status', (route) =>
    route.fulfill({
      json: {
        enabled: true,
        persistent: false,
        profile: { id: 'local', kind: 'self', details: {} },
        llm: { provider: 'gemini', tann: true, mann: true, remote: true },
        voice: { enabled: false },
      },
    }),
  );
  let pauseRestore: (() => void) | undefined;
  let sessions = 0;
  await page.route('**/api/preview/ayu/sessions', async (route) => {
    const id = 'preview-' + ++sessions;
    if (sessions === 3)
      await new Promise<void>((resolve) => {
        pauseRestore = resolve;
      });
    await route.fulfill({
      json: {
        id,
        module: 'tann',
        profileId: 'local',
        mode: 'temporary',
        expiresAt: new Date(Date.now() + 1200000).toISOString(),
      },
    });
  });
  await page.route('**/api/preview/ayu/sessions/*/messages', (route) =>
    route.fulfill({
      contentType: 'application/x-ndjson',
      body:
        JSON.stringify({
          reply: {
            text: 'Reply to ' + route.request().postDataJSON().text,
            status: 'complete',
            language: 'en',
          },
        }) + '\n',
    }),
  );
  await page.route('**/api/preview/ayu/sessions/*/end', (route) =>
    route.fulfill({ json: { status: 'ended' } }),
  );
  async function open() {
    await page.goto('http://localhost:5178/');
    await page.getByRole('button', { name: 'Open text chat', exact: true }).click();
    await expect(page.locator('#chat-draft')).toBeVisible();
  }
  async function send(text: string) {
    await page.locator('#chat-draft').fill(text);
    await page.getByRole('button', { name: 'Send message', exact: true }).click();
    await expect(page.getByRole('log')).toContainText('Reply to ' + text);
  }
  await open();
  await send('First saved question');
  await open();
  const saved = page.getByRole('button', { name: 'First saved question', exact: true });
  await saved.click();
  await expect(page.getByRole('log')).toContainText('Reply to First saved question');
  await expect.poll(() => Boolean(pauseRestore)).toBe(true);
  pauseRestore?.();
  await send('New follow-up question');
  const rows = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('ayu-local-chats-v1') || '[]'),
  );
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    id: 'preview-1',
    title: 'First saved question',
    module: 'tann',
    messages: [
      { role: 'user', text: 'First saved question' },
      { role: 'assistant', text: 'Reply to First saved question' },
      { role: 'user', text: 'New follow-up question' },
      { role: 'assistant', text: 'Reply to New follow-up question' },
    ],
  });
});
test('hosted adult context excludes identifying fields and isolates Mann clinical data', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() =>
    localStorage.setItem(
      'ayu-local-profile-v1',
      JSON.stringify({
        version: 1,
        id: 'fixture',
        name: 'Synthetic owner',
        email: 'owner@example.invalid',
        age: 28,
        gender: 'Female',
        language: 'en',
        onboarded: true,
        healthConsent: true,
        conditions: ['Asthma'],
      }),
    ),
  );
  await page.route('**/api/preview/ayu/sessions', (r) =>
    r.fulfill({
      json: {
        id: 'fixture',
        module: r.request().postDataJSON().module,
        profileId: 'local',
        mode: 'temporary',
        expiresAt: new Date(Date.now() + 1200000).toISOString(),
      },
    }),
  );
  await page.route('**/api/preview/ayu/sessions/*/messages', (r) =>
    r.fulfill({
      contentType: 'application/x-ndjson',
      body:
        JSON.stringify({
          reply: { text: 'Synthetic reply.', status: 'complete', language: 'en' },
        }) + '\n',
    }),
  );
  await page.route('**/api/preview/ayu/status', (r) =>
    r.fulfill({
      json: {
        enabled: true,
        profile: { id: 'local', kind: 'self', details: {} },
        llm: {
          provider: 'gemini',
          tann: true,
          mann: true,
          remote: true,
          hostedProfileContext: true,
        },
        voice: { enabled: false },
      },
    }),
  );
  for (const module of ['tann', 'mann']) {
    await page.goto('http://localhost:5178/' + (module === 'mann' ? 'ayumann' : ''));
    await page.getByRole('button', { name: 'Open text chat', exact: true }).click();
    const sent = page.waitForRequest('**/api/preview/ayu/sessions/*/messages');
    await page.getByPlaceholder('Write a message…').fill('Explain a general example.');
    await page.getByRole('button', { name: 'Send message', exact: true }).click();
    const body = (await sent).postDataJSON();
    await expect(page.getByText('Synthetic reply.', { exact: true }).first()).toBeVisible();
    if (module === 'mann') {
      expect(body).not.toHaveProperty('userProfileContext');
      continue;
    }
    expect(body.userProfileContext.age).toBe(28);
    for (const key of ['name', 'email', 'password', 'id'])
      expect(body.userProfileContext).not.toHaveProperty(key);
    expect(body.userProfileContext.conditions).toEqual(['Asthma']);
    expect(body.userProfileContext.healthConsent).toBe(true);
  }
});

test('health consent can be withdrawn and sign-out preserves the saved profile', async ({
  page,
}) => {
  await fixture(page);
  await signIn(page);
  await page.getByRole('tab', { name: 'Health Snapshot' }).click();
  await page.getByRole('button', { name: 'Asthma', exact: true }).click();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await page.goto('http://localhost:5177/profile');
  await page.getByRole('tab', { name: 'Privacy & Exports' }).click();
  await page.getByLabel('Personalize AyuTann with my health profile').uncheck();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('ayu-local-profile-v1')!),
  );
  expect(saved.healthConsent).toBe(false);
  expect(saved.conditions).toEqual(['Asthma']);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByLabel('Name', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Name', { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('ayu-local-profile-v1')!).conditions),
  ).toEqual(['Asthma']);
  await page.getByLabel('Name', { exact: true }).fill('New local test');
  await page.getByLabel('Age', { exact: true }).fill('28');
  await page.getByRole('tab', { name: 'Privacy & Exports' }).click();
  await expect(page.getByLabel('Personalize AyuTann with my health profile')).toBeChecked();
});
