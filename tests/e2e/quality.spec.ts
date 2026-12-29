import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { count, expect, fromMenu, importFile, lockoutMode, pick, startSample, test } from './helpers';

const axe = async (page: Page, where: string) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${where}: ${v.id} ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
};

test('axe finds no serious problem on any screen', async ({ app }) => {
  test.slow();
  await app.emulateMedia({ reducedMotion: 'reduce' });
  await axe(app, 'start');
  await app.getByRole('button', { name: 'Check it yourself' }).first().click();
  await axe(app, 'proof');
  await app.keyboard.press('Escape');
  await startSample(app);
  await axe(app, 'main');
  await pick(app, 'SIM stolen');
  await axe(app, 'attack');
  await lockoutMode(app);
  await pick(app, 'Phone lost');
  await axe(app, 'lockout');
  await app.getByRole('button', { name: 'Try this fix' }).first().click();
  await axe(app, 'fix on');
  await app.locator('[data-node=gmail]').click();
  await axe(app, 'details');
  await app.getByRole('button', { name: 'Edit this account' }).click();
  await axe(app, 'edit');
  await app.keyboard.press('Escape');
  for (const name of ['Add an account', 'Edit your items', 'Save a copy', 'Open a copy', 'Clear everything']) {
    await fromMenu(app, name);
    if (name === 'Add an account') await app.getByLabel('Service').selectOption('github');
    await axe(app, name);
    await app.keyboard.press('Escape');
  }
  await fromMenu(app, 'Use a passwords file');
  await axe(app, 'file');
  await importFile(app, 'chrome');
  await axe(app, 'imported');
  await app.getByRole('button', { name: 'Continue' }).click();
  await axe(app, 'things');
  await app.getByRole('button', { name: 'Continue' }).click();
  await axe(app, 'account question');
});

test('the whole flow works by keyboard', async ({ app, browserName }) => {
  // Safari only tabs to every control when the option key is held, unless a setting is changed.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const go = async (name: string | RegExp) => {
    for (let i = 0; i < 90; i++) {
      await app.keyboard.press(tab);
      const label = await app.evaluate(() => {
        const e = document.activeElement;
        return (e?.getAttribute('aria-label') ?? e?.textContent ?? '').trim();
      });
      if (typeof name === 'string' ? label === name : name.test(label)) return;
    }
    throw new Error(`Could not reach ${name} by keyboard`);
  };
  await go('Try with sample data');
  await app.keyboard.press('Enter');
  await go(/^SIM stolen/);
  await app.keyboard.press('Enter');
  await expect(count(app)).toHaveText('9of 15');
  await go(/^Gmail, falls in wave 2/);
  const ring = await app.evaluate(() => {
    const box = document.activeElement!.querySelector('rect')!;
    return getComputedStyle(box).stroke;
  });
  expect(ring).toBe('rgb(236, 231, 220)');
  await app.keyboard.press('Enter');
  await expect(app.getByRole('dialog', { name: 'Gmail' })).toBeVisible();
  await app.keyboard.press('Escape');
  await expect(app.locator('[data-node=gmail]')).toBeFocused();
  await go('Try this fix');
  await app.keyboard.press('Space');
  await expect(app.getByRole('button', { name: 'Undo this fix' })).toHaveCount(1);
  await expect(count(app)).toHaveText('7of 15');
});

const widths = [320, 360, 414, 768, 1024, 1240, 1440, 1920];

const checkLayout = async (page: Page, where: string) => {
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth) out.push(`sideways scroll: ${document.documentElement.scrollWidth} > ${innerWidth}`);
    const corners = (e: SVGGraphicsElement) => {
      const b = e.getBBox();
      const m = e.getScreenCTM()!;
      return [[b.x, b.y], [b.x + b.width, b.y], [b.x + b.width, b.y + b.height], [b.x, b.y + b.height]].map(([x, y]) => [m.a * x! + m.c * y! + m.e, m.b * x! + m.d * y! + m.f] as const);
    };
    type Shape = ReturnType<typeof corners>;
    // Separating axes: works for turned labels too, where plain boxes would report false overlaps.
    const overlap = (p: Shape, q: Shape) => {
      for (const s of [p, q]) for (let i = 0; i < 4; i++) {
        const [a, b] = [s[i]!, s[(i + 1) % 4]!];
        const [nx, ny] = [b[1] - a[1], a[0] - b[0]];
        const length = Math.hypot(nx, ny) || 1;
        const span = (t: Shape) => t.map(([x, y]) => (x * nx + y * ny) / length);
        const [u, v] = [span(p), span(q)];
        if (Math.max(...u) <= Math.min(...v) + 1 || Math.max(...v) <= Math.min(...u) + 1) return false;
      }
      return true;
    };
    const svg = document.querySelector('svg[role=group]')!;
    const labels = [...svg.querySelectorAll<SVGGraphicsElement>('[data-item] > g > text')].map((e) => [e.textContent!, corners(e), e.closest('[data-item]')!] as const);
    const shapes = [...svg.querySelectorAll<SVGGraphicsElement>('[data-item] > g > g')].map((g) => {
      const face = g.querySelector<SVGGraphicsElement>('rect:last-of-type, circle')!;
      return [g.closest('[data-item]')!.getAttribute('data-item')!, corners(face), g.closest('[data-item]')!] as const;
    });
    labels.forEach(([a, p], i) => labels.slice(i + 1).forEach(([b, q]) => overlap(p, q) && out.push(`labels overlap: ${a} / ${b}`)));
    for (const [a, p, own] of labels) for (const [b, q, other] of shapes) if (own !== other && overlap(p, q)) out.push(`label ${a} covers ${b}`);
    for (const [a, p] of labels) if (p.some(([x]) => x < 0 || x > document.documentElement.clientWidth)) out.push(`label ${a} leaves the page`);
    return out;
  });
  expect(problems, where).toEqual([]);
};

test('no overlaps or sideways scroll at any width', async ({ app }) => {
  await app.emulateMedia({ reducedMotion: 'reduce' });
  await checkLayout(app, 'start');
  await startSample(app);
  await pick(app, 'SIM stolen');
  for (const width of widths) {
    await app.setViewportSize({ width, height: 800 });
    await app.waitForTimeout(80);
    await checkLayout(app, `sample at ${width}`);
  }
});

test('big and awkward imports still fit', async ({ app }) => {
  test.slow();
  await app.emulateMedia({ reducedMotion: 'reduce' });
  for (const size of [18, 45, 200]) {
    const known = ['github.com', 'netflix.com', 'amazon.in', 'dropbox.com', 'slack.com', 'paypal.com', 'discord.com', 'linkedin.com'];
    const lines = Array.from({ length: size }, (_, i) => `x,https://${known[i] ?? `a-rather-long-shop-name-${i}.co.uk`},asha.with.a.long.name@gmail.com,p`);
    await app.getByLabel('Password export file').setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from(`name,url,username,password\n${lines.join('\n')}`) });
    await app.getByRole('button', { name: 'Continue' }).click();
    await app.getByRole('button', { name: 'Skip the questions' }).click();
    await pick(app, 'SIM stolen');
    for (const width of [360, 768, 1440]) {
      await app.setViewportSize({ width, height: 800 });
      await app.waitForTimeout(80);
      await checkLayout(app, `${size} logins at ${width}`);
    }
    if (size > 40) await expect(app.locator('[data-node^="more:"]').first()).toBeAttached();
    await fromMenu(app, 'Clear everything');
    await app.getByRole('dialog').getByRole('button', { name: 'Clear everything' }).click();
  }
});

test('on a phone the count and list come before the diagram, with big enough targets', async ({ app, isMobile }) => {
  test.skip(!isMobile, 'phone layout only');
  await startSample(app);
  await pick(app, 'SIM stolen');
  const top = (selector: string) => app.locator(selector).first().evaluate((e) => e.getBoundingClientRect().top + scrollY);
  expect(await top('[data-testid=count]')).toBeLessThan(await top('svg[role=group]'));
  const small = await app.evaluate(() =>
    [...document.querySelectorAll('button, summary, select, input:not([type=file]):not([type=checkbox]), svg [role=button]')]
      .map((e) => [(e.getAttribute('aria-label') ?? e.textContent)!, e.getBoundingClientRect()] as const)
      .filter(([, r]) => r.width > 0 && (r.height < 43.5 || r.width < 43.5))
      .map(([name, r]) => `${name} ${r.width.toFixed(0)}×${r.height.toFixed(0)}`));
  expect(small).toEqual([]);
});

test('the server sends the strict policy', async ({ page }) => {
  const headers = (await page.goto('/'))!.headers();
  expect(headers['content-security-policy']).toContain("connect-src 'none'");
  expect(headers['content-security-policy']).not.toContain('unsafe');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('no-referrer');
  // And the browser really does refuse.
  expect(await page.evaluate(() => fetch('/favicon.svg').then(() => 'sent', () => 'blocked'))).toBe('blocked');
});
