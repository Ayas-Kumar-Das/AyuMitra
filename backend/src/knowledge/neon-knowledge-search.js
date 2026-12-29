// Searches public clinical guidelines stored in Neon for AyuTann, using matching words and
// similarity in meaning. Preview text chat and clinical voice tools use the ranked passages
// and source details.

import { createMannSupportSearch } from './mann-support-search.js';

/** Read-only serverless hybrid retrieval over the synced clinical tables.
 * Cosine is computed in Postgres; only a bounded text shortlist crosses the wire.
 * Query vectors use a bounded, hashed in-memory cache and never a patient table.
 */
import { neon } from '@neondatabase/serverless';
import { createIndianMedicineCatalog } from '../medicines/indian-medicine-catalog.js';
import { createClinicalQueryRewriter } from './clinical-query-rewrite.js';
import { createGeminiEmbeddings } from './gemini-embeddings.js';
import { digest, dimension } from './knowledge-db.js';
import {
  conceptsOf,
  mainConceptsOf,
  tokenize,
  specialistScopes,
  genericTerms,
  supportsCoreTopic,
  passageTopic,
  expandClinicalQuery,
} from './clinical-search-rules.js';
import { everydaySymptoms } from './everyday-symptom-words.js';
import { hostedQueryAllowed } from '../ai/hosted-input-policy.js';

export function clinicalDocumentMatches(document, question) {
  // Everyday words count too: "small bathroom is burning" is about urine.
  const queryConcepts = mainConceptsOf(expandClinicalQuery(question)),
    scope = question + ' ' + [...queryConcepts, ...everydaySymptoms(question).cues].join(' ');
  const title = document.document_title + ' ' + document.source_file_name;
  if (question.toLowerCase().includes(document.document_title.toLowerCase())) return true;
  return !specialistScopes.some(([label, query]) => label.test(title) && !query.test(scope));
}
function publicDocument(document, kind) {
  try {
    const url = new URL(document.source_url);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    const publishers = [
      'www.icmr.gov.in',
      'www.who.int',
      'iris.who.int',
      'nhm.gov.in',
      'www.nhm.gov.in',
      'www.cdc.gov',
    ];
    return kind === 'author_note'
      ? publishers
          .concat(['www.nhs.uk', 'www.nimh.nih.gov', 'integration.asrm.org'])
          .includes(url.hostname)
      : publishers.includes(url.hostname) &&
          /Indian Council|ICMR|World Health|WHO|Ministry|MoHFW|CDC|Centers for Disease/i.test(
            document.publisher_organization || '',
          );
  } catch {
    return false;
  }
}

function jaccard(left, right) {
  let shared = 0;
  for (const word of left) if (right.has(word)) shared++;
  return shared / Math.max(1, left.size + right.size - shared);
}

// The passage ID ends with its page number and its position in the whole document.
function adjacentIds(source) {
  const match = /^(.*)-p(\d+)-(\d+)$/u.exec(source.id);
  if (!match || Number(match[2]) !== source.page) return [];
  const [, prefix, page, sequence] = match;
  return [-1, 1]
    .flatMap((step) => [0, step].map((offset) => [Number(page) + offset, Number(sequence) + step]))
    .filter(([page, sequence]) => page > 0 && sequence > 0)
    .map(([page, sequence]) => prefix + '-p' + page + '-' + sequence);
}

function brandCandidates(question) {
  const words =
    question
      .normalize('NFKC')
      .toLowerCase()
      .match(/(?<![\p{L}\p{N}\p{M}])[a-z][a-z0-9-]{1,35}(?![\p{L}\p{N}\p{M}])/gu) ?? [];
  const names = new Set(tokenize(question));
  return words
    .flatMap((word, index) => {
      if (!names.has(word.replace(/-.*/u, '')) || genericTerms.has(word) || word.length < 3)
        return [];
      const next = words[index + 1];
      return next && !genericTerms.has(next) ? [word + ' ' + next, word] : [word];
    })
    .slice(0, 32);
}

function profileBoost(row, hints) {
  if (!hints) return 0;
  const normalized = (value) =>
    ' ' +
    String(value ?? '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
      .trim() +
    ' ';
  const passage = normalized([row.document_title, row.section_heading, row.passage_text].join(' '));
  const matches = (values) =>
    Array.isArray(values) &&
    values
      .slice(0, 10)
      .some(
        (value) =>
          typeof value === 'string' &&
          value.trim().length >= 3 &&
          value.length <= 80 &&
          passage.includes(normalized(value)),
      );
  if (matches(hints.allergies) || matches(hints.medications)) return 0.08;
  if (matches(hints.conditions)) return 0.06;
  if (
    hints.ageGroup === 'pediatric' &&
    /\b(?:paediatric|pediatric|children|infant)\b/u.test(passage)
  )
    return 0.05;
  if (hints.ageGroup === 'older_adult' && /\b(?:older adults?|elderly|geriatric)\b/u.test(passage))
    return 0.05;
  return 0;
}

export function createNeonKnowledgeSearch({
  env = process.env,
  sql,
  embeddings = createGeminiEmbeddings({ env }),
  now = Date.now,
  catalog = createIndianMedicineCatalog({ env, now }),
  rewrite = createClinicalQueryRewriter({ env, now }),
} = {}) {
  const connection = env.DATABASE_URL || env.AYU_LOCAL_MEDICINE_DATABASE_URL;
  const enabled =
    env.AYU_PREVIEW_DEMO === 'true' &&
    env.AYU_PREVIEW_RAG_ENABLED === 'true' &&
    Boolean(sql || connection);
  const database = sql || (enabled ? neon(connection) : null),
    cache = new Map(),
    inflight = new Map();
  let metadata,
    metadataExpires = 0,
    metadataRequest,
    closed = false,
    quotaUntil = 0,
    embeddingStatus = 'not_requested';
  const run = (text, values = [], signal) =>
    database.query(text, values, {
      fetchOptions: {
        signal: AbortSignal.any([AbortSignal.timeout(8000), ...(signal ? [signal] : [])]),
      },
    });
  async function documents() {
    if (closed || !enabled) return [];
    if (metadata && metadataExpires > now()) return metadata;
    if (!metadataRequest)
      metadataRequest =
        run(`SELECT d.document_slug,d.source_file_name,d.document_title,d.publisher_organization,d.source_url,d.source_file_hash,
      count(p.passage_id)::int AS passage_count,count(p.embedding_vector)::int AS embedded_count,min(p.embedding_model) AS embedding_model
      FROM public.ayumitra_clinical_documents d JOIN public.ayumitra_clinical_passages p ON p.document_slug=d.document_slug
      WHERE p.hosted_approved AND p.embedding_dimension=768 GROUP BY d.document_slug ORDER BY d.document_slug`)
          .then((rows) => {
            metadata = rows;
            metadataExpires = now() + 600000;
            return rows;
          })
          .finally(() => {
            metadataRequest = null;
          });
    return metadataRequest;
  }
  return {
    enabled,
    method: 'Neon PostgreSQL semantic cosine + full-text search',
    get embeddingStatus() {
      return embeddingStatus;
    },
    async stats() {
      try {
        const rows = await documents();
        return {
          ready: enabled && rows.length > 0,
          source: 'neon',
          count: rows.length,
          passages: rows.reduce((n, row) => n + Number(row.passage_count), 0),
          vectors: rows.reduce((n, row) => n + Number(row.embedded_count), 0),
          dimension,
          vectorModel: rows[0]?.embedding_model,
          method: this.method,
        };
      } catch {
        return {
          ready: false,
          source: 'neon',
          count: 0,
          passages: 0,
          vectors: 0,
          dimension,
          method: this.method,
          error: 'knowledge_unavailable',
        };
      }
    },
    async warm() {
      if (enabled && !closed) await run('SELECT 1', [], AbortSignal.timeout(4000));
    },
    search() {
      return [];
    },
    // Combine matching words and similar meanings to rank clinical guideline passages.
    async searchAsync(module, question, options = {}) {
      if (
        module === 'mann' &&
        enabled &&
        !closed &&
        typeof question === 'string' &&
        question.length <= 2000
      )
        return createMannSupportSearch({ env, run })(question, options);
      if (
        !enabled ||
        closed ||
        module !== 'tann' ||
        typeof question !== 'string' ||
        !question.trim() ||
        question.length > 2000 ||
        options.signal?.aborted
      )
        return [];
      try {
        const words = Promise.all([
          catalog.exactSalts(brandCandidates(question), { signal: options.signal }).catch(() => []),
          rewrite(question, options).catch(() => []),
        ]);
        const docs = await documents(),
          allowed = docs.filter((document) => clinicalDocumentMatches(document, question));
        if (!allowed.length) return [];
        const model = allowed[0].embedding_model;
        let vector;
        if (
          !options.lexicalOnly &&
          options.externalConsent === true &&
          embeddings.enabled &&
          hostedQueryAllowed(module, question) &&
          now() >= quotaUntil
        ) {
          const hash = digest(model + '|' + question),
            cached = cache.get(hash);
          try {
            if (cached && cached.expires > now()) {
              cache.delete(hash);
              cache.set(hash, cached);
              vector = cached.values;
              embeddingStatus = 'cache_hit';
            } else if (inflight.size < 8 || inflight.has(hash)) {
              if (!inflight.has(hash))
                inflight.set(
                  hash,
                  embeddings
                    .query(model, question, options.signal)
                    .then((blob) => {
                      if (blob.byteLength !== dimension * 4)
                        throw new Error('invalid_query_vector');
                      const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength),
                        values = Array.from({ length: dimension }, (_, i) =>
                          view.getFloat32(i * 4, true),
                        );
                      if (values.some((value) => !Number.isFinite(value)) || !Math.hypot(...values))
                        throw new Error('invalid_query_vector');
                      if (!closed) {
                        cache.set(hash, { values, expires: now() + 15 * 60000 });
                        while (cache.size > 128) cache.delete(cache.keys().next().value);
                      }
                      return values;
                    })
                    .finally(() => inflight.delete(hash)),
                );
              vector = await inflight.get(hash);
              embeddingStatus = 'live';
            }
          } catch (error) {
            embeddingStatus = error.status === 429 ? 'rate_limited' : 'unavailable';
            if (error.status === 429)
              quotaUntil = now() + Math.max(60, Number(error.retryAfter) || 0) * 1000;
          }
        } else embeddingStatus = 'lexical_only';
        if (closed || options.signal?.aborted) return [];
        const [salts, keywords] = await words;
        if (options.signal?.aborted) return [];
        const expanded = [expandClinicalQuery(question), ...salts, ...keywords].join(' ');
        const queryConcepts = mainConceptsOf(expanded),
          terms = tokenize(expanded);
        // The problem described in everyday words, so a page about something else that merely
        // shares ordinary words ("white", "body") does not pass as evidence.
        const everyday = everydaySymptoms(question).cues;
        const mainTerms = new Set(everyday),
          mainConcepts = new Set([...conceptsOf(everyday.join(' ')), ...queryConcepts]);
        const aboutMain = (text) =>
          tokenize(text).some((term) => mainTerms.has(term)) ||
          [...conceptsOf(text)].some((concept) => mainConcepts.has(concept));
        // Known sugar disease is often only the background, so it does not lift a page by itself.
        const leading = everyday.filter((term) => term !== 'diabetes' || mainTerms.has('polyuria'));
        const leadingConcepts = conceptsOf(leading.join(' '));
        const headedByMain = (topic) =>
          tokenize(topic).some((term) => leading.includes(term)) ||
          [...conceptsOf(topic)].some((concept) => leadingConcepts.has(concept));
        const expansion = [
          ...new Set(
            [...queryConcepts]
              .filter((value) => !['definition', 'duration', 'children'].includes(value))
              .concat(tokenize(expanded.slice(question.length))),
          ),
        ].join(' OR ');
        const wordQuery = options.lexicalOnly ? 'websearch_to_tsquery' : 'plainto_tsquery';
        const rows = await run(
          `WITH query AS (SELECT ${wordQuery}('english',$1) AS words,websearch_to_tsquery('english',$2) AS concepts),
          ranked AS (SELECT p.passage_id,p.document_slug,p.source_file_name,p.document_title,p.section_heading,p.page_number,
            p.passage_text,p.passage_hash,p.clean_text_hash,p.source_kind,p.source_rights_note,p.review_required,
            CASE WHEN $3::real[] IS NULL THEN 0 ELSE public.ayumitra_vector_cosine(p.embedding_vector,$3::real[]) END AS similarity,
            (greatest(ts_rank(p.search_tsv,query.words),ts_rank(p.search_tsv,query.concepts)*0.8)
               + 0.65*greatest(ts_rank(to_tsvector('english',p.document_title),query.words),ts_rank(to_tsvector('english',p.document_title),query.concepts))
               + 0.45*greatest(ts_rank(to_tsvector('english',coalesce(p.section_heading,'')),query.words),ts_rank(to_tsvector('english',coalesce(p.section_heading,'')),query.concepts)))::double precision AS lexical
          FROM public.ayumitra_clinical_passages p CROSS JOIN query
          WHERE p.hosted_approved AND p.document_slug=ANY($4::text[]) AND p.embedding_model=$5 AND p.embedding_dimension=768
            AND ($3::real[] IS NOT NULL OR p.search_tsv @@ query.words OR p.search_tsv @@ query.concepts))
          SELECT *,CASE WHEN $3::real[] IS NULL THEN lexical ELSE 0.75*greatest(0,similarity)+0.25*least(1,lexical*12) END AS score
          FROM ranked WHERE similarity>=0.68 OR lexical>0 ORDER BY score DESC,passage_id LIMIT 48`,
          [question, expansion, vector || null, allowed.map((row) => row.document_slug), model],
          options.signal,
        );
        const lookup = new Map(allowed.map((document) => [document.document_slug, document])),
          seen = new Set(),
          sources = [],
          selectedTokens = [];
        const candidates = [];
        for (const row of rows) {
          const document = lookup.get(row.document_slug);
          if (
            !document ||
            !publicDocument(document, row.source_kind) ||
            digest(row.passage_text) !== row.clean_text_hash ||
            seen.has(row.clean_text_hash)
          )
            continue;
          if ((row.passage_text.match(/\b(?:Dr|Prof)\.?\s+[A-Z][a-z]+/g) || []).length >= 4)
            continue;
          if (
            !supportsCoreTopic(
              question,
              row.document_title + ' ' + (row.section_heading ?? '') + ' ' + row.passage_text,
            )
          )
            continue;
          if (everyday.length && !aboutMain(row.document_title + ' ' + row.passage_text)) continue;
          // Many pages mention gastritis or reflux in passing, so acidity needs a page about it
          // or about another problem the person described.
          if (
            mainTerms.has('heartburn') &&
            !headedByMain(passageTopic(row.document_title, row.section_heading, row.passage_text))
          )
            continue;
          const words = new Set(tokenize(row.document_title + ' ' + row.passage_text)),
            overlap = terms.filter((term) => words.has(term) && !genericTerms.has(term));
          const labels = conceptsOf(row.document_title + ' ' + row.passage_text),
            topic = [...queryConcepts].some(
              (value) =>
                labels.has(value) &&
                ![
                  'definition',
                  'duration',
                  'antibiotics',
                  'prevention',
                  'education',
                  'children',
                  'menstruation',
                ].includes(value),
            );
          // Similarity in meaning: below 0.5 the passage is unrelated and dropped even if
          // words overlap. Between 0.5 and 0.68 a naturally worded question ("fever and
          // headache for two days, what could it be?") can still clearly match, so the passage
          // is kept only with the strong word or topic evidence required below.
          const similarity = Number(row.similarity);
          if (vector && (similarity < 0.5 || overlap.length === 0)) continue;
          if (vector && similarity < 0.68 && overlap.length < 2 && !(topic && overlap.length > 0))
            continue;
          // A weak match must at least be about the same problem. A nosebleed page that mentions
          // gastritis once is no help for a burning stomach; no source is better than a wrong one.
          if (vector && similarity < 0.6) {
            const about = passageTopic(row.document_title, row.section_heading, row.passage_text);
            const aboutWords = new Set(tokenize(about));
            const aboutConcepts = conceptsOf(about);
            if (
              !overlap.some((term) => aboutWords.has(term)) &&
              ![...queryConcepts].some((value) => aboutConcepts.has(value))
            )
              continue;
          }
          const corroborated = topic || overlap.length > 0;
          if (
            overlap.length < 2 &&
            !(topic && overlap.length > 0) &&
            !(corroborated && Number(row.similarity) >= 0.68)
          )
            continue;
          candidates.push({
            row,
            document,
            score:
              Number(row.score) +
              profileBoost(row, options.profileHints) +
              // A page mainly about the described problem ranks above one that mentions it.
              (leading.length &&
              headedByMain(passageTopic(row.document_title, row.section_heading, row.passage_text))
                ? 0.1
                : 0),
          });
        }
        candidates.sort((a, b) => b.score - a.score);
        for (const { row, document, score } of candidates) {
          if (seen.has(row.clean_text_hash)) continue;
          const passageTokens = new Set(tokenize(row.passage_text));
          if (selectedTokens.some((tokens) => jaccard(tokens, passageTokens) > 0.8)) continue;
          selectedTokens.push(passageTokens);
          seen.add(row.clean_text_hash);
          sources.push({
            id: row.passage_id,
            document: row.document_slug,
            module: 'tann',
            title: row.document_title,
            filename: row.source_file_name,
            publisher: document.publisher_organization,
            url: document.source_url,
            sourceHash: document.source_file_hash,
            hash: row.passage_hash,
            section: row.section_heading,
            page: row.page_number,
            excerpt: row.passage_text,
            rights: row.source_rights_note,
            kind: row.source_kind,
            bulk: row.source_kind === 'pdf_excerpt',
            hosted: true,
            reviewRequired: row.review_required,
            storage: 'neon',
            score,
            similarity: vector ? Number(row.similarity) : undefined,
          });
          if (sources.length === 4) break;
        }
        // In one database request, fetch only the passages next to the best matches.
        const primary = sources.filter((source) => source.bulk).slice(0, 2);
        const ids = [...new Set(primary.flatMap(adjacentIds))];
        if (ids.length && !options.signal?.aborted) {
          const neighbors = await run(
            `SELECT passage_id,document_slug,page_number,section_heading,passage_text,clean_text_hash,review_required
            FROM public.ayumitra_clinical_passages
            WHERE passage_id=ANY($1::text[]) AND hosted_approved AND source_kind='pdf_excerpt'`,
            [ids],
            options.signal,
          ).catch(() => []);
          for (const source of primary) {
            const candidates = adjacentIds(source);
            const next = neighbors.find(
              (row) =>
                candidates.includes(row.passage_id) &&
                row.document_slug === source.document &&
                !sources.some((other) => other.id === row.passage_id) &&
                digest(row.passage_text) === row.clean_text_hash &&
                row.passage_text.length <= 1800 &&
                supportsCoreTopic(
                  question,
                  source.title + ' ' + (row.section_heading ?? '') + ' ' + row.passage_text,
                ) &&
                ((source.section && row.section_heading === source.section) ||
                  (/\b(?:warning|red[- ]flags?|contraindicat\w*|precautions?|continued|urgent|refer)\b/iu.test(
                    row.passage_text,
                  ) &&
                    ([...conceptsOf(row.passage_text)].some((topic) => queryConcepts.has(topic)) ||
                      tokenize(row.passage_text).filter(
                        (term) => terms.includes(term) && !genericTerms.has(term),
                      ).length >= 2))) &&
                jaccard(new Set(tokenize(source.excerpt)), new Set(tokenize(row.passage_text))) <=
                  0.8 &&
                !source.excerpt.includes(row.passage_text),
            );
            if (next) {
              source.excerpt +=
                '\n\nAdjacent context (page ' + next.page_number + '):\n' + next.passage_text;
              source.reviewRequired ||= next.review_required;
            }
          }
        }
        return sources;
      } catch {
        embeddingStatus = 'database_unavailable';
        return [];
      }
    },
    close() {
      closed = true;
      cache.clear();
      inflight.clear();
      metadata = undefined;
    },
  };
}
