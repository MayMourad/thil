import { defineConfig, devices } from '@playwright/test';

const gpu = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'evidence/e2e-results.json' }]],
  use: {
    baseURL: 'http://localhost:4179',
    launchOptions: { args: gpu },
    trace: 'off',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions: { args: gpu } } },
  ],
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4179',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
