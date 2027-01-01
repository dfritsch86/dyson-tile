// What is in the test Home Assistant.
const ha = require('./ha.js');

const card = (options) => ({ type: 'custom:dyson-tile', ...options });
const FANS = ['living_room', 'bedroom', 'office', 'attic', 'cellar', 'desk'];
// Each for tests that change something.
const CHANGED = ['studio', 'loft'];
const view = (path_, cards) => ({ title: path_, path: path_, type: 'sections', sections: [{ type: 'grid', cards }] });
const DASHBOARD = { views: [
  view('tiles', FANS.map((name) => card({ entity: `fan.${name}` }))),
  view('deep-link', [{ type: 'custom:dyson-tile', entity: 'fan.living_room', deep_link: 'tile-details' }]),
  ...[...FANS, ...CHANGED].map((name) => view(name, [card({ entity: `fan.${name}` })])),
  // Badges that open the pop-up of the card.
  { ...view('pill', [card({ entity: 'fan.living_room' }), card({ entity: 'fan.desk' })]), badges: [
    ['living_room', 'air_quality'], ['living_room', 'settings'], ['desk', 'humidifier'], ['bedroom', 'air_quality']].map(([name, page]) => (
    { type: 'entity', entity: `fan.${name}`, tap_action: { action: 'fire-dom-event', dyson_tile: { entity: `fan.${name}`, page } } })) },
  // Next to Home Assistant's own tile, and with other options.
  view('options', [
    card({ entity: 'fan.living_room', name: 'Same' }),
    { type: 'tile', entity: 'fan.living_room', name: 'Same', features_position: 'inline', features: [{ type: 'fan-speed', style: 'slider' }], grid_options: { columns: 12 } },
    card({ entity: 'fan.living_room', features: [], grid_options: { columns: 6 } }),
    card({ entity: 'fan.bedroom', features: [], grid_options: { columns: 6 } }),
    card({ entity: 'fan.attic', features: [{ type: 'fan-speed', style: 'slider' }, { type: 'fan-preset-modes', style: 'icons' }], color: 'teal' }),
    card({ entity: 'fan.living_room', features: [{ type: 'fan-oscillate' }], features_position: 'bottom', state_content: ['preset_mode', 'air_quality_index', 'filter_life', 'last_changed'] }),
    card({ entity: 'fan.missing' }),
    card({ entity: 'fan.living_room', hide_state: true, tap_action: { action: 'more-info' } }),
  ]),
] };

// For the pictures of the readme.
const ROOMS = { living_room: 'Living room', bedroom: 'Bedroom', office: 'Office' };
const DEMO = { views: [view('home', [{ type: 'heading', heading: 'Air at home', icon: 'mdi:air-filter' },
  ...Object.entries(ROOMS).map(([id, name]) => card({ entity: `fan.${id}`, name }))])] };

const home = ha({
  card: 'dyson-tile',
  integration: 'hass_dyson',
  first: 'fan.living_room',
  dashboards: { 'test-rooms': { title: 'Test rooms', ...DASHBOARD }, 'demo-home': { title: 'Home', ...DEMO } },
});

// Something to see in the small graphs of the pollutants.
async function fillGraphs() {
  for (let i = 0; i < 12; i += 1) {
    for (const fan of ['living_room', 'attic']) {
      const wave = 1 + Math.sin(i * 1.3) * 0.4;
      const base = fan === 'attic' ? { p25r: 9, p10r: 140, voc: 0.3, aqi: 170 } : { p25r: 4, p10r: 6, voc: 0.019, aqi: 33, no2: 12 };
      await home.call('hass_dyson', 'change', { fan, sensor: Object.fromEntries(Object.entries(base).map(([k, v]) => [k, Number((v * (i === 11 ? 1 : wave)).toFixed(3))])) });
    }
    await new Promise((done) => { setTimeout(done, 250); });
  }
}

module.exports = {
  ...home,
  fillGraphs,
  // Runs in the page. This card asks Home Assistant for nothing before it can show its fan.
  loaded: () => true,
  change: (fan, more) => home.call('hass_dyson', 'change', { fan, ...more }),
  // One fan as it was at the start.
  reset: (fan) => home.call('hass_dyson', 'reset', { fan }),
};
