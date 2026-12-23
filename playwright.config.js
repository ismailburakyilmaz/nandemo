// Uçtan uca testler: deneme modunda (?mock=1) ve sabit zamanda (?now=...&freeze=1).
// Böylece testler internete, API kotasına ve bugünün tarihine bağlı değil.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
  use: {
    baseURL: 'http://localhost:3123',
    viewport: { width: 1280, height: 800 },
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    // Playwright'ın kendi Chromium'u yoksa: CHROME_PATH=/usr/bin/google-chrome npm run test:e2e
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  webServer: {
    command: 'PORT=3123 node tools/dev-server.js',
    url: 'http://localhost:3123',
    reuseExistingServer: true,
  },
});
