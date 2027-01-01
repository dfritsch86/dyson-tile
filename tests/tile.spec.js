// The tile, what opens from it, and its texts: what all cards have in common, and the options of this one.
const common = require('./common.js');
const { test, expect, plain } = require('./test.js');

common({
  view: 'living_room', entity: 'fan.living_room', gone: 'cellar',
  small: { view: 'desk' },
  features: ['fan-speed', 'fan-oscillate', 'fan-direction'],
  control: 'ha-control-slider',
  options: { missing: 5, hidden: 6 },
  rows: {
    'Main/Fan speed': 'fan.living_room', 'Main/Mode': 'fan.living_room', 'Main/Oscillation': 'select.living_room_oscillation_mode',
    'Main/Direction': 'fan.living_room', 'Settings/Reconnect': 'button.living_room_reconnect',
  },
  all: 20,
  detail: 'Mode',
  badges: { only: '.air-graph', count: 1, another: 'Night mode', first: 'Fan speed' },
  languages: {
    en: ['40% · Good air', 'Fan speed', 'Oscillation', 'Device', 'Settings', 'Humidifier'],
    de: ['Gute Luft', 'Schwenken', 'Gerät', 'Einstellungen', 'Befeuchter'],
    es: ['Aire bueno', 'Oscilación', 'Dispositivo', 'Ajustes', 'Humidificador'],
    fr: ['Air bon', 'Oscillation', 'Appareil', 'Paramètres', 'Humidificateur'],
    it: ['Aria buona', 'Oscillazione', 'Dispositivo', 'Impostazioni', 'Umidificatore'],
    nl: ['Goede lucht', 'Zwenken', 'Apparaat', 'Instellingen', 'Bevochtiger'],
    // Not translated: English.
    pl: ['Good air', 'Oscillation', 'Device', 'Settings', 'Humidifier'],
  },
});

test('Options change the tile', async ({ card }) => {
  await card.open('options');
  await expect(card.tile(1).locator('hui-card-features')).toHaveCount(0);
  await expect(card.tile(3).locator('hui-card-features').first()).toBeVisible();
  await expect.poll(async () => plain(await card.state(4).textContent())).toMatch(/^Manual · Index 33 · Filter 64% · /);
});

test('Native behavior when an oscillation selector disappears and returns', async ({ page, card }) => {
  const remove = await require('./test.js').stateChanges(page);
  await card.open('living_room');
  await card.popUp();
  await card.enter('Oscillation');
  const restore = remove('select.living_room_oscillation_mode');
  await expect(card.details).toHaveCount(0);
  restore();
  await card.enter('Oscillation');
  await expect(card.details).toHaveJSProperty('entityId', 'select.living_room_oscillation_mode');
});
