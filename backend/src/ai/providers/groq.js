// Turns the shared prompt and chat messages into requests for Groq text models. The model
// gateway can use it for either assistant when a Groq text provider is configured.

/** Formats Groq requests for basic text and development chat and reads completed responses. */

import { readAISetting, requestProvider } from '../provider-request.js';

export async function generateWithGroq(prompt) {
  const model = readAISetting('GROQ_MODEL');
  const key = readAISetting('GROQ_API_KEY');
  const result = await requestProvider(
    'Groq',
    'https://api.groq.com/openai/v1/chat/completions',
    { Authorization: `Bearer ${key}` },
    { model, messages: [{ role: 'user', content: prompt }] },
  );
  return result?.choices?.[0]?.message?.content;
}

export async function generateChatWithGroq({ model, messages, outputTokens, call }) {
  const value = await call('https://api.groq.com/openai/v1/chat/completions', {
    model,
    messages,
    max_completion_tokens: outputTokens,
    reasoning_effort: 'low',
  });
  const choice = value?.choices?.[0];
  return {
    text: choice?.message?.content,
    status: { stop: 'complete', length: 'truncated' }[choice?.finish_reason],
    usage: value?.usage
      ? {
          input: value.usage.prompt_tokens,
          output: value.usage.completion_tokens,
          total: value.usage.total_tokens,
        }
      : null,
  };
}
