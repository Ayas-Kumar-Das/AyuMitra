// Builds the public demo variant without changing local environment files or provider settings.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (!process.env.npm_execpath)
  throw new Error('Run this build using npm run build:preview.');
const child = spawn(
  process.execPath,
  [process.env.npm_execpath, 'run', 'build', '--prefix', 'frontend'],
  {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    stdio: 'inherit',
    windowsHide: true,
    env: { ...process.env, VITE_AYU_PREVIEW_DEMO: 'true' },
  },
);
child.on('error', () => {
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
