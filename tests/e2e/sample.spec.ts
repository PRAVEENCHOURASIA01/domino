import { count, expect, lockoutMode, pick, reload, startSample, test } from './helpers';

test('a stolen SIM takes 9 of 15 in three waves, a lost phone locks all 15', async ({ app }) => {
  await startSample(app);
  await expect(app.getByText('Sample data', { exact: true })).toBeVisible();
  await pick(app, 'SIM stolen');
  await expect(count(app)).toHaveText('9of 15');
  await expect(app.getByRole('status')).toHaveText('SIM stolen: 9 of 15 accounts could fall, in 3 waves.');
  await expect(app.getByText('Wave 3 of 3')).toBeVisible();
  await expect(app.getByText('SIM card → Old Yahoo mail → Gmail → Domain registrar')).toBeVisible();
  await expect(app.getByRole('button', { name: 'Gmail, falls in wave 2, because of SIM card and Old Yahoo mail' })).toBeVisible();

  await lockoutMode(app);
  await pick(app, 'Phone lost');
  await expect(count(app)).toHaveText('15of 15');
  await expect(app.getByText('Gmail backup codes are inside Bitwarden, and Bitwarden needs Gmail. Each one waits for the other.')).toBeVisible();
});

test('the fall spreads wave by wave, and can be stepped and replayed', async ({ app }) => {
  await startSample(app);
  await pick(app, 'SIM stolen');
  const seen = await app.evaluate(async () => {
    const values: string[] = [];
    const start = performance.now();
    while (performance.now() - start < 2500) {
      const now = document.querySelector('[data-testid=count] b')!.textContent!;
      if (values.at(-1) !== now) values.push(now);
      await new Promise(requestAnimationFrame);
    }
    return values;
  });
  expect(['0', '5', '7', '9'].join()).toContain(seen.join());
  expect(seen.at(-1)).toBe('9');

  await app.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(count(app)).toHaveText('7of 15');
  await app.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(count(app)).toHaveText('5of 15');
  await app.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(count(app)).toHaveText('7of 15');
  await app.getByRole('button', { name: 'Replay' }).click();
  await expect(count(app)).toHaveText('9of 15');
});

test('reduced motion shows the end at once', async ({ app }) => {
  await app.emulateMedia({ reducedMotion: 'reduce' });
  await startSample(app);
  await pick(app, 'SIM stolen');
  expect(await count(app).textContent()).toBe('9of 15');
});

test('nodes stay exactly where they are when the scenario or a fix changes', async ({ app }) => {
  await app.emulateMedia({ reducedMotion: 'reduce' });
  await startSample(app);
  const places = () => app.evaluate(() => [...document.querySelectorAll('[data-item]')].map((n) => [n.getAttribute('data-item'), n.querySelector('g > g')!.getAttribute('transform')]));
  const rest = await places();
  await pick(app, 'SIM stolen');
  expect(await places()).toEqual(rest);
  await lockoutMode(app);
  await pick(app, 'Phone lost');
  expect(await places()).toEqual(rest);
  await app.getByRole('button', { name: 'Try this fix' }).first().click();
  await expect(count(app)).toHaveText('7of 15');
  expect(await places()).toEqual(rest);
});

test('trying all three fixes gives the proven result, and undo brings it back', async ({ app }) => {
  await startSample(app);
  await lockoutMode(app);
  await pick(app, 'Phone lost');
  for (const want of ['7of 15', '5of 15']) {
    await app.getByRole('button', { name: 'Try this fix' }).first().click();
    await expect(count(app)).toHaveText(want);
  }
  // The third fix is about the SIM, so Domino switches to the situation it changes.
  await app.getByRole('button', { name: 'Try this fix' }).first().click();
  await expect(count(app)).toHaveText('6of 15');
  await expect(app.getByText('3 fixes are on: it was 9')).toBeVisible();
  await expect(app.getByRole('button', { name: 'Gmail, kept standing by a fix' })).toBeVisible();
  await reload(app);
  await expect(count(app)).toHaveText('6of 15');
  await app.getByRole('button', { name: 'Undo them' }).click();
  await expect(count(app)).toHaveText('9of 15');
  await expect(app.getByRole('button', { name: 'Undo this fix' })).toHaveCount(0);
});

test('tempting fixes that would lock her out are explained', async ({ app }) => {
  await startSample(app);
  const section = app.getByRole('region', { name: 'Fixes we rejected' });
  await expect(section).toContainText('Remove phone recovery from the old Yahoo');
  await expect(section).toContainText('Even with nothing lost, you could no longer get into Old Yahoo mail.');
  await expect(section).toContainText('Turn on 2FA at the domain registrar, without saving codes');
});

test('account details show ways in and the least someone would need', async ({ app }) => {
  await startSample(app);
  await app.locator('[data-node=netbanking]').click();
  const panel = app.getByRole('dialog', { name: 'Net banking' });
  await expect(panel).toContainText('Debit card + SIM card');
  await expect(panel).toContainText('Bitwarden master password + SIM card');
  await app.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(app.locator('[data-node=netbanking]')).toBeFocused();
});

test('works offline once loaded', async ({ app, context }) => {
  await context.setOffline(true);
  await startSample(app);
  await pick(app, 'SIM stolen');
  await expect(count(app)).toHaveText('9of 15');
  await app.getByText('Your map', { exact: true }).click();
  await app.getByRole('button', { name: 'Use a passwords file' }).click();
  await app.getByLabel('Password export file').setInputFiles('tests/fixtures/chrome.csv');
  await expect(app.getByRole('heading', { name: 'Your accounts are in' })).toBeVisible();
});
