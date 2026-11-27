// Uses server credentials to search the WHO ICD-11 classification and caches the access token.

const tokenUrl = 'https://icdaccessmanagement.who.int/connect/token';
const searchUrl = 'https://id.who.int/icd/release/11/2026-01/mms/search';
const languages = new Set([
  'ar',
  'cs',
  'de',
  'en',
  'es',
  'fr',
  'kk',
  'la',
  'pt',
  'ru',
  'sk',
  'sv',
  'tr',
  'uz',
  'zh',
]);

let cachedToken;
let tokenRequest;

async function requestJson(url, options, description, onUnauthorized) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error(`WHO ICD-11 ${description} could not be reached or timed out.`);
  }
  if (!response.ok) {
    if (response.status === 401) onUnauthorized?.();
    await response.body?.cancel().catch(() => {});
    throw new Error(`WHO ICD-11 ${description} failed (HTTP ${response.status}).`);
  }
  try {
    return await response.json();
  } catch {
    throw new Error(`WHO ICD-11 ${description} returned an unreadable response.`);
  }
}

async function requestToken() {
  const clientId = process.env.ICD11_CLIENT_ID?.trim();
  const clientSecret = process.env.ICD11_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error(
      'Set ICD11_CLIENT_ID and ICD11_CLIENT_SECRET in the backend environment.',
    );
  }

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const data = await requestJson(
    tokenUrl,
    {
      method: 'POST',
      headers: { Authorization: `Basic ${credentials}`, Accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        scope: 'icdapi_access',
      }),
    },
    'authentication',
  );

  if (
    typeof data?.access_token !== 'string' ||
    !data.access_token ||
    !Number.isFinite(data.expires_in) ||
    data.expires_in <= 0
  ) {
    throw new Error('WHO ICD-11 authentication did not return a usable access token.');
  }
  cachedToken = {
    value: data.access_token,
    // Refresh slightly before expiry and keep the token in memory only.
    refreshAt: Date.now() + Math.max(0, data.expires_in - 30) * 1000,
  };
  return cachedToken;
}

function getToken() {
  if (cachedToken && Date.now() < cachedToken.refreshAt) return cachedToken;
  // Concurrent lookups can share the same token request.
  return (tokenRequest ??= requestToken().finally(() => {
    tokenRequest = undefined;
  }));
}

export async function searchIcd11(query, { language = 'en' } = {}) {
  const term = typeof query === 'string' ? query.trim() : '';
  if (!term || term.length > 100)
    throw new Error('Enter an ICD-11 search term of 1 to 100 characters.');
  if (!languages.has(language))
    throw new Error('Choose a language listed for the WHO ICD-11 MMS 2026-01 release.');

  const url = new URL(searchUrl);
  url.searchParams.set('q', term);
  url.searchParams.set('highlightingEnabled', 'false');
  const token = await getToken();

  return requestJson(
    url,
    {
      headers: {
        Authorization: `Bearer ${token.value}`,
        Accept: 'application/json',
        'Accept-Language': language,
        'API-Version': 'v2',
      },
    },
    'search',
    () => {
      if (cachedToken === token) cachedToken = undefined;
    },
  );
}
