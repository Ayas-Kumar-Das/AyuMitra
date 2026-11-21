import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  timeout: 45000,
  retries: 0,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:5175',
    channel: process.env.AYU_TEST_CHROME || (process.platform === 'win32' ? 'chrome' : undefined),
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'npm run dev -- --port 5178',
      url: 'http://localhost:5178',
      env: { VITE_AYU_PREVIEW_DEMO: 'true', AYU_BACKEND_URL: 'http://127.0.0.1:3191' },
      timeout: 30000,
    },
    {
      command: 'node tests/fixture.mjs',
      url: 'http://127.0.0.1:3191/health',
      timeout: 30000,
    },
    {
      command: 'npm run dev -- --port 5175',
      url: 'http://localhost:5175',
      env: { VITE_NEON_AUTH_URL: 'http://localhost:5175/test-auth', AYU_BACKEND_URL: 'http://127.0.0.1:3191' },
      timeout: 30000,
    },
    {
      command: 'npm run dev -- --port 5177',
      url: 'http://localhost:5177',
      env: { VITE_AYU_LOCAL_CONVERSATION: 'true', AYU_BACKEND_URL: 'http://127.0.0.1:3191' },
      timeout: 30000,
    },
  ],
})
