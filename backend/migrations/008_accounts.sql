-- Accounts, sign-in sessions, saved profiles and saved chats.
-- The first four tables follow the column names the Better Auth library expects.
-- Deleting a row from ayu_users removes everything that belongs to that person.

CREATE TABLE IF NOT EXISTS ayu_users (
  "id" text PRIMARY KEY,
  "name" text NOT NULL,
  "email" text NOT NULL UNIQUE,
  "emailVerified" boolean NOT NULL,
  "image" text,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ayu_sessions (
  "id" text PRIMARY KEY,
  "expiresAt" timestamptz NOT NULL,
  "token" text NOT NULL UNIQUE,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL,
  "ipAddress" text,
  "userAgent" text,
  "userId" text NOT NULL REFERENCES ayu_users ("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ayu_sessions_user ON ayu_sessions ("userId");

-- One row per way of signing in. Passwords are stored only as salted scrypt hashes.
CREATE TABLE IF NOT EXISTS ayu_logins (
  "id" text PRIMARY KEY,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "userId" text NOT NULL REFERENCES ayu_users ("id") ON DELETE CASCADE,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  "scope" text,
  "password" text,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS ayu_logins_user ON ayu_logins ("userId");

-- Emailed codes, stored hashed.
CREATE TABLE IF NOT EXISTS ayu_codes (
  "id" text PRIMARY KEY,
  "identifier" text NOT NULL,
  "value" text NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ayu_codes_identifier ON ayu_codes ("identifier");

-- Counts sign-in and code requests. Buckets are keyed hashes, never plain emails or addresses.
CREATE TABLE IF NOT EXISTS ayu_attempts (
  bucket text NOT NULL,
  slot bigint NOT NULL,
  count integer NOT NULL DEFAULT 1,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (bucket, slot)
);

CREATE TABLE IF NOT EXISTS ayu_profiles (
  user_id text PRIMARY KEY REFERENCES ayu_users ("id") ON DELETE CASCADE,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- One compressed row per chat: words only, no photos or files.
CREATE TABLE IF NOT EXISTS ayu_chats (
  user_id text NOT NULL REFERENCES ayu_users ("id") ON DELETE CASCADE,
  id text NOT NULL,
  module text NOT NULL CHECK (module IN ('tann', 'mann')),
  title text NOT NULL DEFAULT '',
  updated_at bigint NOT NULL,
  body text NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS ayu_chats_recent ON ayu_chats (user_id, updated_at DESC, id DESC);

-- Why people leave. Deliberately holds nothing that identifies who answered.
CREATE TABLE IF NOT EXISTS ayu_leaving_reasons (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reasons text[] NOT NULL,
  note text,
  month date NOT NULL DEFAULT date_trunc('month', now())::date
);
