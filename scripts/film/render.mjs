// Draws the film. `node scripts/film/render.mjs` makes every frame; add times (in seconds) for stills only,
// or `encode` to join the frames you already have with new sound.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { chromium } from '@playwright/test';

const { length, fps } = JSON.parse(readFileSync(new URL('timing.json', import.meta.url)));
const CACHE = 'node_modules/.cache/film';
const only = process.argv[2] === 'encode';
const stills = only ? [] : process.argv.slice(2).map(Number);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const encode = () => {
  mkdirSync('public/film', { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', `${CACHE}/frames/%04d.jpg`, '-i', `${CACHE}/music.wav`,
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '23', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', 'public/film/domino.mp4']);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${CACHE}/frames/0900.jpg`, '-vf', 'scale=1280:-1', '-q:v', '4', 'src/film-poster.jpg']);
};
if (only) {
  encode();
  process.exit();
}
const root = resolve('.');
const server = createServer((request, response) => {
  const file = resolve(root, `.${decodeURIComponent(request.url.split('?')[0])}`);
  try {
    if (!file.startsWith(root + sep)) throw new Error('outside');
    const body = readFileSync(file);
    response.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
    response.setHeader('Cache-Control', 'max-age=600');
    response.end(body);
  } catch {
    response.statusCode = 404;
    response.end();
  }
});
await new Promise((r) => server.listen(4182, '127.0.0.1', r));

const browser = await chromium.launch();
const open = async () => {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.error(e.message));
  await page.goto('http://127.0.0.1:4182/scripts/film/stage.html');
  await page.waitForFunction(() => window.ready);
  return page;
};
try {
  const dir = `${CACHE}/${stills.length > 0 ? 'stills' : 'frames'}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const jobs = stills.length > 0 ? stills.map((t, i) => [i, t]) : Array.from({ length: length * fps }, (_, i) => [i, i / fps]);
  const workers = Math.min(6, jobs.length);
  const share = Math.ceil(jobs.length / workers);
  await Promise.all(Array.from({ length: workers }, async (_, w) => {
    const page = await open();
    for (const [i, t] of jobs.slice(w * share, (w + 1) * share)) {
      await page.evaluate((at) => window.render(at), t);
      await page.screenshot({ path: `${dir}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 98 });
    }
  }));
} finally {
  await browser.close();
  server.close();
}
if (stills.length === 0) encode();
