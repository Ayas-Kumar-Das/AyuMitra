// Sends requests from the standalone speech test panel to the local backend. Developers use it
// to exercise the recording and playback services shared by both assistants.

/** Sends authorized requests from the standalone speech panel and reads service errors. */

export async function speechRequest(
  path: string,
  token: string,
  signal: AbortSignal,
  request?: { body: BodyInit; contentType: string },
) {
  const response = await fetch('/api/dev/speech/' + path, {
    signal,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    method: request ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + token.trim(),
      ...(request
        ? { 'Content-Type': request.contentType, 'X-Ayu-Synthetic': 'true' }
        : {}),
    },
    body: request?.body,
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error?.message ?? 'The speech test service is unavailable.');
  }
  return response;
}
