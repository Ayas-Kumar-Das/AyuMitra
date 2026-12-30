// Handles sign-up, sign-in, saved profiles and saved chats under /api/account/.
//
// The Better Auth library does the sensitive work (hashing, codes, sessions, Google). Its own web
// routes stay closed except for the Google return address, so every password passes our rules.
// The signed-in person is always read from the session cookie. No route accepts a person's id.

import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { createPreviewSigner } from '../preview/signed-preview-state.js';
import { ApiError } from '../routes/api-error.js';
import { createAttempts } from './account-attempts.js';
import { databaseDialect, neonQuery } from './account-database.js';
import { createAccountRecords } from './account-records.js';
import { currentMemory, readWithin, visibleNotes } from '../conversations/memory-notes.js';
import { createGuestMessages } from './guest-messages.js';
import { codeEmail } from './code-email.js';
import { createEmailSender } from '../email/send-email.js';
import { brokenPasswordRules } from './password-rules.js';

const root = '/api/account/';
const googleReturn = '/api/account/auth/callback/google';
const codeMinutes = 10;
const day = 24 * 60 * 60_000;
const deviceCookie = 'ayu_known_device';
const confirmedCookie = 'ayu_email_confirmed';
const maxBody = 1_500_000;

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const text = (most) => z.string().max(most);
const forms = {
  code: z.object({ email }).strict(),
  confirm: z.object({ email, code: z.string().regex(/^\d{6}$/) }).strict(),
  password: z.object({ password: text(256) }).strict(),
  signIn: z.object({ email, password: text(256) }).strict(),
  profile: z.object({ profile: z.record(z.string(), z.unknown()) }).strict(),
  chat: z
    .object({
      id: z.string().regex(/^[\w.-]{1,1200}$/),
      module: z.enum(['tann', 'mann']),
      title: text(200).default(''),
      updatedAt: z.number().int().positive(),
      messages: z
        .array(
          z.object({
            role: z.enum(['user', 'assistant']),
            text: text(20_000),
            citationIds: z.array(text(300)).max(60).optional(),
            documents: z
              .array(z.object({ name: text(120), pageCount: z.number().int().optional() }))
              .max(5)
              .optional(),
          }),
        )
        .min(1)
        .max(2000),
    })
    .strict(),
  removeChat: z.object({ id: text(1200) }).strict(),
  memory: z.object({ on: z.boolean(), chat: text(1200).optional() }).strict(),
  forget: z.union([
    z.object({ id: text(60) }).strict(),
    z.object({ all: z.literal(true) }).strict(),
  ]),
  leave: z
    .object({
      confirm: z.literal('delete-everything'),
      reasons: z
        .array(
          z.enum(['not-useful', 'privacy', 'hard-to-use', 'wrong-answers', 'just-trying', 'other']),
        )
        .max(6)
        .default([]),
      note: text(300).trim().default(''),
    })
    .strict(),
};

async function readForm(request, schema) {
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json')
    throw new ApiError(415, 'content_type', 'Send application/json.');
  let value = request.body;
  if (value === undefined || typeof value === 'string' || Buffer.isBuffer(value)) {
    if (value === undefined) {
      const chunks = [];
      let length = 0;
      for await (const chunk of request) {
        length += chunk.length;
        if (length > maxBody) throw new ApiError(413, 'body_limit', 'This is too large to save.');
        chunks.push(chunk);
      }
      value = Buffer.concat(chunks);
    }
    if (value.length > maxBody) throw new ApiError(413, 'body_limit', 'This is too large to save.');
    try {
      value = JSON.parse(value.toString());
    } catch {
      throw new ApiError(400, 'invalid_json', 'The request could not be read.');
    }
  }
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const field = result.error.issues[0]?.path[0];
  throw new ApiError(
    400,
    field === 'email' ? 'invalid_email' : 'invalid_request',
    field === 'email'
      ? 'Enter a full email address, like name@gmail.com.'
      : field === 'code'
        ? 'Enter all 6 digits.'
        : 'Some of the details could not be read.',
  );
}

const cookieValue = (request, name) =>
  request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(name + '='))
    ?.slice(name.length + 1);

/** Returns null unless accounts are switched on, which keeps the public demo unchanged. */
export function createAccounts({ env = process.env, now = Date.now, query, sendEmail } = {}) {
  if (env.AYU_ACCOUNTS_ENABLED !== 'true') return null;
  if (sendEmail === undefined) sendEmail = createEmailSender(env);
  const secret = env.AYU_ACCOUNT_SECRET;
  if (!secret || secret.length < 32)
    throw new Error('Set AYU_ACCOUNT_SECRET to at least 32 random characters.');
  const run = query ?? neonQuery(env.DATABASE_URL);
  const records = createAccountRecords(run);
  const attempts = createAttempts({ query: run, secret, now });
  const guests = createGuestMessages({ query: run, bucket: attempts.bucket, now });
  const signer = createPreviewSigner(secret, now);
  const google = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  const libraries = new Map();

  // The library needs to know the site address, which differs between the test copy and the site.
  // It is large, so it loads on first use: a server with accounts off never pays for it.
  async function buildLibrary(origin) {
    const [{ betterAuth }, { emailOTP }, dialect] = await Promise.all([
      import('better-auth'),
      import('better-auth/plugins'),
      databaseDialect(run),
    ]);
    return betterAuth({
      baseURL: origin,
      basePath: '/api/account/auth',
      secret,
      telemetry: { enabled: false },
      logger: { disabled: true },
      database: { dialect, type: 'postgres', transaction: false },
      user: { modelName: 'ayu_users' },
      session: {
        modelName: 'ayu_sessions',
        expiresIn: (30 * day) / 1000,
        updateAge: day / 1000,
      },
      account: { modelName: 'ayu_logins', encryptOAuthTokens: true },
      verification: { modelName: 'ayu_codes' },
      emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128 },
      socialProviders: google
        ? {
            google: {
              clientId: env.GOOGLE_CLIENT_ID,
              clientSecret: env.GOOGLE_CLIENT_SECRET,
              prompt: 'select_account',
            },
          }
        : {},
      advanced: {
        cookiePrefix: 'ayu',
        useSecureCookies: origin.startsWith('https:'),
        database: { generateId: () => randomUUID() },
      },
      plugins: [
        emailOTP({
          otpLength: 6,
          expiresIn: codeMinutes * 60,
          allowedAttempts: 5,
          storeOTP: 'hashed',
          // Codes are sent by sendCode below, which can report a failed email.
          sendVerificationOTP: async () => {},
        }),
      ],
    });
  }
  function library(origin) {
    if (!libraries.has(origin)) libraries.set(origin, buildLibrary(origin));
    return libraries.get(origin);
  }

  const headersOf = (request) => new Headers({ cookie: request.headers.cookie ?? '' });

  function addCookies(response, cookies) {
    if (!cookies.length) return;
    const present = response.getHeader('Set-Cookie') ?? [];
    response.setHeader('Set-Cookie', [...[present].flat(), ...cookies]);
  }
  const ownCookie = (origin, name, value, seconds) =>
    `${name}=${value}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${seconds}` +
    (origin.startsWith('https:') ? '; Secure' : '');

  /** Reads a cookie this server signed and checks that it was made for this person. */
  function vouchedFor(request, name, owner) {
    try {
      return signer.verify(name, cookieValue(request, name)).sub === owner;
    } catch {
      return false;
    }
  }

  /** The person signed in on this request, or null. Unfinished accounts are marked not ready. */
  async function member(request, response, origin) {
    const { response: found, headers } = await (
      await library(origin)
    ).api.getSession({
      headers: headersOf(request),
      returnHeaders: true,
    });
    if (!found) return null;
    addCookies(response, headers.getSetCookie());
    const { rows } = await run('SELECT "providerId" FROM ayu_logins WHERE "userId" = $1', [
      found.user.id,
    ]);
    return {
      id: found.user.id,
      email: found.user.email,
      name: found.user.name,
      token: found.session.token,
      ready: rows.length > 0,
    };
  }

  const describe = (person) =>
    person && { id: person.id, email: person.email, name: person.name, ready: person.ready };

  async function sendCode(origin, to) {
    const failed = new ApiError(
      503,
      'email_unavailable',
      'We could not send the code. Please try again in a few minutes.',
    );
    if (!sendEmail) throw failed;
    const code = await (
      await library(origin)
    ).api.createVerificationOTP({
      body: { email: to, type: 'sign-in' },
    });
    const { rows } = await run('SELECT 1 FROM ayu_users WHERE "email" = $1', [to]);
    const kind = rows.length ? 'sign-in' : 'create';
    try {
      await sendEmail({ to, ...codeEmail({ code, minutes: codeMinutes, kind }) });
    } catch {
      throw failed;
    }
  }

  const address = (request) =>
    String(
      (env.VERCEL === '1' ? request.headers['x-vercel-forwarded-for'] : undefined) ??
        request.socket?.remoteAddress ??
        'unknown',
    );

  const open = {
    async 'GET me'({ request, response, origin }) {
      return { user: describe(await member(request, response, origin)), google };
    },

    async 'POST code'({ request, origin }) {
      const form = await readForm(request, forms.code);
      const { isDisposableEmail } = await import('disposable-email-domains-js');
      if (isDisposableEmail(form.email))
        throw new ApiError(
          400,
          'temporary_email',
          'Please use your regular email, not a temporary one.',
        );
      await attempts.hit('code-address', address(request), 20, 60);
      await attempts.hit('code-email', form.email, 5, 60);
      await sendCode(origin, form.email);
      return { sent: true };
    },

    async 'POST confirm'({ request, response, origin }) {
      const form = await readForm(request, forms.confirm);
      await attempts.hit('confirm-address', address(request), 40, 60);
      await attempts.hit('confirm-email', form.email, 20, 60);
      const { api } = await library(origin);
      let result;
      try {
        result = await api.signInEmailOTP({
          body: { email: form.email, otp: form.code },
          returnHeaders: true,
        });
      } catch (error) {
        const code = error.body?.code;
        if (code === 'TOO_MANY_ATTEMPTS')
          throw new ApiError(400, 'code_locked', 'Too many wrong tries. Ask for a new code.');
        if (code === 'OTP_EXPIRED')
          throw new ApiError(400, 'code_expired', 'That code has expired. Ask for a new one.');
        if (code === 'INVALID_OTP')
          throw new ApiError(
            400,
            'wrong_code',
            'That code is not right. Type the 6 digits from your email.',
          );
        throw error;
      }
      const { user } = result.response;
      const { rows } = await run('SELECT 1 FROM ayu_logins WHERE "userId" = $1 LIMIT 1', [user.id]);
      addCookies(response, [
        ...result.headers.getSetCookie(),
        ownCookie(
          origin,
          deviceCookie,
          signer.sign(deviceCookie, { sub: user.id, exp: now() + 180 * day }),
          (180 * day) / 1000,
        ),
        ownCookie(
          origin,
          confirmedCookie,
          signer.sign(confirmedCookie, { sub: user.id, exp: now() + 15 * 60_000 }),
          15 * 60,
        ),
      ]);
      return { user: describe({ ...user, ready: rows.length > 0 }) };
    },

    async 'POST sign-in'({ request, response, origin }) {
      const form = await readForm(request, forms.signIn);
      const from = address(request);
      await attempts.hit('sign-in-address', from, 40, 15);
      await attempts.hit('sign-in-pair', from + '|' + form.email, 6, 15);
      await attempts.hit('sign-in-email', form.email, 30, 15);
      const { api, $context } = await library(origin);
      let result;
      try {
        result = await api.signInEmail({ body: form, returnHeaders: true });
      } catch (error) {
        if (error.statusCode >= 400 && error.statusCode < 500)
          throw new ApiError(401, 'wrong_details', 'The email or password is not right.');
        throw error;
      }
      const { user, token } = result.response;
      if (!vouchedFor(request, deviceCookie, user.id)) {
        // A new phone or browser: the password alone is not enough.
        await (await $context).internalAdapter.deleteSession(token);
        await attempts.hit('code-email', form.email, 5, 60);
        await sendCode(origin, form.email);
        return { codeNeeded: true };
      }
      addCookies(response, result.headers.getSetCookie());
      return { user: describe({ ...user, ready: true }) };
    },

    async 'POST google'({ response, origin }) {
      if (!google)
        throw new ApiError(503, 'google_unavailable', 'Google sign-in is not connected yet.');
      const result = await (
        await library(origin)
      ).api.signInSocial({
        body: { provider: 'google', callbackURL: '/sign-in', errorCallbackURL: '/sign-in' },
        returnHeaders: true,
      });
      addCookies(response, result.headers.getSetCookie());
      return { url: result.response.url };
    },
  };

  // These need a signed-in person, but also work before a password has been chosen.
  const signedIn = {
    async 'POST password'({ request, response, origin, person }) {
      const form = await readForm(request, forms.password);
      if (!vouchedFor(request, confirmedCookie, person.id))
        throw new ApiError(
          403,
          'confirm_email_first',
          'Please confirm your email again before choosing a password.',
        );
      const broken = brokenPasswordRules(form.password, [person.email, person.name]);
      if (broken.length)
        throw new ApiError(400, 'weak_password', 'Please choose a stronger password.');
      const { internalAdapter, password } = await (await library(origin)).$context;
      const hash = await password.hash(form.password);
      const { rows } = await run(
        `SELECT 1 FROM ayu_logins WHERE "userId" = $1 AND "providerId" = 'credential'`,
        [person.id],
      );
      if (rows.length) await internalAdapter.updatePassword(person.id, hash);
      else
        await internalAdapter.linkAccount({
          userId: person.id,
          providerId: 'credential',
          accountId: person.id,
          password: hash,
        });
      // Anyone else who was signed in to this account is signed out.
      await run('DELETE FROM ayu_sessions WHERE "userId" = $1 AND "token" <> $2', [
        person.id,
        person.token,
      ]);
      addCookies(response, [ownCookie(origin, confirmedCookie, '', 0)]);
      return { user: describe({ ...person, ready: true }) };
    },

    async 'POST sign-out'({ request, response, origin }) {
      const { headers } = await (
        await library(origin)
      ).api.signOut({
        headers: headersOf(request),
        returnHeaders: true,
      });
      addCookies(response, [...headers.getSetCookie(), ownCookie(origin, confirmedCookie, '', 0)]);
      return { signedOut: true };
    },

    async 'POST delete'({ request, response, origin, person }) {
      const form = await readForm(request, forms.leave);
      const removed = await records.removeEverything(person.id, {
        codes: ['sign-in', 'email-verification', 'forget-password'].map(
          (type) => `${type}-otp-${person.email}`,
        ),
        buckets: [
          attempts.bucket('code-email', person.email),
          attempts.bucket('confirm-email', person.email),
          attempts.bucket('sign-in-email', person.email),
          attempts.bucket('sign-in-pair', address(request) + '|' + person.email),
        ],
        reasons: form.reasons,
        note: form.note || null,
      });
      if (!removed) throw new ApiError(404, 'not_found', 'This account no longer exists.');
      const { headers } = await (
        await library(origin)
      ).api.signOut({
        headers: headersOf(request),
        returnHeaders: true,
      });
      addCookies(response, [
        ...headers.getSetCookie(),
        ownCookie(origin, confirmedCookie, '', 0),
        ownCookie(origin, deviceCookie, '', 0),
      ]);
      return { deleted: true };
    },
  };

  /** The small notes the assistants keep between chats. */
  const memory = {
    read: async (owner) => currentMemory(await records.memory(owner), now()),
    change: (owner, change) =>
      records.changeMemory(owner, (saved) => change(currentMemory(saved, now()))),
    recentChats: records.recentChats,
    hasChat: records.hasChat,
  };
  const changeNotes = (owner, change) =>
    memory.change(owner, (saved) => ({ ...saved, notes: change(saved.notes) }));
  const describeMemory = (saved) => ({ on: saved.on, notes: visibleNotes(saved) });

  // Saved health details and chats: only for a finished account.
  const ready = {
    'GET profile': async ({ person }) => ({ profile: await records.profile(person.id) }),

    async 'POST profile'({ request, person }) {
      const { profile } = await readForm(request, forms.profile);
      if (JSON.stringify(profile).length > 1_000_000)
        throw new ApiError(413, 'body_limit', 'This profile is too large to save.');
      await records.saveProfile(person.id, profile);
      return { saved: true };
    },

    async 'GET chats'({ url, person }) {
      const updatedAt = Number(url.searchParams.get('updatedAt'));
      const id = url.searchParams.get('id');
      const before = id && Number.isSafeInteger(updatedAt) ? { updatedAt, id } : undefined;
      return records.chats(person.id, before);
    },

    async 'POST chat'({ request, person }) {
      await records.saveChat(person.id, await readForm(request, forms.chat));
      return { saved: true };
    },

    async 'POST remove-chat'({ request, person }) {
      const { id } = await readForm(request, forms.removeChat);
      await records.removeChat(person.id, id);
      // What was noted from a chat goes with it.
      if (await records.memory(person.id))
        await changeNotes(person.id, (notes) => notes.filter((note) => note.chat !== id));
      return { removed: true };
    },

    'GET memory': async ({ person }) => describeMemory(await memory.read(person.id)),

    /** Yes or no to keeping notes. After a no, old notes stay unused until they are deleted. */
    async 'POST memory'({ request, person }) {
      const { on, chat } = await readForm(request, forms.memory);
      // A yes covers the chat it was given in and later ones, never what was said before it.
      const earlier = on ? await records.recentChats(person.id, now() - readWithin) : [];
      const read = Object.fromEntries(
        earlier
          .filter(({ id }) => id !== chat)
          .map(({ id, messages }) => [id, { count: messages.length, at: now() }]),
      );
      return describeMemory(
        await memory.change(person.id, (saved) =>
          on && !saved.on
            ? { ...saved, on, since: now(), first: chat, read: { ...saved.read, ...read } }
            : { ...saved, on },
        ),
      );
    },

    async 'POST forget'({ request, person }) {
      const form = await readForm(request, forms.forget);
      return describeMemory(
        await changeNotes(person.id, (notes) =>
          form.all ? [] : notes.filter((note) => note.id !== form.id),
        ),
      );
    },
  };

  /** The person with a finished account behind this request, or null for a guest. */
  async function findMember(request, response, origin) {
    const person = await member(request, response, origin);
    return person?.ready ? person : null;
  }
  /** Stops the request unless it comes from a person with a finished account. */
  async function requireMember(request, response, origin) {
    const person = await findMember(request, response, origin);
    if (!person) throw new ApiError(401, 'sign_in_required', 'Please sign in to continue.');
    return person;
  }

  /** Google sends people back here with an ordinary page visit, so it answers with a redirect. */
  async function finishGoogle(request, response, url) {
    const answer = await (
      await library(url.origin)
    ).handler(new Request(url, { headers: headersOf(request) }));
    addCookies(response, answer.headers.getSetCookie());
    response.writeHead(302, { Location: answer.headers.get('location') ?? '/sign-in' }).end();
  }

  async function handle(request, response, url) {
    const origin = url.origin;
    if (!url.pathname.startsWith(root)) throw new ApiError(404, 'not_found', 'Route not found.');
    // A page on another site cannot add this header, so it cannot act for a signed-in person.
    if (request.headers['x-ayu-preview'] !== '1')
      throw new ApiError(403, 'account_origin', 'Use the AyuMitra website.');
    const name = request.method + ' ' + url.pathname.slice(root.length);
    const context = { request, response, origin, url };
    let result;
    if (Object.hasOwn(open, name)) result = await open[name](context);
    else if (Object.hasOwn(ready, name)) {
      context.person = await requireMember(request, response, origin);
      result = await ready[name](context);
    } else if (Object.hasOwn(signedIn, name)) {
      context.person = await member(request, response, origin);
      if (!context.person)
        throw new ApiError(401, 'sign_in_required', 'Please sign in to continue.');
      result = await signedIn[name](context);
    } else throw new ApiError(404, 'not_found', 'Route not found.');
    response.end(JSON.stringify(result));
  }

  return {
    handle,
    findMember,
    requireMember,
    guests,
    memory,
    finishGoogle: google ? finishGoogle : null,
    googleReturn,
  };
}
