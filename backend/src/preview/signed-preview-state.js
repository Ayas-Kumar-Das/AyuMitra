// Signs short-lived demo identities, sessions and history receipts without storing health data.
// A stable server-only secret lets a different function instance validate the next turn.
import { createHmac, timingSafeEqual, createHash } from 'node:crypto';
import { ApiError } from '../routes/api-error.js';

export function createPreviewSigner(secret, now = Date.now) {
  if (typeof secret !== 'string' || secret.length < 32)
    throw new ApiError(
      503,
      'preview_configuration',
      'Set a stable AYU_PREVIEW_SESSION_SECRET of at least 32 characters.',
    );
  function sign(purpose, value) {
    const body = Buffer.from(JSON.stringify(value)).toString('base64url');
    const signature = createHmac('sha256', secret)
      .update(purpose + '.' + body)
      .digest('base64url');
    return body + '.' + signature;
  }
  function verify(purpose, token, { maxStaleMs = 0 } = {}) {
    if (
      typeof token !== 'string' ||
      token.length > 2048 ||
      !/^[\w-]+\.[\w-]+$/.test(token)
    )
      throw invalid();
    const [body, signature] = token.split('.');
    const expected = createHmac('sha256', secret)
      .update(purpose + '.' + body)
      .digest();
    const actual = Buffer.from(signature, 'base64url');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      throw invalid();
    let value;
    try {
      value = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    } catch {
      throw invalid();
    }
    if (!Number.isSafeInteger(value.exp) || value.exp + maxStaleMs <= now())
      throw new ApiError(
        401,
        'preview_expired',
        'This preview session expired. Open a new chat.',
      );
    return value;
  }
  return {
    sign,
    verify,
    historyHash: (history) =>
      createHash('sha256').update(JSON.stringify(history)).digest('hex'),
  };
}
function invalid() {
  return new ApiError(
    401,
    'preview_session',
    'The preview session could not be verified. Open a new chat.',
  );
}
