/** Verifies profile migration, BMI, anonymous family selection, editable dashboard and local exports. */
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
test('profile workspace migrates old records and exports PDF and JSON', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('http://localhost:5177/profile');
  await page.evaluate(async () => {
    const { newLocalProfile, saveLocalProfile } = await import(
      '/src/features/profile/local-profile-store.ts' as string
    );
    const p = {
      ...newLocalProfile('Synthetic reader', 'synthetic@example.invalid'),
      age: 30,
      onboarded: true,
      healthConsent: false,
      heightCm: 170,
      weightKg: 70,
      additionalNotes: 'स्वास्थ्य की जानकारी',
    };
    saveLocalProfile(p);
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your health, in one place' })).toBeVisible();
  await expect(page.locator('.bmi-card')).toContainText('24.2');
  await expect(page.getByText('Saved chats on this device', { exact: true })).toHaveCount(0);
  const saveBounds = await page
    .getByRole('button', { name: 'Save changes', exact: true })
    .boundingBox();
  expect(saveBounds!.height).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Add family member', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Family member' });
  await expect(dialog.getByLabel('Relationship', { exact: true })).toHaveCount(0);
  await dialog.getByLabel('Gender', { exact: true }).selectOption('Male');
  await expect(dialog.getByLabel('Relationship', { exact: true }).locator('option')).toHaveText([
    'Father',
    'Son',
    'Grandfather',
    'Uncle',
    'Brother',
    'Husband',
  ]);
  await dialog.getByLabel('Name', { exact: true }).fill('Synthetic Father');
  await dialog.getByLabel('Years').fill('60');
  await page.screenshot({ path: info.outputPath('family-sheet.png') });
  await dialog.getByRole('button', { name: 'Save family member', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('profile-desktop.png') });
  await page.getByRole('tab', { name: 'Privacy & Exports' }).click();
  await page.evaluate(() =>
    localStorage.setItem(
      'ayu-local-chats-v1',
      JSON.stringify([
        { id: 'c1', module: 'tann', updatedAt: 1, messages: [{ role: 'user', text: 'My chat' }] },
      ]),
    ),
  );
  const jsonEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a copy of my data', exact: true }).click();
  const copy = await jsonEvent;
  expect(copy.suggestedFilename()).toBe('ayumitra-my-data.json');
  await copy.saveAs(info.outputPath('copy.json'));
  const data = JSON.parse(await readFile(info.outputPath('copy.json'), 'utf8'));
  expect(data.profile.familyMembers[0].name).toBe('Synthetic Father');
  expect(data.savedChats[0].messages[0].text).toBe('My chat');
  const pdfEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download summary for doctor', exact: true }).click();
  const pdf = await pdfEvent;
  expect(pdf.suggestedFilename()).toBe('ayumitra-summary.pdf');
  await pdf.saveAs(info.outputPath('summary.pdf'));
  const mine = await readFile(info.outputPath('summary.pdf'), 'latin1');
  expect(mine).toContain('Synthetic reader');
  expect(mine).not.toContain('Synthetic Father');
  await page.getByLabel('Whose summary?').selectOption({ label: 'Synthetic Father (Father)' });
  const fatherEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download summary for doctor', exact: true }).click();
  const father = await fatherEvent;
  expect(father.suggestedFilename()).toBe('ayumitra-summary-father.pdf');
  await father.saveAs(info.outputPath('father.pdf'));
  const his = await readFile(info.outputPath('father.pdf'), 'latin1');
  expect(his).toContain('Synthetic Father');
  expect(his).not.toContain('Synthetic reader');
  await page.screenshot({ path: info.outputPath('privacy-desktop.png') });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({ path: info.outputPath('profile-phone.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});
test('BMI units, thresholds and family matching retain privacy boundaries', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const m = await import('/src/features/profile/local-profile-store.ts' as string);
    const p = m.sanitizeProfile({ ...m.newLocalProfile(), age: 30, healthConsent: false });
    const category = (kg: number) => m.calculateBmi('cm', 200, null, null, kg)?.category;
    return {
      adult: p.healthConsent,
      missing: m.calculateBmi('cm', null, null, null, 70),
      feet: m.calculateBmi('ft_in', null, 5, 10, 70)?.bmi,
      cm: m.calculateBmi('cm', 177.8, null, null, 70)?.bmi,
      categories: [category(70), category(80), category(100), category(120), category(140)],
      old: p.familyMembers,
      notes: p.additionalNotes,
    };
  });
  expect(result).toEqual({
    adult: false,
    missing: null,
    feet: 22.1,
    cm: 22.1,
    categories: ['Underweight', 'Normal', 'Overweight', 'Obesity Class I', 'Obesity Class II+'],
    old: [],
    notes: '',
  });
});

test('typeahead accepts medicine results and custom health entries', async ({ page }) => {
  await page.goto('http://localhost:5177/profile');
  await page.evaluate(async () => {
    const m = await import('/src/features/profile/local-profile-store.ts' as string);
    m.saveLocalProfile({ ...m.newLocalProfile(), age: 30, onboarded: true });
  });
  await page.reload();
  await page.route('**/api/medicines/search?*', (r) =>
    r.fulfill({
      json: {
        results: [{ id: 'synthetic', name: 'Synthetic Paracetamol', genericName: 'Paracetamol' }],
      },
    }),
  );
  await page.getByRole('tab', { name: 'Health Snapshot' }).click();
  await page.getByRole('textbox', { name: 'Ongoing medications', exact: true }).fill('para');
  await page.getByRole('button', { name: 'Synthetic Paracetamol', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Remove Synthetic Paracetamol' })).toBeVisible();
  await page
    .getByRole('textbox', { name: 'Existing conditions', exact: true })
    .fill('Custom user condition');
  await page.getByRole('textbox', { name: 'Existing conditions', exact: true }).press('Enter');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  const p = await page.evaluate(() => JSON.parse(localStorage.getItem('ayu-local-profile-v1')!));
  expect(p.ongoingMedications).toEqual(['Synthetic Paracetamol']);
  expect(p.conditions).toEqual(['Custom user condition']);
});
test('every profile tab opens without a scroll bar on common laptop screens', async ({
  page,
}, info) => {
  await page.goto('http://localhost:5177/profile');
  await page.evaluate(async () => {
    const m = await import('/src/features/profile/local-profile-store.ts' as string);
    m.saveLocalProfile({
      ...m.newLocalProfile('Reader'),
      age: 28,
      heightCm: 165,
      weightKg: 60,
      conditions: ['Asthma'],
      familyMembers: [
        {
          ...m.emptyMeasurements,
          id: 'father',
          name: 'Papa',
          relationship: 'Father',
          gender: 'Male',
          age: 60,
        },
      ],
    });
  });
  await page.reload();
  // Other computers use wider letters, so leave room for text that wraps sooner.
  await page.addStyleTag({
    content: '#main * { font-family: Verdana, "DejaVu Sans" !important; }',
  });
  const extra: Record<string, number> = {};
  for (const [width, height] of [
    [1536, 730],
    [1920, 950],
    [1366, 650],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height });
    for (const tab of ['Personal Basics', 'Health Snapshot', 'Privacy & Exports']) {
      await page.getByRole('tab', { name: tab }).click();
      for (const part of ['.health-card', '[role=tabpanel]:not([hidden])'])
        extra[`${width}x${height} ${tab} ${part}`] = await page
          .locator(part)
          .evaluate((el) => Math.max(0, el.scrollHeight - el.clientHeight));
      await page.waitForTimeout(300);
      if (height === 730)
        await page.screenshot({ path: info.outputPath(tab.slice(0, 2) + '.png') });
    }
  }
  expect(Object.entries(extra).filter(([, size]) => size > 0)).toEqual([]);
});
test('everyday words find conditions, surgeries and allergies without any request', async ({
  page,
}, info) => {
  await page.goto('http://localhost:5177/profile');
  const found = await page.evaluate(async () => {
    const m = await import('/src/features/profile/health-suggestions.ts' as string);
    const lists = [m.conditionSuggestions, m.surgerySuggestions, m.allergySuggestions];
    const find = (typed: string, list: number) => m.matchSuggestions(typed, lists[list]);
    return {
      repeated: lists.map((list) => new Set(list.map((x: string[]) => x[0])).size - list.length),
      sugar: find('sugar', 0)[0],
      bp: find('bp', 0),
      highBp: find('high bp', 0),
      stones: find('pathri', 0),
      half: find('thy', 0)[0],
      appendix: find('appendix ka operation', 1),
      section: find('c section', 1),
      womb: find('bachedani', 1),
      combiflam: find('combiflam', 2),
      nothing: find('zzz', 0),
    };
  });
  expect(found).toEqual({
    repeated: [0, 0, 0],
    sugar: 'Diabetes',
    bp: ['High blood pressure', 'Low blood pressure'],
    highBp: ['High blood pressure'],
    stones: ['Gallstones', 'Kidney stones'],
    half: 'Thyroid disorder',
    appendix: ['Appendix removal'],
    section: ['Caesarean section'],
    womb: ['Uterus removal (hysterectomy)'],
    combiflam: ['Ibuprofen / NSAID sensitivity'],
    nothing: [],
  });
  await page.getByLabel('Age', { exact: true }).fill('30');
  await page.getByRole('tab', { name: 'Health Snapshot' }).click();
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.getByRole('textbox', { name: 'Past surgeries', exact: true }).fill('stent');
  await page.getByRole('button', { name: 'Heart stent (angioplasty)', exact: true }).click();
  await page.getByRole('textbox', { name: 'Existing conditions', exact: true }).fill('My own word');
  await page.getByRole('button', { name: 'Add “My own word”', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Remove My own word' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Existing conditions', exact: true }).fill('pathri');
  await page.screenshot({ path: info.outputPath('snapshot-desktop.png') });
  await page.getByRole('button', { name: 'Let AyuTann use them', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Let AyuTann use them' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('ayu-local-profile-v1')!),
  );
  expect(saved.surgeries).toEqual(['Heart stent (angioplasty)']);
  expect(saved.conditions).toEqual(['My own word']);
  expect(saved.healthConsent).toBe(true);
  expect(requests).toEqual([]);
});
test('family context stays anonymous through follow-ups and nothing is saved from replies', async ({
  page,
}) => {
  await page.route('**/api/dev/ayu/status', (r) =>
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
  await page.route('**/api/dev/ayu/sessions', (r) =>
    r.fulfill({
      json: {
        id: crypto.randomUUID(),
        module: 'tann',
        profileId: 'local',
        mode: 'temporary',
        expiresAt: new Date(Date.now() + 1800000).toISOString(),
      },
    }),
  );
  await page.route('**/api/dev/ayu/sessions/*/messages', (r) =>
    r.fulfill({
      contentType: 'application/x-ndjson',
      body:
        JSON.stringify({
          reply: {
            text: 'A synthetic educational health explanation. A cough that started today is most often from a cold or throat irritation, and warm fluids and rest usually help. Check warning signs such as breathing trouble, high fever or chest pain, and seek medical advice if symptoms worsen or last more than a few days. Keeping the room airy and avoiding smoke can also ease the throat.',
            status: 'complete',
            language: 'en',
          },
        }) + '\n',
    }),
  );
  await page.goto('http://localhost:5177/profile');
  await page.evaluate(async () => {
    const m = await import('/src/features/profile/local-profile-store.ts' as string);
    m.saveLocalProfile({
      ...m.newLocalProfile('Private owner'),
      age: 30,
      onboarded: true,
      allergies: ['Penicillin'],
      healthConsent: true,
      familyMembers: [
        {
          ...m.emptyMeasurements,
          id: 'father',
          name: 'Private relative',
          relationship: 'Father',
          gender: 'Male',
          age: 65,
          ongoingMedications: [],
          conditions: ['Asthma'],
          surgeries: [],
          allergies: [],
        },
      ],
    });
  });
  await page.goto('http://localhost:5177/');
  await page.getByRole('button', { name: 'Open text chat', exact: true }).click();
  for (const [index, text] of ['My papa has a cough', 'Yes, it started today'].entries()) {
    const sent = page.waitForRequest('**/api/dev/ayu/sessions/*/messages');
    await page.getByPlaceholder('Write a message…').fill(text);
    await page.getByRole('button', { name: 'Send message' }).click();
    const p = (await sent).postDataJSON().userProfileContext;
    expect(p.activeSubject.relationship).toBe('Father');
    expect(p.activeSubject.conditions).toEqual(['Asthma']);
    expect(JSON.stringify(p)).not.toMatch(/Private owner|Private relative|name|email|password/);
    await expect(page.locator('.chat-turn')).toHaveCount(index + 1);
    await expect(page.getByPlaceholder('Write a message…')).toHaveValue('');
  }
  // Back to the owner: their own details, never the father's.
  // A relative who is not saved: nobody's details, never the owner's.
  for (const [index, [text, expected]] of (
    [
      ['mujhe doctor ne Augmentin di hai', 'owner'],
      ['meri maa ko bukhar hai', 'nobody'],
      ['since Monday', 'nobody'],
      ['my stomach hurts', 'owner'],
    ] as const
  ).entries()) {
    const sent = page.waitForRequest('**/api/dev/ayu/sessions/*/messages');
    await page.getByPlaceholder('Write a message…').fill(text);
    await page.getByRole('button', { name: 'Send message' }).click();
    const p = (await sent).postDataJSON().userProfileContext;
    if (expected === 'owner') {
      expect(p.activeSubject, text).toBeUndefined();
      expect(p.allergies, text).toEqual(['Penicillin']);
    } else expect(p, text).toBeUndefined();
    await expect(page.locator('.chat-turn')).toHaveCount(index + 3);
    await expect(page.getByPlaceholder('Write a message…')).toHaveValue('');
  }
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('ayu-local-profile-v1')!).tannSummaries,
    ),
  ).toEqual([]);
  await expect(page.getByRole('button', { name: 'Save takeaway' })).toHaveCount(0);
});

test('first visit and unfinished profiles render immediately, save locally and expose Gmail contact', async ({
  page,
}) => {
  const profileWrites: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' && /profile|onboard/i.test(request.url()))
      profileWrites.push(request.url());
  });
  await page.goto('http://localhost:5177/profile');
  await expect(page.getByLabel('Name', { exact: true })).toBeVisible();
  await expect(page.locator('.bmi-card')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add family member', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fill sample profile' })).toHaveCount(0);
  await page.getByLabel('Name', { exact: true }).fill('First name');
  await page.getByLabel('Age', { exact: true }).fill('28');
  await page.getByLabel('Height (cm)', { exact: true }).fill('165');
  await page.getByLabel('Weight (kg)', { exact: true }).fill('60');
  await expect(page.locator('.bmi-card')).toContainText('22.0');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('Synthetic browser reader');
  await page.getByLabel('Height (cm)', { exact: true }).fill('170');
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('ayu-local-profile-v1')!).name),
  ).toBe('First name');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('ayu-local-profile-v1')!),
  );
  expect(saved.name).toBe('Synthetic browser reader');
  expect(saved.heightCm).toBe(170);
  expect(saved.healthConsent).toBe(false);
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('ayu-local-profile-v1')!);
    p.onboarded = false;
    localStorage.setItem('ayu-local-profile-v1', JSON.stringify(p));
  });
  await page.reload();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Synthetic browser reader');
  await page.getByRole('tab', { name: 'Health Snapshot' }).click();
  await expect(page.getByRole('heading', { name: 'Health snapshot', exact: true })).toBeVisible();
  const contact = page.getByRole('link', { name: 'Contact Us', exact: true }).first();
  await expect(contact).toHaveAttribute(
    'href',
    'https://mail.google.com/mail/?view=cm&fs=1&to=ayuumitra%40gmail.com&su=AyuMitra%20Feedback',
  );
  await expect(contact).toHaveAttribute('target', '_blank');
  await expect(contact).toHaveAttribute('rel', 'noopener noreferrer');
  expect(profileWrites).toEqual([]);
});

test('a baby or child can be added with health details, used only after a parent allows it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1437, height: 661 });
  await page.goto('http://localhost:5177/profile');
  await page.evaluate(async () => {
    const m = await import('/src/features/profile/local-profile-store.ts' as string);
    m.saveLocalProfile({ ...m.newLocalProfile('Reader'), age: 30, healthConsent: true });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Add family member', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Family member' });
  await form.getByLabel('Gender').selectOption('Male');
  await form.getByLabel('Relationship').selectOption('Son');
  await form.getByLabel('Name', { exact: true }).fill('Rohan');
  // Neither box, or 0 years alone, is not enough.
  const save = form.getByRole('button', { name: 'Save family member' });
  await expect(form.getByRole('alert')).toHaveCount(0);
  await form.getByLabel('Name', { exact: true }).fill('');
  await save.click();
  await expect(form.getByText('Please add a name.')).toBeVisible();
  await expect(form.getByLabel('Name', { exact: true })).toBeFocused();
  await expect(form.getByText('Add the years, the months or both.')).toBeVisible();
  await page.waitForTimeout(300);
  if (process.env.AYU_SHOTS) await page.screenshot({ path: process.env.AYU_SHOTS + '/err.png' });
  await form.getByLabel('Name', { exact: true }).fill('Rohan');
  await expect(form.getByText('Please add a name.')).toHaveCount(0);
  await form.getByLabel('Years').fill('0');
  await expect(form.getByText('Please add the months')).toBeVisible();
  await form.getByLabel('Weight (kg)').fill('900');
  await expect(form.getByText('Use a number from 1 to 700.')).toBeVisible();
  await save.click();
  await expect(form).toBeVisible();
  await form.getByLabel('Years').fill('');
  await form.getByLabel('Months').fill('8');
  await form.getByLabel('Weight (kg)').fill('8.5');
  await expect(form.locator('.bmi-card')).toHaveCount(0);
  await form.getByRole('button', { name: 'Penicillin allergy' }).click();
  if (process.env.AYU_SHOTS) await page.screenshot({ path: process.env.AYU_SHOTS + '/baby.png' });
  await form.getByRole('button', { name: 'Save family member' }).click();
  await expect(page.locator('.family-list')).toContainText('Son, 8 months');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();

  const sent = () =>
    page.evaluate(async () => {
      const m = await import('/src/features/profile/local-profile-store.ts' as string);
      return m.clinicalPayload(m.readLocalProfile().familyMembers[0]);
    });
  expect(await sent()).toEqual({ age: 0, ageMonths: 8, gender: 'Male' });

  await page.getByRole('button', { name: 'Edit' }).click();
  await expect(form.getByRole('button', { name: 'Remove Penicillin allergy' })).toBeVisible();
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: 'Save family member' }).click();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  expect(await sent()).toMatchObject({
    ageMonths: 8,
    guardianConsent: true,
    allergies: ['Penicillin allergy'],
    weightKg: 8.5,
    bmi: null,
  });

  // Above 1 year the months can stay empty, and adults keep the BMI card.
  await page.getByRole('button', { name: 'Edit' }).click();
  await form.getByLabel('Years').fill('35');
  await form.getByLabel('Months').fill('');
  await expect(form.getByRole('checkbox')).toHaveCount(0);
  await expect(form.locator('.bmi-card')).toHaveCount(0);
  await form.getByLabel('Height (cm)').fill('170');
  await form.getByLabel('Weight (kg)').fill('70');
  await expect(form.locator('.bmi-card')).toContainText('24.2');

  await page.setViewportSize({ width: 375, height: 760 });
  await form.getByLabel('Years').fill('');
  await form.getByLabel('Months').fill('18');
  if (process.env.AYU_SHOTS) await page.screenshot({ path: process.env.AYU_SHOTS + '/baby2.png' });
  const across = await form.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(across).toBeLessThanOrEqual(0);
  // Any relative can have months, and 18 months reads as a parent would expect.
  await form.getByLabel('Relationship').selectOption('Brother');
  await save.click();
  await expect(page.locator('.family-list')).toContainText('Brother, 1 year 6 months');
});
