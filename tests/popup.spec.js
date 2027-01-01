// Every control of the pop-up asks Home Assistant for the right thing.
const { test, cutOff, expect, expectState, home } = require('./test.js');

const slider = (card, name) => card.row(name).locator('ha-control-slider');
// A click at a part of the slider. It waits until the slider has stopped moving.
const slide = async (card, name, part) => {
  const { width, height } = await slider(card, name).boundingBox();
  await slider(card, name).click({ position: { x: width * part, y: height / 2 }, force: false });
};
const choose = async (card, name, option) => {
  await card.row(name).locator('ha-control-select-menu').click();
  await card.dialog.locator('ha-dropdown-item:visible', { hasText: new RegExp(`^\\s*${option}\\s*$`) }).first().click();
  await expect(card.dialog.locator('ha-dropdown-item:visible')).toHaveCount(0);
};
const lever = (card, name) => card.row(name).locator('ha-control-switch');
// For what must not happen there is no sign to wait for.
const nothing = (page) => page.waitForTimeout(700);

// One after the other, because they change the same fan.
test.describe('Studio', () => {
  test.describe.configure({ mode: 'default' });
  const F = 'fan.studio';
  test.beforeEach(async ({ card }) => {
    await home.reset('studio');
    await card.open('studio');
  });

  test('header power switches the device independently of the slider or target', async ({ card }) => {
    await card.popUp();
    const button = card.dialog.locator('.header-power');
    await button.click();
    await expectState('fan.studio').toBe('off');
    await expect(card.dialog.locator('.power-heading h2')).toHaveText('Off');
    await button.click();
    await expectState('fan.studio').not.toBe('off');
  });

  test('is switched by its icon', async ({ card }) => {
    await card.tile().locator('ha-tile-icon').click();
    await expectState(F).toBe('off');
    await expect(card.state()).toHaveText(/^Off/);
    await card.tile().locator('ha-tile-icon').click();
    await expectState(F).toBe('on');
  });

  // The dashboard replaces or hides a tile while its pop-up is open, for example after a lost connection.
  test('stays up to date in the pop-up without its tile', async ({ card }) => {
    await card.popUp();
    await cutOff(card.tile());
    await home.call('fan', 'turn_off', { entity_id: F });
    await expect(card.row('Fan speed').locator('.state')).toHaveText('Off');
    await card.row('Fan speed').locator('ha-tile-icon').click();
    await expectState(F).toBe('on');
    await expect(card.row('Fan speed').locator('.state')).not.toHaveText('Off');
  });

  test('has speed, mode and direction', async ({ card }) => {
    await card.popUp();
    await slide(card, 'Fan speed', 0.7);
    await expectState(F, 'percentage').toBe(70);
    await card.row('Mode').getByRole('radio', { name: 'Auto' }).click();
    await expectState(F, 'preset_mode').toBe('auto');
    await card.row('Direction').getByRole('radio', { name: 'Front' }).click();
    await expectState(F, 'direction').toBe('forward');
  });

  test('oscillates', async ({ page, card }) => {
    const MODE = 'select.studio_oscillation_mode';
    const width = (value) => home.call('number', 'set_value', { entity_id: 'number.studio_oscillation_angle_span', value });
    const menu = card.row('Oscillation').locator('ha-control-select-menu');
    const shown = () => menu.evaluate((node) => node.value);
    await card.popUp();
    await choose(card, 'Oscillation', 'Off');
    await expectState(F, 'oscillating').toBe(false);
    await choose(card, 'Oscillation', '90°');
    await expectState(MODE).toBe('90°');
    await width(140);
    await expectState(MODE).toBe('custom');
    // Only what the model can do.
    await expect.poll(() => menu.evaluate((node) => node.options.map((one) => one.value))).toEqual(['off', '45°', '90°', 'breeze', 'custom']);
    await width(180);
    await expectState(MODE).toBe('180°');
    await expect.poll(shown).toBe('custom');
    await choose(card, 'Oscillation', '45°');
    await expectState(MODE).toBe('45°');
    // It is still selected when the control no longer holds the choice, after four seconds.
    await page.waitForTimeout(4600);
    expect(await shown()).toBe('45°');
    await card.row('Oscillation').locator('ha-tile-icon').click();
    await expectState(F, 'oscillating').toBe(false);
  });

  test('aims', async ({ page, card }) => {
    const AIM = 'number.studio_oscillation_center_angle';
    const value = async () => Number(await home.value(AIM));
    const button = (index) => card.row('Aim').locator('ha-control-button').nth(index);
    const arc = () => card.dialog.locator('.sweep .arc').getAttribute('d');
    await card.popUp();
    const toggle = card.row('Oscillation').locator('.sweep-toggle');
    await expect(card.dialog.locator('.sweep')).toBeHidden();
    await toggle.click();
    await expect(card.dialog.locator('.sweep')).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const before = await arc();
    await slide(card, 'Aim', 0.42);
    await expect.poll(async () => Math.abs(await value() - 147)).toBeLessThan(12);
    await slide(card, 'Sweep width', 0.2);
    await expect.poll(async () => Number(await home.value('number.studio_oscillation_angle_span'))).toBeLessThan(90);
    const start = await value();
    await expect(card.row('Aim').locator('.state')).toHaveText(`${start}°`);
    for (let i = 0; i < 3; i += 1) await button(1).click();
    // The number follows at once, but only the last one is sent.
    expect(await card.row('Aim').locator('.state').textContent()).toBe(`${start + 3}°`);
    expect(await value()).toBe(start);
    await expect.poll(value).toBe(start + 3);
    await button(0).click();
    await expect.poll(value).toBe(start + 2);
    // Holding keeps counting.
    await button(0).hover();
    await page.mouse.down();
    await page.waitForTimeout(1200);
    await page.mouse.up();
    await expect.poll(value).toBeLessThan(start - 3);
    await expect.poll(arc).not.toBe(before);
    await toggle.click();
    await expect(card.dialog.locator('.sweep')).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  test('has settings', async ({ card }) => {
    await card.popUp();
    await card.enter('Settings');
    const night = lever(card, 'Night mode');
    await expect(night).not.toHaveClass(/\bon\b/);
    await night.click();
    await expectState('switch.studio_night_mode').toBe('on');
    await expect(night).toHaveClass(/\bon\b/);
    await choose(card, 'Turn off after', '1 hr');
    await expectState('number.studio_sleep_timer').toBe('60.0');
    await lever(card, 'Air monitoring when off').click();
    await expectState('switch.studio_continuous_monitoring').toBe('off');
    await lever(card, 'Automatic updates').click();
    await expectState('switch.studio_firmware_auto_update').toBe('on');
    await card.row('Reconnect').locator('ha-control-button').click();
    await expectState('button.studio_reconnect').not.toBe('unknown');
    await card.leave();
    await card.enter('Device');
    await card.enter('Connection');
    await expect(card.details).toBeVisible();
  });
});

test.describe('Loft', () => {
  test.describe.configure({ mode: 'default' });
  test.beforeEach(async ({ card }) => {
    await home.reset('loft');
    await card.open('loft');
    await card.popUp();
  });

  test('humidifies', async ({ page, card }) => {
    const H = 'humidifier.loft';
    const power = lever(card, 'Humidifier');
    const target = card.row('Target humidity').locator('.state');
    await card.enter('Humidifier');
    // No cleaning time before a cleaning.
    await expect(card.row('Cleaning time left')).toHaveCount(0);
    await home.change('loft', { sensor: { next_cleaning_cycle: 0 } });
    await expect(card.row('Cleaning time left')).toBeVisible();
    await slide(card, 'Target humidity', 0.99);
    await expectState(H, 'humidity').toBe(70);
    await card.row('Mode').getByRole('radio', { name: 'Auto' }).click();
    await expectState(H, 'mode').toBe('auto');
    // Auto mode chooses the target, and its slider is off.
    await expect(target).toHaveText('70% · automatic');
    const off = async () => {
      const box = await slider(card, 'Target humidity').boundingBox();
      await page.mouse.click(box.x + box.width * 0.05, box.y + box.height / 2);
      await nothing(page);
    };
    await off();
    expect(await home.value(H, 'humidity')).toBe(70);
    await card.row('Mode').getByRole('radio', { name: 'Manual' }).click();
    await expectState(H, 'mode').toBe('normal');
    await expect(target).not.toHaveText(/automatic/);
    await slide(card, 'Target humidity', 0.01);
    await expectState(H, 'humidity').toBe(30);
    await choose(card, 'Water hardness', 'Soft');
    await expectState('select.loft_water_hardness').toBe('Soft');
    await power.click();
    await expectState(H).toBe('off');
    await expect(power).not.toHaveClass(/\bon\b/);
    // No target while it is off.
    const box = await slider(card, 'Target humidity').boundingBox();
    await page.mouse.click(box.x + box.width * 0.99, box.y + box.height / 2);
    await nothing(page);
    expect(await home.value(H, 'humidity')).toBe(30);
    await power.click();
    await expectState(H).toBe('on');
    await expect.poll(() => slider(card, 'Target humidity').evaluate((node) => !!node.disabled)).toBe(false);
    await slide(card, 'Target humidity', 0.99);
    await expectState(H, 'humidity').toBe(70);
    await power.click();
    await expectState(H).toBe('off');
  });

  test('shows its problems', async ({ card }) => {
    const RED = 'rgb(244, 67, 54)';
    const ORANGE = 'rgb(255, 166, 0)';
    const badge = card.tile().locator('ha-tile-badge').first();
    const orange = (name) => expect.poll(() => card.row(name).evaluate((row) => getComputedStyle(row).getPropertyValue('--color').includes('ffa600')));
    await home.change('loft', { number: { sleep_timer: [60, 0, 540, 15, 'min'] } });
    await expect(card.names.first()).toHaveText('Turns off in 1 hr');
    await expect(card.row('Replace filter')).toHaveCount(0);
    await home.change('loft', { problems: ['filter_replacement'] });
    await expect(card.row('Replace filter')).toBeVisible();
    await home.change('loft', { problems: ['filter_replacement', 'fault_fltr', 'fault_wifi', 'fault_etwd', 'fault_cldu', 'fault_tnkp', 'fault_tnke', 'fault_mflr', 'product_error'], errors: { tnke: 'FAIL' } });
    // The most urgent first.
    await expect.poll(async () => (await card.names.allTextContents()).slice(0, 7)).toEqual(
      ['Motor fault', 'Water tank empty', 'Check water tank', 'Clean humidifier', 'Humidifier needs maintenance', 'Replace filter', 'Wi-Fi problem']);
    await expect(card.state()).toHaveText(/Motor fault$/);
    await expect(badge).toHaveText('7');
    await expect(badge.locator('.badge')).toHaveCSS('background-color', RED);
    await orange('Motor fault').toBe(false);
    await orange('Replace filter').toBe(true);
    await home.change('loft', { problems: ['filter_replacement', 'fault_cldu'], errors: {} });
    await expect(badge.locator('.badge')).toHaveCSS('background-color', ORANGE);
    // A fault without a name.
    await home.change('loft', { problems: ['product_error'], errors: { prot: 'FAIL', tnke: 'FAIL' } });
    await expect(card.row('Device fault').locator('.state')).toHaveText('prot');
    // One problem has its own icon instead of a number.
    await home.change('loft', { problems: ['fault_tnke'], errors: {} });
    await expect(badge).toHaveText('');
    await expect(badge.locator('ha-icon')).toBeVisible();
    await expect.poll(() => badge.locator('ha-icon').evaluate((node) => node.icon)).toBe('mdi:water-off');
    await home.change('loft', { problems: [] });
    await expect(card.names.first()).toHaveText('Turns off in 1 hr');
    await expect(badge).toBeHidden();
  });

  test('counts the timer down', async ({ card }) => {
    await home.change('loft', { number: { sleep_timer: [44, 0, 540, 15, 'min'] } });
    await card.enter('Turns off in 44 min');
    await choose(card, 'Turn off after', 'Off');
    await expectState('number.loft_sleep_timer').toBe('0.0');
    await card.leave();
    await expect(card.names.filter({ hasText: 'Turns off' })).toHaveCount(0);
  });
});

test('fan heading combines air readings and controls at phone width', async ({ page, card }) => {
  await page.setViewportSize({ width: 320, height: 860 });
  await card.open('living_room');
  await card.popUp();
  const header = card.row('Fan speed');
  await expect(header.locator('h2')).toHaveText('Good air');
  await expect(header.locator('p')).toHaveText('Index 33');
  await expect(header.locator('strong')).toHaveText(['Manual', '40%']);
  expect((await header.locator('ha-control-slider').boundingBox()).width).toBeCloseTo((await header.boundingBox()).width);
});

test('The air graph shows its values', async ({ page, context, card }) => {
  await card.open('living_room');
  await page.evaluate(require('./day.js'));
  await card.popUp();
  await card.enter('Good air');
  const graph = card.dialog.locator('.air-graph');
  const bubble = graph.locator('.bubble');
  await expect(graph.locator('svg')).toBeVisible();
  let box;
  const over = (part) => page.mouse.move(box.x + box.width * part, box.y + 50);
  // The pop-up may still be moving, so the place is measured again until the mouse is over the peak.
  await expect(async () => {
    box = await graph.boundingBox();
    await over(0.5);
    await over(0.56);
    expect(await bubble.textContent()).toMatch(/^\d+:\d\d.* · Index 1[5-9]\d · Very poor$/);
    expect(await graph.boundingBox()).toEqual(box);
  }).toPass({ timeout: 10000 });
  await over(0.4);
  await expect(bubble).toHaveText(/Index \d\d · Good$/);
  // Nothing in the gap.
  await over(0.84);
  await expect(bubble).toBeHidden();
  await page.mouse.move(5, 5);
  const cdp = await context.newCDPSession(page);
  const touch = (type, x, dy = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width * x, y: box.y + 50 + dy }] });
  await touch('touchStart', 0.3);
  for (let x = 0.32; x < 0.57; x += 0.02) await touch('touchMove', x, x * 10);
  await expect(bubble).toHaveText(/Very poor$/);
  await expect(bubble).toBeVisible();
  await touch('touchEnd');
  await expect(bubble).toBeHidden();
  // The pop-up is still open.
  await expect(graph).toBeVisible();
  await graph.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(bubble).toBeVisible();
});

test('A model with two filters shows both, on the tile only if wanted', async ({ card }) => {
  await card.open('attic');
  const badge = card.tile().locator('ha-tile-badge').first();
  await expect(card.state()).toHaveText(/Water tank empty$/);
  await expect(badge).toHaveText('3');
  await card.popUp();
  await expect(card.row('Replace filter').locator('.state')).toHaveText('1% left');
  await expect(card.row('Replace carbon filter').locator('.state')).toHaveText('8% left');
  const show = (yes) => card.tile().evaluate((tile, wanted) => { const { show_problems: old, ...config } = tile._config; tile.setConfig(wanted ? config : { ...config, show_problems: false }); }, yes);
  await show(false);
  await expect(badge).toBeHidden();
  await expect(card.state()).not.toHaveText(/Water tank|^\s*$/);
  // The pop-up still lists them.
  await expect(card.row('Replace filter')).toBeVisible();
  await show(true);
  await expect(badge).toBeVisible();
  await expect(card.state()).toHaveText(/Water tank empty$/);
});

test('A model without a humidifier can turn by 180°', async ({ card }) => {
  await home.reset('office');
  await card.open('office');
  await card.popUp();
  await choose(card, 'Oscillation', '180°');
  await expectState('select.office_oscillation_mode').toBe('180°');
});
