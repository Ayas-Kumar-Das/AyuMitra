// Handles public preview requests for AyuTann and AyuMann, including text chat and dictation.
// It checks requests before handing them to the conversation or speech services, and restores
// approved recent turns across server restarts.

import { conversationLanguages, regionalCodes } from '../conversations/regional-languages.js';
import { createSarvamTts } from '../speech/sarvam-tts.js';
import { createGoogleVoice, googleVoiceEnabled } from '../speech/google-voice.js';
import { voiceProvider, sarvamSelected } from '../speech/voice-provider.js';
import { getVisionClassifierStatus } from '../vision/local-vision-classifier.js';

import { createVoiceLive, publicVoiceOrigin } from '../routes/voice-live.js';
import { createDictation, transcribeRequest } from '../speech/dictation.js';
/** Public, explicitly enabled demo API for serverless hosting.
 * Signed sessions and history receipts survive cold starts. No account, SQLite,
 * raw recording, transcript or health-profile database writes are performed.
 */
import { attachmentsSchema, validateAttachments } from '../ai/chat-attachments.js';
import { randomUUID, createHash } from 'node:crypto';
import { z } from 'zod';
import { ApiError } from '../routes/api-error.js';
import { reportHistoryLimit, reportHistoryText } from '../conversations/lab-report.js';
import { createConversations } from '../conversations/conversation-manager.js';
import { userProfileSchema } from '../conversations/user-profile-context.js';
import { validateReply } from '../conversations/reply-validation.js';
import { safetyReply } from '../conversations/safety-checks.js';
import { requireHostedInput } from '../ai/hosted-input-policy.js';
import { createDevelopmentModel } from '../development/development-model.js';
import { createRetrieval } from '../knowledge/reference-note-search.js';
import { createMedicineGuides } from '../medicines/medicine-guides.js';
import { createPatientMedicineSearch } from '../medicines/patient-medicine-search.js';
import { createIndianMedicineCatalog } from '../medicines/indian-medicine-catalog.js';
import { createPreviewSigner } from './signed-preview-state.js';
import { previewRequestOrigin } from './preview-request-origin.js';
import { createNeonKnowledgeSearch } from '../knowledge/neon-knowledge-search.js';
import { createMedicineGenerics } from '../medicines/medicine-generics.js';
import { handleMedicineGenericRoute } from '../routes/medicine-generic-routes.js';
import { createSharedRateLimit } from './shared-rate-limit.js';
import { createAccounts } from '../accounts/account-service.js';
import { guestMessageLimit } from '../accounts/guest-messages.js';
import {
  addNotes,
  chatForNotes,
  markAsked,
  memoryNotesTask,
  notesRequest,
  readNotesReply,
  readWithin,
  rememberedFor,
} from '../conversations/memory-notes.js';
import { createReplyStream } from '../routes/reply-stream.js';

const scope = '/api/preview/ayu',
  cookieName = 'ayu_preview_identity',
  ttl = 20 * 60_000;
const recentSchema = z
  .array(
    z
      .object({
        role: z.enum(['user', 'assistant']),
        text: z.string().trim().min(1).max(reportHistoryLimit),
      })
      .strict()
      .refine((turn) => turn.role === 'assistant' || turn.text.length <= 2000),
  )
  .max(16);
const messageSchema = z
  .object({
    attachments: attachmentsSchema,
    text: z.string().trim().min(1).max(2000),
    recentHistory: recentSchema.default([]),
    historyReceipt: z.string().max(2048).optional(),
    externalConsent: z.boolean().default(false),
    minorMode: z.boolean().default(false),
    userProfileContext: userProfileSchema.optional(),
    language: z.enum(conversationLanguages).optional(),
    turnId: z.string().uuid().optional(),
    // False in a Temporary Chat, which neither uses nor makes notes.
    useNotes: z.boolean().default(false),
    // The question is about someone else, so hints about the person themself stay out of it.
    aboutOther: z.boolean().default(false),
  })
  .strict();

// A reply with its sound marks and feeling, for the expressive voice.
const performSchema = z
  .object({
    module: z.enum(['tann', 'mann']),
    text: z.string().trim().min(1).max(12000),
    feeling: z.string().max(200).optional(),
    voice: z.enum(['masculine', 'feminine']).default('feminine'),
    languageCode: z.enum(regionalCodes).default('en-IN'),
  })
  .strict();

async function readJson(request) {
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json')
    throw new ApiError(415, 'content_type', 'Send application/json.');
  // Vercel may parse the body before invoking the Node handler.
  let text;
  if (request.body !== undefined)
    text =
      typeof request.body === 'string'
        ? request.body
        : Buffer.isBuffer(request.body)
          ? request.body.toString('utf8')
          : JSON.stringify(request.body);
  else {
    const chunks = [];
    let length = 0;
    for await (const chunk of request) {
      length += chunk.length;
      if (length > 3200000)
        throw new ApiError(413, 'body_limit', 'The preview request is too large.');
      chunks.push(chunk);
    }
    text = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.byteLength(text) > 3200000)
    throw new ApiError(413, 'body_limit', 'The preview request is too large.');
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, 'invalid_json', 'The preview request is invalid.');
  }
}

export function createPreviewApi({
  env = process.env,
  now = Date.now,
  model,
  retrieval,
  medicines,
  medicineCatalog,
  clinicalRetrieval,
  background,
  dictation = createDictation({ env }),
  synthesize = createSarvamTts({ env }),
  expressiveVoice = createGoogleVoice({
    env,
    now,
    finishWith: (request) => synthesize({ ...request, raw: true }),
  }),
  sharedLimit = createSharedRateLimit({ env, now }),
  accounts = createAccounts({ env, now }),
} = {}) {
  let signer, notes, provider, medicineSearch, medicineGuides, clinical;
  const buckets = new Map();
  let active = 0,
    activeDictation = 0,
    activeVoices = 0;
  const getSigner = () => (signer ??= createPreviewSigner(env.AYU_PREVIEW_SESSION_SECRET, now));
  const getNotes = () => (notes ??= retrieval ?? createRetrieval());
  const getClinical = () =>
    (clinical ??= clinicalRetrieval ?? createNeonKnowledgeSearch({ env, now }));
  // Cancel a request after 45 seconds so it can still return an error before Vercel stops it at 60
  // seconds.
  const getModel = () =>
    (provider ??=
      model ??
      createDevelopmentModel({
        ...env,
        AYU_DEV_LLM_PROVIDER: 'gemini',
        AYU_MODEL_TIMEOUT_MS: '28000',
        AYU_MODEL_RETRIES: '0',
      }));
  // Costly routes (chat replies, speech, new sessions) also count against a limit shared by
  // every Vercel instance. A database hiccup falls back to the in-memory limit above.
  async function limitShared(request, url) {
    if (!sharedLimit || request.method !== 'POST' || !url.pathname.startsWith(scope)) return;
    const speech = url.pathname.includes('/speech/');
    try {
      const count = await Promise.race([
        sharedLimit((speech ? 'speech:' : 'chat:') + clientKey(request)),
        new Promise((resolve) => setTimeout(() => resolve(0), 800)),
      ]);
      if (count > (speech ? 20 : 30))
        throw new ApiError(429, 'preview_limit', 'The preview is busy. Please try again shortly.');
    } catch (error) {
      if (error instanceof ApiError) throw error;
    }
  }
  /** Whether this person may still use the paid Google voice today; past it, the free backup. */
  async function withinVoiceAllowance(person) {
    if (!sharedLimit) return true;
    const allowance = Number(env.GOOGLE_VOICE_DAILY_REPLIES) || 20;
    const day = Math.floor(now() / 86400000);
    const bucket =
      'voice-day:' + createHash('sha256').update(String(person)).digest('hex') + ':' + day;
    try {
      const count = await Promise.race([
        sharedLimit(bucket, (day + 1) * 1440),
        new Promise((resolve) => setTimeout(() => resolve(0), 800)),
      ]);
      return count <= allowance;
    } catch {
      return true;
    }
  }
  const clientKey = (request) =>
    createHash('sha256')
      .update(
        String(
          (env.VERCEL === '1' ? request.headers['x-vercel-forwarded-for'] : undefined) ??
            request.socket?.remoteAddress ??
            'unknown',
        ),
      )
      .digest('hex');
  function limit(request) {
    const address =
      env.VERCEL === '1'
        ? (request.headers['x-vercel-forwarded-for'] ?? request.socket?.remoteAddress)
        : request.socket?.remoteAddress;
    const key = createHash('sha256')
      .update(String(address ?? 'unknown'))
      .digest('hex');
    const minute = Math.floor(now() / 60000),
      entry = buckets.get(key);
    if (entry?.minute === minute && entry.count >= 30)
      throw new ApiError(429, 'preview_limit', 'The preview is busy. Please try again shortly.');
    if (buckets.size > 1000)
      for (const [id, value] of buckets) if (value.minute !== minute) buckets.delete(id);
    if (buckets.size >= 2000 && !entry)
      throw new ApiError(429, 'preview_limit', 'The preview is busy.');
    buckets.set(key, { minute, count: entry?.minute === minute ? entry.count + 1 : 1 });
  }
  function identity(request, response) {
    const value = request.headers.cookie?.match(
      /(?:^|;\s*)ayu_preview_identity=([\w.-]+)(?:;|$)/,
    )?.[1];
    if (value) {
      try {
        const claims = getSigner().verify('identity', value);
        if (z.string().uuid().safeParse(claims.sub).success) return claims;
      } catch {
        /* Expired or invalid cookie receives a fresh anonymous identity. */
      }
    }
    // With accounts on, this cookie also remembers how many free messages a guest has used.
    const seconds = accounts ? 365 * 24 * 3600 : 3600;
    const claims = { sub: randomUUID(), exp: now() + seconds * 1000 };
    response.setHeader(
      'Set-Cookie',
      cookieName +
        '=' +
        getSigner().sign('identity', claims) +
        '; Path=/api/preview/ayu; HttpOnly; SameSite=Strict; Max-Age=' +
        seconds +
        (env.VERCEL === '1' || request.socket?.encrypted ? '; Secure' : ''),
    );
    return claims;
  }
  /** What a guest is recognised by. The device note is made in the browser from its screen and
   * model; a made-up one only narrows the match, and the daily network limit still applies. */
  function guestTraits(request, visitor) {
    const device = String(request.headers['x-ayu-device'] ?? '');
    return {
      cookie: visitor.sub,
      network: clientKey(request),
      browser: String(request.headers['user-agent'] ?? '').slice(0, 400),
      device: /^[\w-]{16,64}$/.test(device) ? device : '',
    };
  }
  function historyFor(body, session, maxStaleMs = 0) {
    const history = body.recentHistory;
    if (!history.length && !body.historyReceipt) return { turns: history };
    if (
      history.length % 2 ||
      history.some((turn, i) => turn.role !== (i % 2 ? 'assistant' : 'user'))
    )
      throw new ApiError(
        400,
        'invalid_history',
        'Recent history must contain complete user and assistant pairs.',
      );
    const receipt = getSigner().verify('history', body.historyReceipt, { maxStaleMs });
    if (
      receipt.session !== session.id ||
      receipt.sub !== session.sub ||
      receipt.hash !== getSigner().historyHash(history)
    )
      throw new ApiError(
        400,
        'invalid_history',
        'The previous turns could not be verified. Open a new chat.',
      );
    return { turns: history, coping: receipt.coping };
  }
  let medicineGenerics;
  function getMedicineSearch() {
    if (!medicineSearch) {
      // Public guides use only memory/read-only local cache. Catalog SQL is opt-in and read-only.
      medicineGuides = createMedicineGuides({
        readOnly: true,
        env: {},
        sql: null,
        simplify: async () => null,
      });
      const catalog =
        env.AYU_PREVIEW_CATALOG_ENABLED === 'true'
          ? (medicineCatalog ?? createIndianMedicineCatalog({ env }))
          : createIndianMedicineCatalog({ env: {} });
      medicineSearch = createPatientMedicineSearch({
        env: {},
        guides: medicineGuides,
        catalog,
        externalLookup: false,
      });
    }
    return medicineSearch;
  }
  function approvedSources(module, text) {
    return getNotes()
      .search(module, text)
      .filter(
        (source) =>
          source.permissions?.hostedGeneration === 'google-synthetic' &&
          source.permissions.textSha256 ===
            createHash('sha256').update(source.excerpt).digest('hex'),
      );
  }
  async function retrieve(module, text, options) {
    if (
      (module === 'tann' || (module === 'mann' && env.AYU_MANN_HF_ENABLED === 'true')) &&
      getClinical().enabled
    ) {
      const sources = await getClinical().searchAsync(module, text, options);
      return {
        status: getClinical().embeddingStatus === 'database_unavailable' ? 'unavailable' : 'ready',
        sources,
      };
    }
    return {
      status: getNotes().count ? 'ready' : 'unavailable',
      sources: approvedSources(module, text),
    };
  }

  /** Turns this person's finished chats into small notes: at most two chats, one call each. */
  async function writeNotes(owner, signal) {
    const { memory } = accounts;
    const start = await memory.read(owner);
    if (!start.on) return 0;
    const recent = await memory.recentChats(owner, now() - readWithin);
    const chats = recent.filter((chat) => chat.updatedAt >= start.since);
    let calls = 0,
      written = 0;
    // Oldest first, so that "the fever is gone" is read after "I have a fever".
    for (const chat of chats.reverse()) {
      const saved = await memory.read(owner);
      const seen = saved.read[chat.id] ?? {};
      if (!saved.on) break;
      if (seen.quiet || (seen.count ?? 0) >= chat.messages.length) continue;
      const reading = chatForNotes(chat, seen.count);
      let found = { notes: [], ...reading };
      if (reading.messages) {
        if (calls === 2) break;
        calls++;
        const result = await getModel().generate({
          module: 'tann',
          task: memoryNotesTask,
          notesFrom: chat.module,
          messages: notesRequest({ chat, from: reading.from, memory: saved }),
          signal,
        });
        try {
          found = readNotesReply(result.text, { module: chat.module, chatAt: chat.updatedAt });
        } catch {
          // An unreadable answer leaves no note, and must not hold up the chats after it.
          found = { notes: [] };
        }
      }
      // The person may have deleted the chat or said no while the notes were being written.
      if (!(await memory.hasChat(owner, chat.id))) continue;
      await memory.change(owner, (latest) =>
        latest.on ? addNotes(latest, { chat, found, now: now(), newId: randomUUID }) : latest,
      );
      written++;
    }
    return written;
  }

  const voiceLive = createVoiceLive({
    env,
    now,
    publicPreview: true,
    background,
    warm: () => getClinical().warm?.(),
    medicationContext: (text) => getMedicineSearch().medicationContext(text),
    retrieve: async (text, signal) =>
      (await retrieve('tann', text, { externalConsent: true, signal })).sources,
    retrieveLexical: async (text, signal) =>
      (await retrieve('tann', text, { lexicalOnly: true, signal })).sources,
  });

  async function handle(request, response) {
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 45000);
    const onClose = () => controller.abort();
    response.once('close', onClose);
    let service, account, internal, counted;
    let acquired = false;
    const send = (value) => response.end(JSON.stringify(value));
    // Streams chat replies (progress, text, final reply or error) the same way as local dev.
    const stream = createReplyStream(request, response);
    try {
      if (env.AYU_PREVIEW_DEMO !== 'true')
        throw new ApiError(404, 'not_found', 'Preview demo is disabled.');
      // Google returns people from its own site, so that one page visit skips the same-site check.
      // Its answer is checked by the sign-in library, using a one-time value kept in a cookie.
      if (accounts?.finishGoogle && request.method === 'GET') {
        const returned = new URL(request.url, 'http://localhost');
        if (returned.pathname === accounts.googleReturn) {
          const site = previewRequestOrigin(
            { socket: request.socket, headers: { host: request.headers.host } },
            env,
          );
          return await accounts.finishGoogle(request, response, new URL(request.url, site));
        }
      }
      const origin = previewRequestOrigin(request, env);
      const url = new URL(request.url, origin);
      if (accounts && url.pathname.startsWith('/api/account/'))
        return await accounts.handle(request, response, url);
      // With accounts on, only these answers are public. Medicine pages are general reference and
      // hold nothing personal. Guests may also try a few typed messages; anything with voice costs
      // money and needs a signed-in person.
      const isPublic =
        request.method === 'GET' &&
        (['/health', '/api/v1/emergency-guidance', scope + '/status'].includes(url.pathname) ||
          url.pathname.startsWith('/api/medicines/'));
      const guestsMay = url.pathname.startsWith(scope + '/sessions');
      const member =
        accounts && !isPublic
          ? await accounts[guestsMay ? 'findMember' : 'requireMember'](request, response, origin)
          : null;
      if (url.pathname.startsWith('/api/voice/live-'))
        return await voiceLive.handle(request, response);
      limit(request);
      await limitShared(request, url);
      if (url.pathname === '/health' && request.method === 'GET')
        return send({
          status: 'ok',
          mode: 'preview',
          persistent: false,
          vision: await getVisionClassifierStatus(),
        });
      if (url.pathname === '/api/v1/emergency-guidance' && request.method === 'GET')
        return send({
          text: safetyReply({ level: 'immediate' }, url.searchParams.get('language') ?? 'en'),
        });
      if (url.pathname === '/api/medicines/search' && request.method === 'GET') {
        const values = url.searchParams.getAll('q'),
          text = values[0]?.trim();
        if (values.length !== 1 || !text || text.length > 100 || /[\p{Cc}\uFFFD]/u.test(text))
          throw new ApiError(
            400,
            'invalid_search',
            'Enter one medicine name of 1 to 100 characters.',
          );
        const results = await (medicines ?? getMedicineSearch()).search(text);
        return send({
          results,
          didYouMean: results.didYouMean,
          source: 'Patient medicine guides · official references',
        });
      }
      // Generic-first medicine search: public, read-only, no chat content involved.
      if (request.method === 'GET') {
        const medicineBody = await handleMedicineGenericRoute(
          url,
          (medicineGenerics ??= createMedicineGenerics({ env })),
        );
        if (medicineBody) return send(medicineBody);
      }
      if (!url.pathname.startsWith(scope + '/'))
        throw new ApiError(404, 'not_found', 'Route not found.');
      // Accept the existing development-client marker for preview smoke checks too.
      if (request.headers['x-ayu-preview'] !== '1' && request.headers['x-ayu-development'] !== '1')
        throw new ApiError(403, 'preview_origin', 'Use the AyuMitra preview client.');
      if (accounts && url.pathname === scope + '/remember' && request.method === 'POST')
        return send({ read: await writeNotes(member.id, controller.signal) });
      // Speaks a reply with feeling, sent piece by piece so that the voice starts early. A 503 here
      // tells the browser to ask for the ordinary voice below.
      if (url.pathname === scope + '/speech/perform' && request.method === 'POST') {
        if (request.headers['x-ayu-speech-consent'] !== '1')
          throw new ApiError(403, 'consent_required', 'Allow external speech processing first.');
        if (activeVoices >= 6)
          throw new ApiError(429, 'speech_limit', 'Speech is busy. Try again.');
        activeVoices++;
        try {
          const body = performSchema.safeParse(await readJson(request));
          if (!body.success)
            throw new ApiError(400, 'invalid_phrase', 'Use a supported assistant and voice.');
          if (!googleVoiceEnabled(env))
            throw new ApiError(503, 'expressive_voice_unavailable', 'Use the ordinary voice.');
          const audio = await expressiveVoice({
            ...body.data,
            allowGoogle: await withinVoiceAllowance(member?.id ?? clientKey(request)),
            signal: controller.signal,
          });
          response.setHeader('Content-Type', 'audio/l16; rate=24000; channels=1');
          response.setHeader('X-Accel-Buffering', 'no');
          try {
            for await (const piece of audio) response.write(piece);
          } catch {
            // Sound has already been sent, so an error message can no longer follow it.
          }
          return response.end();
        } finally {
          activeVoices--;
        }
      }
      if (url.pathname === scope + '/speech/synthesize' && request.method === 'POST') {
        if (
          request.headers['x-ayu-preview'] !== '1' ||
          request.headers['x-ayu-speech-consent'] !== '1'
        )
          throw new ApiError(403, 'consent_required', 'Allow external speech processing first.');
        if (activeDictation >= 2)
          throw new ApiError(429, 'speech_limit', 'Speech is busy. Try again.');
        activeDictation++;
        try {
          const body = await readJson(request);
          if (
            !body ||
            !['tann', 'mann'].includes(body.module) ||
            typeof body.text !== 'string' ||
            body.text.length > 12000 ||
            !['masculine', 'feminine', 'male', 'female'].includes(body.voice || 'masculine')
          )
            throw new ApiError(
              400,
              'invalid_phrase',
              'Use a supported assistant and voice with a short reply.',
            );
          const audio = await synthesize({
            text: body.text,
            locale: body.locale || 'auto',
            languageCode: body.languageCode,
            voice: body.voice,
            module: body.module,
            signal: controller.signal,
          });
          response.setHeader('Content-Type', 'audio/mpeg');
          return response.end(audio);
        } finally {
          activeDictation--;
        }
      }
      if (url.pathname === scope + '/speech/transcribe' && request.method === 'POST') {
        if (request.headers['x-ayu-preview'] !== '1')
          throw new ApiError(403, 'preview_origin', 'Use the AyuMitra preview client.');
        if (request.headers['x-ayu-speech-consent'] !== '1')
          throw new ApiError(
            403,
            'consent_required',
            'Allow external audio processing before using cloud dictation.',
          );
        if (activeDictation >= 2)
          throw new ApiError(429, 'speech_limit', 'Dictation is busy. Try again shortly.');
        activeDictation++;
        try {
          return send(
            await transcribeRequest(request, url, dictation.transcribe, controller.signal, {
              requireModule: true,
              rejectSilence: true,
              provider: dictation.provider(url.searchParams.get('module')),
            }),
          );
        } finally {
          activeDictation--;
        }
      }
      const visitor = member ? { sub: member.id } : identity(request, response);
      const guest = accounts && !member ? guestTraits(request, visitor) : null;
      const profile = { id: visitor.sub, kind: 'self', details: {}, authorization: null };
      const hosted = env.AYU_ALLOW_HOSTED_PROFILE_CONTEXT !== 'false';
      if (url.pathname === scope + '/status' && request.method === 'GET') {
        const ready =
          env.AYU_DEV_GOOGLE_SYNTHETIC === 'true' && env.GEMINI_FREE_TIER_CONFIRMED === 'true';
        const rag = getClinical().enabled
          ? await getClinical().stats()
          : {
              ready: Boolean(getNotes().count),
              count: getNotes().count,
              passages: getNotes().count,
              vectors: 0,
              documentVectors: 0,
              method: 'Reviewed reference notes · preview lexical search',
            };
        const sttByModule = Object.fromEntries(
          ['tann', 'mann'].map((module) => [module, dictation.available(module)]),
        );
        return send({
          enabled: true,
          preview: true,
          authRequired: Boolean(accounts),
          persistent: false,
          profile,
          llm: {
            provider: 'gemini',
            remote: true,
            hostedProfileContext: hosted,
            tann: ready && Boolean(env.GEMINI_API_KEY_TANN || env.GEMINI_API_KEY),
            mann: ready && Boolean(env.GEMINI_API_KEY_MANN || env.GEMINI_API_KEY),
          },
          rag,
          voice: {
            provider: voiceProvider(env),
            sarvam: sarvamSelected(env),
            live: {
              tann: voiceLive.available('tann') && origin === publicVoiceOrigin,
              mann: voiceLive.available('mann') && origin === publicVoiceOrigin,
            },
            enabled: true,
            stt: sttByModule.tann || sttByModule.mann,
            sttByModule,
            localStt: false,
            edge: false,
            browserPlayback: true,
            model: sarvamSelected(env) ? env.SARVAM_STT_MODEL || 'saaras:v4' : 'Cloud dictation',
          },
        });
      }
      if (url.pathname === scope + '/sessions' && request.method === 'POST') {
        const parsed = z
          .object({ module: z.enum(['tann', 'mann']) })
          .strict()
          .safeParse(await readJson(request));
        if (!parsed.success)
          throw new ApiError(400, 'invalid_module', 'Choose AyuTann or AyuMann.');
        const claims = {
          id: randomUUID(),
          sub: visitor.sub,
          module: parsed.data.module,
          exp: now() + ttl,
        };
        return send({
          id: getSigner().sign('session', claims),
          module: claims.module,
          mode: 'temporary',
          profileId: visitor.sub,
          expiresAt: new Date(claims.exp).toISOString(),
          ...(guest && {
            guest: {
              limit: guestMessageLimit,
              left: await accounts.guests.remaining(claims.module, guest),
            },
          }),
        });
      }
      // Reopening a chat requires its previous session token and the exact history signed by the
      // server.
      // It transfers no database records and never accepts invented client history.
      if (url.pathname === scope + '/sessions/recover' && request.method === 'POST') {
        const data = z
          .object({
            sessionToken: z.string().max(2048),
            recentHistory: recentSchema.default([]),
            historyReceipt: z.string().max(2048).optional(),
          })
          .strict()
          .safeParse(await readJson(request));
        if (!data.success)
          throw new ApiError(400, 'invalid_history', 'The recovery proof is invalid.');
        const old = getSigner().verify('session', data.data.sessionToken, {
          maxStaleMs: 2 * 60 * 60_000,
        });
        if (!['tann', 'mann'].includes(old.module) || !z.string().uuid().safeParse(old.sub).success)
          throw new ApiError(401, 'preview_session', 'Invalid session proof.');
        if (accounts && old.sub !== visitor.sub)
          throw new ApiError(403, 'preview_session', 'This chat belongs to another account.');
        const { turns: history, coping } = historyFor(data.data, old, 2 * 60 * 60_000);
        const claims = {
          id: randomUUID(),
          sub: visitor.sub,
          module: old.module,
          exp: now() + ttl,
        };
        return send({
          session: {
            id: getSigner().sign('session', claims),
            module: claims.module,
            mode: 'temporary',
            profileId: visitor.sub,
            expiresAt: new Date(claims.exp).toISOString(),
          },
          recentHistory: history,
          historyReceipt: getSigner().sign('history', {
            session: claims.id,
            sub: claims.sub,
            exp: claims.exp,
            hash: getSigner().historyHash(history),
            coping,
          }),
        });
      }
      const match = /^\/api\/preview\/ayu\/sessions\/([\w.-]{1,2048})\/(messages|end)$/.exec(
        url.pathname,
      );
      if (!match || request.method !== 'POST')
        throw new ApiError(404, 'not_found', 'Preview route not found.');
      const session = getSigner().verify('session', match[1]);
      if (session.sub !== visitor.sub || !['tann', 'mann'].includes(session.module))
        throw new ApiError(403, 'preview_session', 'This chat belongs to another preview session.');
      if (match[2] === 'end') return send({ status: 'ended' });
      const parsed = messageSchema.safeParse(await readJson(request));
      if (!parsed.success)
        throw new ApiError(
          400,
          'invalid_message',
          'Use a short message and up to sixteen bounded recent turns.',
        );
      const body = parsed.data,
        { turns: history, coping } = historyFor(body, session);
      const attachments = validateAttachments(
        body.attachments,
        session.module,
        body.externalConsent,
      );
      if (!body.externalConsent)
        throw new ApiError(
          403,
          'consent_required',
          'Allow external processing before sending a preview question.',
        );
      if (active >= 2)
        throw new ApiError(
          429,
          'model_busy',
          'Another preview response is processing. Try again shortly.',
        );
      active++;
      acquired = true;
      // A guest with nothing left still gets the fixed emergency guidance, which needs no AI, so a
      // message about danger is never answered with "create an account".
      let refused;
      if (guest)
        try {
          counted = await accounts.guests.use(session.module, guest);
        } catch (error) {
          refused = error;
        }
      service = createConversations({
        validateReply,
        expressiveVoice: googleVoiceEnabled(env),
        ttl: Math.max(1, session.exp - now()),
        now,
        store: { profile: async () => profile },
        medicationLookup: (text) => getMedicineSearch().medicationContext(text),
        prepareTurn: (module, text, prior, options) => {
          // The emergency check has already run by now; nothing else may be answered.
          if (refused) throw refused;
          return requireHostedInput(module, text, {
            educationalContext: prior.length > 0,
            hasAttachments: options.attachments.length > 0,
          });
        },
        retrieve,
        generate: (request) =>
          getModel().generate({
            ...request,
            previewProfilePermission: hosted,
            signal: controller.signal,
          }),
      });
      account = visitor.sub;
      internal = await service.start(account, {
        module: session.module,
        mode: 'temporary',
        profileId: visitor.sub,
      });
      service.restorePreviewHistory(account, internal.id, history, coping);
      // A problem with the notes must never stand in the way of an answer.
      const memory =
        member && body.useNotes ? await accounts.memory.read(member.id).catch(() => null) : null;
      const remembered =
        memory &&
        rememberedFor(session.module, memory, {
          said: [...history.filter((turn) => turn.role === 'user'), body]
            .map((turn) => turn.text)
            .join('\n'),
          opening: !history.length,
          now: now(),
          aboutRelative: body.aboutOther || Boolean(body.userProfileContext?.activeSubject),
        });
      const reply = await service.send(
        account,
        internal.id,
        { text: body.text },
        { language: body.language ?? 'auto' },
        {
          signal: controller.signal,
          attachments: refused ? [] : attachments,
          externalConsent: true,
          userProfileContext: session.module === 'tann' ? body.userProfileContext : undefined,
          allowHostedProfileContext: hosted,
          minorMode: body.minorMode,
          remembered: remembered?.instruction,
          turnId: body.turnId,
          ...(refused ? {} : stream.callbacks),
        },
      );
      let guestLeft = refused ? 0 : counted?.left;
      // Emergency guidance never uses up a free message.
      if (counted && reply.status === 'safety_response') {
        await counted.undo();
        guestLeft++;
      }
      counted = undefined;
      const recentHistory =
        reply.status === 'safety_response'
          ? []
          : [
              ...history,
              { role: 'user', text: body.text },
              {
                role: 'assistant',
                text: reportHistoryText(reply.text, reply.labMarkers, reply.caseNotes),
              },
            ].slice(-16);
      const historyReceipt = getSigner().sign('history', {
        session: session.id,
        sub: visitor.sub,
        exp: session.exp,
        hash: getSigner().historyHash(recentHistory),
        coping: service.copingState(account, internal.id),
      });
      // The notes already travel inside the signed history; the screen does not need them.
      const { caseNotes: _caseNotes, askedAfter, ...visible } = reply;
      if (remembered?.ask && reply.status !== 'safety_response')
        await accounts.memory
          .change(member.id, (saved) => markAsked(saved, remembered.ask, Boolean(askedAfter)))
          .catch(() => {});
      const result = {
        ...visible,
        recentHistory,
        historyReceipt,
        ...(guest && { guestLeft }),
      };
      stream.finish(result);
    } catch (error) {
      // No answer arrived, so the free message is given back. Someone who closes the connection
      // may already have read the answer, so that one stays counted.
      if (counted && !response.destroyed) await counted.undo().catch(() => {});
      if (response.destroyed) return;
      const issue =
        error instanceof ApiError
          ? error
          : new ApiError(
              controller.signal.aborted ? 504 : 503,
              controller.signal.aborted ? 'provider_timeout' : 'preview_unavailable',
              'The preview could not finish this request. Please try again.',
            );
      stream.fail(issue);
    } finally {
      clearTimeout(timer);
      response.removeListener('close', onClose);
      if (acquired) active--;
      if (service) service.clear(account);
    }
  }
  return {
    handle,
    close() {
      notes?.close();
      clinical?.close();
      medicineGuides?.close();
    },
  };
}
