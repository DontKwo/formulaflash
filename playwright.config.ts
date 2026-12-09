import { existsSync } from 'node:fs';
import { chromium, defineConfig, devices } from '@playwright/test';

const localChannel =
  !process.env.CI && !existsSync(chromium.executablePath()) ? 'chrome' : undefined;

const PREVIEW_URL = 'http://localhost:4173'; // noqa: 26

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  expect: {
    timeout: 5000,
  },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [
    ['list'],
    ['json', { outputFile: 'tests/e2e/test-results.json' }],
  ],
  use: {
    baseURL: PREVIEW_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop-chrome',
      use: {
        ...devices['Desktop Chrome'],
        ...(localChannel ? { channel: localChannel } : {}),
      },
    },
    {
      name: 'mobile-chrome',
      use: {
        ...devices['Pixel 5'],
        ...(localChannel ? { channel: localChannel } : {}),
      },
    },
  ],
  webServer: {
    command: 'pnpm --filter app run build && pnpm --filter app run preview --port 4173',
    url: PREVIEW_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
});
