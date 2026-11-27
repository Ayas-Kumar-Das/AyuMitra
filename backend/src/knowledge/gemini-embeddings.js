// Uses Google Gemini to turn AyuTann questions and guideline passages into lists of numbers
// that can be compared for meaning. The search and indexing tools call it when the provider is
// configured.

/** Uses native fetch for authenticated model discovery and synchronous embedding
 * batches. No SDK, Python, raw provider-body logging or billing changes are used.
 */
import { embeddingModels, dimension, vectorBlob } from './knowledge-db.js';

export function createGeminiEmbeddings({ env = process.env, fetcher = fetch } = {}) {
  const key = env.GEMINI_API_KEY_TANN || env.GEMINI_API_KEY;
  const enabled = Boolean(key) && env.GEMINI_FREE_TIER_CONFIRMED === 'true';
  async function request(path, body, timeout = 30000, signal) {
    if (!enabled)
      throw new Error(
        'Embedding requires the configured Tann Free-project key confirmation.',
      );
    const response = await fetcher(
      'https://generativelanguage.googleapis.com/v1beta/' + path,
      {
        method: body ? 'POST' : 'GET',
        redirect: 'error',
        signal: AbortSignal.any([
          AbortSignal.timeout(timeout),
          ...(signal ? [signal] : []),
        ]),
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}),
      },
    );
    if (!response.ok) {
      const error = new Error(
        'Embedding HTTP ' + response.status + '. No plan or billing changes were made.',
      );
      error.status = response.status;
      error.retryAfter = Number(response.headers.get('retry-after')) || 0;
      const failure = await response.json().catch(() => null);
      const details = failure?.error?.details ?? [];
      const delay = details.find((row) =>
        row['@type']?.endsWith('RetryInfo'),
      )?.retryDelay;
      if (delay) error.retryAfter = Math.ceil(parseFloat(delay));
      error.limits = details
        .flatMap((row) => row.violations ?? [])
        .map((row) => ({
          metric: row.quotaMetric,
          id: row.quotaId,
          value: row.quotaValue,
        }));
      if (error.limits.length)
        error.message +=
          ' ' + JSON.stringify({ limits: error.limits, retryAfter: error.retryAfter });
      throw error;
    }
    return response.json();
  }
  function input(model, text, query) {
    // Embedding 2 does not accept taskType. Its documented asymmetric task
    // prefixes replace that parameter; legacy text models still use taskType.
    const newer = model.startsWith('gemini-embedding-2');
    return {
      model: 'models/' + model,
      content: {
        parts: [{ text: newer && query ? 'task: search result | query: ' + text : text }],
      },
      outputDimensionality: dimension,
      ...(!newer ? { taskType: query ? 'RETRIEVAL_QUERY' : 'RETRIEVAL_DOCUMENT' } : {}),
    };
  }
  return {
    enabled,
    async discover() {
      const available = [];
      let token;
      do {
        const value = await request(
          'models?pageSize=100' +
            (token ? '&pageToken=' + encodeURIComponent(token) : ''),
        );
        available.push(
          ...(value.models ?? [])
            .filter((row) => row.supportedGenerationMethods?.includes('embedContent'))
            .map((row) => row.name.replace(/^models\//, '')),
        );
        token = value.nextPageToken;
      } while (token);
      const selected = embeddingModels.find((model) => available.includes(model));
      if (!selected)
        throw new Error(
          'No supported embedding model is available to the configured Tann key.',
        );
      return selected;
    },
    async batch(model, texts) {
      if (!texts.length || texts.length > 100)
        throw new Error('Embedding batches require 1–100 passages.');
      const result = await request('models/' + model + ':batchEmbedContents', {
        requests: texts.map((text) => input(model, text, false)),
      });
      if (result.embeddings?.length !== texts.length)
        throw new Error(
          'Incomplete embedding batch; nothing from this batch was stored.',
        );
      return result.embeddings.map((row) => vectorBlob(row.values ?? []));
    },
    async query(model, text, signal) {
      const result = await request(
        'models/' + model + ':embedContent',
        input(model, text, true),
        2500,
        signal,
      );
      return vectorBlob(result.embedding?.values ?? []);
    },
  };
}
