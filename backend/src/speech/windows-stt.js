// Connects local chat to the installed Windows speech recognizer. The development dictation
// route can use it for either assistant when the local Windows option is configured.

/** Sends development audio to the Windows speech worker and returns its transcription result. */

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { ApiError } from '../routes/api-error.js';

const script = new URL('./windows-speech.ps1', import.meta.url);
const unavailable = () =>
  new ApiError(
    503,
    'stt_unavailable',
    'Install a local Windows English desktop speech recognizer or configure approved Groq Whisper access.',
  );

export function createWindowsStt() {
  return async ({ audio, language, signal }) => {
    if (process.platform !== 'win32') throw unavailable();
    if (!['auto', 'en'].includes(language)) {
      throw new ApiError(
        400,
        'unsupported_language',
        'Offline Windows transcription in this configuration supports English.',
      );
    }
    const command = Buffer.from(readFileSync(script, 'utf8'), 'utf16le').toString(
      'base64',
    );
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(20000)]);
    return new Promise((resolve, reject) => {
      if (deadline.aborted) {
        reject(unavailable());
        return;
      }
      const child = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-EncodedCommand', command],
        {
          signal: deadline,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'ignore'],
          env: Object.fromEntries(
            Object.entries(process.env).filter(([key]) =>
              /^(PATH|SYSTEMROOT|WINDIR|USERPROFILE|LOCALAPPDATA|APPDATA|TEMP|TMP)$/i.test(
                key,
              ),
            ),
          ),
        },
      );
      const chunks = [];
      let length = 0;
      child.stdin.on('error', () => {});
      child.stdout.on('data', (chunk) => {
        length += chunk.length;
        if (length > 16384) {
          child.kill();
          return;
        }
        chunks.push(chunk);
      });
      child.on('error', () => reject(unavailable()));
      child.on('close', (code) => {
        if (code !== 0 || deadline.aborted || length > 16384) {
          reject(unavailable());
          return;
        }
        resolve({
          text: Buffer.concat(chunks).toString('utf8').trim(),
          language: 'en',
          provider: 'windows-speech',
          model: 'en-US desktop dictation',
        });
      });
      child.stdin.end(audio);
    });
  };
}
