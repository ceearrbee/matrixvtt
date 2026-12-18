// Live specs: the real standalone app against a local Synapse, no fake client.
// Run: scripts/live-synapse.sh start && npm run build && npm run test:live
// Stop: scripts/live-synapse.sh stop. The default config (tests/e2e) never loads these.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE = '/matrixvtt/';

export default defineConfig({
  testDir: 'tests/live',
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: 'list',
  timeout: 90_000,
  expect: { timeout: 15_000 },

  webServer: {
    command: `npm run preview -- --port ${PORT} --strictPort`,
    url: `https://localhost:${PORT}${BASE}app.html`,
    ignoreHTTPSErrors: true,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },

  use: {
    baseURL: `https://localhost:${PORT}${BASE}`,
    ignoreHTTPSErrors: true,
    // The app's CSP allows https: and wss: only, so the page could not reach
    // the http://localhost Synapse. csp.spec.js in tests/e2e still gates the policy.
    bypassCSP: true,
    // Classic look, as in the default config: its element ids are what the specs read.
    storageState: {
      cookies: [],
      origins: [{ origin: `https://localhost:${PORT}`, localStorage: [{ name: 'vtt:accessibility', value: '{"look":"classic"}' }] }],
    },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },

  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
