import { expect, test as base, type Page } from '@playwright/test';

/**
 * Every test gets a page that is already loaded, and fails if anything goes wrong in the
 * background: a console error, an exception, a blocked request, or any request after loading.
 */
export const test = base.extend<{ app: Page }>({
  app: async ({ page }, use) => {
    const problems: string[] = [];
    let loaded = false;
    page.on('console', (m) => {
      if (m.type() === 'error' || /content.security.policy/i.test(m.text())) problems.push(`console: ${m.text()}`);
    });
    page.on('pageerror', (e) => problems.push(`exception: ${e.message}`));
    page.on('request', (r) => {
      if (loaded && /^(https?|wss?):/.test(r.url())) problems.push(`request after load: ${r.url()}`);
    });
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => console.error(`Content-Security-Policy violation: ${e.violatedDirective} ${e.blockedURI}`));
    });
    await open(page);
    loaded = true;
    // Tests that reload on purpose turn the request check off around it.
    (page as Page & { reloadApp?: () => Promise<void> }).reloadApp = async () => {
      loaded = false;
      await page.reload();
      await ready(page);
      loaded = true;
    };
    await use(page);
    expect(problems).toEqual([]);
  },
});

const ready = async (page: Page) => {
  await page.locator('html[data-ready]').waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');
};

const open = async (page: Page) => {
  await page.goto('/');
  await ready(page);
};

export const reload = (page: Page) => (page as Page & { reloadApp: () => Promise<void> }).reloadApp();

export const startSample = (page: Page) => page.getByRole('button', { name: 'Try with sample data' }).click();
export const pick = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name} (was )?\\d`) }).click();
export const lockoutMode = (page: Page) => page.getByRole('button', { name: 'Lockout', exact: true }).click();
export const count = (page: Page) => page.getByTestId('count');
export const fromMenu = async (page: Page, name: string) => {
  await page.getByText('Your map', { exact: true }).click();
  await page.getByRole('button', { name, exact: true }).click();
};
export const importFile = async (page: Page, file: string) => {
  await page.getByLabel('Password export file').setInputFiles(`tests/fixtures/${file}.csv`);
  await expect(page.getByRole('heading', { name: 'Your accounts are in' })).toBeVisible();
};

export { expect };
