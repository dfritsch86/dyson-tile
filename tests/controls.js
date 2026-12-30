// Quick checks that every control asks Home Assistant for the right thing, in the pretend home.
const { chromium } = require('playwright');
const home = require('./home.js');

(async () => {
  await home.setUp();
  const browser = await chromium.launch({ channel: 'chromium' });
  const context = await browser.newContext({ viewport: { width: 412, height: 860 }, hasTouch: true, storageState: home.login().page });
  const page = await context.newPage();
  let failed = 0;
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const value = async (id, attribute) => { const st = await home.state(id); return attribute ? st.attributes[attribute] : st.state; };
  const expect = async (what, id, attribute, wanted) => {
    let got;
    for (let i = 0; i < 20; i += 1) {
      got = await value(id, attribute);
      if (got === wanted) { console.log('ok    ', what); return; }
      await page.waitForTimeout(150);
    }
    failed += 1;
    console.log('FAILED', what, '- got', got, 'wanted', wanted);
  };
  const is = (what, got, wanted) => { if (got !== wanted) failed += 1; console.log(got === wanted ? 'ok    ' : 'FAILED', what, got === wanted ? '' : `- got ${got}, wanted ${wanted}`); };
  const step = async (what, run) => { try { await run(); } catch (err) { failed += 1; console.log('FAILED', what, err.message.split('\n').slice(0, 3).join(' ')); } };

  const dialog = page.locator('dyson-tile-dialog');
  const row = (name) => dialog.locator('.row:visible').filter({ has: page.locator(`.name:text-is("${name}")`) });
  const open = (name) => row(name).locator('> .background').click({ position: { x: 90, y: 20 } });
  const back = () => dialog.locator('ha-icon-button-prev:visible').click();
  const slide = async (name, part) => { const box = await row(name).locator('ha-control-slider').boundingBox(); await page.mouse.click(box.x + box.width * part, box.y + box.height / 2); };
  const choose = async (name, option) => { await row(name).locator('ha-control-select-menu').click(); await page.waitForTimeout(500); await dialog.locator('ha-dropdown-item:visible', { hasText: new RegExp(`^\\s*${option}\\s*$`) }).first().click(); };
  const F = 'fan.living_room';

  await page.goto(`${home.URL}/test-rooms/living_room`);
  await page.locator('dyson-tile ha-tile-info').waitFor({ timeout: 40000 });
  await page.waitForTimeout(1500);
  await step('icon', async () => {
    await page.locator('dyson-tile ha-tile-icon').click(); await expect('the icon switches off', F, null, 'off');
    await page.waitForTimeout(300);
    await page.locator('dyson-tile ha-tile-icon').click(); await expect('the icon switches on', F, null, 'on');
  });
  await page.locator('dyson-tile .row > .background').click({ position: { x: 100, y: 28 } });
  await dialog.locator('.page').waitFor();
  await page.waitForTimeout(1000);
  await step('speed', async () => { await slide('Speed', 0.7); await expect('speed', F, 'percentage', 70); });
  await step('mode', async () => { await row('Mode').getByRole('radio', { name: 'Auto' }).click(); await expect('mode', F, 'preset_mode', 'auto'); });
  await step('oscillation', async () => {
    await choose('Oscillation', 'Off'); await expect('oscillation off', F, 'oscillating', false);
    await page.waitForTimeout(400);
    await choose('Oscillation', '90°'); await expect('oscillation 90°', 'select.living_room_oscillation_mode', null, '90°');
    const W = 'number.living_room_oscillation_angle_span'; const shown = () => row('Oscillation').locator('ha-control-select-menu').evaluate((node) => node.value);
    await home.call('number', 'set_value', { entity_id: W, value: 140 }); await expect('a width of its own', 'select.living_room_oscillation_mode', null, 'custom'); await page.waitForTimeout(400);
    const options = () => row('Oscillation').locator('ha-control-select-menu').evaluate((node) => node.options.map((o) => o.value).join());
    is('only what the model can do', await options(), 'off,45°,90°,breeze,custom');
    await home.call('number', 'set_value', { entity_id: W, value: 180 }); await expect('a width of 180°', 'select.living_room_oscillation_mode', null, '180°'); await page.waitForTimeout(400); is('is custom', await shown(), 'custom');
    await choose('Oscillation', '45°'); await expect('45° after it', 'select.living_room_oscillation_mode', null, '45°'); await page.waitForTimeout(4600); is('45° stays selected', await shown(), '45°');
    await row('Oscillation').locator('ha-tile-icon').click(); await expect('its icon stops it', F, 'oscillating', false);
  });
  await step('airflow', async () => {
    await row('Direction').getByRole('radio', { name: 'Front' }).click(); await expect('direction', F, 'direction', 'forward');
    await open('Aim and width');
    const arc = () => dialog.locator('.sweep .arc').getAttribute('d'); const before = await arc();
    await slide('Aim', 0.5); await page.waitForTimeout(600);
    const aim = Number(await value('number.living_room_oscillation_center_angle')); is('aim', Math.abs(aim - 175) < 12, true);
    await slide('Sweep width', 0.2); await page.waitForTimeout(600);
    const button = (name, index) => row(name).locator('ha-control-button').nth(index); const A = 'number.living_room_oscillation_center_angle';
    const start = Number(await value(A));
    for (let i = 0; i < 3; i += 1) await button('Aim', 1).click();
    is('the number follows at once', await row('Aim').locator('.state').textContent(), `${start + 3}°`); is('nothing sent yet', Number(await value(A)), start);
    await page.waitForTimeout(1200); is('three times plus', Number(await value(A)), start + 3);
    await button('Aim', 0).click(); await page.waitForTimeout(1200); is('once minus', Number(await value(A)), start + 2);
    await button('Aim', 0).hover(); await page.mouse.down(); await page.waitForTimeout(1200); await page.mouse.up(); await page.waitForTimeout(1200);
    is('holding keeps counting', Number(await value(A)) < start - 3, true);
    is('the picture follows', before !== await arc(), true);
    is('sweep width', Number(await value('number.living_room_oscillation_angle_span')) !== 90, true);
    await back();
  });
  await step('air graph', async () => {
    await page.evaluate(require('./day.js'));
    await open('Good air');
    const graph = dialog.locator('.air-graph'); await graph.locator('svg').waitFor(); await page.waitForTimeout(600);
    const bubble = graph.locator('.bubble');
    const box = await graph.boundingBox(); const y = box.y + 50;
    await page.mouse.move(box.x + box.width * 0.56, y); is('mouse over the peak', /^\d+:\d\d.* · Index 1[5-9]\d · Very poor$/.test(await bubble.textContent()), true);
    await page.mouse.move(box.x + box.width * 0.4, y); is('mouse over good air', /Index \d\d · Good$/.test(await bubble.textContent()), true);
    await page.mouse.move(box.x + box.width * 0.84, y); is('nothing in the gap', await bubble.isVisible(), false);
    await page.mouse.move(5, 5);
    const cdp = await context.newCDPSession(page);
    const touch = (type, x, dy = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width * x, y: y + dy }] });
    await touch('touchStart', 0.3); for (let x = 0.32; x < 0.57; x += 0.02) await touch('touchMove', x, x * 10);
    is('finger over the peak', /Very poor$/.test(await bubble.textContent()) && await bubble.isVisible(), true);
    await page.screenshot({ path: `${process.env.TEST_OUTPUT}/finger.png` });
    await touch('touchEnd'); await page.waitForTimeout(300); is('gone after lifting the finger', await bubble.isVisible(), false);
    is('the pop-up is still open', await graph.isVisible(), true);
    await graph.focus(); await page.keyboard.press('ArrowLeft'); is('arrow keys', await bubble.isVisible(), true);
    await back();
  });
  await step('humidifier', async () => {
    const H = 'humidifier.living_room';
    await open('Humidifier'); is('no cleaning time before a cleaning', await row('Cleaning time left').count(), 0);
    await home.call('hass_dyson', 'change', { fan: 'living_room', sensor: { next_cleaning_cycle: 0 } });
    await row('Cleaning time left').waitFor({ timeout: 4000 }); is('cleaning time during a cleaning', true, true);
    await slide('Target humidity', 0.99); await expect('target humidity', H, 'humidity', 70);
    await row('Mode').getByRole('radio', { name: 'Auto' }).click(); await expect('humidifier mode', H, 'mode', 'auto');
    const target = row('Target humidity'); await page.waitForTimeout(400);
    is('auto mode chooses the target', await target.locator('.state').textContent(), '70% · automatic');
    await slide('Target humidity', 0.05); await page.waitForTimeout(600); is('its slider is off', await value(H, 'humidity'), 70);
    await page.screenshot({ path: `${process.env.TEST_OUTPUT}/auto.png` });
    await row('Mode').getByRole('radio', { name: 'Manual' }).click(); await expect('manual mode', H, 'mode', 'normal'); await page.waitForTimeout(400);
    await slide('Target humidity', 0.01); await expect('target can be set again', H, 'humidity', 30);
    await choose('Water hardness', 'Soft'); await expect('water hardness', 'select.living_room_water_hardness', null, 'Soft');
    await row('Humidifier').locator('ha-control-switch').click(); await expect('humidifier off', H, null, 'off'); await page.waitForTimeout(400);
    await slide('Target humidity', 0.99); await page.waitForTimeout(600); is('no target while off', await value(H, 'humidity'), 30);
    await page.screenshot({ path: `${process.env.TEST_OUTPUT}/humidifier-off.png` });
    await row('Humidifier').locator('ha-control-switch').click(); await expect('humidifier on again', H, null, 'on'); await page.waitForTimeout(400);
    await slide('Target humidity', 0.99); await expect('target works again', H, 'humidity', 70);
    await row('Humidifier').locator('ha-control-switch').click(); await expect('humidifier off again', H, null, 'off');
    await back();
  });
  await step('settings', async () => {
    await open('Settings');
    const night = row('Night mode').locator('ha-control-switch');
    const isLit = () => night.evaluate((node) => node.classList.contains('on'));
    is('night mode looks off', await isLit(), false);
    await night.click(); await expect('night mode', 'switch.living_room_night_mode', null, 'on'); is('night mode looks on', await isLit(), true);
    await choose('Turn off after', '1 hr'); await expect('timer', 'number.living_room_sleep_timer', null, '60.0');
    await row('Air monitoring when off').locator('ha-control-switch').click(); await expect('monitoring', 'switch.living_room_continuous_monitoring', null, 'off');
    await row('Automatic updates').locator('ha-control-switch').click(); await expect('updates', 'switch.living_room_firmware_auto_update', null, 'on');
    await row('Reconnect').locator('ha-control-button').click(); await page.waitForTimeout(500);
    is('reconnect', (await value('button.living_room_reconnect')) !== 'unknown', true);
    await open('Connection'); await dialog.locator('ha-more-info-info').waitFor({ timeout: 5000 }); is('details open', true, true);
    await back(); await back();
  });
  await step('new problem', async () => {
    is('no warning yet', await row('Replace filter').count(), 0);
    await home.call('hass_dyson', 'change', { fan: 'living_room', problems: ['filter_replacement'] });
    await row('Replace filter').waitFor({ timeout: 4000 }); is('warning appears', true, true);
    const names = () => dialog.locator('.row:visible .name').allTextContents(); const change = async (more) => { await home.call('hass_dyson', 'change', { fan: 'living_room', ...more }); await page.waitForTimeout(700); };
    const tile = () => page.locator('dyson-tile .state').first().textContent();
    await change({ problems: ['filter_replacement', 'fault_fltr', 'fault_wifi', 'fault_etwd', 'fault_cldu', 'fault_tnkp', 'fault_tnke', 'fault_mflr', 'product_error'], errors: { tnke: 'FAIL' } });
    is('all problems, most urgent first', (await names()).slice(0, 7).join(), 'Motor fault,Water tank empty,Check water tank,Clean humidifier,Humidifier needs maintenance,Replace filter,Wi-Fi problem');
    const badge = page.locator('dyson-tile .badge').first();
    is('the tile names the first', (await tile()).endsWith('Motor fault'), true); is('the badge counts them', await badge.textContent(), '7');
    const color = () => badge.evaluate((b) => getComputedStyle(b).backgroundColor); const RED = 'rgb(244, 67, 54)'; const ORANGE = 'rgb(255, 166, 0)';
    const rowColor = (name) => row(name).evaluate((r) => getComputedStyle(r).getPropertyValue('--color').includes('ffa600'));
    is('an error makes the badge red', await color(), RED); is('each row has its own color', [await rowColor('Motor fault'), await rowColor('Replace filter')].join(), 'false,true');
    await change({ problems: ['filter_replacement', 'fault_cldu'], errors: {} }); is('only warnings are orange', await color(), ORANGE);
    await change({ problems: ['product_error'], errors: { prot: 'FAIL', tnke: 'FAIL' } });
    is('a fault without a name', await row('Device fault').locator('.state').textContent(), 'prot');
    await change({ problems: ['fault_tnke'], errors: {} }); is('one problem has no count', await badge.textContent() + await badge.locator('ha-icon').isVisible(), 'true');
    await change({ problems: [] }); is('no problem left', (await names())[0], 'Turns off in 1 hr'); is('no badge', await badge.isVisible(), false);
  });
  await step('timer', async () => {
    await home.call('hass_dyson', 'change', { fan: 'living_room', number: { sleep_timer: [44, 0, 540, 15, 'min'] } });
    await row('Turns off in 44 min').waitFor({ timeout: 4000 }); is('the time left counts down', true, true);
    await open('Turns off in 44 min'); await choose('Turn off after', 'Off'); await expect('timer off', 'number.living_room_sleep_timer', null, '0.0');
    await back(); await page.waitForTimeout(500); is('no timer row', await dialog.locator('.name:visible', { hasText: 'Turns off' }).count(), 0);
  });
  await step('carbon filter', async () => {
    await page.goto(`${home.URL}/test-rooms/attic`); await page.locator('dyson-tile ha-tile-info').first().waitFor({ timeout: 20000 }); await page.waitForTimeout(1000);
    is('carbon filter counts', (await page.locator('dyson-tile .state').first().textContent()).endsWith('Water tank empty'), true); is('badge with three', await page.locator('dyson-tile .badge').first().textContent(), '3');
    await page.locator('dyson-tile .row > .background').first().click({ position: { x: 100, y: 28 } });
    await row('Replace carbon filter').waitFor({ timeout: 8000 });
    is('each filter with its own value', [await row('Replace filter').locator('.state').textContent(), await row('Replace carbon filter').locator('.state').textContent()].join(), '1% left,8% left');
    const problems = (shown) => page.locator('dyson-tile').first().evaluate((tile, show_problems) => { const { show_problems: old, ...config } = tile._config; tile.setConfig(show_problems ? config : { ...config, show_problems }); }, shown);
    const text = () => page.locator('dyson-tile .state').first().textContent(); const badge = page.locator('dyson-tile .badge').first();
    await problems(false); await page.waitForTimeout(500);
    is('without problems: no badge', await badge.isVisible(), false); is('without problems: the usual text', /Water tank/.test(await text()) || !(await text()).trim(), false);
    is('the pop-up still lists them', await row('Replace filter').isVisible(), true);
    await problems(true); await page.waitForTimeout(500); is('problems are back', (await badge.isVisible()) && (await text()).endsWith('Water tank empty'), true);
  });
  await step('other models', async () => {
    await page.goto(`${home.URL}/test-rooms/office`); await page.locator('dyson-tile ha-tile-info').first().waitFor({ timeout: 20000 }); await page.waitForTimeout(1000);
    await page.locator('dyson-tile .row > .background').first().click({ position: { x: 100, y: 28 } }); await row('Oscillation').waitFor({ timeout: 8000 });
    await choose('Oscillation', '180°'); await expect('180° without a humidifier', 'select.office_oscillation_mode', null, '180°');
  });
  await step('editor', async () => {
    await page.setViewportSize({ width: 1200, height: 1700 });
    await page.goto(`${home.URL}/test-rooms/bedroom?edit=1`);
    await page.locator('dyson-tile ha-tile-info').first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(1500);
    await page.locator('hui-card-edit-mode').first().click({ position: { x: 150, y: 25 } });
    await page.locator('dyson-tile-editor ha-expansion-panel').first().waitFor({ timeout: 10000 });
    for (const text of ['Interactions', 'Content', 'Features']) await page.locator('dyson-tile-editor ha-expansion-panel', { hasText: text }).last().click({ position: { x: 100, y: 24 }, timeout: 6000 });
    await page.waitForTimeout(1500);
    is('a feature can be added', await page.locator('dyson-tile-editor').getByText('Add feature').count(), 1);
    is('editor lists the feature', (await page.locator('dyson-tile-editor').getByText('Fan speed').count()) > 0, true);
    await page.screenshot({ path: `${process.env.TEST_OUTPUT}/editor.png` });
  });
  is('page errors', errors.join(' | '), '');
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.log(err); process.exit(1); });
