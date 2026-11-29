// Searches the local knowledge database for passages that match a chat question. It ranks
// AyuTann clinical evidence and can return eligible AyuMann notes where the caller allows
// them.

/** Finds eligible passages in the existing SQLite index for development conversations.
 * Combines search terms and concept matches with cached vectors when enabled.
 */

import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createRetrieval } from './reference-note-search.js';
import {
  knowledgePath,
  cosine,
  digest,
  dimension,
  storedVectorModel,
} from './knowledge-db.js';
import { permitsHostedEvidence } from './hosted-evidence-policy.js';
import { createGeminiEmbeddings } from './gemini-embeddings.js';
import { classifyHostedInput } from '../ai/hosted-input-policy.js';
import { createNeonKnowledgeSearch } from './neon-knowledge-search.js';

import {
  conceptsOf,
  tokenize,
  specialistScopes,
  genericTerms,
  intent,
  supportsCoreTopic,
} from './clinical-search-rules.js';
export { cleanClinicalExcerpt } from './clinical-text.js';
import { cleanClinicalExcerpt } from './clinical-text.js';

// Open the index for searches scoped to the assistant and the model’s permission to receive the source.
export function createPersistentRetrieval(
  path = knowledgePath,
  {
    useVectors = true,
    env = process.env,
    fetcher = fetch,
    evidencePolicy = permitsHostedEvidence,
    now = Date.now,
    cacheSize = 128,
  } = {},
) {
  if (!Number.isInteger(cacheSize) || cacheSize < 1 || cacheSize > 512)
    throw new Error('Invalid query cache capacity');
  if (!existsSync(path)) {
    const remote = createNeonKnowledgeSearch({ env });
    if (remote.enabled) return remote;
    const fallback = createRetrieval();
    return { ...fallback, searchAsync: async (...args) => fallback.search(...args) };
  }
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const vectorModel = storedVectorModel(db);
    const { count } = db.prepare('SELECT count(*) AS count FROM documents').get();
    const { passages } = db.prepare('SELECT count(*) AS passages FROM passages').get();
    const { vectors } = db
      .prepare('SELECT count(*) AS vectors FROM vectors WHERE model=? AND dimension=?')
      .get(vectorModel, dimension);
    // SQLite otherwise chooses vectors first and reparses every passage JSON
    // once per vector, delaying listen() for minutes on the full library.
    // CROSS JOIN fixes the loop order: parse each passage once, then probe the
    // existing full (model,dimension,kind,hash) primary key. No schema change.
    const { documentVectors } = db
      .prepare(
        `SELECT count(*) AS documentVectors FROM passages p
      CROSS JOIN vectors v ON v.hash=json_extract(p.data,'$.embeddingHash') WHERE v.model=? AND v.dimension=? AND v.kind='passage'`,
      )
      .get(vectorModel, dimension);
    const match = db.prepare(`SELECT p.id AS id FROM passage_search
      JOIN passages p ON p.id=passage_search.id
      WHERE passage_search MATCH ? AND p.module=? AND (?=0 OR p.hosted=1)
      ORDER BY bm25(passage_search,0,3,4,1) LIMIT 24`);
    const moduleRows = db.prepare(
      "SELECT data FROM passages WHERE module=? AND (?=0 OR hosted=1) AND json_extract(data,'$.bulk') IS NULL",
    );
    const bulkMatches =
      db.prepare(`SELECT p.data FROM passage_search JOIN passages p ON p.id=passage_search.id
      WHERE passage_search MATCH ? AND p.module=? AND p.hosted=0 AND json_extract(p.data,'$.bulk')=1
      ORDER BY bm25(passage_search,0,3,0,1) LIMIT 40`);
    const vector = db.prepare(
      'SELECT vector FROM vectors WHERE model=? AND dimension=? AND kind=? AND hash=?',
    );
    const embeddings = createGeminiEmbeddings({ env, fetcher });
    const cache = new Map(),
      pending = new Map();
    const allBulk = db
      .prepare(
        "SELECT data FROM passages WHERE module='tann' AND json_extract(data,'$.bulk')=1",
      )
      .all();
    // The deployment index is immutable during a reader's lifetime. Canonical
    // approval is computed once, rather than reopening/rehashing every candidate
    // for every query. Restart readers after an offline index preparation run.
    const approvedIds = new Set(
      [...moduleRows.all('tann', 0), ...allBulk]
        .map((row) => JSON.parse(row.data))
        .filter((source) =>
          evidencePolicy(
            {
              ...source,
              excerpt: source.bulk
                ? cleanClinicalExcerpt(source.excerpt)
                : source.excerpt,
            },
            'google-synthetic',
            { db },
          ),
        )
        .map((source) => source.id),
    );
    // Build a read-only scan over ALL approved embedded documents, not the FTS
    // shortlist. Query vectors stay in a bounded in-memory cache, never SQLite.
    const semanticRows = useVectors
      ? db
          .prepare(
            `SELECT p.data,v.vector FROM passages p CROSS JOIN vectors v
      ON v.hash=json_extract(p.data,'$.embeddingHash') WHERE p.module='tann' AND v.model=? AND v.dimension=? AND v.kind='passage'`,
          )
          .all(vectorModel, dimension)
          .filter((row) => approvedIds.has(JSON.parse(row.data).id))
      : [];
    let closed = false,
      embeddingStatus = 'not_requested',
      quotaUntil = 0;
    return {
      count,
      passages,
      vectors,
      documentVectors,
      vectorModel,
      semanticPassages: semanticRows.length,
      get embeddingStatus() {
        return embeddingStatus;
      },

      method:
        'SQLite FTS5 + local concepts' + (useVectors ? ' + Gemini semantic vectors' : ''),
      search(module, question, { hosted = false, queryVector, publicOnly = false } = {}) {
        // Ordinary conversation can skip document search. Hosted queries use only sources approved for that model path.
        if (!intent(module, question)) return [];
        const terms = tokenize(question).slice(0, 24);
        if (!terms.length) return [];
        const queryConcepts = conceptsOf(question);
        const lexical = match
          .all(terms.map((term) => '"' + term + '"').join(' OR '), module, Number(hosted))
          .map((row) => row.id);
        // Use a vector only when this exact question already has one in the local cache.
        const qVector =
          useVectors &&
          (queryVector ||
            vector.get(vectorModel, dimension, 'query', digest(question))?.vector);
        const initial = [
          ...moduleRows.all(module, Number(hosted)),
          ...(hosted
            ? []
            : bulkMatches.all(
                terms.map((term) => '"' + term + '"').join(' OR '),
                module,
              )),
        ];
        if (module === 'tann' && !hosted && queryConcepts.size) initial.push(...allBulk);
        if (module === 'tann' && !hosted && qVector) initial.push(...semanticRows);
        const rows = [
          ...new Map(initial.map((row) => [JSON.parse(row.data).id, row])).values(),
        ];
        const availableVectors = new Map(
          semanticRows.map((row) => [JSON.parse(row.data).id, row.vector]),
        );
        const scopeQuestion =
          question + (queryConcepts.has('urination') ? ' urination' : '');
        const candidates = [];
        for (const { data } of rows) {
          const source = JSON.parse(data);
          // Contributor lists can contain disease names in institution names.
          // They are readable publisher text, but not useful clinical evidence.
          if (
            source.bulk &&
            (source.excerpt.match(/\b(?:Dr|Prof)\.?\s+[A-Z][a-z]+/g) ?? []).length >= 4
          )
            continue;
          if (publicOnly && !approvedIds.has(source.id)) continue;
          // Pediatric scope also applies to curated/non-bulk excerpts of the same PDF.
          if (
            (source.bulk ||
              specialistScopes[0][0].test(
                source.title +
                  ' ' +
                  (source.filename ?? '') +
                  ' ' +
                  (source.origin ?? ''),
              )) &&
            !question.toLowerCase().includes(source.title.toLowerCase()) &&
            specialistScopes.some(
              ([title, query]) =>
                title.test(
                  source.title +
                    ' ' +
                    (source.filename ?? '') +
                    ' ' +
                    (source.origin ?? ''),
                ) && !query.test(scopeQuestion),
            )
          )
            continue;
          // Distinguish the subject from generic words such as "WHO" or "definition".
          if (
            !qVector &&
            source.requiresConcepts?.length &&
            !source.requiresConcepts.some((concept) => queryConcepts.has(concept))
          )
            continue;
          if (
            !qVector &&
            source.requires?.length &&
            !source.requires.some((word) => terms.includes(word))
          )
            continue;
          const keywordRank = lexical.indexOf(source.id);
          const keywords = new Set(
            tokenize(
              (source.terms ?? '') +
                ' ' +
                source.title +
                (source.bulk ? ' ' + source.excerpt : ''),
            ),
          );
          const overlap = terms.filter((term) => keywords.has(term));
          const labels = conceptsOf(
            (source.terms ?? '') + (source.bulk ? ' ' + source.excerpt : ''),
          );
          const matchingConcepts = [...queryConcepts].filter((concept) =>
            labels.has(concept),
          );
          const common = matchingConcepts.length;
          const sharedTopic = matchingConcepts.some(
            // A shared throat symptom alone does not identify a cause such as a cold.
            (concept) => !['definition', 'throat'].includes(concept),
          );
          const semantic = common
            ? common / Math.sqrt(labels.size * queryConcepts.size)
            : 0;
          const passageVector =
            qVector &&
            (availableVectors.get(source.id) ||
              (source.hosted &&
                vector.get(vectorModel, dimension, 'passage', source.embeddingHash)
                  ?.vector));
          const similarity = passageVector ? cosine(qVector, passageVector) : undefined;
          const vectorMatch =
            module === 'tann' && availableVectors.has(source.id) && similarity >= 0.67;
          const exactTitle = question.toLowerCase().includes(source.title.toLowerCase());
          const coreTopics = [...queryConcepts].filter((topic) =>
            ['dysuria', 'thirst', 'diarrhea'].includes(topic),
          );
          if (source.bulk && coreTopics.some((topic) => !labels.has(topic))) continue;
          if (
            !supportsCoreTopic(
              question,
              source.title +
                ' ' +
                (source.section ?? '') +
                ' ' +
                cleanClinicalExcerpt(source.excerpt),
            )
          )
            continue;
          const focused = conceptsOf(
            source.title +
              ' ' +
              (source.section ?? '') +
              ' ' +
              cleanClinicalExcerpt(source.excerpt).slice(0, 600),
          );
          const focusedMatches = [...queryConcepts].filter(
            (topic) =>
              focused.has(topic) &&
              !['definition', 'duration', 'children', 'antibiotics'].includes(topic),
          ).length;
          // A symptom shared with a condition-specific note is not evidence that
          // the question is about that condition. Hosted notes must share a named
          // topic when their topic is known; keep broad symptom questions general.
          if ((hosted || (source.hosted && queryConcepts.has('throat'))) &&
              labels.size && !sharedTopic && !exactTitle) continue;
          if (
            !vectorMatch &&
            !exactTitle &&
            !(
              overlap.length >= 2 ||
              (common >= 1 && sharedTopic) ||
              (sharedTopic && overlap.length >= 1) ||
              (similarity >= 0.64 && overlap.length >= 1)
            )
          )
            continue;
          const lexicalScore =
            Number(exactTitle) * 2 +
            Math.min(0.6, focusedMatches * 0.3) +
            overlap.length / Math.max(2, terms.length) +
            semantic * 0.65 +
            (keywordRank >= 0 ? 1 / (4 + keywordRank) : 0) +
            Math.max(0, (similarity ?? 0) - 0.45) * 0.55;
          const domainMatches = overlap.filter((term) => !genericTerms.has(term));
          const topicMatch = matchingConcepts.some(
            (concept) =>
              ![
                'definition',
                'duration',
                'antibiotics',
                'prevention',
                'education',
                'children',
                'menstruation',
              ].includes(concept),
          );
          if (
            source.bulk &&
            !exactTitle &&
            (lexicalScore < 0.45 || (domainMatches.length < 2 && !topicMatch))
          )
            continue;
          const score = qVector
            ? 0.75 * Math.max(0, similarity ?? 0) + 0.25 * Math.min(1, lexicalScore)
            : lexicalScore;
          candidates.push({
            source: { ...source, ...(qVector ? { similarity, score } : {}) },
            score,
          });
        }
        const content = new Set();
        const reviewed = candidates
          .sort((a, b) => b.score - a.score)
          .map(({ source }) => source);
        return reviewed
          .flatMap((source) => {
            if (content.has(source.hash)) return [];
            content.add(source.hash);
            return [
              source.bulk
                ? { ...source, excerpt: cleanClinicalExcerpt(source.excerpt) }
                : source,
            ];
          })
          .slice(0, 4);
      },
      async searchAsync(module, question, options = {}) {
        const fallback = () => (closed ? [] : this.search(module, question, options));
        if (closed) return [];
        if (module !== 'tann' || options.hosted || !useVectors) return fallback();
        if (!semanticRows.length) {
          embeddingStatus = 'no_vectors';
          return fallback();
        }
        if (!embeddings.enabled) {
          embeddingStatus = 'not_configured';
          return fallback();
        }
        if (options.externalConsent !== true) {
          embeddingStatus = 'consent_required';
          return fallback();
        }
        if (!classifyHostedInput(module, question).allowed) {
          embeddingStatus = 'input_policy';
          return fallback();
        }
        const hash = digest(vectorModel + '|' + question),
          entry = cache.get(hash);
        let queryVector;
        try {
          if (entry && entry.expires > now()) {
            cache.delete(hash);
            cache.set(hash, entry);
            queryVector = entry.vector;
            embeddingStatus = 'cache_hit';
          } else {
            if (quotaUntil > now()) {
              embeddingStatus = 'quota_cooldown';
              return fallback();
            }
            cache.delete(hash);
            if (!pending.has(hash) && pending.size >= 8) return fallback();
            if (!pending.has(hash))
              pending.set(
                hash,
                embeddings
                  .query(vectorModel, question, options.signal)
                  .then((vector) => {
                    if (!closed) {
                      cache.set(hash, { vector, expires: now() + 15 * 60_000 });
                      while (cache.size > cacheSize)
                        cache.delete(cache.keys().next().value);
                    }
                    return vector;
                  })
                  .finally(() => pending.delete(hash)),
              );
            queryVector = await pending.get(hash);
            embeddingStatus = 'live';
          }
        } catch (error) {
          if (error.status === 429) {
            quotaUntil = now() + Math.max(1, error.retryAfter || 60) * 1000;
            embeddingStatus = 'provider_quota';
          } else
            embeddingStatus = ['TimeoutError', 'AbortError'].includes(error.name)
              ? 'timeout_or_cancelled'
              : 'provider_unavailable';
          return fallback();
        }
        if (closed) return [];
        return this.search(module, question, { ...options, queryVector });
      },
      close: () => {
        closed = true;
        cache.clear();
        db.close();
      },
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
