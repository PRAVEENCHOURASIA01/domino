import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { count, expect, fromMenu, importFile, pick, reload, startSample, test } from './helpers';

const CANARY = 'CANARY_9f3a';

test('import, answer the questions, and see results', async ({ app }) => {
  await importFile(app, 'chrome');
  await expect(app.getByText('Your export file still contains your passwords. Delete it now, and empty your recycle bin.')).toBeVisible();
  await expect(app.getByText('4 logins from Chrome or Edge')).toBeVisible();
  await app.getByRole('button', { name: 'Continue' }).click();

  await app.getByLabel('Nickname for number 1').fill('My Jio SIM');
  await expect(app.getByLabel('Nickname or address')).toHaveValue('asha@gmail.com');
  await app.getByLabel('WhatsApp').check();
  await app.getByLabel('Google Pay').check();
  await app.getByRole('button', { name: 'Continue' }).click();

  await expect(app.getByRole('heading', { level: 1 })).toHaveText('asha@gmail.com');
  await expect(app.getByText('Account 1 of 6')).toBeVisible();
  await expect(app.getByLabel('Your password plus a code sent to your number')).toBeChecked();
  for (let i = 0; i < 5; i++) await app.getByRole('button', { name: 'This is right, next' }).click();
  await app.getByRole('button', { name: 'See my results' }).click();

  await pick(app, 'SIM stolen');
  await expect(count(app)).toContainText('of 6');
  await expect(app.locator('[data-node=gpay]')).toHaveAccessibleName('Google Pay');
  await expect(app.locator('[data-node=whatsapp]')).toHaveAccessibleName(/falls in wave 1, because of My Jio SIM/);
  await expect(app.getByText('Sample data', { exact: true })).toHaveCount(0);
});

test('skipping the questions marks results as not confirmed', async ({ app }) => {
  await importFile(app, 'chrome');
  await app.getByRole('button', { name: 'Continue' }).click();
  await app.getByRole('button', { name: 'Skip the questions' }).click();
  await pick(app, 'SIM stolen');
  await expect(app.getByText("settings you haven't confirmed")).toBeVisible();
  await expect(app.getByText('Not confirmed', { exact: true }).first()).toBeVisible();
});

test('an unknown file asks which columns to use', async ({ app }) => {
  await app.getByLabel('Password export file').setInputFiles('tests/fixtures/unknown.csv');
  await expect(app.getByLabel('Website column')).toHaveValue('0');
  await expect(app.getByLabel('Username column').locator('option')).toHaveText(['Website', 'Login']);
  await app.getByRole('button', { name: 'Read these columns' }).click();
  await expect(app.getByText('Domino kept 2 logins')).toBeVisible();
});

test('a bad file gets a clear message and another try', async ({ app }) => {
  await app.getByLabel('Password export file').setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('hello') });
  await expect(app.getByRole('alert')).toContainText('does not look like a CSV file');
  await importFile(app, 'bitwarden');
});

test('dropping a file on the start screen works', async ({ app }) => {
  const text = readFileSync('tests/fixtures/chrome.csv', 'utf8');
  const data = await app.evaluateHandle((t) => {
    const d = new DataTransfer();
    d.items.add(new File([t], 'passwords.csv', { type: 'text/csv' }));
    return d;
  }, text);
  await app.locator('main').dispatchEvent('drop', { dataTransfer: data });
  await expect(app.getByText('4 logins from Chrome or Edge')).toBeVisible();
});

test('a file dropped anywhere else is never opened in the tab', async ({ app }) => {
  await app.getByRole('button', { name: 'Add by hand' }).click();
  const stopped = await app.locator('footer').evaluate((e) =>
    ['dragover', 'drop'].map((type) => !e.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true }))));
  expect(stopped).toEqual([true, true]);
});

test('nothing private from the file survives anywhere', async ({ page, browserName }) => {
  const logs: string[] = [];
  page.on('console', (m) => logs.push(m.text()));
  // Record every message that crosses from the worker to the page.
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    const Real = Worker;
    window.Worker = class extends Real {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        this.addEventListener('message', (e: MessageEvent) => seen.push(JSON.stringify(e.data)));
      }
    };
  });
  await page.goto('/');
  await page.locator('html[data-ready]').waitFor({ state: 'attached' });

  const files = ['chrome', 'firefox', 'safari', 'bitwarden', 'onepassword', 'lastpass', 'protonpass'];
  for (const file of files) {
    expect(readFileSync(`tests/fixtures/${file}.csv`, 'utf8')).toContain(CANARY);
    await importFile(page, file);
    const early = await everything(page);
    expect(early).not.toContain(CANARY);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Skip the questions' }).click();
    const text = await everything(page);
    expect(text).toContain('github.com|google.com'.split('|').find((s) => text.includes(s)) ?? 'missing');
    expect(text).not.toContain(CANARY);

    if (file === 'chrome') {
      const saved = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Download my fixes' }).click();
      const list = readFileSync(await (await saved).path(), 'utf8');
      expect(list).toContain('My Domino fixes');
      expect(list).not.toMatch(/CANARY|asha/i);

      const copy = page.waitForEvent('download');
      await fromMenu(page, 'Save a copy');
      await page.getByLabel('Passphrase', { exact: true }).fill('a long enough phrase');
      await page.getByLabel('The same passphrase again').fill('a long enough phrase');
      await page.getByRole('button', { name: 'Save the file' }).click();
      expect(readFileSync(await (await copy).path(), 'utf8')).not.toMatch(/CANARY|asha|google/i);
      await page.getByRole('button', { name: 'Done' }).click();
    }
    await fromMenu(page, 'Clear everything');
    await page.getByRole('dialog').getByRole('button', { name: 'Clear everything' }).click();
  }
  const messages = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect(messages.length, browserName).toBeGreaterThan(files.length);
  expect(messages.join()).not.toContain(CANARY);
  expect(logs.join()).not.toContain(CANARY);
});

/** The page's HTML and form values, session and local storage, and React's own state. */
const everything = (page: Page) =>
  page.evaluate(() => {
    const root = document.getElementById('root')! as unknown as Record<string, unknown>;
    const seen = new Set<unknown>();
    const words: string[] = [];
    const walk = (x: unknown, depth: number): void => {
      if (typeof x === 'string') words.push(x);
      if (typeof x !== 'object' || x === null || seen.has(x) || depth > 400 || x instanceof Node || x instanceof Window) return;
      seen.add(x);
      for (const key of Object.keys(x)) {
        if (x instanceof Map || x instanceof Set) continue;
        try { walk((x as Record<string, unknown>)[key], depth + 1); } catch { /* getters may refuse */ }
      }
      if (x instanceof Map || x instanceof Set) for (const v of x.values()) walk(v, depth + 1);
    };
    for (const key of Object.keys(root)) walk(root[key], 0);
    const inputs = [...document.querySelectorAll('input:not([type=file]),select')].map((i) => (i as HTMLInputElement).value);
    return [document.documentElement.outerHTML, ...inputs, JSON.stringify({ ...sessionStorage }), JSON.stringify({ ...localStorage }), ...words].join('\n');
  });

test('a saved copy opens again, and a wrong passphrase is refused', async ({ app }, info) => {
  await startSample(app);
  const saved = app.waitForEvent('download');
  await fromMenu(app, 'Save a copy');
  await app.getByLabel('Passphrase', { exact: true }).fill('correct horse battery');
  await expect(app.getByRole('button', { name: 'Save the file' })).toBeDisabled();
  await app.getByLabel('The same passphrase again').fill('correct horse battery');
  await app.getByRole('button', { name: 'Save the file' }).click();
  const path = info.outputPath('copy.domino');
  await (await saved).saveAs(path);
  await app.getByRole('button', { name: 'Done' }).click();
  await fromMenu(app, 'Clear everything');
  await app.getByRole('dialog').getByRole('button', { name: 'Clear everything' }).click();

  await app.getByRole('button', { name: 'Open a saved copy' }).click();
  await app.getByLabel('Saved copy').setInputFiles(path);
  await app.getByLabel('Passphrase').fill('wrong horse battery');
  await app.getByRole('button', { name: 'Open it' }).click();
  await expect(app.getByRole('alert')).toContainText("That passphrase doesn't open this file.");
  await app.getByLabel('Passphrase').fill('correct horse battery');
  await app.getByRole('button', { name: 'Open it' }).click();
  await pick(app, 'SIM stolen');
  await expect(count(app)).toHaveText('9of 15');
});

test('refresh keeps the map, clearing empties everything', async ({ app }) => {
  await startSample(app);
  await pick(app, 'SIM stolen');
  await reload(app);
  await expect(count(app)).toHaveText('9of 15');
  await fromMenu(app, 'Clear everything');
  await app.getByRole('dialog').getByRole('button', { name: 'Clear everything' }).click();
  await expect(app.getByRole('button', { name: 'Try with sample data' })).toBeVisible();
  expect(await app.evaluate(() => sessionStorage.length + localStorage.length)).toBe(0);
  await reload(app);
  await expect(app.getByRole('button', { name: 'Try with sample data' })).toBeVisible();
});

test('accounts and items can be added, edited and deleted by hand', async ({ app }) => {
  await app.getByRole('button', { name: 'Add by hand' }).click();
  await app.getByRole('button', { name: 'Skip the questions' }).click();
  await pick(app, 'SIM stolen');
  await expect(app.getByText('Nothing on this map falls')).toBeVisible();
  // Let the first result finish playing. An edit after that must still update the count.
  await app.waitForTimeout(700);

  await fromMenu(app, 'Add an account');
  await app.getByLabel('Service').selectOption('whatsapp');
  await app.getByRole('button', { name: 'Add this account' }).click();
  await expect(count(app)).toHaveText('1of 2');

  await app.locator('[data-node=whatsapp]').click();
  await app.getByRole('button', { name: 'Edit this account' }).click();
  await app.getByLabel('Name').fill('Family chat');
  await app.getByRole('button', { name: 'Remove: SIM card' }).click();
  await app.getByRole('button', { name: 'Save changes' }).click();
  await app.keyboard.press('Escape');
  await expect(app.getByText('Nothing on this map falls')).toBeVisible();

  await fromMenu(app, 'Edit your items');
  await app.getByLabel('Its nickname').fill('Work SIM');
  await app.getByRole('button', { name: 'Add item' }).click();
  await app.getByRole('button', { name: 'Delete Family chat' }).click();
  await app.keyboard.press('Escape');
  await expect(app.getByRole('button', { name: /^Work SIM stolen/ })).toBeVisible();
  await expect(app.locator('[data-node=whatsapp]')).toHaveCount(0);
});

test('a map with no accounts says what to do', async ({ app }) => {
  await app.getByRole('button', { name: 'Add by hand' }).click();
  await app.getByRole('button', { name: 'Skip the questions' }).click();
  await fromMenu(app, 'Edit your items');
  await app.getByRole('button', { name: 'Delete Gmail', exact: true }).click();
  await app.keyboard.press('Escape');
  await expect(app.getByRole('heading', { name: 'No accounts yet' })).toBeVisible();
});

test('text from a file is only ever shown as text', async ({ app }) => {
  const evil = '<img src=x onerror=alert(1)><b>hi</b>';
  await app.getByLabel('Password export file').setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from(`name,url,username,password\nx,https://shop.com,"${evil}",p\nx,https://shop.com,other,p\n`) });
  await app.getByRole('button', { name: 'Continue' }).click();
  await app.getByRole('button', { name: 'Skip the questions' }).click();
  await pick(app, 'SIM stolen');
  await expect(app.getByText(evil).first()).toBeAttached();
  expect(await app.locator('img, main b b').count()).toBe(0);
});
