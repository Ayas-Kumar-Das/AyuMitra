/*
 * Sends a plain text request to a supported model service. This shared backend helper gives
 * AyuTann and AyuMann one place to call the Gemini and Groq text adapters.
 */

/** Offers a simple server-side text request to an explicitly selected provider. */

import { generateWithGemini } from './providers/gemini.js';
import { generateWithGroq } from './providers/groq.js';

const providers = new Map([
  ['groq', generateWithGroq],
  ['gemini', generateWithGemini],
]);

export async function generateText({ provider, prompt }) {
  const generate = providers.get(provider);
  if (!generate) throw new Error('Choose groq or gemini as the AI provider.');
  if (typeof prompt !== 'string' || !prompt.trim()) {
    throw new Error('Enter a text prompt.');
  }

  const text = await generate(prompt);
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error(`${provider} returned no text.`);
  }
  return text;
}
