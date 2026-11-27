// Handles signed-in account, profile, memory and conversation requests.
// Delegates access checks and storage operations to the account services.

import { createAuth } from '../accounts/verify-identity.js';
import { ApiError, found, requireCondition } from './api-error.js';
import { createConversations, permits } from '../conversations/conversation-manager.js';
import { integrations, references } from '../health-reference/reference-lookups.js';
import { safetyReply } from '../conversations/safety-checks.js';
import { parse, schemas } from './request-validation.js';

const defaults = {
  language: 'auto',
  voice: null,
  formOfAddress: null,
  selfExpression: null,
  memoryEnabled: false,
  crossModuleContextEnabled: false,
  tannProfileEnabled: false,
  mannProfileEnabled: false,
};

async function readJson(request) {
  let length = 0;
  const parts = [];
  for await (const part of request.iterator({ destroyOnReturn: false })) {
    length += part.length;
    if (length > 16384)
      throw new ApiError(413, 'body_limit', 'The JSON body is too large.');
    parts.push(part);
  }
  if (!length) return {};
  if (
    request.headers['content-type']?.split(';')[0].trim().toLowerCase() !==
    'application/json'
  ) {
    throw new ApiError(415, 'content_type', 'Send application/json.');
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch {
    throw new ApiError(400, 'invalid_json', 'The JSON body is invalid.');
  }
}

// Build the signed-in request handler using the injected identity checker, store and model function.
export function createAyuApi({ store, authenticate, generate, refs = references }) {
  let auth = authenticate;
  const conversations = createConversations({ store, generate });
  const sweeper = setInterval(conversations.sweep, 30_000).unref();
  // Keep transcript and account mutations serialized within this process.
  const busy = new Set();
  const routes = [];
  const route = (method, path, handler) => routes.push({ method, path, handler });
  const consentError = () =>
    new ApiError(403, 'profile_restricted', 'Household authorization is required.');

  function checkAuthorization(kind, authorization) {
    if (!authorization) return;
    requireCondition(
      kind !== 'self' &&
        authorization.basis ===
          (kind === 'minor' ? 'legal_guardian' : 'adult_permission'),
      'Authorization basis must match the profile type.',
    );
  }

  function visibleProfile(profile) {
    const details = permits(profile)
      ? profile.details
      : { name: profile.details.name, relationship: profile.details.relationship };
    return { ...profile, details, source: 'user_reported' };
  }

  route('GET', /^me$/, ({ id }) => ({ id }));
  route('DELETE', /^me$/, async ({ id }) => {
    await store.removeAccount(id);
    conversations.clear(id);
    return { status: 'deleted' };
  });
  route('GET', /^settings$/, ({ settings }) => settings);
  route('PATCH', /^settings$/, async ({ id, body }) => {
    const patch = parse(schemas.settings, await body());
    const updated = found(await store.settings(id, patch));
    if (
      [
        'memoryEnabled',
        'crossModuleContextEnabled',
        'tannProfileEnabled',
        'mannProfileEnabled',
      ].some((key) => key in patch)
    ) {
      conversations.clear(id);
    }
    return { ...defaults, ...updated.settings };
  });
  route('GET', /^profiles$/, async ({ id }) => ({
    profiles: (await store.profiles(id)).map(visibleProfile),
  }));
  route('POST', /^profiles$/, async ({ id, body }) => {
    const { kind, details, authorization } = parse(schemas.family, await body());
    checkAuthorization(kind, authorization);
    requireCondition(
      details.name &&
        details.relationship &&
        !['unknown', 'not_applicable', 'prefer_not_to_say'].includes(details.name) &&
        !['unknown', 'not_applicable', 'prefer_not_to_say'].includes(
          details.relationship,
        ),
      'Enter a name and relationship.',
    );
    if (
      !authorization?.granted &&
      Object.keys(details).some((key) => !['name', 'relationship'].includes(key))
    )
      throw consentError();
    return visibleProfile(
      await store.addProfile(
        id,
        kind,
        details,
        authorization && {
          ...authorization,
          source: 'owner_attestation',
          at: new Date().toISOString(),
        },
      ),
    );
  });
  route('GET', /^profiles\/([^/]+)$/, async ({ id, resourceId }) =>
    visibleProfile(found(await store.profile(id, resourceId))),
  );
  route('PATCH', /^profiles\/([^/]+)$/, async ({ id, resourceId, body }) => {
    const profile = found(await store.profile(id, resourceId));
    const { details = {}, authorization } = parse(schemas.profilePatch, await body());
    checkAuthorization(profile.kind, authorization);
    const granted = authorization?.granted ?? permits(profile);
    if (
      !granted &&
      Object.keys(details).some((key) => !['name', 'relationship'].includes(key))
    )
      throw consentError();
    const result = await store.updateProfile(
      id,
      resourceId,
      details,
      authorization && {
        ...authorization,
        source: 'owner_attestation',
        at: new Date().toISOString(),
      },
    );
    conversations.clear(id, resourceId);
    return visibleProfile(found(result));
  });
  route('DELETE', /^profiles\/([^/]+)$/, async ({ id, resourceId }) => {
    found(await store.removeProfile(id, resourceId));
    conversations.clear(id, resourceId);
    return { status: 'deleted' };
  });
  route('POST', /^sessions$/, async ({ id, body }) =>
    conversations.start(id, parse(schemas.start, await body())),
  );
  route('PATCH', /^sessions\/([^/]+)$/, async ({ id, resourceId, body }) =>
    conversations.select(id, resourceId, parse(schemas.select, await body())),
  );
  route(
    'POST',
    /^sessions\/([^/]+)\/messages$/,
    async ({ id, resourceId, settings, body }) =>
      conversations.send(id, resourceId, parse(schemas.send, await body()), settings),
  );
  route('POST', /^sessions\/([^/]+)\/end$/, async ({ id, resourceId, body }) =>
    conversations.end(id, resourceId, parse(schemas.end, await body()).summary),
  );

  for (const [path, kind] of [
    ['memories', 'fact'],
    ['summaries', 'summary'],
  ]) {
    route('GET', new RegExp('^' + path + '$'), async ({ id, params }) => {
      const profileId = parse(schemas.id, params.get('profileId'));
      if (!permits(found(await store.profile(id, profileId)))) throw consentError();
      const before = params.has('after') ? parse(schemas.id, params.get('after')) : null;
      const items = await store.memory(id, profileId, kind, before);
      return { items, next: items.length === 50 ? items.at(-1).id : null };
    });
  }
  route('POST', /^memories$/, async ({ id, body }) => {
    const { profileId, module, content, share } = parse(schemas.memory, await body());
    found(await store.profile(id, profileId));
    const record = await store.addMemory(id, profileId, module, 'fact', content, share);
    if (!record)
      throw new ApiError(
        403,
        'memory_disabled',
        'Saving requires memory consent and profile authorization.',
      );
    return record;
  });
  route('PATCH', /^(memories|summaries)\/([^/]+)$/, async ({ id, match, body }) => {
    const { content, share } = parse(schemas.approval, await body());
    const updated = found(
      await store.updateMemory(
        id,
        parse(schemas.id, match[2]),
        content,
        share,
        match[1] === 'memories' ? 'fact' : 'summary',
      ),
    );
    conversations.clear(id);
    return updated;
  });
  route('GET', /^(memories|summaries)\/([^/]+)$/, async ({ id, match }) =>
    found(
      await store.getMemory(
        id,
        parse(schemas.id, match[2]),
        match[1] === 'memories' ? 'fact' : 'summary',
      ),
    ),
  );
  route('DELETE', /^(memories|summaries)\/([^/]+)$/, async ({ id, match }) => {
    found(
      await store.removeMemory(
        id,
        parse(schemas.id, match[2]),
        match[1] === 'memories' ? 'fact' : 'summary',
      ),
    );
    conversations.clear(id);
    return { status: 'deleted' };
  });
  route('GET', /^references\/icd11$/, async ({ params }) => {
    const term = params.get('q')?.trim();
    requireCondition(
      term && term.length <= 100 && params.get('confirmExternal') === 'true',
      'Use a generic classification term and set confirmExternal=true to send it to WHO.',
    );
    try {
      return { source: 'WHO ICD-11 MMS', data: await refs.icd11(term) };
    } catch {
      throw new ApiError(
        503,
        'reference_unavailable',
        'WHO ICD-11 search is unavailable.',
      );
    }
  });
  route('GET', /^integrations$/, () => integrations);
  route('POST', /^reports\/([^/]+)$/, async ({ id, resourceId }) => {
    if (!permits(found(await store.profile(id, resourceId)))) throw consentError();
    throw new ApiError(
      501,
      'not_implemented',
      'Report upload and extraction are unavailable in this release.',
    );
  });

  async function handle(request, response) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    let lockedId;
    try {
      const url = new URL(request.url, 'http://localhost');
      const path = url.pathname.slice('/api/v1/'.length);
      if (path === 'emergency-guidance' && request.method === 'GET') {
        const language = url.searchParams.get('language') ?? 'en';
        response.end(
          JSON.stringify({ text: safetyReply({ level: 'immediate' }, language) }),
        );
        return;
      }
      const matches = routes
        .map((entry) => ({ ...entry, match: entry.path.exec(path) }))
        .filter((entry) => entry.match);
      if (!matches.length) throw new ApiError(404, 'not_found', 'Resource not found.');
      const entry = matches.find((route) => route.method === request.method);
      if (!entry) {
        response.setHeader('Allow', matches.map((route) => route.method).join(', '));
        throw new ApiError(405, 'method_not_allowed', 'Method not allowed.');
      }
      if (Number(request.headers['content-length']) > 16384)
        throw new ApiError(413, 'body_limit', 'The request is too large.');
      auth ??= createAuth();
      const id = await auth(request);
      if (busy.has(id))
        throw new ApiError(
          409,
          'account_busy',
          'Wait for the current request to finish.',
        );
      busy.add(id);
      lockedId = id;
      let settings = defaults;
      if (path !== 'me') {
        const account = await store.account(id);
        settings = { ...defaults, ...account.settings };
      }
      const match = entry.match;
      const resourceId = match.length === 2 ? parse(schemas.id, match[1]) : undefined;
      const payload = await entry.handler({
        id,
        params: url.searchParams,
        resourceId,
        match,
        settings,
        body: () => readJson(request),
      });
      response.end(JSON.stringify(payload));
    } catch (error) {
      const { status, code, message } =
        error instanceof ApiError
          ? error
          : {
              status: 503,
              code: 'service_unavailable',
              message: 'The service is temporarily unavailable.',
            };
      if (status === 413) response.setHeader('Connection', 'close');
      response.writeHead(status);
      response.end(JSON.stringify({ error: { code, message } }));
    } finally {
      if (lockedId) busy.delete(lockedId);
    }
  }
  return { handle, close: () => clearInterval(sweeper) };
}
