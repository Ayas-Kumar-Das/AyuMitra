-- Public, provenance-approved reference knowledge, separate from user health data.
-- Additive migration: existing account, medicine and profile tables are untouched.
CREATE TABLE IF NOT EXISTS public.ayumitra_clinical_documents (
  document_slug text PRIMARY KEY,
  source_file_name text NOT NULL,
  document_title text NOT NULL,
  publisher_organization text,
  source_url text,
  source_file_hash text,
  original_document_ids text[] NOT NULL DEFAULT '{}',
  passage_count integer NOT NULL DEFAULT 0 CHECK (passage_count >= 0),
  synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.ayumitra_clinical_passages (
  passage_id text PRIMARY KEY,
  document_slug text NOT NULL REFERENCES public.ayumitra_clinical_documents(document_slug) ON DELETE CASCADE,
  source_file_name text NOT NULL,
  document_title text NOT NULL,
  section_heading text,
  page_number integer CHECK (page_number IS NULL OR page_number > 0),
  passage_text text NOT NULL,
  passage_hash text NOT NULL,
  clean_text_hash text NOT NULL,
  source_kind text NOT NULL,
  source_rights_note text,
  review_required boolean NOT NULL DEFAULT false,
  hosted_approved boolean NOT NULL DEFAULT false,
  embedding_model text NOT NULL,
  embedding_dimension integer NOT NULL DEFAULT 768 CHECK (embedding_dimension = 768),
  embedding_vector real[] CHECK (embedding_vector IS NULL OR
    (array_ndims(embedding_vector) = 1 AND cardinality(embedding_vector) = 768
      AND array_position(embedding_vector, NULL) IS NULL
      AND array_position(embedding_vector, 'NaN'::real) IS NULL
      AND array_position(embedding_vector, 'Infinity'::real) IS NULL
      AND array_position(embedding_vector, '-Infinity'::real) IS NULL)),
  search_tsv tsvector GENERATED ALWAYS AS
    (to_tsvector('english', coalesce(document_title,'') || ' ' || coalesce(section_heading,'') || ' ' || coalesce(passage_text,''))) STORED,
  synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ayumitra_clinical_passages_tsv ON public.ayumitra_clinical_passages USING GIN(search_tsv);
CREATE INDEX IF NOT EXISTS idx_ayumitra_clinical_passages_doc ON public.ayumitra_clinical_passages(document_slug);

-- SQL-side cosine avoids transferring the entire vector library to a function.
CREATE OR REPLACE FUNCTION public.ayumitra_vector_cosine(left_vector real[], right_vector real[])
RETURNS double precision LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT CASE WHEN cardinality(left_vector) = cardinality(right_vector) AND cardinality(left_vector) > 0
    THEN (SELECT coalesce(sum(a::double precision*b::double precision) /
      nullif(sqrt(sum(a::double precision*a::double precision)*sum(b::double precision*b::double precision)),0),0)
      FROM unnest(left_vector,right_vector) AS elements(a,b)) ELSE 0 END
$$;
