// Imports the completed, policy-approved local clinical index into the configured
// Neon database. Secrets are loaded in memory; failures never print driver errors.
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { neon } from '@neondatabase/serverless';
import { clinicalSyncRecords } from '../knowledge/knowledge-sync-records.js';
import { syncClinicalKnowledge } from '../knowledge/neon-knowledge-sync.js';
const env = {};
for (const file of ['.env', '.env.local', '.env.conversation.local'])
  try {
    Object.assign(env, parseEnv(readFileSync(new URL('../../' + file, import.meta.url), 'utf8')));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
Object.assign(env, process.env);
try {
  const connection = env.DATABASE_URL || env.AYU_LOCAL_MEDICINE_DATABASE_URL;
  if (!connection || !new URL(connection).hostname.endsWith('.neon.tech'))
    throw new Error('A configured Neon connection is required.');
  const records = clinicalSyncRecords();
  // --only=id,id adds or refreshes just those passages; everything else stays untouched.
  const only = process.argv
    .find((flag) => flag.startsWith('--only='))
    ?.slice(7)
    .split(',');
  if (only) {
    records.passages = records.passages.filter((passage) => only.includes(passage.passage_id));
    if (records.passages.length !== only.length) throw new Error('Unknown passage ID in --only.');
    const slugs = new Set(records.passages.map((passage) => passage.document_slug));
    records.documents = records.documents.filter((document) => slugs.has(document.document_slug));
  }
  console.log(
    JSON.stringify({
      operation: 'clinical_sync',
      documents: records.documents.length,
      passages: records.passages.length,
      model: records.model,
      dimension: records.dimension,
      integrity: records.integrity,
    }),
  );
  const summary = await syncClinicalKnowledge(neon(connection), records, {
    addOnly: Boolean(only),
    progress: (progress) => console.log(JSON.stringify(progress)),
  });
  console.log(JSON.stringify({ status: 'complete', ...summary }));
} catch (error) {
  console.error(
    JSON.stringify({
      status: 'failed',
      code: /^[A-Z0-9_]{3,30}$/i.test(error.code ?? '') ? error.code : 'knowledge_sync_failed',
      message:
        'Clinical sync did not complete. No credentials were printed; verify configuration, coverage and database availability.',
    }),
  );
  process.exitCode = 1;
}
