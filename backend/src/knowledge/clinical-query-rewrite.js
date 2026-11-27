// Rewrites eligible multilingual AyuTann search queries into short English medical search
// terms. The online guideline search uses those extra terms alongside the original question,
// when the model settings permit it.

/** Extracts public clinical cues and rewrites multilingual search keywords under a short budget. */
import { createHash } from 'node:crypto';
import { classifyHostedInput } from '../ai/hosted-input-policy.js';
import { clinicalQueryCues } from './clinical-search-rules.js';

const mixed =
  /[^\p{Script=Latin}\p{N}\p{P}\p{Z}]|\b(?:mujhe|mera|meri|hai|hain|nahi|nhi|bukhar|pet|jalan|chakkar|kamzori|dawa|goli|khansi|saans|sar|dard|peshab|ulti|dast|mora|mu|heuchi|katha|aaji|kali|jara|betha|mundabindha|jhadapada|parisra)\b/iu;

export function createClinicalQueryRewriter({
  env = process.env,
  fetcher = fetch,
  now = Date.now,
} = {}) {
  const key = env.GEMINI_API_KEY_TANN || env.GEMINI_API_KEY;
  const configured = (env.AYUTANN_LLM_MODEL || env.GEMINI_MODEL || '').replace(
    /^models\//,
    '',
  );
  const model = /^gemini-[\w.-]+flash(?:-[\w.-]+)?$/iu.test(configured)
    ? configured
    : 'gemini-3.1-flash-lite';
  const cache = new Map();
  let active = 0;
  return async (question, { externalConsent, signal } = {}) => {
    if (
      !mixed.test(question) ||
      externalConsent !== true ||
      !key ||
      env.GEMINI_FREE_TIER_CONFIRMED !== 'true' ||
      signal?.aborted ||
      !classifyHostedInput('tann', question).allowed
    )
      return [];
    // Allowlist locally recognized terms. Arbitrary names and profile fields never enter this request.
    const cues = clinicalQueryCues(question);
    if (!cues.length) return [];
    const signature = createHash('sha256').update(cues.join('|')).digest('hex');
    const cached = cache.get(signature);
    if (cached?.expires > now()) return cached.words;
    if (active >= 8) return [];
    active++;
    const deadline = AbortSignal.any([
      AbortSignal.timeout(1200),
      ...(signal ? [signal] : []),
    ]);
    try {
      const lookup = (async () => {
        const result = await fetcher(
          'https://generativelanguage.googleapis.com/v1beta/models/' +
            encodeURIComponent(model) +
            ':generateContent',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            signal: deadline,
            redirect: 'error',
            body: JSON.stringify({
              systemInstruction: {
                parts: [
                  {
                    text: 'Translate the supplied clinical cues into 4 to 7 concise English medical search terms or phrases. Preserve their meaning and do not add diagnoses, treatments, or unrelated symptoms. Return only a JSON array of strings.',
                  },
                ],
              },
              contents: [{ role: 'user', parts: [{ text: cues.join(', ') }] }],
              generationConfig: {
                temperature: 0,
                maxOutputTokens: 100,
                responseMimeType: 'application/json',
              },
            }),
          },
        );
        if (!result.ok) return [];
        const body = await result.json();
        const raw = body.candidates?.[0]?.content?.parts
          ?.filter((part) => !part.thought)
          .map((part) => part.text ?? '')
          .join('');
        const words = JSON.parse(raw ?? 'null');
        return Array.isArray(words) &&
          words.length <= 7 &&
          words.length >= 4 &&
          words.every(
            (word) => typeof word === 'string' && /^[a-z][a-z -]{1,60}$/i.test(word),
          )
          ? [...new Set(words)]
          : [];
      })();
      const words = await new Promise((resolve) => {
        const fallback = () => resolve([]);
        deadline.addEventListener('abort', fallback, { once: true });
        if (deadline.aborted) fallback();
        lookup
          .then(resolve, fallback)
          .finally(() => deadline.removeEventListener('abort', fallback));
      });
      if (words.length && !deadline.aborted) {
        cache.set(signature, { words, expires: now() + 300000 });
        if (cache.size > 100) cache.delete(cache.keys().next().value);
      }
      return words;
    } finally {
      active--;
    }
  };
}
