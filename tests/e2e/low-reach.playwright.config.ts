// Ownership: runs tests/e2e/low-reach.spec.ts (Low reach, D036) in headed Chrome on the real GPU, one worker, results under D9_OUT.
// Not part of the default Playwright config: it needs the kiosk running on QA_BASE_URL with throwaway stores (see the spec header).
import { defineConfig } from '@playwright/test';
import path from 'node:path';
const out = path.resolve(process.env.D9_OUT || 'artifacts/perf/d9-low-reach-2026-12-14');
export default defineConfig({
  testDir: '.',
  testMatch: 'low-reach.spec.ts',
  timeout: 300000,
  expect: { timeout: 15000 },
  workers: 1,
  reporter: [['list'], ['json', { outputFile: `${out}/playwright-results.json` }]],
  outputDir: `${out}/playwright-output`,
  use: { baseURL: process.env.QA_BASE_URL || 'http://127.0.0.1:3911', browserName: 'chromium', channel: process.env.QA_BROWSER_CHANNEL || 'chrome', headless: false, viewport: { width: 1920, height: 1080 } },
});
