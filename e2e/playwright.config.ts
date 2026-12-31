import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// Some machines come with a browser already. Otherwise run: npx playwright install chromium
const preinstalled = '/opt/pw-browsers/chromium';

export default defineConfig({
  testDir: '.',
  outputDir: '.artifacts/results',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  // The tests share one set of emulators and one fast/real timing switch.
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 390, height: 844 },
    actionTimeout: 15_000,
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    launchOptions: existsSync(preinstalled) ? { executablePath: preinstalled } : {},
  },
  webServer: {
    command: 'node ../scripts/demo.mjs --for-tests',
    url: 'http://localhost:4173',
    timeout: 240_000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 15_000 },
  },
});
