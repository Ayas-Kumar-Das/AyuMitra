// Retrieves only the filtered counseling subset, separate from clinical source permissions.
// The existing 768-number vectors and SQL cosine function are reused.
import { createHash } from 'node:crypto';
import { createGeminiEmbeddings } from './gemini-embeddings.js';
export function createMannSupportSearch({
  env,
  run,
  embeddings = createGeminiEmbeddings({
    env: {
      ...env,
      GEMINI_API_KEY_TANN: env.GEMINI_API_KEY_MANN,
      GEMINI_API_KEY: undefined,
    },
  }),
}) {
  return async function search(question, options = {}) {
    if (env.AYU_MANN_HF_ENABLED !== 'true' || !env.GEMINI_API_KEY_MANN) return [];
    try {
      const modelRows = await run(
        "SELECT embedding_model FROM public.ayumitra_clinical_passages WHERE module='mann' AND source_kind='support_pattern' AND hosted_approved LIMIT 1",
        [],
        options.signal,
      );
      if (!modelRows.length) return [];
      const model = modelRows[0].embedding_model;
      const blob = await embeddings.query(model, question, options.signal);
      const vector = Array.from(new Float32Array(blob.buffer, blob.byteOffset, 768));
      const rows = await run(
        `SELECT passage_id,passage_text,clean_text_hash,
    public.ayumitra_vector_cosine(embedding_vector,$1::real[]) AS similarity
    FROM public.ayumitra_clinical_passages WHERE module='mann' AND source_kind='support_pattern'
    AND document_slug='amod-mental-health-counseling-conversations' AND hosted_approved AND embedding_model=$2
    ORDER BY similarity DESC LIMIT 2`,
        [vector, model],
        options.signal,
      );
      return rows
        .filter(
          (row) =>
            Number(row.similarity) >= 0.62 &&
            createHash('sha256').update(row.passage_text).digest('hex') ===
              row.clean_text_hash,
        )
        .map((row) => ({
          id: row.passage_id,
          module: 'mann',
          kind: 'support_pattern',
          excerpt: row.passage_text,
          title: 'Empathetic Support Pattern (Hugging Face)',
          score: Number(row.similarity),
        }));
    } catch {
      return [];
    }
  };
}
