import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/** Set LIVE_URL to run the same tests against the deployed site instead of the local preview. */
const live = process.env.LIVE_URL;

/** On some Macs the test Firefox may not create its folder in ~/Library, so it gets a home of its own here. */
const firefoxHome = resolve('node_modules/.cache/firefox-home');
if (process.platform === 'darwin') mkdirSync(`${firefoxHome}/Library/Application Support`, { recursive: true });
const firefoxLaunch = process.platform === 'darwin' ? { env: { ...process.env, CFFIXED_USER_HOME: firefoxHome } as Record<string, string> } : {};

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : '75%',
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: { baseURL: live ?? 'http://localhost:4173', trace: 'retain-on-failure' },
  webServer: live ? undefined : { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 }, launchOptions: firefoxLaunch } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 360, height: 780 } } },
  ],
});
