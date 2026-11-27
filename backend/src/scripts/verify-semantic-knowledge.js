// Runs the five requested synthetic multilingual searches without generating
// medical replies. Reports actual source pages, cosine scores and query latency.
// Credentials stay backend-only; results identify fallback instead of inventing scores.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createPersistentRetrieval } from '../knowledge/medical-document-search.js';
import { DatabaseSync } from 'node:sqlite';
import { knowledgePath } from '../knowledge/knowledge-db.js';

const env = {};
for (const name of ['.env', '.env.local', '.env.conversation.local']) {
  try {
    Object.assign(
      env,
      parseEnv(readFileSync(new URL('../../' + name, import.meta.url), 'utf8')),
    );
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
Object.assign(env, process.env);
if (!process.argv.includes('--confirm-free') || env.GEMINI_FREE_TIER_CONFIRMED !== 'true')
  throw new Error('Explicit Free-project confirmation is required.');
const keywordOnly = process.argv.includes('--keyword-only');
const retrieval = createPersistentRetrieval(knowledgePath, {
  env,
  useVectors: !keywordOnly,
});
const queries = [
  'peshab mein jalan ho rhi hai',
  'why am I peeing so much and feeling thirsty',
  'chakkar aa rahe hain aur bohot kamzori hai',
  'heavy bleeding during periods',
  'bacche ko loose motion ho rha hai',
];
const report = {
  generated: new Date().toISOString(),
  model: retrieval.vectorModel,
  semanticPassages: retrieval.semanticPassages,
  keywordOnly,
  queries: [],
};
try {
  for (const question of queries) {
    const started = performance.now();
    const sources = await retrieval.searchAsync('tann', question, {
      externalConsent: true,
      publicOnly: true,
    });
    report.queries.push({
      question,
      latencyMs: Math.round(performance.now() - started),
      embeddingStatus: retrieval.embeddingStatus,
      mode: sources.some((row) => Number.isFinite(row.similarity))
        ? 'live semantic + lexical'
        : retrieval.embeddingStatus === 'live'
          ? 'live query computed; returned keyword/concept matches'
          : 'keyword/concept fallback',
      sources: sources.map(({ id, title, page, section, similarity, score }) => ({
        id,
        title,
        page,
        section,
        similarity,
        score,
      })),
    });
  }
} finally {
  retrieval.close();
}
const db = new DatabaseSync(knowledgePath, { readOnly: true });
try {
  report.integrity = db.prepare('PRAGMA integrity_check').get().integrity_check;
} finally {
  db.close();
}
const directory = new URL('../../../work/', import.meta.url);
mkdirSync(directory, { recursive: true });
const suffix = keywordOnly ? '-keyword-only' : '';
writeFileSync(
  new URL('semantic-retrieval-verification' + suffix + '.json', directory),
  JSON.stringify(report, null, 2) + '\n',
);
const lines = [
  'GEMINI MULTILINGUAL HYBRID RETRIEVAL',
  JSON.stringify({
    model: report.model,
    semanticPassages: report.semanticPassages,
    integrity: report.integrity,
  }),
];
for (const result of report.queries) {
  lines.push(
    '\nQUERY: ' + result.question,
    result.mode + ' | ' + result.embeddingStatus + ' | ' + result.latencyMs + ' ms',
  );
  for (const source of result.sources)
    lines.push(
      source.title +
        ' | page ' +
        source.page +
        ' | cosine ' +
        (source.similarity?.toFixed(4) ?? 'not measured') +
        ' | ' +
        source.id,
    );
}
const text = lines.join('\n') + '\n';
writeFileSync(
  new URL('semantic-retrieval-verification' + suffix + '.txt', directory),
  text,
);
console.log(text);
