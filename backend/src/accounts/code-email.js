// Builds the email that carries a sign-in code. It uses no pictures or links, so nothing can fail to
// load and there is nothing for a scammer to imitate with a button.
// It stays cream in dark mode too, like the website.

const wording = {
  create: {
    title: 'Confirm your email',
    lead: 'Enter this code in AyuMitra to continue creating your account.',
  },
  'sign-in': {
    title: 'Confirm it is you',
    lead: 'Enter this code in AyuMitra to continue to your account.',
  },
};

export function codeEmail({ code, minutes, kind }) {
  if (!/^\d{6}$/.test(code)) throw new Error('A sign-in code must be six digits.');
  const { title, lead } = wording[kind];
  return {
    // The code stays out of the subject, so it does not show in a locked phone's notification.
    subject: 'Your AyuMitra code',
    text: `${title}

Your AyuMitra code is ${code}
It works once, for ${minutes} minutes.

Keep this code to yourself. AyuMitra will never call or message you to ask for it.
Yeh code kisi ko na batayein.

Didn't ask for this? Ignore this email. Nothing happens without the code.
`,
    html: `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Your AyuMitra code</title>
<!--[if mso]><style>table{border-collapse:collapse}td,p,h1{font-family:Arial,sans-serif!important}</style><![endif]-->
<style>
  :root{color-scheme:light only}
  p,h1{text-wrap:pretty}
  @media (max-width:480px){h1{font-size:25px!important;line-height:32px!important}.pad{padding-left:24px!important;padding-right:24px!important}.code{font-size:38px!important;letter-spacing:8px!important;padding-left:8px!important}}
</style>
</head>
<body style="margin:0;padding:0;background:#fffaf2;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#fffaf2;">Enter it within ${minutes} minutes to continue.&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#fffaf2" style="background:#fffaf2;">
<tr><td align="center" style="padding:32px 12px;">
<!--[if mso]><table role="presentation" width="540" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6eee1" style="max-width:540px;background:#f6eee1;border-radius:18px;overflow:hidden;">
  <tr><td class="pad" bgcolor="#02456d" style="background:#02456d;padding:26px 44px;border-radius:18px 18px 0 0;">
    <p style="margin:0;font-family:'Segoe UI',Arial,sans-serif;font-size:24px;line-height:30px;font-weight:bold;letter-spacing:-0.5px;color:#fffaf2;">AyuMitra</p>
  </td></tr>
  <tr><td class="pad" style="padding:44px 44px 0;">
    <h1 style="margin:0 0 14px;font-family:'Segoe UI',Arial,sans-serif;font-size:28px;line-height:36px;font-weight:600;letter-spacing:-0.4px;color:#02456d;">${title}</h1>
    <p style="margin:0;font-family:'Segoe UI',Arial,sans-serif;font-size:16px;line-height:27px;color:#092e45;">${lead}</p>
  </td></tr>
  <tr><td class="pad" style="padding:32px 44px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td align="center" bgcolor="#02456d" style="background:#02456d;border-radius:14px;padding:34px 8px 30px;">
        <p class="code" style="margin:0;padding-left:12px;font-family:Consolas,'Courier New',monospace;font-size:48px;line-height:56px;font-weight:bold;letter-spacing:12px;color:#fffaf2;white-space:nowrap;">${code}</p>
        <p style="margin:10px 0 0;font-family:'Segoe UI',Arial,sans-serif;font-size:15px;line-height:22px;color:#dbe8ee;">Works once, for ${minutes} minutes</p>
      </td></tr>
    </table>
  </td></tr>
  <tr><td class="pad" style="padding:32px 44px 0;">
    <p style="margin:0;font-family:'Segoe UI',Arial,sans-serif;font-size:16px;line-height:27px;color:#092e45;"><b style="color:#02456d;">Keep this code to yourself.</b> AyuMitra will never call or message you to ask for it. Yeh code kisi ko na batayein.</p>
  </td></tr>
  <tr><td class="pad" style="padding:34px 44px 40px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:1px solid #d6c8b0;padding-top:26px;">
      <p style="margin:0;font-family:'Segoe UI',Arial,sans-serif;font-size:13px;line-height:20px;color:#3d5a6b;">Didn&rsquo;t ask for this? Ignore this email. Nothing happens without the code.</p>
    </td></tr></table>
  </td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>
`,
  };
}
