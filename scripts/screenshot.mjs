// Takes the README picture from the built app: npm run build && node scripts/screenshot.mjs
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const server = spawn('npx', ['vite', 'preview', '--port', '4180', '--strictPort'], { stdio: 'ignore' });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  for (let i = 0; ; i++) {
    try {
      await page.goto('http://localhost:4180');
      break;
    } catch (error) {
      if (i > 20) throw error;
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  await page.getByRole('button', { name: 'Try with sample data' }).click();
  await page.getByRole('button', { name: /^SIM stolen/ }).click();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'docs/sim-stolen.png' });
} finally {
  await browser.close();
  server.kill();
}
