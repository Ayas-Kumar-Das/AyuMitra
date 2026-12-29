// Decides whether a password is strong enough to protect saved chats.
// The sign-up screen shows the same rules (frontend/src/features/account/password-rules.ts);
// this server copy is the one that cannot be skipped. A test keeps the two in step.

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

/** Undo common letter swaps, so "P@ssw0rd" is read as "password". */
const plain = (value) =>
  value
    .toLowerCase()
    .replace(/@/g, 'a')
    .replace(/0/g, 'o')
    .replace(/[1!]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/\$/g, 's');

/** True for four characters in a row such as 1234, dcba or aaaa. */
function hasRun(value) {
  for (let i = 0; i + 3 < value.length; i++) {
    const steps = [1, 2, 3].map((k) => value.charCodeAt(i + k) - value.charCodeAt(i + k - 1));
    if (steps.every((step) => step === steps[0]) && [-1, 0, 1].includes(steps[0])) return true;
  }
  return false;
}

/** The words from a name or email address that must not appear in the password. */
function personalWords(personal) {
  return personal
    .flatMap((value) =>
      value
        .toLowerCase()
        .split('@')[0]
        .split(/[^\p{L}]+/u),
    )
    .filter((word) => [...word].length >= 4);
}

/** Returns the rules a password breaks. An empty list means it may be saved. */
export function brokenPasswordRules(password, personal = []) {
  const lower = password.toLowerCase();
  const contains = (word) => lower.includes(word) || plain(password).includes(plain(word));
  const checks = {
    length: [...password].length >= 12 && password.length <= 128,
    capital: /[A-Z]/.test(password),
    small: /[a-z]/.test(password),
    mixed: /\d/.test(password) && /[^A-Za-z0-9\s]/.test(password),
    personal: Boolean(password) && !personalWords(personal).some(contains),
    guessable: Boolean(password) && !hasRun(lower) && !common.some(contains),
  };
  return Object.keys(checks).filter((rule) => !checks[rule]);
}
