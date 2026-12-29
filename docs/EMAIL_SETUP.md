# Email setup

SMTP is the way AyuMitra sends email, such as sign-in codes. IMAP is the way it could read an inbox. Receiving is prepared but no feature uses it yet.

## 1. Make a separate mailbox

Create a new Gmail account only for AyuMitra, for example `ayumitra.codes@gmail.com`. People who receive a code see this address, and the app password below opens the whole mailbox, so never use a personal or main one.

## 2. Create an app password

1. In the new account open <https://myaccount.google.com/security> and turn on 2-Step Verification.
2. Open <https://myaccount.google.com/apppasswords>, type the name `AyuMitra` and choose Create.
3. Copy the 16 letters. Google shows them once. This is not the normal Gmail password.

## 3. Fill in the settings on this computer

Open `backend/.env.email.local` and fill in:

| Field | Sending | Receiving |
| --- | --- | --- |
| Server | `SMTP_HOST=smtp.gmail.com` | `IMAP_HOST=imap.gmail.com` |
| Port | `SMTP_PORT=465` | `IMAP_PORT=993` |
| Mailbox | `SMTP_USER` | `IMAP_USER` |
| App password | `SMTP_PASSWORD` | `IMAP_PASSWORD` |

The same mailbox and app password work for both. Leave the IMAP user and password empty until receiving is needed. The file is ignored by Git. Never paste the password in chat, code or a screenshot.

## 4. Check it

Run `npm run check:email`. It sends one test email to the mailbox itself and signs in to the inbox if IMAP is filled in. Then restart `npm run dev:accounts`; codes now arrive as real emails.

## 5. Live site, only when accounts go live

In Vercel open the project, then Settings, then Environment Variables. Add the `SMTP_*` and `EMAIL_FROM_NAME` values for Production, mark the password as Sensitive, and redeploy.

## Limits and safety

- A free Gmail account can send about 500 emails a day. A sending service with our own domain is better once there are more sign-ups.
- Codes may land in spam at first.
- If the password leaks, delete it on the app passwords page and create another. Changing the Google password also cancels app passwords.
