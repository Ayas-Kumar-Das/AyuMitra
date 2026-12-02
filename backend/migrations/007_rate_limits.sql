-- One request counter per anonymous client and minute, shared by every preview instance.
-- Used by src/preview/shared-rate-limit.js; old rows are removed automatically.
CREATE TABLE IF NOT EXISTS ayumitra_rate_limits (
  bucket text NOT NULL,
  minute bigint NOT NULL,
  count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (bucket, minute)
);
