-- Patient education catalog, replaced only through the validated importer transaction.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
DROP TABLE IF EXISTS public.indian_medicines;
CREATE TABLE public.indian_medicines (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  salt_composition TEXT,
  habit_forming BOOLEAN NOT NULL DEFAULT FALSE,
  therapeutic_class TEXT,
  action_class TEXT,
  chemical_class TEXT,
  catalog_uses TEXT,
  catalog_side_effects TEXT,
  substitutes TEXT[],
  image_url TEXT
);
