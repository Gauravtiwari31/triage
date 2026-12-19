import { defineConfig, devices } from '@playwright/test';

const PORT = 4100;

// The real app, as it runs in production: Express serves the built client. Only the database
// differs, an in-memory one filled with the demo data. Run `npm run build` first.
export default defineConfig({
  testDir: '.',
  outputDir: './test-results',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    // The Chrome that is already installed, here and on GitHub's runners: nothing to download.
    channel: 'chrome',
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev:demo -w server',
    cwd: '..',
    env: { NODE_ENV: 'production', PORT: String(PORT), LOG_LEVEL: 'warn' },
    url: `http://localhost:${PORT}/api/v1/health`,
    // The first run downloads MongoDB.
    timeout: 5 * 60 * 1000,
  },
});
