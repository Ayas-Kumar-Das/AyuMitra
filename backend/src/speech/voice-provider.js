// Chooses the voice provider for both assistants without exposing credentials.
// Legacy Gemini Live remains available when no switch is set; explicit choices take priority.

import { regionalCodes } from '../conversations/regional-languages.js';
import { groqSttConfigured } from './groq-stt.js';
import { geminiSttConfigured } from './gemini-stt.js';

export const sarvamConfigured = (env) => Boolean(env.SARVAM_API_KEY?.trim());
export function voiceProvider(env, module) {
  if (!module) {
    const tann = voiceProvider(env, 'tann');
    return tann === 'browser' ? voiceProvider(env, 'mann') : tann;
  }
  const selected = env.VOICE_PROVIDER || 'auto';
  if (!['sarvam', 'groq', 'gemini', 'auto'].includes(selected)) return 'browser';
  if (['sarvam', 'auto'].includes(selected) && sarvamConfigured(env)) return 'sarvam';
  if (selected === 'gemini') return geminiSttConfigured(env, module) ? 'gemini' : 'browser';
  if (selected === 'groq') return groqSttConfigured(env, module) ? 'groq' : 'browser';
  return groqSttConfigured(env, module)
    ? 'groq'
    : geminiSttConfigured(env, module)
      ? 'gemini'
      : 'browser';
}
export const sarvamSelected = (env) => voiceProvider(env) === 'sarvam';
export const geminiLiveSelected = (env) =>
  (env.VOICE_PROVIDER || 'auto') === 'gemini' ||
  (['auto', 'sarvam'].includes(env.VOICE_PROVIDER || 'auto') && !sarvamConfigured(env));

export function sarvamLanguage(value = 'auto') {
  const aliases = {
    auto: 'unknown',
    en: 'en-IN',
    hi: 'hi-IN',
    od: 'od-IN',
    or: 'od-IN',
    bn: 'bn-IN',
    ta: 'ta-IN',
    te: 'te-IN',
    hinglish: 'hi-IN',
    mr: 'mr-IN',
    gu: 'gu-IN',
    kn: 'kn-IN',
    ml: 'ml-IN',
    pa: 'pa-IN',
    'or-IN': 'od-IN',
    'hi-Latn': 'hi-IN',
    'od-Latn': 'od-IN',
  };
  return aliases[value] || (/^[a-z]{2}-Latn$/.test(value) ? value.slice(0, 2) + '-IN' : value);
}
export const sarvamLanguages = ['unknown', ...regionalCodes];
