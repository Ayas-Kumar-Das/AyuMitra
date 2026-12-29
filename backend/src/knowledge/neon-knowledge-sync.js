// Loads the clinical database setup and writes approved AyuTann document and passage records
// to Neon. The knowledge upload command calls it, separately from serving live chat.

/** Additive, resumable clinical-library import. Only the two named knowledge
 * tables are written; 200-row batches avoid large request bodies and duplicates.
 */
import { readFileSync } from 'node:fs';
export const clinicalMigration = readFileSync(
  new URL('../../migrations/003_clinical_knowledge.sql', import.meta.url),
  'utf8',
);

export async function syncClinicalKnowledge(
  sql,
  records,
  { progress = () => {}, addOnly = false } = {},
) {
  if (records.integrity !== 'ok') throw new Error('SQLite integrity must be ok before syncing.');
  // Split only between fixed CREATE statements, preserving the SQL function body.
  // Every operation is additive and idempotent if a later import batch fails.
  const statements = clinicalMigration
    .split(/;(?=\s*(?:--[^\n]*\n\s*)*CREATE|\s*$)/)
    .map((value) => value.trim())
    .filter(Boolean);
  for (const statement of statements) await sql.query(statement, []);
  for (let start = 0; start < records.documents.length; start += 200) {
    const batch = records.documents.slice(start, start + 200);
    await sql`INSERT INTO public.ayumitra_clinical_documents
      (document_slug,source_file_name,document_title,publisher_organization,source_url,source_file_hash,original_document_ids,passage_count)
      SELECT document_slug,source_file_name,document_title,publisher_organization,source_url,source_file_hash,original_document_ids,passage_count
      FROM jsonb_to_recordset(${JSON.stringify(batch)}::jsonb) AS entry(document_slug text,source_file_name text,document_title text,publisher_organization text,source_url text,source_file_hash text,original_document_ids text[],passage_count integer)
      ON CONFLICT(document_slug) DO UPDATE SET source_file_name=excluded.source_file_name,document_title=excluded.document_title,
        publisher_organization=excluded.publisher_organization,source_url=excluded.source_url,source_file_hash=excluded.source_file_hash,
        original_document_ids=excluded.original_document_ids,passage_count=excluded.passage_count,synced_at=now()`;
  }
  for (let start = 0; start < records.passages.length; start += 200) {
    const batch = records.passages.slice(start, start + 200);
    await sql`INSERT INTO public.ayumitra_clinical_passages
      (passage_id,document_slug,source_file_name,document_title,section_heading,page_number,passage_text,passage_hash,clean_text_hash,
        source_kind,source_rights_note,review_required,hosted_approved,embedding_model,embedding_dimension,embedding_vector)
      SELECT passage_id,document_slug,source_file_name,document_title,section_heading,page_number,passage_text,passage_hash,clean_text_hash,
        source_kind,source_rights_note,review_required,hosted_approved,embedding_model,embedding_dimension,embedding_vector
      FROM jsonb_to_recordset(${JSON.stringify(batch)}::jsonb) AS entry(passage_id text,document_slug text,source_file_name text,document_title text,
        section_heading text,page_number integer,passage_text text,passage_hash text,clean_text_hash text,source_kind text,source_rights_note text,
        review_required boolean,hosted_approved boolean,embedding_model text,embedding_dimension integer,embedding_vector real[])
      ON CONFLICT(passage_id) DO UPDATE SET document_slug=excluded.document_slug,source_file_name=excluded.source_file_name,
        document_title=excluded.document_title,section_heading=excluded.section_heading,page_number=excluded.page_number,
        passage_text=excluded.passage_text,passage_hash=excluded.passage_hash,clean_text_hash=excluded.clean_text_hash,
        source_kind=excluded.source_kind,source_rights_note=excluded.source_rights_note,review_required=excluded.review_required,
        hosted_approved=excluded.hosted_approved,embedding_model=excluded.embedding_model,embedding_dimension=excluded.embedding_dimension,
        embedding_vector=excluded.embedding_vector,synced_at=now()
      WHERE (ayumitra_clinical_passages.document_slug,ayumitra_clinical_passages.source_file_name,ayumitra_clinical_passages.document_title,
        ayumitra_clinical_passages.section_heading,ayumitra_clinical_passages.page_number,ayumitra_clinical_passages.passage_text,
        ayumitra_clinical_passages.passage_hash,ayumitra_clinical_passages.clean_text_hash,ayumitra_clinical_passages.source_kind,
        ayumitra_clinical_passages.source_rights_note,ayumitra_clinical_passages.review_required,ayumitra_clinical_passages.hosted_approved,
        ayumitra_clinical_passages.embedding_model,ayumitra_clinical_passages.embedding_dimension,ayumitra_clinical_passages.embedding_vector)
      IS DISTINCT FROM (excluded.document_slug,excluded.source_file_name,excluded.document_title,excluded.section_heading,excluded.page_number,
        excluded.passage_text,excluded.passage_hash,excluded.clean_text_hash,excluded.source_kind,excluded.source_rights_note,
        excluded.review_required,excluded.hosted_approved,excluded.embedding_model,excluded.embedding_dimension,excluded.embedding_vector)`;
    progress({
      savedPassages: Math.min(start + 200, records.passages.length),
      totalPassages: records.passages.length,
    });
  }
  // Adding a few chosen documents must leave every other record as it is.
  if (!addOnly) {
    // Withdraw stale approvals without deleting source records or source hashes.
    await sql`UPDATE public.ayumitra_clinical_passages SET hosted_approved=false WHERE NOT(passage_id=ANY(${records.passages.map((passage) => passage.passage_id)}::text[]))`;
    // A corrected readable label can move passages to a new slug. Remove only
    // obsolete empty summary aliases; no passage or source file is deleted.
    await sql`DELETE FROM public.ayumitra_clinical_documents d WHERE NOT(document_slug=ANY(${records.documents.map((document) => document.document_slug)}::text[]))
      AND NOT EXISTS(SELECT 1 FROM public.ayumitra_clinical_passages p WHERE p.document_slug=d.document_slug)`;
    await sql`UPDATE public.ayumitra_clinical_documents d SET passage_count=(SELECT count(*) FROM public.ayumitra_clinical_passages p WHERE p.document_slug=d.document_slug AND p.hosted_approved),synced_at=now()`;
  }
  const [summary] =
    await sql`SELECT (SELECT count(*)::int FROM public.ayumitra_clinical_documents) AS documents,
    count(*)::int AS passages,count(*) FILTER(WHERE cardinality(embedding_vector)=768)::int AS embedded_passages,
    round((pg_total_relation_size('public.ayumitra_clinical_documents')+pg_total_relation_size('public.ayumitra_clinical_passages'))/1048576.0,2) AS clinical_storage_mb,
    round(pg_database_size(current_database())/1048576.0,2) AS database_storage_mb FROM public.ayumitra_clinical_passages`;
  return summary;
}
