// The settings, in Home Assistant's own dialog.
const { test, expect } = require('./test.js');

test.use({ viewport: { width: 1200, height: 1700 }, hasTouch: false });

test('has the features', async ({ page, card }) => {
  await card.edit('bedroom');
  for (const title of ['Interactions', 'Content', 'Features']) await card.section(title).locator('#summary').first().click();
  const editor = page.locator('dyson-tile-editor');
  await expect(editor.getByText('Add feature')).toHaveCount(1);
  await expect(editor.getByText('Fan speed').first()).toBeVisible();
});

test('can hide the problems', async ({ page, card }) => {
  await card.edit('attic');
  await card.section('Content').locator('#summary').click();
  const problems = card.section('Content').locator('ha-switch').last();
  const setting = () => expect.poll(() => page.locator('dyson-tile-editor').evaluate((editor) => editor._config.show_problems));
  await expect.poll(() => problems.evaluate((one) => one.checked)).toBe(true);
  await setting().toBeUndefined();
  await problems.click();
  await setting().toBe(false);
  // Switched on again it leaves nothing behind.
  await problems.click();
  await setting().toBeUndefined();
});
