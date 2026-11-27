// Verifies signed-in identities using the configured token issuer and public keys.
// Account routes use this identity before accessing user records.

import { createRemoteJWKSet, jwtVerify } from 'jose';
import { getAuthSettings } from './neon-services.js';
import { ApiError } from '../routes/api-error.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createAuth(settings = getAuthSettings(), keys) {
  const issuer =
    settings.issuer ??
    process.env.NEON_AUTH_ISSUER ??
    settings.baseUrl.replace(/\/$/, '');
  const audience = settings.audience ?? process.env.NEON_AUTH_AUDIENCE ?? issuer;
  const jwks = new URL(settings.jwksUrl);
  if (jwks.protocol !== 'https:' || jwks.origin !== new URL(settings.baseUrl).origin) {
    throw new Error('Invalid Neon Auth key host.');
  }
  const resolveKey = keys ?? createRemoteJWKSet(jwks, { timeoutDuration: 5000 });

  return async function authenticate(request) {
    const header = request.headers.authorization;
    const token =
      typeof header === 'string' && /^Bearer ([\w.-]{1,4096})$/i.exec(header)?.[1];
    if (!token)
      throw new ApiError(401, 'unauthenticated', 'A Neon Auth bearer token is required.');
    try {
      const { payload } = await jwtVerify(token, resolveKey, {
        issuer,
        audience,
        algorithms: ['EdDSA'],
        requiredClaims: ['iat', 'exp', 'sub'],
        maxTokenAge: '15m',
      });
      if (
        !uuid.test(payload.sub) ||
        payload.is_anonymous === true ||
        payload.role === 'anonymous'
      )
        throw new Error();
      return payload.sub;
    } catch {
      throw new ApiError(
        401,
        'unauthenticated',
        'The Neon Auth token is invalid or expired.',
      );
    }
  };
}
