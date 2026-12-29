// Sends email through the mailbox in the SMTP settings, always over an encrypted connection.

import { outgoingEmail } from './email-settings.js';

/** Connection options shared by sending and by the settings check. */
export const smtpOptions = ({ host, port, user, password }) => ({
  host,
  port,
  // Port 465 is encrypted from the start. Any other port must switch to encryption or stop.
  secure: port === 465,
  requireTLS: port !== 465,
  auth: { user, pass: password },
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 15_000,
});

/** Returns a function that sends one email, or null when sending is not set up. */
export function createEmailSender(env = process.env, transportOptions) {
  const settings = outgoingEmail(env);
  if (!settings) return null;
  let transport;
  return async ({ to, subject, text, html }) => {
    transport ??= import('nodemailer').then(({ createTransport }) =>
      createTransport(transportOptions ?? smtpOptions(settings)),
    );
    return (await transport).sendMail({
      from: { name: settings.fromName, address: settings.fromAddress },
      to: { name: '', address: to },
      subject,
      text,
      html,
      headers: { 'Auto-Submitted': 'auto-generated' },
      disableFileAccess: true,
      disableUrlAccess: true,
    });
  };
}
