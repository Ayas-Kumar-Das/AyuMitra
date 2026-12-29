# Google sign-in setup

This makes the "Continue with Google" button work. It is free.

1. Open <https://console.cloud.google.com/auth/overview> with the AyuMitra Google account. Create a project named `AyuMitra` if asked.
2. Choose Get started. App name: `AyuMitra`. Pick the support email. Audience: **External**. Add a contact email and finish.
3. Under Audience, add your own Gmail as a test user. Only test users can sign in until step 7.
4. Under Clients choose Create client, then **Web application**.
5. Under Authorized redirect URIs add both lines exactly:
   - `http://localhost:5186/api/account/auth/callback/google`
   - `https://ayumitra-care.vercel.app/api/account/auth/callback/google`
6. Copy the Client ID and Client secret into `backend/.env.email.local` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Restart `npm run dev:accounts` and try the button. Never paste the secret in chat or code.
7. When accounts go live, choose Publish app under Audience and add the same two values in Vercel. AyuMitra asks only for name, email and picture. Uploading a logo can start a Google review, so leave it out at first.
