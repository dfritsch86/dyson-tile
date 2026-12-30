// Quick checks of the tile itself: sizes next to Home Assistant's own tile, options, actions and languages.
const { chromium } = require('playwright');
const home = require('./home.js');

const LANGUAGES = {
  en: ['40% · Good air', 'Speed', 'Oscillation', 'Aim and width', 'Settings', 'Humidifier'],
  de: ['Gute Luft', 'Schwenken', 'Ausrichtung und Breite', 'Einstellungen', 'Befeuchter'],
  es: ['Aire bueno', 'Oscilación', 'Orientación y ángulo', 'Ajustes', 'Humidificador'],
  fr: ['Air bon', 'Oscillation', 'Orientation et angle', 'Paramètres', 'Humidificateur'],
  it: ['Aria buona', 'Oscillazione', 'Orientamento e ampiezza', 'Impostazioni', 'Umidificatore'],
  nl: ['Goede lucht', 'Zwenken', 'Richting en bereik', 'Instellingen', 'Bevochtiger'],
  // Not translated: English.
  pl: ['Good air', 'Oscillation', 'Aim and width', 'Settings', 'Humidifier'],
};

(async () => {
  await home.setUp();
  const browser = await chromium.launch({ channel: 'chromium' });
  let failed = 0;
  const is = (what, got, wanted) => { if (got !== wanted) failed += 1; console.log(got === wanted ? 'ok    ' : 'FAILED', what, got === wanted ? '' : `- got ${got}, wanted ${wanted}`); };
  const step = async (what, run) => { try { await run(); } catch (err) { failed += 1; console.log('FAILED', what, err.message.split('\n').slice(0, 3).join(' ')); } };
  const errors = [];
  const open = async (view, language) => {
    const login = JSON.parse(JSON.stringify(home.login().page));
    if (language) login.origins[0].localStorage.push({ name: 'selectedLanguage', value: JSON.stringify(language) });
    const context = await browser.newContext({ viewport: { width: 412, height: 860 }, hasTouch: true, storageState: login });
    const page = await context.newPage();
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto(`${home.URL}/test-rooms/${view}`);
    await page.locator('dyson-tile ha-tile-info').first().waitFor({ timeout: 40000 });
    await page.waitForTimeout(1500);
    return page;
  };
  const press = (page, index) => page.locator('dyson-tile').nth(index).locator('.row > .background').click({ position: { x: 100, y: 28 } });

  const page = await open('options');
  await step('sizes', async () => {
    // The height, the middle of the icon, and the box of the slider, from the card's outer edge.
    const measure = (locator) => locator.evaluate((host) => {
      const find = (root, selector) => [...root.querySelectorAll('*')].flatMap((node) => [
        ...(node.matches(selector) ? [node] : []), ...(node.shadowRoot ? find(node.shadowRoot, selector) : [])]);
      const outer = find(host.shadowRoot, 'ha-card')[0].getBoundingClientRect();
      const icon = find(host.shadowRoot, 'ha-tile-icon')[0].getBoundingClientRect();
      const slider = find(host.shadowRoot, 'ha-control-slider')[0].getBoundingClientRect();
      return [outer.width, outer.height, icon.x + icon.width / 2 - outer.x, icon.y + icon.height / 2 - outer.y,
        slider.x - outer.x, slider.y - outer.y, slider.width, slider.height];
    });
    for (const border of ['', '0px', '4px']) {
      if (border) await page.evaluate((width) => document.documentElement.style.setProperty('--ha-card-border-width', width), border);
      await page.waitForTimeout(300);
      const own = await measure(page.locator('dyson-tile').first());
      const native = await measure(page.locator('hui-tile-card').first());
      is(`the size of the native tile, border ${border || 'of the theme'}`, own.every((value, i) => Math.abs(value - native[i]) < 0.6) || `${own} / ${native}`, true);
    }
    await page.evaluate(() => document.documentElement.style.removeProperty('--ha-card-border-width'));
  });
  await step('options', async () => {
    const tile = (index) => page.locator('dyson-tile').nth(index);
    is('no features', await tile(1).locator('hui-card-features').count(), 0);
    is('two features', await tile(3).locator('hui-card-features').count() > 0, true);
    is('own content', (await tile(4).locator('.state').first().textContent()).startsWith('Manual · Index 33 · Filter 64% · '), true);
    is('a missing fan says so', await tile(5).getByText('Entity not found: fan.missing').count(), 1);
    is('hidden state', (await tile(6).locator('.state').count()) === 0 || !(await tile(6).locator('.state').first().isVisible()) || (await tile(6).locator('.state').first().textContent()) === '', true);
    await press(page, 6);
    await page.locator('ha-more-info-dialog ha-more-info-info').waitFor({ timeout: 8000 });
    is('an own tap action replaces the pop-up', await page.locator('dyson-tile-dialog .page').count(), 0);
  });
  await step('suggestion', async () => {
    const suggest = (id) => page.evaluate((entity) => {
      const { getEntitySuggestion } = window.customCards.find((card) => card.type === 'dyson-tile');
      const found = getEntitySuggestion(document.querySelector('home-assistant').hass, entity);
      return found ? found.config.entity : null;
    }, id);
    is('suggested for a Dyson', await suggest('fan.living_room'), 'fan.living_room');
    is('not for something else', await suggest('sun.sun'), null);
  });
  await page.context().close();

  await step('unavailable', async () => {
    const cellar = await open('cellar');
    is('no connection', await cellar.locator('dyson-tile .state').first().textContent(), 'Unavailable');
    await cellar.context().close();
  });
  await step('details', async () => {
    const one = await open('living_room');
    await press(one, 0);
    const dialog = one.locator('dyson-tile-dialog');
    await dialog.locator('.page').first().waitFor();
    await one.waitForTimeout(800);
    const back = async () => { await dialog.locator('ha-icon-button-prev:visible').click(); await one.waitForTimeout(250); };
    const names = () => dialog.locator('.row:visible .name').allTextContents();
    const row = (index) => dialog.locator('.row:visible').nth(index);
    const seen = [];
    // Every row leads to another page of the card or to Home Assistant's details of its entity.
    const visit = async (page_) => {
      const list = await names();
      for (let i = 0; i < list.length; i += 1) {
        const link = await row(i).locator('.arrow').count();
        await row(i).locator('> .background').click({ position: { x: 90, y: 14 }, timeout: 5000 });
        await one.waitForTimeout(350);
        if (link) { await visit(list[i]); } else {
          const details = dialog.locator('ha-more-info-info:visible');
          const id = await details.count() ? await details.evaluate((node) => node.entityId) : 'nothing';
          seen.push(`${page_}/${list[i]}: ${id}`);
          if (id === 'nothing') continue;
        }
        await back();
      }
    };
    await visit('Main');
    is(`every row of ${seen.length} opens its details`, seen.filter((line) => line.endsWith('nothing')).join() || 'all', 'all');
    for (const line of ['Main/Speed: fan.living_room', 'Main/Mode: fan.living_room', 'Main/Oscillation: select.living_room_oscillation_mode',
      'Main/Direction: fan.living_room', 'Settings/Reconnect: button.living_room_reconnect']) is(line, seen.includes(line) || seen.join(' | '), true);
    await one.context().close();
    // A small model, with fewer entities.
    const desk = await open('desk');
    await press(desk, 0);
    await desk.locator('dyson-tile-dialog .page').first().waitFor();
    is('also on small models', await desk.locator('dyson-tile-dialog .row:visible > .background:not([role=button])').count(), 0);
    await desk.context().close();
  });
  await step('history and settings', async () => {
    const one = await open('living_room');
    await press(one, 0);
    const dialog = one.locator('dyson-tile-dialog');
    const row = dialog.locator('.row:visible').filter({ has: one.locator('.name:text-is("Mode")') });
    const buttons = dialog.locator('ha-icon-button[slot=headerActionItems]:visible');
    const back = dialog.locator('ha-icon-button-prev:visible');
    await row.locator('> .background').click({ position: { x: 90, y: 14 } });
    await dialog.locator('ha-more-info-info:visible').waitFor();
    is('history and settings at the top right', await buttons.count(), 2);
    await buttons.first().click();
    await dialog.locator('ha-more-info-history-and-logbook:visible').waitFor({ timeout: 5000 });
    is('the history belongs to the entity', await dialog.locator('ha-more-info-history-and-logbook').evaluate((node) => node.entityId), 'fan.living_room');
    is('no buttons over the history', await buttons.count(), 0);
    await one.waitForTimeout(1500);
    await one.screenshot({ path: `${process.env.TEST_OUTPUT}/history.png` });
    await back.click();
    await dialog.locator('ha-more-info-info:visible').waitFor();
    await one.screenshot({ path: `${process.env.TEST_OUTPUT}/details.png` });
    await buttons.nth(1).click();
    await one.locator('ha-more-info-dialog ha-more-info-settings').waitFor({ timeout: 8000 });
    is('the settings open', true, true);
    await one.waitForTimeout(500);
    await one.keyboard.press('Escape');
    await one.locator('ha-more-info-dialog ha-more-info-settings').waitFor({ state: 'detached', timeout: 5000 });
    await back.click();
    is('back on the first page', await row.isVisible() && await buttons.count() === 0, true);
    await one.context().close();
  });
  await step('opened by a badge', async () => {
    const one = await open('pill');
    const dialog = one.locator('dyson-tile-dialog');
    const badge = (index) => one.locator('hui-entity-badge').nth(index).click();
    const close = async () => { await dialog.locator('[data-dialog=close]:visible').first().click(); await dialog.waitFor({ state: 'detached', timeout: 5000 }); };
    await badge(0);
    await dialog.locator('.air-graph:visible').waitFor({ timeout: 8000 });
    await one.waitForTimeout(1500);
    await one.screenshot({ path: `${process.env.TEST_OUTPUT}/pill.png` });
    is('the air quality alone, without an arrow', await dialog.locator('ha-icon-button-prev:visible').count(), 0);
    await dialog.locator('.row:visible > .background').nth(1).click({ position: { x: 90, y: 14 } });
    await dialog.locator('ha-more-info-info:visible').waitFor();
    await dialog.locator('ha-icon-button-prev:visible').click();
    is('its details lead back', await dialog.locator('.air-graph:visible').count(), 1);
    await close();
    await badge(1);
    await dialog.locator('.name:visible', { hasText: 'Night mode' }).waitFor({ timeout: 8000 });
    is('another page', true, true);
    await close();
    await badge(2);
    await dialog.locator('.name:visible', { hasText: 'Speed' }).waitFor({ timeout: 8000 });
    is('the first page if there is no such page', true, true);
    await close();
    await badge(3);
    await one.waitForTimeout(800);
    is('nothing without the card on the page', await dialog.count(), 0);
    await press(one, 0);
    await dialog.locator('.name:visible', { hasText: 'Speed' }).waitFor({ timeout: 8000 });
    is('the card itself opens the first page', true, true);
    await one.context().close();
  });
  const languages = Object.entries(LANGUAGES);
  await Promise.all([0, 1].map(async () => {
    for (let next = languages.shift(); next; next = languages.shift()) {
      const [language, texts] = next;
      await step(`language ${language}`, async () => {
        const one = await open('living_room', language);
        await press(one, 0);
        await one.locator('dyson-tile-dialog .page').first().waitFor({ timeout: 10000 });
        await one.waitForTimeout(800);
        const shown = [await one.locator('dyson-tile .state').first().textContent(), ...await one.locator('dyson-tile-dialog .row:visible .name').allTextContents()].join(' | ').replace(/\u00a0/g, ' ');
        is(`language ${language}`, texts.filter((text) => !shown.includes(text)).join() || 'all', 'all');
        // No text of the card may be left out.
        is(`language ${language} without gaps`, /undefined|\{n\}|\{s\}/.test(shown), false);
        await one.context().close();
      });
    }
  }));
  is('page errors', errors.join(' | '), '');
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.log(err); process.exit(1); });
