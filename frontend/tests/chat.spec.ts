import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

async function managedIdentity(page: Page, request: APIRequestContext) {
  const fixture = await request.get('http://127.0.0.1:3191/test-identity');
  const { id, token } = await fixture.json();
  const user = {
    id,
    name: 'Kavya Rao',
    email: 'kavya@example.test',
    emailVerified: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const session = {
    id,
    userId: id,
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    token: 'test-cookie',
  };
  let signedIn = false;
  await page.route('**/test-auth/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (/sign-(?:in|up)\/email$/.test(path)) {
      signedIn = true;
      return route.fulfill({ json: { user, token: 'test-cookie' } });
    }
    if (path.endsWith('/get-session'))
      return route.fulfill({
        json: signedIn ? { user, session } : null,
        headers: signedIn ? { 'set-auth-jwt': token } : {},
      });
    if (path.endsWith('/token'))
      return route.fulfill(
        signedIn ? { json: { token } } : { status: 401, json: { message: 'Sign in needed.' } },
      );
    if (path.endsWith('/sign-out')) {
      signedIn = false;
      return route.fulfill({ json: { success: true } });
    }
    return route.fulfill({ status: 404, json: { message: 'Unexpected managed auth call.' } });
  });
}

test('signup, onboarding, family selection, real session lifecycle and draft recovery', async ({
  page,
  request,
}) => {
  test.setTimeout(75000);
  await managedIdentity(page, request);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  await page.getByRole('button', { name: 'Open text chat' }).click();
  await page.getByRole('button', { name: 'Create an account', exact: true }).click();
  await page.getByLabel('Your name').fill('Kavya Rao');
  await page.getByLabel('Email', { exact: true }).fill('kavya@example.test');
  await page.getByLabel('Password', { exact: true }).fill('fixture-password');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Set up your profile' })).toBeVisible();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Kavya Rao');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByLabel('Allergies', { exact: false }).fill('Unknown');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'Save profile' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAccessibleName('AyuTann');
  await dialog.getByRole('button', { name: 'Manage profiles' }).click();
  await page.getByText('Family members', { exact: true }).click();
  await page.getByRole('button', { name: 'Add a family member' }).click();
  const household = page.locator('form.inline-editor');
  await household.getByLabel('Name', { exact: true }).fill('Anirudh Rao');
  await household.getByLabel('Relationship').fill('Brother');
  await household.getByLabel('I have this adult’s permission').check();
  await household.getByRole('button', { name: 'Add profile' }).click();
  await expect(page.getByRole('listitem').getByText('Anirudh Rao', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back', exact: true }).click();

  await page.getByRole('button', { name: 'Open text chat' }).click();
  await dialog.getByLabel('Chat profile').selectOption({ label: 'Anirudh Rao' });
  await expect(dialog.getByRole('checkbox', { name: 'Temporary chat' })).not.toBeChecked();
  await dialog.getByRole('checkbox', { name: 'Temporary chat' }).check();
  const started = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/v1/sessions') && response.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Start chat' }).click();
  const startedPayload = await (await started).json();
  expect(startedPayload.mode).toBe('temporary');
  await expect(dialog).toHaveAccessibleName('AyuTann');

  await dialog.getByRole('button', { name: 'Toggle chat history' }).click();
  await expect(dialog.getByRole('complementary', { name: 'Chat history' })).toHaveCSS(
    'width',
    '56px',
  );
  await dialog.getByRole('button', { name: 'Toggle chat history' }).click();
  await expect(dialog.getByRole('complementary', { name: 'Chat history' })).toBeVisible();

  const draft = dialog.getByRole('textbox', { name: 'Message', exact: true });
  await draft.fill('This is a test question about health.');
  await dialog.getByRole('button', { name: 'Send message' }).click();
  await expect(dialog.getByRole('alert')).toContainText('AI conversation is currently unavailable');
  await expect(draft).toHaveValue('This is a test question about health.');
  await expect(dialog.getByRole('button', { name: 'Retry' })).toBeVisible();

  await draft.fill("I can't breathe");
  await draft.press('Enter');
  await expect(dialog.getByText('Safety guidance', { exact: true })).toBeVisible();
  await expect(draft).toHaveValue('');
  await dialog.getByRole('button', { name: 'Attachment options' }).click();
  await expect(dialog.getByText('Up to 12 photos · 15 MB each')).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(dialog).toHaveAccessibleName('AyuTann');

  await dialog.getByLabel('Change chat profile').selectOption({ label: 'Kavya Rao (self)' });
  await expect(dialog.getByLabel('Change chat profile').locator('option:checked')).toHaveText(
    'Kavya Rao (self)',
  );
  await expect(dialog.getByText('Temporary Chat', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Safety guidance', { exact: true })).toHaveCount(0);
  await expect(draft).toHaveValue('');

  await page.route(
    '**/api/v1/sessions/*/messages',
    async (route) => {
      await route.fulfill({
        status: 401,
        json: { error: { code: 'unauthenticated', message: 'Expired for this test.' } },
      });
    },
    { times: 1 },
  );
  await draft.fill('Draft kept during sign-in.');
  await draft.press('Enter');
  await expect(dialog).toHaveAccessibleName('Sign in to AyuMitra');
  await dialog.getByLabel('Email', { exact: true }).fill('kavya@example.test');
  await dialog.getByLabel('Password', { exact: true }).fill('fixture-password');
  await dialog.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(dialog).toHaveAccessibleName('AyuTann');
  await expect(draft).toHaveValue('Draft kept during sign-in.');
  await page.context().setOffline(true);
  await expect(dialog.getByRole('button', { name: 'Send message' })).toBeDisabled();
  await expect(draft).toHaveValue('Draft kept during sign-in.');
  await page.context().setOffline(false);
  await expect(dialog.getByRole('button', { name: 'Send message' })).toBeEnabled();

  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('button', { name: 'Open text chat' }).click();
  await expect(draft).toHaveValue('Draft kept during sign-in.');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const storage = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  expect(storage).not.toMatch(/Draft kept|breathe|Catalog result/);
  await expect(page.getByText('Chat ended.', { exact: true })).toHaveCount(0);
  await page.goto('/ayumann');

  await page.getByRole('button', { name: 'Open text chat' }).click();
  await expect(dialog.getByLabel('Chat profile').getByRole('option')).toHaveCount(1);
  await expect(dialog.getByLabel('Chat profile').getByRole('option')).toHaveText(
    'Kavya Rao (self)',
  );
});
