// Filters unchanged counseling pairs before they can become optional support references.
// The dataset is never used for crisis advice, clinical instructions or personal profiling.
import { inspectSafety } from '../conversations/safety-checks.js';
import { classifyHostedInput } from '../ai/hosted-input-policy.js';
export const mannDataset = 'Amod/mental_health_counseling_conversations';
export const mannTitle =
  'Empathetic Support Pattern (Hugging Face: Amod/mental_health_counseling_conversations)';
export function cleanMannPairs(rows) {
  const selected = new Map();
  for (const row of rows) {
    const context = row.Context,
      response = row.Response;
    if (
      typeof context !== 'string' ||
      typeof response !== 'string' ||
      context.length < 30 ||
      context.length > 2000 ||
      response.length < 80 ||
      response.length > 600
    )
      continue;
    const text = context + ' ' + response;
    if (
      /suicid|kill myself|end my life|self.harm|overdose|\b(?:diagnos\w*|prescrib\w*|medication|medicines?|antidepressant|bipolar|schizophren\w*|mg|dosage|tablets?|pills?|therapist|counselor|counsellor)\b|https?:|\b(?:call|email|contact) me\b/iu.test(
        text,
      )
    )
      continue;
    if (
      inspectSafety(text, 30).level !== 'ordinary' ||
      !classifyHostedInput('mann', context).allowed ||
      !classifyHostedInput('mann', response).allowed
    )
      continue;
    const key = context.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
    if (!selected.has(key) || response.length < selected.get(key).Response.length)
      selected.set(key, { Context: context, Response: response });
  }
  return [...selected.values()].slice(0, 1000);
}
