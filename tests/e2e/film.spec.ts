import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('the start screen leads to the film, which plays under the real security policy', async ({ page, request }) => {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (/content.security.policy/i.test(m.text())) problems.push(m.text());
  });
  await page.goto('/');
  const link = page.getByRole('link', { name: /Watch Domino in 43 seconds/ });
  await expect.poll(() => link.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await link.click();
  await expect(page.getByRole('heading', { name: 'Domino in 43 seconds' })).toBeVisible();

  // Safari asks for videos in pieces and won't play one from a server that can't do that.
  const piece = await request.get('/film/domino.mp4', { headers: { Range: 'bytes=0-99' } });
  expect(piece.status()).toBe(206);
  expect(piece.headers()['content-type']).toBe('video/mp4');

  // Some test browsers are built without this video format, so only the ones that have it must play it.
  const plays = await page.evaluate(async () => {
    const video = document.querySelector('video')!;
    if (!video.canPlayType('video/mp4; codecs="avc1.64002a, mp4a.40.2"')) return 'no codec';
    video.muted = true;
    await video.play();
    // A full second has to play. How soon it starts depends on the network, so allow time for that.
    for (let i = 0; i < 100 && video.currentTime < 1; i++) await new Promise((done) => setTimeout(done, 100));
    return video.currentTime >= 1 && Math.round(video.duration) === 43 ? 'plays' : `stuck at ${video.currentTime} of ${video.duration}`;
  });
  test.info().annotations.push({ type: 'film', description: plays });
  expect(['plays', 'no codec']).toContain(plays);
  expect(problems).toEqual([]);
});

test('the film waits to be started when less motion is preferred', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/film.html');
  await page.waitForTimeout(500);
  expect(await page.locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
});

test('the film page is accessible, fits the screen and says the film in words', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/film.html');
  await expect(page.locator('track[kind=captions]')).toHaveCount(1);
  await page.getByText('The film in words').click();
  await expect(page.getByText('Trying the first one', { exact: false })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('link', { name: 'Try it with sample data' }).click();
  await expect(page.getByRole('button', { name: 'Try with sample data' })).toBeVisible();
});
