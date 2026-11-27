// Requests audio from the experimental Edge text-to-speech adapter when local permission is
// enabled. Development speech routes use it to read replies for either assistant or play a
// test phrase.

/** Starts a Python worker that returns speech audio for the development adapter.
 * The adapter requires explicit permission before it launches the worker.
 */

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ApiError } from '../routes/api-error.js';

export const edgeVoices = {
  'en-IN': { masculine: 'en-IN-PrabhatNeural', feminine: 'en-IN-NeerjaNeural' },
  'hi-IN': { masculine: 'hi-IN-MadhurNeural', feminine: 'hi-IN-SwaraNeural' },
};

export function createEdgeTts({ env = process.env, launch = spawn } = {}) {
  return async ({ text, voice, signal }) => {
    const unavailable = () =>
      new ApiError(
        503,
        'tts_unavailable',
        'Edge TTS is unavailable. Try browser playback with an installed voice.',
      );
    if (env.TTS_PROVIDER !== 'edge' || env.EDGE_TTS_PERMISSION_CONFIRMED !== 'true')
      throw unavailable();
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(12000)]);
    const python = env.EDGE_TTS_PYTHON || 'python';
    const worker = fileURLToPath(new URL('./edge-speech-worker.py', import.meta.url));
    return new Promise((resolve, reject) => {
      if (deadline.aborted) {
        reject(unavailable());
        return;
      }
      const child = launch(python, ['-I', worker], {
        signal: deadline,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'ignore'],
        env: Object.fromEntries(
          Object.entries(process.env).filter(([key]) =>
            /^(PATH|SYSTEMROOT|WINDIR|USERPROFILE|LOCALAPPDATA|APPDATA|HOME|LANG)$/i.test(
              key,
            ),
          ),
        ),
      });
      let size = 0;
      const chunks = [];
      child.stdin.on('error', () => {});
      child.stdout.on('data', (chunk) => {
        size += chunk.length;
        if (size > 1_000_000) {
          child.kill();
          return;
        }
        chunks.push(chunk);
      });
      child.on('error', () => reject(unavailable()));
      child.on('close', (code) => {
        if (code !== 0 || deadline.aborted || size === 0 || size > 1_000_000)
          reject(unavailable());
        else resolve(Buffer.concat(chunks));
      });
      child.stdin.end(JSON.stringify({ text, voice }));
    });
  };
}
