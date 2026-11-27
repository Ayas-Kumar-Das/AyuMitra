// Validates the browser's origin against the host serving this preview.
// Vercel branch hosts may differ from the configured production URL, but a
// different vercel.app site must never gain cross-origin access to this API.
import { ApiError } from '../routes/api-error.js';

export function previewRequestOrigin(request, env) {
  try {
    const host = request.headers.host;
    if (!host || /[\s/@\\?#]/u.test(host)) throw new Error('invalid_host');
    const scheme = env.VERCEL === '1' || request.socket?.encrypted ? 'https' : 'http';
    const current = new URL(scheme + '://' + host);
    const configured = new URL(env.AYU_PREVIEW_ORIGIN || current.origin);
    const branch = env.VERCEL === '1' && current.hostname.endsWith('.vercel.app');
    if (
      !['https:', 'http:'].includes(configured.protocol) ||
      (current.origin !== configured.origin && !branch) ||
      (request.headers.origin && request.headers.origin !== current.origin) ||
      request.headers['sec-fetch-site'] === 'cross-site'
    )
      throw new Error('origin_mismatch');
    return current.origin;
  } catch {
    throw new ApiError(403, 'preview_origin', 'Use the same-origin AyuMitra preview.');
  }
}
