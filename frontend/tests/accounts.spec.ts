// Signs up, signs in and leaves the way a person would, and checks that nothing personal stays
// behind in the browser.
import { expect, test, type Page } from '@playwright/test';

const site = 'http://localhost:5179';
const password = 'Mango#Tree77Rive';
let count = 0;
const newEmail = () => `person${Date.now()}${count++}@gmail.com`;

async function latestCode(page: Page, email: string) {
  const inbox = await (await page.request.get(site + '/api/test-inbox')).json();
  const mail = inbox.find((item: { to: string }) => item.to === email);
  return /\d{6}/.exec(mail.text)![0];
}
async function enterCode(page: Page, email: string) {
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await page.getByLabel('6-digit code').fill(await latestCode(page, email));
  await page.getByRole('button', { name: 'Confirm email' }).click();
}
/** Goes from the email step to the last step. */
async function signUp(page: Page, email: string, name = 'Asha') {
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await enterCode(page, email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Save password' }).click();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Age').fill('30');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Skip for now' }).click();
}
async function agree(page: Page) {
  await expect(page.getByText('You can turn this off in Profile')).toBeVisible();
  await page.getByLabel('I agree to the').check();
  await page.getByRole('button', { name: 'Start chatting' }).click();
}
async function say(page: Page, text: string) {
  const box = page.getByRole('dialog').getByRole('textbox').first();
  await box.fill(text);
  await box.press('Enter');
  await expect(page.getByText('What has been on your mind today?').last()).toBeVisible();
}
const stored = (page: Page) =>
  page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
async function openPrivacy(page: Page) {
  await page.goto(site + '/profile');
  await page.getByRole('tab', { name: 'Privacy & Exports' }).click();
}

test('the site opens freely and asks for an account only for voice or a profile', async ({
  page,
}) => {
  const welcome = page.getByRole('heading', { name: 'Welcome to AyuMitra' });
  for (const path of ['/', '/ayumann', '/medicines']) {
    await page.goto(site + path);
    await expect(page.getByRole('main')).toBeVisible();
    await page.waitForTimeout(600);
    await expect(page).toHaveURL(site + path);
    await expect(welcome).toHaveCount(0);
  }
  await page.goto(site + '/profile');
  await expect(page.getByRole('heading', { name: 'Your health, in one place' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.goBack();
  await page.getByRole('button', { name: 'Create free account' }).click();
  await expect(welcome).toBeVisible();

  await page.goto(site + '/ayumann');
  await page.getByRole('button', { name: 'Tap to Speak' }).click();
  await expect(page.getByText('Talking with AyuMann needs an account. It is free.')).toBeVisible();
  await page.getByRole('button', { name: /Emergency help/ }).click();
  await expect(page.getByRole('dialog')).toContainText('112');
});

test('a person signs up, chats, comes back and signs out', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const email = newEmail();
  await page.goto(site + '/ayumann');
  await page
    .getByRole('button', { name: /chat|talk/i })
    .first()
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create free account' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome to AyuMitra' })).toBeVisible();

  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByRole('alert')).toHaveText('Enter your email.');
  await page.getByLabel('Email').fill('asha');
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByRole('alert')).toContainText('Check the email');
  await page.getByLabel('Email').fill('someone@mailinator.com');
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByRole('alert')).toContainText(/temporary/i);

  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByLabel('6-digit code').fill('000000');
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.getByRole('alert')).toContainText('Type the 6 digits');
  const boxes = page.locator('.acct-code');
  await expect(boxes).toHaveAttribute('data-wrong', 'true');
  // The field is ready again, and typing starts a fresh code.
  await expect(page.getByLabel('6-digit code')).toBeFocused();
  await page.keyboard.type('4');
  await expect(page.getByLabel('6-digit code')).toHaveValue('4');
  await expect(boxes).toHaveAttribute('data-wrong', 'false');
  await enterCode(page, email);
  await expect(boxes).toHaveAttribute('data-right', 'true');
  await expect(page.getByRole('button', { name: 'Email confirmed' })).toBeVisible();

  const box = page.getByLabel('Password', { exact: true });
  await box.fill('Password2024#x');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('alert')).toContainText('Not saved yet');
  await box.fill(password);
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('button', { name: 'Password saved' })).toBeVisible();
  await page.getByLabel('Name', { exact: true }).fill('Asha');
  await page.getByLabel('Age').fill('16');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('18');
  await page.getByLabel('Age').fill('30');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await agree(page);

  // The chat they first asked for opens by itself.
  await expect(page.getByRole('dialog')).toBeVisible();
  await say(page, 'my private worry');
  await page.waitForTimeout(500);
  expect(await stored(page)).not.toMatch(/private worry|Asha|gmail/);

  await page.reload();
  await openPrivacy(page);
  await expect(page.getByText('Signed in as ' + email)).toBeVisible();
  const chats = () =>
    page.evaluate(async () =>
      (await fetch('/api/account/chats', { headers: { 'X-Ayu-Preview': '1' } })).text(),
    );
  expect(await chats()).toContain('my private worry');

  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  const toast = page.locator('.top-toast');
  await expect(toast).toHaveText('Changes saved');
  expect((await toast.boundingBox())!.y).toBeLessThan(60);

  await page.getByRole('button', { name: 'Sign out' }).click();
  const dialog = page.getByRole('dialog', { name: 'Sign out?' });
  await dialog.getByRole('button', { name: 'Stay signed in' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await dialog.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByText('You are signed out.')).toBeVisible();
  await expect(page).toHaveURL(site + '/');
  expect(await stored(page)).not.toMatch(/private worry|Asha|gmail/);
  expect(await chats()).toContain('sign_in_required');
  await page.goBack();
  await expect(page.getByText(email)).toBeHidden();

  // The same browser is already known, so the password alone is enough to return.
  await page.goto(site + '/sign-in');
  await page.getByRole('button', { name: 'Sign in' }).last().click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(site + '/');
  expect(errors).toEqual([]);
});

test('a guest is told the rules, gets ten messages, and cannot start again in a new window', async ({
  page,
  browser,
}) => {
  await page.goto(site + '/');
  await page.getByRole('button', { name: 'Open text chat' }).click();
  const chat = page.getByRole('dialog');
  await expect(chat).toContainText('You can send 10 messages to AyuTann without an account.');
  await expect(chat).toContainText('This chat will not be saved.');
  await expect(chat.getByRole('checkbox', { name: 'Temporary Chat' })).toHaveCount(0);

  // Voice inside the chat asks for the free account too.
  await chat.getByRole('button', { name: 'Voice chat' }).click();
  await expect(page.getByText('Talking with AyuTann needs an account. It is free.')).toBeVisible();
  await page.goBack();
  await page.getByRole('button', { name: 'Open text chat' }).click();

  for (let left = 9; left > 0; left--) {
    await say(page, 'I slept badly, night ' + left);
    await expect(chat.locator('.guest-count')).toContainText(
      left === 1 ? '1 free message left' : left + ' free messages left',
    );
  }
  await say(page, 'and the last one');
  await expect(
    chat.getByRole('heading', { name: 'Your free messages with AyuTann are used up' }),
  ).toBeVisible();
  await expect(chat.getByRole('textbox')).toHaveCount(0);
  await expect(chat).toContainText('and the last one');
  expect(await stored(page)).not.toMatch(/slept badly/);
  await chat.getByRole('button', { name: 'Emergency help' }).click();
  await expect(page.getByRole('dialog')).toContainText('112');

  // A private window has no cookie and no storage, yet the messages stay used.
  const fresh = await browser.newContext();
  const other = await fresh.newPage();
  await other.goto(site + '/');
  await other.getByRole('button', { name: 'Open text chat' }).click();
  await expect(
    other.getByRole('heading', { name: 'Your free messages with AyuTann are used up' }),
  ).toBeVisible();
  await fresh.close();
});

test('leaving the profile asks about unsaved changes, and only then', async ({ page }) => {
  await page.goto(site + '/sign-in');
  await signUp(page, newEmail());
  await agree(page);
  await expect(page).toHaveURL(site + '/');
  const ask = page.getByRole('dialog', { name: 'Save your changes?' });
  const name = page.getByLabel('Name', { exact: true }).first();
  const open = async () => {
    await page.locator('a[href="/profile"]').first().click();
    await expect(name).toBeVisible();
  };
  const back = page.getByRole('link', { name: 'Back', exact: true });

  // Nothing changed, or a change that was undone: no question.
  await open();
  await back.click();
  await expect(page).toHaveURL(site + '/');
  await open();
  await name.fill('Ash');
  await name.fill('Asha');
  await back.click();
  await expect(page).toHaveURL(site + '/');
  await expect(ask).toBeHidden();

  await open();
  await name.fill('Asha Rao');
  await back.click();
  await ask.getByRole('button', { name: 'Close' }).click();
  await expect(ask).toBeHidden();
  await expect(name).toHaveValue('Asha Rao');
  // The browser's own back button asks too.
  await page.goBack();
  await ask.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page).toHaveURL(site + '/');
  await open();
  await expect(name).toHaveValue('Asha');

  await page.getByRole('tab', { name: 'Health Snapshot' }).click();
  await page.getByRole('button', { name: 'Appendix removal' }).click();
  await expect(page.locator('.health-card')).toContainText('Appendix removal');
  await page.locator('a[href="/medicines"]').first().click();
  await ask.getByRole('button', { name: 'Save and leave' }).click();
  await expect(page).toHaveURL(site + '/medicines');
  await page.goto(site + '/profile');
  await expect(page.locator('.health-card')).toContainText('Appendix removal');

  // Signing out with a change still open must not get stuck behind the question.
  await name.fill('Someone');
  await page.getByRole('tab', { name: 'Privacy & Exports' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByText('You are signed out.')).toBeVisible();
  await expect(page).toHaveURL(site + '/');
});

test('the next person on a shared computer sees nothing of the last one', async ({
  page,
  context,
}) => {
  await page.goto(site + '/sign-in');
  await signUp(page, newEmail(), 'Asha');
  await agree(page);
  await expect(page).toHaveURL(site + '/');
  const other = await context.newPage();
  await openPrivacy(other);
  await openPrivacy(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sign out' }).click();
  // A second open tab locks itself too.
  await expect(other.getByRole('button', { name: 'Create free account' })).toBeVisible();

  await page.goto(site + '/sign-in');
  await signUp(page, newEmail(), 'Ravi');
  await agree(page);
  await expect(page).toHaveURL(site + '/');
  await page.goto(site + '/profile');
  await expect(page.getByLabel('Name', { exact: true }).first()).toHaveValue('Ravi');
  await expect(page.getByText('Asha')).toHaveCount(0);
});

test('deleting needs reasons, a warning and a full three-second hold', async ({ page }) => {
  const email = newEmail();
  await page.goto(site + '/sign-in');
  await signUp(page, email);
  await agree(page);
  await expect(page).toHaveURL(site + '/');
  await openPrivacy(page);
  await page.getByRole('button', { name: 'Delete my profile' }).click();
  await page.getByText('Hard to use').click();
  await page.getByRole('button', { name: 'Continue' }).click();
  const hold = page.getByRole('button', { name: 'Hold to delete everything' });
  await hold.click();
  await hold.hover();
  await page.mouse.down();
  await page.waitForTimeout(1200);
  await page.mouse.up();
  await page.waitForTimeout(2500);
  await expect(hold).toBeVisible();
  await page.mouse.down();
  await expect(page.getByText('Your account and all your data are deleted.')).toBeVisible({
    timeout: 8000,
  });
  await page.mouse.up();
  await page.goto(site + '/sign-in');
  await page.getByRole('button', { name: 'Sign in' }).last().click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).not.toBeEmpty();
});

test('chats already on this device move to the account only when the person says so', async ({
  page,
}) => {
  await page.goto(site);
  await page.evaluate(() =>
    localStorage.setItem(
      'ayu-local-chats-v1',
      JSON.stringify([
        {
          id: 'old-1',
          module: 'tann',
          updatedAt: Date.now(),
          messages: [{ role: 'user', text: 'an older question' }],
        },
      ]),
    ),
  );
  await page.goto(site + '/sign-in');
  await signUp(page, newEmail());
  await page.getByLabel('I agree to the').check();
  await page.getByRole('button', { name: 'Start chatting' }).click();
  await expect(page.getByRole('alert')).toContainText('Choose');
  await page.getByLabel('They are mine').check();
  await page.getByRole('button', { name: 'Start chatting' }).click();
  await expect(page).toHaveURL(site + '/');
  expect(await stored(page)).not.toContain('an older question');
  const chats = await page.evaluate(async () =>
    (await fetch('/api/account/chats', { headers: { 'X-Ayu-Preview': '1' } })).text(),
  );
  expect(chats).toContain('an older question');
});

for (const width of [320, 375, 1280])
  test(`the sign-up steps fit a ${width}px screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const shot = async (name: string) => {
      const extra = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(extra, name).toBeLessThanOrEqual(0);
      if (process.env.AYU_SHOTS)
        await page.screenshot({
          path: `${process.env.AYU_SHOTS}/${width}-${name}.png`,
          fullPage: true,
        });
    };
    const email = newEmail();
    await page.goto(site + '/profile');
    await expect(page.getByRole('button', { name: 'Create free account' })).toBeVisible();
    await page.waitForTimeout(700);
    await shot('0-invite');
    await page.goto(site + '/sign-in');
    await page.getByLabel('Email').fill(email);
    await shot('1-email');
    await page.getByRole('button', { name: 'Email me a code' }).click();
    await page.getByLabel('6-digit code').fill('123');
    await shot('2-code');
    await enterCode(page, email);
    await page.getByRole('button', { name: 'Suggest a strong password' }).click();
    await shot('3-password');
    await page.getByRole('button', { name: 'Save password' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Asha');
    await page.getByLabel('Age').fill('30');
    await shot('4-about');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await shot('5-health');
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await shot('6-privacy');
    await agree(page);
    await expect(page).toHaveURL(site + '/');
    await openPrivacy(page);
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await page.waitForTimeout(400);
    await shot('7-profile');
    // At the end of the page, or of the card where that scrolls, nothing covers the last button.
    await page.mouse.move(width / 2 + 60, 400);
    await page.mouse.wheel(0, 5000);
    await page.waitForTimeout(400);
    const bars = await page.evaluate(() => {
      const button = document.querySelector('.profile-delete')!.getBoundingClientRect();
      const hit = document.elementFromPoint(button.x + 20, button.bottom - 4);
      return { covered: !hit?.closest('.profile-delete'), bottom: button.bottom, scroll: scrollY };
    });
    expect(bars).toMatchObject({ covered: false });
    await page.getByRole('button', { name: 'Delete my profile' }).click();
    await page.waitForTimeout(400);
    await shot('8-reasons');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Hold to delete everything' }).hover();
    await page.mouse.down();
    await page.waitForTimeout(1500);
    await shot('9-hold');
    await page.mouse.up();
  });

for (const [width, height] of [
  [1440, 800],
  [375, 760],
])
  test(`nothing scrolls without a reason or leaves blank space at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const shot = (name: string) =>
      process.env.AYU_SHOTS
        ? page.screenshot({ path: `${process.env.AYU_SHOTS}/look-${width}-${name}.png` })
        : undefined;
    const extra = (selector: string) =>
      page.locator(selector).evaluate((el) => ({
        across: el.scrollWidth - el.clientWidth,
        down: el.scrollHeight - el.clientHeight,
      }));
    await page.goto(site + '/sign-in');
    const google = page.getByRole('button', { name: 'Continue with Google' });
    const colour = () => google.evaluate((el) => getComputedStyle(el).backgroundColor);
    const before = await colour();
    await google.hover();
    await page.waitForTimeout(400);
    expect(await colour()).not.toBe(before);
    await shot('google');

    const email = newEmail();
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Email me a code' }).click();
    await enterCode(page, email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Save password' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Asha');
    await page.getByLabel('Age').fill('30');
    await page.getByLabel('Height (cm)').fill('5.4');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('check the height');
    await page.getByRole('button', { name: 'ft-in' }).click();
    await page.getByLabel('Feet').fill('5');
    await page.getByLabel('Inches').fill('4');
    await page.getByLabel('Weight (kg)').fill('60');
    await shot('about');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Existing conditions' }).click();
    await page.getByRole('button', { name: 'Asthma', exact: true }).click();
    await page.getByRole('button', { name: 'Past surgeries' }).click();
    await expect(page.getByRole('button', { name: /Existing conditions/ })).toContainText('Asthma');
    await shot('health');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    const agreeLine = await page.locator('.acct-tick > span').boundingBox();
    expect(agreeLine!.height).toBeLessThan(34);
    await page.getByRole('button', { name: 'privacy policy' }).click();
    await page.waitForTimeout(400);
    await shot('policy');
    expect((await extra('.policy-dialog')).across).toBe(0);
    await page.getByRole('button', { name: 'Close' }).click();
    await agree(page);
    await expect(page).toHaveURL(site + '/');

    for (const [path, name] of [
      ['/', 'tann'],
      ['/ayumann', 'mann'],
    ]) {
      await page.goto(site + path);
      await page.getByRole('button', { name: 'Open text chat' }).first().click();
      await expect(page.locator('.chat-welcome')).toBeVisible();
      await page.waitForTimeout(900);
      await shot('chat-' + name);
      expect((await extra('.chat-messages')).down).toBe(0);
    }

    await page.goto(site + '/profile');
    await expect(page.locator('.health-card')).toContainText('5′4″');
    await expect(page.locator('.health-card')).toContainText('22.7');
    if (width > 860) {
      const wide = await page.evaluate(() => {
        const text = document.createRange();
        text.selectNodeContents(document.querySelector('.profile-workspace h1')!);
        const card = document.querySelector('.health-card')!.getBoundingClientRect();
        return card.width - text.getBoundingClientRect().width;
      });
      expect(Math.abs(wide)).toBeLessThan(6);
    }
    const names = ['Personal Basics', 'Health Snapshot', 'Privacy & Exports'];
    for (const name of names) {
      await page.getByRole('tab', { name }).click();
      await page.waitForTimeout(300);
      await shot('profile-' + name.slice(0, 2));
      // The last thing in each card sits close to the card's own bottom edge.
      const blank = await page.evaluate(() => {
        const gap = (card: Element, last: Element) =>
          card.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom;
        const panel = document.querySelector('[role=tabpanel]:not([hidden])')!;
        return [
          gap(
            document.querySelector('.health-card')!,
            document.querySelector('.health-card')!.lastElementChild!,
          ),
          gap(panel, panel.lastElementChild!),
        ];
      });
      for (const size of blank) expect(size, name).toBeLessThan(40);
    }
    await page.getByRole('button', { name: 'Delete my profile' }).click();
    await page.waitForTimeout(400);
    await shot('leaving');
    expect(await extra('.leave-dialog')).toEqual({ across: 0, down: 0 });
  });

test('AyuMann asks after what AyuTann was told, and every note can be deleted', async ({
  page,
}) => {
  const shots = process.env.AYU_SHOTS;
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(site + '/sign-in');
  await signUp(page, newEmail());
  await agree(page);
  await expect(page).toHaveURL(site + '/');
  const open = async (path: string) => {
    await page.goto(site + path);
    await page.getByRole('button', { name: 'Open text chat' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
  };
  const dialog = page.getByRole('dialog');
  await open('/');
  await say(page, 'I have fever since yesterday');
  await expect(page.getByText(/can I remember/i)).toHaveCount(0);
  const read = page.waitForResponse((reply) => reply.url().endsWith('/remember'));
  await dialog.getByRole('button', { name: /close/i }).first().click();
  await read;

  await open('/ayumann');
  const box = dialog.getByRole('textbox').first();
  await box.fill('hi');
  await box.press('Enter');
  await expect(page.getByText('You told AyuTann you had a fever. Is it gone now?')).toBeVisible();
  await expect(page.getByText('[asked]')).toHaveCount(0);
  if (shots) await page.screenshot({ path: shots + '/mann.png' });
  await say(page, 'I fought with my sister and could not sleep');
  const again = page.waitForResponse((reply) => reply.url().endsWith('/remember'));
  await dialog.getByRole('button', { name: /close/i }).first().click();
  await again;

  await openPrivacy(page);
  const notes = page.locator('.memory-list li');
  await expect(notes).toHaveCount(3);
  await expect(notes.filter({ hasText: 'You: fought with sister' })).toContainText(
    'AyuTann cannot see this',
  );
  await expect(notes.filter({ hasText: 'Sleeping badly' })).toContainText('hint for AyuTann');
  await page.locator('.memory-section').scrollIntoViewIfNeeded();
  if (shots) await page.screenshot({ path: shots + '/notes.png' });
  await page.getByRole('button', { name: 'Delete note: You: had fever' }).click();
  await expect(notes).toHaveCount(2);
  await page.getByRole('button', { name: 'Delete all notes' }).click();
  await expect(page.getByText('No notes yet.')).toBeVisible();
  await page.getByLabel('Keep small notes from my chats').uncheck();
  await page.reload();
  await page.getByRole('tab', { name: 'Privacy & Exports' }).click();
  await expect(page.getByLabel('Keep small notes from my chats')).not.toBeChecked();
});

test('the privacy policy and terms have their own web addresses', async ({ page }) => {
  for (const [path, words] of [
    ['/privacy', 'What Google’s AI receives'],
    ['/terms', 'Use it kindly'],
  ]) {
    await page.goto(site + path);
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: words })).toBeVisible();
    await dialog.getByRole('button', { name: /close/i }).first().click();
    await expect(page).toHaveURL(site + '/');
    await expect(dialog).toHaveCount(0);
  }
});

test('the empty chat fits without scrolling', async ({ browser }) => {
  // Its own device, because another test uses up the free messages of the usual one.
  const page = await browser.newPage({ userAgent: 'Mozilla/5.0 (Macintosh) Safari/605.1 Fit' });
  const checked = page.waitForResponse((reply) => reply.url().includes('/api/account/'));
  await page.goto(site + '/');
  await checked;
  await expect(async () => {
    if (!(await page.getByRole('dialog').isVisible()))
      await page.getByRole('button', { name: 'Open text chat' }).click({ timeout: 1000 });
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 2000 });
  }).toPass();
  await expect(page.locator('.chat-suggestions button')).toHaveCount(2);
  for (const [width, height] of [
    [1297, 689],
    [1280, 600],
    [390, 844],
    [360, 640],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() =>
        page.locator('.chat-messages').evaluate((box) => box.scrollHeight - box.clientHeight),
      )
      .toBe(0);
  }
  await page.close();
});

test('one opening question follows an earlier chat and both change each time', async ({ page }) => {
  const questions = () => page.locator('.chat-suggestions button').allTextContents();
  await page.goto(site + '/sign-in');
  await signUp(page, newEmail());
  await agree(page);
  await expect(page).toHaveURL(site + '/');
  await page.getByRole('button', { name: 'Open text chat' }).click();
  await say(page, 'mujhe kal se bukhar hai');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'New Chat' }).click();
  await expect(page.locator('.chat-suggestions button')).toHaveCount(2);
  const first = await questions();
  expect(first[1]).toMatch(/fever/i);
  await dialog.getByRole('button', { name: /close/i }).first().click();
  await page.getByRole('button', { name: 'Open text chat' }).click();
  await expect(page.locator('.chat-suggestions button')).toHaveCount(2);
  const second = await questions();
  expect(second[1]).toMatch(/fever/i);
  expect(second).not.toContain(first[0]);
  expect(second).not.toContain(first[1]);
  // AyuMann never hints at what AyuTann was told.
  await page.goto(site + '/ayumann');
  await page.getByRole('button', { name: 'Open text chat' }).click();
  await expect(page.locator('.chat-suggestions button')).toHaveCount(2);
  expect((await questions()).join()).not.toMatch(/fever/i);
});
