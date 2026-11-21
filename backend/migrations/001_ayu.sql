BEGIN;
CREATE SCHEMA ayu;
CREATE TABLE ayu.accounts (
  id text PRIMARY KEY,
  settings jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE ayu.profiles (
  account_id text NOT NULL REFERENCES ayu.accounts ON DELETE CASCADE,
  id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('self','adult','minor')),
  details jsonb NOT NULL DEFAULT '{}',
  consent jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, id)
);
CREATE UNIQUE INDEX ayu_one_self ON ayu.profiles (account_id) WHERE kind = 'self';
CREATE TABLE ayu.memory (
  account_id text NOT NULL,
  profile_id uuid NOT NULL,
  id uuid NOT NULL,
  module text NOT NULL CHECK (module IN ('tann','mann')),
  kind text NOT NULL CHECK (kind IN ('fact','summary')),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 1000),
  share boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  corrections jsonb NOT NULL DEFAULT '[]',
  PRIMARY KEY (account_id, id),
  FOREIGN KEY (account_id, profile_id) REFERENCES ayu.profiles ON DELETE CASCADE
);
CREATE INDEX ayu_memory_recent ON ayu.memory (account_id, profile_id, kind, confirmed_at DESC);
COMMIT;

