// Reads the email settings: SMTP for sending and IMAP for receiving.
// Receiving is only prepared here. No feature reads incoming mail yet.

function connection(env, prefix, defaultPort) {
  const values = {
    host: env[prefix + '_HOST']?.trim(),
    user: env[prefix + '_USER']?.trim(),
    password: env[prefix + '_PASSWORD']?.trim(),
  };
  if (!values.user && !values.password) return null;
  const missing = Object.keys(values).filter((name) => !values[name]);
  const port = Number(env[prefix + '_PORT'] || defaultPort);
  if (missing.length)
    throw new Error(
      'Missing: ' + missing.map((name) => `${prefix}_${name.toUpperCase()}`).join(', '),
    );
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error(prefix + '_PORT must be a number such as ' + defaultPort + '.');
  // Google shows app passwords in four groups; the spaces are not part of the password.
  if (/\.(gmail|googlemail)\.com$/.test(values.host))
    values.password = values.password.replace(/\s/g, '');
  return { ...values, port };
}

/** Sending settings, or null when they are left empty. */
export function outgoingEmail(env = process.env) {
  const settings = connection(env, 'SMTP', 465);
  return (
    settings && {
      ...settings,
      fromName: env.EMAIL_FROM_NAME?.trim() || 'AyuMitra',
      fromAddress: env.EMAIL_FROM_ADDRESS?.trim() || settings.user,
    }
  );
}

/** Receiving settings, or null when they are left empty. */
export const incomingEmail = (env = process.env) => connection(env, 'IMAP', 993);
