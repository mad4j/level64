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

test('offers a fire button on touch screens without auto fire', async ({ page, isMobile }) => {
  await page.goto('./');
  const fire = page.locator('#btn-fire');
  await playButton(page).click();
  await expect(fire).toBeHidden();

  await page.locator('#btn-pause').click();
  await page.getByRole('button', { name: 'Options' }).click();
  await page.locator('[data-option="autoFire"]').click();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(fire).toBeVisible({ visible: isMobile });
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

test('resets the stored data after a confirmation', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    localStorage.setItem('level64.scores', '[{"name":"ABC","score":500,"level":2}]');
    localStorage.setItem('level64.progress', '9');
  });
  await page.getByRole('button', { name: 'Options' }).click();
  await page.locator('[data-option="mono"]').click();

  const reset = page.locator('[data-option="reset"]');
  await reset.click();
  await expect(page.locator('html')).toHaveClass('mono');
  await reset.click();
  await expect(reset).toHaveText('Data erased');
  await expect(page.locator('html')).not.toHaveClass('mono');
  const keys = await page.evaluate(() => [
    localStorage.getItem('level64.scores'),
    localStorage.getItem('level64.progress'),
  ]);
  expect(keys).toEqual([null, null]);
});

test('links to the repository from the title screen', async ({ page }) => {
  await page.goto('./');
  const link = page.getByRole('link', { name: 'https://github.com/mad4j/level64' });
  await expect(link).toHaveAttribute('href', 'https://github.com/mad4j/level64');
  await expect(link).toHaveAttribute('target', '_blank');
});

test('hides a wizard mode that leaves no trace in the progress', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('./');
  const app = page.locator('#app');
  const version = page.locator('.version');
  for (let tap = 0; tap < 5; tap++) await version.click();
  await expect(app).toHaveAttribute('data-screen', 'wizard');

  await page.getByRole('button', { name: '64', exact: true }).click();
  await expect(app).toHaveAttribute('data-level', '64');
  expect(await page.evaluate(() => localStorage.getItem('level64.progress'))).toBeNull();

  await page.locator('#btn-pause').click();
  await page.getByRole('button', { name: 'Quit to title' }).click();
  for (let tap = 0; tap < 5; tap++) await version.click();
  await page
    .getByRole('button', { name: /^Bonus/ })
    .first()
    .click();
  await expect(app).toHaveAttribute('data-screen', 'playing');

  // Losing the only life of the bonus level ends the run.
  await expect(app).toHaveAttribute('data-phase', 'playing');
  await page.keyboard.press('Backspace');
  await expect(app).toHaveAttribute('data-screen', 'wizard');

  expect(errors).toEqual([]);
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
