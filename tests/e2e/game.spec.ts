import { expect, test, type Page } from '@playwright/test';

const collectErrors = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
};

const playButton = (page: Page) => page.getByRole('button', { name: 'Play', exact: true });

test('starts a game, pauses and resumes without errors', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('./');
  const app = page.locator('#app');
  await expect(app).toHaveAttribute('data-screen', 'title');

  await playButton(page).click();
  await expect(app).toHaveAttribute('data-level', '1');
  await expect(app).toHaveAttribute('data-phase', 'playing');

  await page.locator('#btn-pause').click();
  await expect(app).toHaveAttribute('data-screen', 'paused');
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(app).toHaveAttribute('data-screen', 'playing');

  expect(errors).toEqual([]);
});

test('remembers the options', async ({ page }) => {
  await page.goto('./');
  const sound = page.locator('[data-option="sound"]');
  await page.getByRole('button', { name: 'Options' }).click();
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');

  await page.reload();
  await page.getByRole('button', { name: 'Options' }).click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
});

test('switches to the white and grey mode and remembers it', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Options' }).click();
  await page.locator('[data-option="mono"]').click();
  await expect(page.locator('html')).toHaveClass('mono');

  await page.reload();
  await expect(page.locator('html')).toHaveClass('mono');
});

test('enters and leaves fullscreen from the options', async ({ page }) => {
  await page.goto('./');
  test.skip(!(await page.evaluate(() => document.fullscreenEnabled)), 'No Fullscreen API');
  await page.getByRole('button', { name: 'Options' }).click();
  const fullscreen = page.locator('[data-option="fullscreen"]');

  await fullscreen.click();
  await expect(fullscreen).toHaveAttribute('aria-pressed', 'true');
  await fullscreen.click();
  await expect(fullscreen).toHaveAttribute('aria-pressed', 'false');
});

test('navigates the options with the keyboard, sliders included', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Options' }).click();
  const volume = page.locator('input[type="range"]').first();
  await volume.focus();

  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-option="crt"]')).toBeFocused();
  await expect(volume).toHaveValue('0.7');
});

test('is installable and works offline', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright only drives service workers in Chromium');
  await page.goto('./');
  const manifest = await page.locator('link[rel="manifest"]').getAttribute('href');
  const response = await page.request.get(manifest ?? '');
  expect(await response.json()).toMatchObject({ display: 'fullscreen' });
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await page.reload();
  await expect(playButton(page)).toBeVisible();
});
