// Manages browser sign-in and token refresh and checks that a token matches the selected identity.

function authEndpoint(config?: string) {
  if (!config?.trim()) return null;
  try {
    const url = new URL(config.trim());
    if (url.username || url.password || url.search || url.hash) return null;
    if (
      url.protocol !== 'https:' &&
      !(
        import.meta.env.DEV &&
        url.protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(url.hostname)
      )
    )
      return null;
    return url.href.replace(/\/$/, '');
  } catch {
    return null;
  }
}

const url = authEndpoint(import.meta.env.VITE_NEON_AUTH_URL);
export const authAvailable = Boolean(url);
async function loadAuth(endpoint: string) {
  const { createAuthClient } = await import('@neon/auth');
  return createAuthClient(endpoint);
}
let client: ReturnType<typeof loadAuth> | undefined;
export const getAuth = () => (url ? (client ??= loadAuth(url)) : Promise.resolve(null));
export interface Identity {
  id: string;
  email: string;
  name: string;
}

async function currentSession(force = false) {
  const auth = await getAuth();
  if (!auth) return null;
  const fetchOptions = force ? { headers: { 'X-Force-Fetch': 'true' } } : undefined;
  const { data, error } = await auth.getSession({ fetchOptions });
  if (error && error.status !== 401 && error.status !== 403) {
    throw new Error('Could not reach the sign-in service. Try again.');
  }
  return data;
}
export async function restoreIdentity(force = false): Promise<Identity | null> {
  return (await currentSession(force))?.user ?? null;
}
function belongsTo(token: unknown, owner: string): token is string {
  if (typeof token !== 'string' || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return false;
  try {
    const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(encoded)).sub === owner;
  } catch {
    return false;
  }
}

export async function getToken(owner: string | null, force = false) {
  if (!url || !owner) return null;
  let data = await currentSession(force);
  if (data?.user.id !== owner && !force) data = await currentSession(true);
  if (data?.user.id !== owner) return null;
  // The Neon browser adapter uses set-auth-jwt to expose the signed token.
  if (belongsTo(data.session.token, owner)) return data.session.token;
  // Some configurations return only an opaque session token in get-session.
  const response = await fetch(url + '/token', {
    credentials: 'include',
    cache: 'no-store',
    redirect: 'error',
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok)
    throw new Error('Could not obtain a signed session from Neon Auth. Try again.');
  const payload = await response.json();
  return belongsTo(payload.token, owner) ? payload.token : null;
}

export async function verifyEmail(email: string, otp: string) {
  const auth = await getAuth();
  if (!auth) return { message: 'Sign-in is unavailable.' };
  const { error } = await auth.$fetch('/email-otp/verify-email', {
    method: 'POST',
    body: { email, otp },
  });
  return error;
}
