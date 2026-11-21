-- Shared public medicine education cache; contains no profiles or symptom text.
CREATE TABLE IF NOT EXISTS medicine_guides (
  key text PRIMARY KEY,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
