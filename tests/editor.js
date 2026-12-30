// The switch for problems in the settings, in Home Assistant's own dialog: RUN="node editor.js" tests/run.sh
const { chromium } = require('playwright');
const home = require('./home.js');

(async () => {
  await home.setUp();
  const browser = await chromium.launch({ channel: 'chromium' });
  const context = await browser.newContext({ viewport: { width: 1200, height: 1700 }, storageState: home.login().page });
  const page = await context.newPage();
  const check = (name, ok) => { console.log(ok ? 'ok  ' : 'FAILED', name); if (!ok) process.exitCode = 1; };
  page.on('pageerror', (err) => check(`no errors: ${err.message}`, false));
  await page.goto(`${home.URL}/test-rooms/attic?edit=1`);
  await page.locator('dyson-tile ha-tile-info').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  await page.locator('hui-card-edit-mode').first().hover();
  const box = await page.locator('dyson-tile').first().boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const editor = page.locator('dyson-tile-editor');
  await editor.waitFor({ state: 'attached', timeout: 10000 });
  await page.waitForTimeout(1500);
  const content = editor.locator('ha-expansion-panel').filter({ has: page.getByText('Content', { exact: true }) }).first();
  await content.locator('#summary').click();
  await page.waitForTimeout(700);
  const problems = content.locator('ha-switch').last();
  const setting = () => editor.evaluate((e) => JSON.stringify(e._config.show_problems));
  check('problems are shown by default', await problems.evaluate((s) => s.checked) && await setting() === undefined);
  await problems.click();
  await page.waitForTimeout(300);
  check('they can be switched off', await setting() === 'false');
  await page.screenshot({ path: `${process.env.TEST_OUTPUT}/editor.png` });
  await problems.click();
  await page.waitForTimeout(300);
  check('switched on again it leaves nothing behind', await setting() === undefined);
  await browser.close();
})().catch((err) => { console.log(err.message); process.exit(1); });
