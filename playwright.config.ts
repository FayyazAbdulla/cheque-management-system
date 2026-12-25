import { defineConfig } from '@playwright/test';

const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, channel: 'chrome', timezoneId: 'America/New_York' };
// Each half serves its own copy of the app, so both can run at once.
const synced = process.argv.some((a) => a.includes('synced')) || process.env.DIARY_SYNCED === '1';
export default defineConfig({
  testDir: 'tests/e2e', timeout: 25_000, workers: 4, fullyParallel: true, reporter: 'list',
  outputDir: synced ? 'test-results/synced' : 'test-results/practice',
  projects: [
    { name: 'practice', testMatch: 'practice.spec.ts', use: { ...phone, baseURL: 'http://127.0.0.1:4311' } },
    { name: 'synced', testMatch: 'synced.spec.ts', fullyParallel: false, use: { ...phone, baseURL: 'http://127.0.0.1:4312' } },
  ],
  webServer: synced
    ? { command: 'node tests/e2e/serve.mjs out-emulator 4312', port: 4312 }
    : { command: 'node tests/e2e/serve.mjs out-practice 4311', port: 4311 },
});
