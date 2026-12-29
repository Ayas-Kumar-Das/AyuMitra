// Builds the email that carries a sign-in code. It uses no pictures or links, so nothing can fail to
// load and there is nothing for a scammer to imitate with a button.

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
    subject: code + ' is your AyuMitra code',
    text: `${title}

Your AyuMitra code is ${code}
It works once, for ${minutes} minutes.

Keep this code to yourself. AyuMitra will never call or message you to ask for it.
Yeh code kisi ko na batayein.

Didn't ask for this? You can ignore this email. Nobody can use your email here without the code.
`,
    html: `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>Your AyuMitra code</title>
<!--[if mso]><style>table{border-collapse:collapse}td,p,h1{font-family:Georgia,serif!important}</style><![endif]-->
<style>
  @media (max-width:480px){.pad{padding-left:24px!important;padding-right:24px!important}.code{font-size:36px!important;letter-spacing:8px!important;padding-left:8px!important}}
  @media (prefers-color-scheme:dark){.page{background:#0b1c27!important}.card{background:#12293a!important}.ink{color:#f6eee1!important}.soft{color:#b9cad4!important}.box{background:#0b1c27!important;border-color:#3b5a6d!important}.rule{border-color:#2a4557!important}}
</style>
</head>
<body class="page" style="margin:0;padding:0;background:#f6eee1;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f6eee1;">Enter it within ${minutes} minutes to continue.&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6eee1" style="background:#f6eee1;">
<tr><td align="center" style="padding:32px 12px;">
<!--[if mso]><table role="presentation" width="520" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#fffaf2" style="max-width:520px;background:#fffaf2;border-radius:18px;overflow:hidden;">
  <tr><td class="pad" bgcolor="#02456d" style="background:#02456d;padding:24px 40px;border-radius:18px 18px 0 0;">
    <p style="margin:0;font-family:'Segoe UI',Arial,sans-serif;font-size:24px;line-height:30px;font-weight:bold;letter-spacing:-0.5px;color:#fffaf2;">AyuMitra</p>
  </td></tr>
  <tr><td class="pad" style="padding:36px 40px 0;">
    <h1 class="ink" style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:36px;font-weight:normal;color:#02456d;">${title}</h1>
    <p class="soft" style="margin:0;font-family:'Segoe UI',Arial,sans-serif;font-size:16px;line-height:25px;color:#3d5a6b;">${lead}</p>
  </td></tr>
  <tr><td class="pad" style="padding:26px 40px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td class="box" align="center" bgcolor="#f6eee1" style="background:#f6eee1;border:1px solid #d9cdb8;border-radius:14px;padding:24px 8px;">
        <p class="code ink" style="margin:0;padding-left:12px;font-family:Consolas,'Courier New',monospace;font-size:44px;line-height:52px;font-weight:bold;letter-spacing:12px;color:#02456d;white-space:nowrap;">${code}</p>
        <p class="soft" style="margin:8px 0 0;font-family:'Segoe UI',Arial,sans-serif;font-size:14px;line-height:20px;color:#3d5a6b;">Works once, for ${minutes} minutes</p>
      </td></tr>
    </table>
  </td></tr>
  <tr><td class="pad" style="padding:26px 40px 0;">
    <p class="ink" style="margin:0 0 6px;font-family:'Segoe UI',Arial,sans-serif;font-size:15px;line-height:23px;font-weight:bold;color:#02456d;">Keep this code to yourself</p>
    <p class="soft" style="margin:0;font-family:'Segoe UI',Arial,sans-serif;font-size:15px;line-height:23px;color:#3d5a6b;">AyuMitra will never call or message you to ask for it.<br>Yeh code kisi ko na batayein.</p>
  </td></tr>
  <tr><td class="pad" style="padding:26px 40px 34px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="rule" style="border-top:1px solid #e4dac8;padding-top:20px;">
      <p class="soft" style="margin:0;font-family:'Segoe UI',Arial,sans-serif;font-size:13px;line-height:20px;color:#4d6879;">Didn&rsquo;t ask for this? You can ignore this email. Nobody can use your email here without the code.</p>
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
