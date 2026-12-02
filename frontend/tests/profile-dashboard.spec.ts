/** Verifies profile migration, BMI, anonymous family selection, editable dashboard and local exports. */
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
  await dialog.getByLabel('Age', { exact: true }).fill('60');
  await page.screenshot({ path: info.outputPath('family-sheet.png') });
  await dialog.getByRole('button', { name: 'Save family member', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('profile-desktop.png') });
  await page.getByRole('tab', { name: 'Privacy & Exports' }).click();
  const jsonEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download Data (JSON)', exact: true }).click();
  expect((await jsonEvent).suggestedFilename()).toBe('ayumitra-health-summary.json');
  const pdfEvent = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Download Health Summary (FHIR PDF)', exact: true })
    .click();
  const pdf = await pdfEvent;
  expect(pdf.suggestedFilename()).toBe('ayumitra-fhir-health-summary.pdf');
  await pdf.saveAs(info.outputPath('summary.pdf'));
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
test('family context stays anonymous through follow-ups and takeaways require explicit saving', async ({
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
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('ayu-local-profile-v1')!).tannSummaries,
    ),
  ).toEqual([]);
  await page.getByRole('button', { name: 'Save takeaway', exact: true }).last().click();
  expect(
    (
      await page.evaluate(
        () => JSON.parse(localStorage.getItem('ayu-local-profile-v1')!).tannSummaries,
      )
    ).length,
  ).toBe(1);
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
  await page.getByRole('button', { name: 'Fill sample profile', exact: true }).click();
  await expect(page.locator('.bmi-card')).toContainText('22.0');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic browser reader');
  await page.getByLabel('Height (cm)', { exact: true }).fill('170');
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('ayu-local-profile-v1')!).name),
  ).toBe('Sample Test User');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('ayu-local-profile-v1')!),
  );
  expect(saved.name).toBe('Synthetic browser reader');
  expect(saved.heightCm).toBe(170);
  expect(saved.healthConsent).toBe(true);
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
