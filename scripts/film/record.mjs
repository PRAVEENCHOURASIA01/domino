// Records the real app, frame by frame, for the film. Run after `npm run build`.
// The app's clock is held still and moved on by hand, so every frame of its own animation is caught.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { chromium } from '@playwright/test';

const OUT = 'node_modules/.cache/film/app';
const FPS = 60;
/** A wave takes 450 ms in the app. At this speed it takes 500 ms, which is one beat of the music. */
const SPEED = 0.9;
rmSync(OUT, { recursive: true, force: true });

const holdClock = () => {
  const real = { set: window.setTimeout.bind(window), clear: window.clearTimeout.bind(window), raf: window.requestAnimationFrame.bind(window) };
  let held = false, now = 0, next = 1e6, timers = [], frames = [];
  const seen = new WeakSet();
  window.setTimeout = (run, wait = 0, ...rest) => (held ? (timers.push({ id: ++next, at: now + wait, run: () => run(...rest) }), next) : real.set(run, wait, ...rest));
  window.clearTimeout = (id) => { timers = timers.filter((t) => t.id !== id); real.clear(id); };
  window.requestAnimationFrame = (run) => (held ? (frames.push(run), ++next) : real.raf(run));
  window.__hold = () => { held = true; };
  window.__tick = async (ms) => {
    now += ms;
    const due = timers.filter((t) => t.at <= now);
    timers = timers.filter((t) => t.at > now);
    due.forEach((t) => t.run());
    const run = frames; frames = [];
    run.forEach((f) => f(now));
    for (let i = 0; i < 2; i++) await new Promise((r) => real.set(r, 0));
    for (const a of document.getAnimations()) {
      if (seen.has(a)) a.currentTime += ms;
      else { seen.add(a); a.pause(); a.currentTime = 0; }
    }
  };
};

const row = (p, name) => p.getByRole('button', { name: new RegExp(`^${name} (was )?\\d`) });
const scrollTo = (p, selector, top) => p.evaluate(([s, y]) => { scrollTo(0, document.querySelector(s).getBoundingClientRect().top + scrollY - y); }, [selector, top]);

/** Each clip: what to do before it starts, how many frames, and what happens on which frame. */
const clips = {
  still: { frames: 1 },
  sim: { frames: 150, at: { 1: (p) => row(p, 'SIM stolen').hover(), 18: (p) => row(p, 'SIM stolen').click() } },
  phone: {
    frames: 230,
    at: {
      1: (p) => p.getByRole('button', { name: 'Lockout', exact: true }).hover(),
      18: (p) => p.getByRole('button', { name: 'Lockout', exact: true }).click(),
      40: (p) => row(p, 'Phone lost').hover(),
      78: (p) => row(p, 'Phone lost').click(),
    },
  },
  cards: { frames: 1, before: (p) => scrollTo(p, '#fixes', 70) },
  fixed: {
    frames: 160,
    before: async (p) => {
      await p.getByRole('button', { name: 'Lockout', exact: true }).click();
      await row(p, 'Phone lost').click();
      await p.waitForTimeout(3200);
    },
    at: { 1: (p) => p.getByRole('button', { name: 'Try this fix' }).first().click() },
  },
  rejected: { frames: 1, before: (p) => scrollTo(p, '#rejected', 250) },
};

const server = spawn('npx', ['vite', 'preview', '--port', '4181', '--strictPort'], { stdio: 'ignore' });
const browser = await chromium.launch();
try {
  for (let i = 0; i < 40; i++) {
    if (await fetch('http://localhost:4181').then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  await Promise.all(Object.entries(clips).map(async ([name, clip]) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    page.setDefaultTimeout(15000);
    await page.addInitScript(holdClock);
    await page.goto('http://localhost:4181');
    await page.locator('html[data-ready]').waitFor({ state: 'attached' });
    await page.getByRole('button', { name: 'Try with sample data' }).click();
    await page.mouse.move(5, 895);
    await page.evaluate(() => document.fonts.ready);
    await clip.before?.(page);
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__hold());
    mkdirSync(`${OUT}/${name}`, { recursive: true });
    for (let f = 0; f < clip.frames; f++) {
      await clip.at?.[f]?.(page);
      await page.evaluate((ms) => window.__tick(ms), (1000 / FPS) * SPEED);
      await page.screenshot({ path: `${OUT}/${name}/${String(f).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 95 });
    }
    console.log(name, clip.frames);
    await page.close();
  }));
} finally {
  await browser.close();
  server.kill();
}
