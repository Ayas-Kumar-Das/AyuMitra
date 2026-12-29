// Shows which password rules are met while someone types.
// The server checks the same rules again (backend/src/accounts/password-rules.js), so a weak
// password cannot be saved by getting around this screen. A backend test keeps the two in step.

const common = [
  'password',
  'passw0rd',
  'welcome',
  'qwerty',
  'asdf',
  'zxcv',
  'admin',
  'letmein',
  'iloveyou',
  'india',
  'krishna',
  'ganesh',
  'sairam',
  'jaihind',
  'ayumitra',
  'ayutann',
  'ayumann',
  'cricket',
  'dragon',
  'monkey',
];
const plain = (value: string) =>
  value
    .toLowerCase()
    .replace(/@/g, 'a')
    .replace(/0/g, 'o')
    .replace(/[1!]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/\$/g, 's');
function hasRun(value: string) {
  for (let i = 0; i + 3 < value.length; i++) {
    const steps = [1, 2, 3].map((k) => value.charCodeAt(i + k) - value.charCodeAt(i + k - 1));
    if (steps.every((step) => step === steps[0]) && [-1, 0, 1].includes(steps[0])) return true;
  }
  return false;
}
const personalWords = (personal: string[]) =>
  personal
    .flatMap((value) =>
      value
        .toLowerCase()
        .split('@')[0]
        .split(/[^\p{L}]+/u),
    )
    .filter((word) => [...word].length >= 4);

export type PasswordRule = 'length' | 'capital' | 'small' | 'mixed' | 'personal' | 'guessable';
export const passwordRules: [PasswordRule, string][] = [
  ['length', 'At least 12 characters'],
  ['capital', 'A capital letter (A–Z)'],
  ['small', 'A small letter (a–z)'],
  ['mixed', 'A number and a symbol'],
  ['personal', 'Not your name or email'],
  ['guessable', 'Nothing easy to guess, like “Password” or “1234”'],
];

export function brokenPasswordRules(password: string, personal: string[] = []): PasswordRule[] {
  const lower = password.toLowerCase();
  const contains = (word: string) => lower.includes(word) || plain(password).includes(plain(word));
  const checks: Record<PasswordRule, boolean> = {
    length: [...password].length >= 12 && password.length <= 128,
    capital: /[A-Z]/.test(password),
    small: /[a-z]/.test(password),
    mixed: /\d/.test(password) && /[^A-Za-z0-9\s]/.test(password),
    personal: Boolean(password) && !personalWords(personal).some(contains),
    guessable: Boolean(password) && !hasRun(lower) && !common.some(contains),
  };
  return passwordRules.map(([rule]) => rule).filter((rule) => !checks[rule]);
}

function pick(letters: string) {
  const number = new Uint32Array(1);
  const limit = Math.floor(2 ** 32 / letters.length) * letters.length;
  do crypto.getRandomValues(number);
  while (number[0] >= limit);
  return letters[number[0] % letters.length];
}
/** Makes a random password in four short groups, without letters that look alike. */
export function suggestPassword(personal: string[] = []): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  for (;;) {
    const groups = Array.from({ length: 4 }, () =>
      Array.from({ length: 4 }, () => pick(letters)).join(''),
    );
    const spot = Number(pick('0123'));
    groups[spot] = groups[spot].slice(0, 3) + pick('#%*+?@');
    const password = groups.join('-');
    if (!brokenPasswordRules(password, personal).length) return password;
  }
}
