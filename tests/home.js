// Prepares the test Home Assistant and gives the tests access to it.
const { readFileSync, writeFileSync, existsSync } = require('fs');
const path = require('path');

const URL_ = process.env.HA_URL || 'http://localhost:8123';
const LOGIN = path.join(process.env.TEST_OUTPUT || __dirname, '.login.json');
const CLIENT = `${URL_}/`;

const card = (options) => ({ type: 'custom:dyson-tile', ...options });
const FANS = ['living_room', 'bedroom', 'office', 'attic', 'cellar', 'desk'];
const view = (path_, cards) => ({ title: path_, path: path_, type: 'sections', sections: [{ type: 'grid', cards }] });
const DASHBOARD = { views: [
  view('tiles', FANS.map((name) => card({ entity: `fan.${name}` }))),
  ...FANS.map((name) => view(name, [card({ entity: `fan.${name}` })])),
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

async function request(url, body, token) {
  const form = body instanceof URLSearchParams;
  const response = await fetch(URL_ + url, {
    method: body ? 'POST' : 'GET',
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(!form && { 'Content-Type': 'application/json' }) },
    body: form ? body : body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${url}: ${response.status} ${await response.text()}`);
  return response.json();
}

async function waitFor(check, seconds, what) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
    const result = await check().catch(() => undefined);
    if (result) return result;
    await new Promise((done) => { setTimeout(done, 500); });
  }
  throw new Error(`Timed out: ${what}`);
}

// Sends commands through the same connection that Home Assistant's own pages use.
async function commands(token, list) {
  const socket = new WebSocket(`${URL_.replace('http', 'ws')}/api/websocket`);
  let id = 0;
  try {
    await new Promise((resolve, reject) => {
      const next = () => (id < list.length ? socket.send(JSON.stringify({ id: id + 1, ...list[id++] })) : resolve());
      socket.onerror = () => reject(new Error('No connection'));
      socket.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (message.type === 'auth_required') socket.send(JSON.stringify({ type: 'auth', access_token: token }));
        else if (message.type === 'auth_ok') next();
        else if (message.type === 'result' && !message.success) reject(new Error(JSON.stringify(message.error)));
        else if (message.type === 'result') next();
      };
    });
  } finally {
    socket.close();
  }
}

// Goes through the welcome steps of a new Home Assistant and adds the fans, card and dashboard.
async function setUp() {
  await waitFor(() => request('/api/onboarding'), 180, 'Home Assistant did not start');
  if (existsSync(LOGIN)) return;
  const user = { client_id: CLIENT, name: 'Test', username: 'test', password: 'only-for-tests', language: 'en' };
  const { auth_code: code } = await waitFor(() => request('/api/onboarding/users', user), 60, 'could not create the user');
  const tokens = await request('/auth/token', new URLSearchParams({ grant_type: 'authorization_code', code, client_id: CLIENT }));
  const token = tokens.access_token;
  await request('/api/onboarding/core_config', {}, token);
  await request('/api/onboarding/analytics', {}, token);
  await request('/api/onboarding/integration', { client_id: CLIENT, redirect_uri: CLIENT }, token);
  await request('/api/config/config_entries/flow', { handler: 'hass_dyson' }, token);
  await waitFor(() => request('/api/states/fan.living_room', undefined, token), 30, 'the fans did not appear');
  await commands(token, [
    { type: 'lovelace/resources/create', res_type: 'module', url: '/local/dyson-tile.js' },
    { type: 'lovelace/dashboards/create', url_path: 'test-rooms', title: 'Test rooms', mode: 'storage' },
    { type: 'lovelace/config/save', url_path: 'test-rooms', config: DASHBOARD },
    { type: 'lovelace/dashboards/create', url_path: 'demo-home', title: 'Home', mode: 'storage' },
    { type: 'lovelace/config/save', url_path: 'demo-home', config: DEMO },
  ]);
  const hassTokens = { ...tokens, hassUrl: URL_, clientId: CLIENT, expires: Date.now() + tokens.expires_in * 1000 };
  writeFileSync(LOGIN, JSON.stringify({
    token,
    page: { cookies: [], origins: [{ origin: URL_, localStorage: [{ name: 'hassTokens', value: JSON.stringify(hassTokens) }] }] },
  }));
}

const login = () => JSON.parse(readFileSync(LOGIN, 'utf8'));
const call = (domain, service, data = {}) => request(`/api/services/${domain}/${service}`, data, login().token);

const state = (entityId) => request(`/api/states/${entityId}`, undefined, login().token);

// Something to see in the small graphs of the pollutants.
async function fillGraphs() {
  for (let i = 0; i < 12; i += 1) {
    for (const fan of ['living_room', 'attic']) {
      const wave = 1 + Math.sin(i * 1.3) * 0.4;
      const base = fan === 'attic' ? { p25r: 9, p10r: 140, voc: 0.3, aqi: 170 } : { p25r: 4, p10r: 6, voc: 0.019, aqi: 33, no2: 12 };
      await call('hass_dyson', 'change', { fan, sensor: Object.fromEntries(Object.entries(base).map(([k, v]) => [k, Number((v * (i === 11 ? 1 : wave)).toFixed(3))])) });
    }
    await new Promise((done) => { setTimeout(done, 250); });
  }
}

module.exports = { URL: URL_, fillGraphs, setUp, login, call, state };
