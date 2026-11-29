import { existsSync, readFileSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

/**
 * Tier-1 E2E smoke suite (see docs/E2E_SMOKE.md): runs READ-ONLY checks
 * against the deployed production site as the dedicated test user. Non-gating
 * — wired to post-deploy/nightly/manual workflows, never to PR checks.
 *
 * Requires E2E_TEST_EMAIL / E2E_TEST_PASSWORD in the environment (GitHub
 * Actions secrets in CI; locally they load from `.env.local` below, or export
 * them in your shell).
 */

// Local convenience: fill missing vars from gitignored .env.local so
// `npm run e2e` works without exporting credentials by hand. Real
// environment variables always win (CI is unaffected — no .env.local there).
if (existsSync('.env.local')) {
  for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/)
    if (m?.[1] && m[2] !== undefined && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2]
    }
  }
}
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 2 : 0,
  // One test at a time on CI (finding 483): a first load of the app is about 300 files, and two at once from one
  // runner's address had GitHub Pages answering 429. After the first, the files come from the runner's own copy.
  workers: process.env.CI ? 1 : 2,
  // On CI the log is public: the quiet list prints no words of the live page (finding 484). The HTML report is whole.
  reporter: process.env.CI ? [['./src/test/smokeQuietReporter.ts'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL || 'https://pipetooling.com',
    // Finding 483: every test opens a fresh browser context, and in each one the app's service worker installed
    // itself and began fetching the whole app ahead (1,580 files, 50 MB on 2026-11-29), about a hundred times a run
    // from one runner's address, until GitHub Pages answered 429 and pages never came up. A first load never goes
    // through the worker anyway, so the suite reads the same pages without it. The page's own 300 files a load are
    // asked of the host once a run (`e2e/fixtures.ts`, `src/test/smokeAppFiles.ts`).
    serviceWorkers: 'block',
    // Finding 489: the suite is signed in to the live site, and this public repo's run artifacts are open to anyone.
    // So a run on CI keeps no picture and no trace of a page, and the workflow uploads no report. To see a failure,
    // run the spec on your own machine, where both are kept as before.
    trace: process.env.CI ? 'off' : 'on-first-retry',
    screenshot: process.env.CI ? 'off' : 'only-on-failure',
  },
  projects: [
    // No trace for the sign-in: it records the typed password, and this public repo's run artifacts are open to anyone.
    { name: 'setup', testMatch: /auth\.setup\.ts/, use: { trace: 'off' } },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/user.json' },
      dependencies: ['setup'],
    },
  ],
})
