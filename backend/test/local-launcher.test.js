/** Verifies that a clean hoisted workspace starts both processes, including paths with spaces. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

test('local launcher resolves root-hoisted Vite instead of a missing frontend node_modules path', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'ayu launcher '));
  for (const folder of ['scripts', 'frontend', 'backend/src', 'node_modules/vite/bin'])
    mkdirSync(join(root, folder), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ type: 'module' }));
  writeFileSync(join(root, 'frontend/package.json'), JSON.stringify({ type: 'module' }));
  writeFileSync(
    join(root, 'node_modules/vite/package.json'),
    JSON.stringify({
      name: 'vite',
      type: 'module',
      exports: { './package.json': './package.json' },
    }),
  );
  const fake = (label) => `console.log('${label}');setInterval(()=>{},1000);`;
  writeFileSync(join(root, 'backend/src/server.js'), fake('BACKEND_READY'));
  writeFileSync(join(root, 'node_modules/vite/bin/vite.js'), fake('FRONTEND_READY'));
  copyFileSync(
    new URL('../../scripts/dev-ayu.js', import.meta.url),
    join(root, 'scripts/dev-ayu.js'),
  );
  const env = { ...process.env, AYU_DEV_BACKEND_PORT: '43991', AYU_DEV_FRONTEND_PORT: '43992' };
  delete env.DATABASE_URL;
  delete env.DATABASE_URL_UNPOOLED;
  delete env.NODE_ENV;
  const child = spawn(process.execPath, ['scripts/dev-ayu.js'], {
    cwd: root,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  t.after(async () => {
    // Windows termination does not deliver the parent's JavaScript SIGTERM handler.
    // Kill only this fixture's process tree so its children cannot pin the temp directory.
    if (child.exitCode === null) {
      if (process.platform === 'win32') {
        try {
          execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
        } catch {
          child.kill('SIGTERM');
        }
      } else child.kill('SIGTERM');
    }
    await new Promise((done) => (child.exitCode !== null ? done() : child.once('exit', done)));
    const safe = resolve(root);
    assert.ok(safe.startsWith(resolve(tmpdir()) + sep));
    rmSync(safe, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });
  const output = await new Promise((done, reject) => {
    let text = '';
    const timer = setTimeout(
      () => reject(new Error('Launcher did not start both hoisted-workspace processes')),
      10000,
    );
    const receive = (chunk) => {
      text += chunk;
      if (text.includes('BACKEND_READY') && text.includes('FRONTEND_READY')) {
        clearTimeout(timer);
        done(text);
      }
    };
    child.stdout.on('data', receive);
    child.stderr.on('data', receive);
    child.once('error', reject);
    child.once('exit', () => {
      clearTimeout(timer);
      reject(new Error('Launcher exited before both processes were ready'));
    });
  });
  assert.doesNotMatch(output, /MODULE_NOT_FOUND/);
});
