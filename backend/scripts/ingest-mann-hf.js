// Imports an unchanged, filtered subset of public counseling pairs into shared knowledge tables.
// Credentials are loaded in memory. Progress reports counts only.
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createHash } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { createGeminiEmbeddings } from '../src/knowledge/gemini-embeddings.js';
import { cleanMannPairs, mannDataset, mannTitle } from '../src/knowledge/mann-dataset.js';
const env = {};
for (const file of ['.env', '.env.local', '.env.conversation.local'])
  try {
    Object.assign(
      env,
      parseEnv(readFileSync(new URL('../' + file, import.meta.url), 'utf8')),
    );
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
Object.assign(env, process.env);
const hash = (text) => createHash('sha256').update(text).digest('hex');
try {
  if (!env.HF_TOKEN || !env.DATABASE_URL) throw Error('configuration');
  const headers = { Authorization: 'Bearer ' + env.HF_TOKEN };
  const licenseResponse = await fetch(
    'https://huggingface.co/datasets/' + mannDataset + '/resolve/main/LICENSE-RAIL-D.txt',
    { headers, signal: AbortSignal.timeout(15000) },
  );
  if (!licenseResponse.ok) throw Error('license');
  const license = await licenseResponse.text();
  const rows = [];
  for (let offset = 0; offset < 10000; offset += 100) {
    let response;
    for (let retry = 0; retry < 3; retry++) {
      response = await fetch(
        'https://datasets-server.huggingface.co/rows?' +
          new URLSearchParams({
            dataset: mannDataset,
            config: 'default',
            split: 'train',
            offset: String(offset),
            length: '100',
          }),
        { headers, signal: AbortSignal.timeout(20000) },
      );
      if (response.ok) break;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    if (!response.ok) throw Error('dataset');
    const data = await response.json();
    rows.push(...data.rows.map((entry) => entry.row));
    if (offset + 100 >= data.num_rows_total) break;
  }
  const pairs = cleanMannPairs(rows);
  const sql = neon(env.DATABASE_URL);
  await sql.query(
    "ALTER TABLE public.ayumitra_clinical_passages ADD COLUMN IF NOT EXISTS module text NOT NULL DEFAULT 'tann'",
  );
  const slug = 'amod-mental-health-counseling-conversations';
  await sql.query(
    `INSERT INTO public.ayumitra_clinical_documents(document_slug,source_file_name,document_title,publisher_organization,source_url,source_file_hash,passage_count)
 VALUES($1,$2,$3,'Amod',$4,$5,0) ON CONFLICT(document_slug) DO NOTHING`,
    [
      slug,
      'mental_health_counseling_conversations',
      mannTitle,
      'https://huggingface.co/datasets/' + mannDataset,
      hash(license),
    ],
  );
  const embeddings = createGeminiEmbeddings({
    env: {
      ...env,
      GEMINI_API_KEY_TANN: env.GEMINI_API_KEY_MANN,
      GEMINI_API_KEY: undefined,
    },
  });
  const model = await embeddings.discover();
  let count = 0;
  for (let start = 0; start < pairs.length; start += 25) {
    const batch = pairs
      .slice(start, start + 25)
      .map((pair) => ({
        text: JSON.stringify(pair),
        id: 'mann-hf-' + hash(JSON.stringify(pair)),
      }));
    const existing = await sql.query(
      'SELECT passage_id FROM public.ayumitra_clinical_passages WHERE passage_id=ANY($1::text[]) AND embedding_model=$2',
      [batch.map((row) => row.id), model],
    );
    const cached = new Set(existing.map((row) => row.passage_id));
    const pending = batch.filter((row) => !cached.has(row.id));
    let vectors;
    if (pending.length) {
      for (let retry = 0; ; retry++)
        try {
          vectors = await embeddings.batch(
            model,
            pending.map((row) => row.text),
          );
          break;
        } catch (error) {
          if (error.status !== 429 || retry >= 3) throw error;
          await new Promise((resolve) => setTimeout(resolve, 65000));
        }
      const writes = pending.map((row, index) =>
        sql.query(
          `INSERT INTO public.ayumitra_clinical_passages
   (passage_id,document_slug,source_file_name,document_title,passage_text,passage_hash,clean_text_hash,source_kind,source_rights_note,hosted_approved,embedding_model,embedding_dimension,embedding_vector,module)
   VALUES($1,$2,$3,$4,$5,$6,$6,'support_pattern',$7,true,$8,768,$9::real[],'mann')
   ON CONFLICT(passage_id) DO UPDATE SET embedding_vector=excluded.embedding_vector,embedding_model=excluded.embedding_model`,
          [
            row.id,
            slug,
            'mental_health_counseling_conversations',
            mannTitle,
            row.text,
            hash(row.text),
            license,
            model,
            Array.from(
              new Float32Array(vectors[index].buffer, vectors[index].byteOffset, 768),
            ),
          ],
        ),
      );
      await sql.transaction(writes);
    }
    count += batch.length;
    console.log(JSON.stringify({ ingested: count }));
    if (pending.length && start + 25 < pairs.length)
      await new Promise((resolve) => setTimeout(resolve, 13000));
  }
  await sql.query(
    'UPDATE public.ayumitra_clinical_documents SET passage_count=(SELECT count(*) FROM public.ayumitra_clinical_passages WHERE document_slug=$1),synced_at=now() WHERE document_slug=$1',
    [slug],
  );
  console.log(JSON.stringify({ ingested: count }));
} catch (error) {
  console.error(
    'Mann ingestion did not complete (' +
      (['configuration', 'license', 'dataset'].includes(error.message)
        ? error.message
        : 'provider_or_database') +
      '). No secrets were logged.',
  );
  process.exitCode = 1;
}
