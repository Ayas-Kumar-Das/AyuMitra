/*
 * Makes server-side requests to model providers and turns failures into errors the app can
 * handle. The text adapters for both assistants use it to keep credentials and request details
 * on the server.
 */

/** Reads server-side model settings and handles JSON requests for the basic text adapters. */

export function readAISetting(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Set ${name} in backend/.env first.`);
  return value;
}

export async function requestProvider(provider, url, headers, payload) {
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new Error(`${provider} could not be reached or timed out.`);
  }

  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`${provider} request failed (HTTP ${response.status}).`);
  }

  try {
    return await response.json();
  } catch {
    throw new Error(`${provider} returned an unreadable response.`);
  }
}
