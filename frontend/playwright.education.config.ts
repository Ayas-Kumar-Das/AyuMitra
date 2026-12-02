/** Runs the same educational conversation against a deterministic backend or an explicitly supplied live app. */
import { defineConfig, devices } from '@playwright/test';

const live = process.env.AYU_ACCEPTANCE_URL;
export default defineConfig({
  testDir: './tests',
  testMatch: 'education.acceptance.ts',
  workers: 1,
  timeout: 180000,
  outputDir: '../work/education-browser-results',
  use: {
    ...devices['Desktop Chrome'],
    channel: process.env.AYU_TEST_CHROME || (process.platform === 'win32' ? 'chrome' : undefined),
    baseURL: live || 'http://localhost:5188',
    trace: 'retain-on-failure',
  },
  webServer: live
    ? undefined
    : [
        {
          command: 'node tests/education-fixture.mjs',
          url: 'http://127.0.0.1:3192/health',
          timeout: 30000,
        },
        {
          command: 'npm run dev -- --port 5188 --strictPort',
          url: 'http://localhost:5188',
          timeout: 30000,
          env: { VITE_AYU_LOCAL_CONVERSATION: 'true', AYU_BACKEND_URL: 'http://127.0.0.1:3192' },
        },
      ],
});
