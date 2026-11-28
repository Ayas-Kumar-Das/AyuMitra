-- Separates optional counseling references from clinical guideline passages.
ALTER TABLE public.ayumitra_clinical_passages
  ADD COLUMN IF NOT EXISTS module text NOT NULL DEFAULT 'tann';
