import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

/** Captures the screenshots and exports in evidence/ — run with `npm run evidence`. */
export default defineConfig({
  ...base,
  testDir: 'tests/evidence',
  timeout: 900_000,
  reporter: [['list']],
  projects: [{ name: 'evidence', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true, launchOptions: { args: process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } } }],
});
