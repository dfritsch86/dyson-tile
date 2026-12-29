// Pictures of the card, only to look at: RUN="node look.js" tests/run.sh
const { chromium } = require('playwright');
const { readFileSync } = require('fs');
const home = require('./home.js');

const out = process.env.TEST_OUTPUT;
const SHEETS = {
  '1-tiles': [['tiles'], ['options'], ['tiles', [], 'dark']],
  '2-popup': [['living_room', []], ['living_room', ['Good air']], ['living_room', ['Aim and width']]],
  '3-more': [['living_room', ['Humidifier']], ['living_room', ['Settings']], ['office', ['Settings']]],
  '4-states': [['bedroom', []], ['cellar', []], ['attic', []], ['desk', []]],
  '5-dark': [['living_room', [], 'dark'], ['attic', ['Very poor air'], 'dark'], ['living_room', ['Settings'], 'dark']],
  '8-sweep': [['living_room', ['Aim and width'], 'dark'], ['bedroom', ['Aim and width']], ['living_room', ['Ausrichtung und Breite'], 'light', 'de']],
  '7-air': [['living_room', ['Good air']], ['living_room', ['Good air'], 'dark'], ['living_room', ['Gute Luft'], 'light', 'de']],
  '9-problems': [['attic', []], ['office', []], ['attic', [], 'dark', 'de'], ['office', [], 'light', 'de']],
  '6-german': [['attic', [], 'light', 'de'], ['living_room', ['Befeuchter'], 'light', 'de'], ['office', ['Einstellungen'], 'light', 'de']],
};

(async () => {
  await home.setUp();
  // Something to see in the graphs.
  for (let i = 0; i < 12; i += 1) {
    for (const fan of ['living_room', 'attic']) {
      const wave = 1 + Math.sin(i * 1.3) * 0.4;
      const base = fan === 'attic' ? { p25r: 9, p10r: 140, voc: 0.3, aqi: 170 } : { p25r: 4, p10r: 6, voc: 0.019, aqi: 33, no2: 12 };
      await home.call('hass_dyson', 'change', { fan, sensor: Object.fromEntries(Object.entries(base).map(([k, v]) => [k, Number((v * (i === 11 ? 1 : wave)).toFixed(3))])) });
    }
    await new Promise((done) => { setTimeout(done, 250); });
  }
  const browser = await chromium.launch({ channel: 'chromium' });
  const shots = {};
  const one = async ([view, clicks, colorScheme = 'light', language]) => {
    const page_ = JSON.parse(JSON.stringify(home.login().page));
    if (language) page_.origins[0].localStorage.push({ name: 'selectedLanguage', value: JSON.stringify(language) });
    const context = await browser.newContext({ viewport: { width: 412, height: 860 }, hasTouch: true, deviceScaleFactor: 2, colorScheme, storageState: page_ });
    try {
      const page = await context.newPage();
      page.on('pageerror', (err) => console.log('ERROR', view, clicks, err.message));
      page.on('console', (msg) => msg.type() === 'error' && /dyson/i.test(msg.text() + msg.location().url) && console.log('CONSOLE', view, msg.text()));
      await page.goto(`${home.URL}/test-rooms/${view}`);
      await page.locator('dyson-tile ha-tile-info').first().waitFor({ timeout: 15000 });
      if (clicks && view !== 'tiles') {
        await page.evaluate(require('./day.js'));
        await page.waitForTimeout(500);
        await page.locator('dyson-tile .background').first().click({ position: { x: 100, y: 28 } });
        await page.locator('dyson-tile-dialog .page').first().waitFor({ timeout: 8000 });
        await page.waitForTimeout(700);
        for (const name of clicks) await page.locator('dyson-tile-dialog').getByRole('button', { name }).first().click({ timeout: 5000 });
      }
      await page.waitForTimeout(2200);
      const graph = page.locator('dyson-tile-dialog .air-graph');
      if (clicks && await graph.count()) { const box = await graph.boundingBox(); await page.mouse.move(box.x + box.width * 0.56, box.y + 40); }
      return (await page.screenshot()).toString('base64');
    } finally {
      await context.close();
    }
  };
  const only = process.env.ONLY ? process.env.ONLY.split(',') : Object.keys(SHEETS);
  const jobs = only.flatMap((name) => SHEETS[name].map((shot, i) => [name, i, shot]));
  const work = async (job) => {
    const [name, i, shot] = job;
    shots[name + i] = await one(shot).catch((err) => { console.log('retry', JSON.stringify(shot), err.message.split('\n')[0]); return one(shot).catch(() => undefined); });
  };
  await work(jobs.shift());
  await Promise.all([0, 1, 2].map(async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await work(job); }));
  for (const name of only) {
    const page = await browser.newPage({ viewport: { width: SHEETS[name].length * 440 + 20, height: 400 }, deviceScaleFactor: 2 });
    await page.setContent(`<body style="margin:0;padding:24px;background:#c9ced6;display:flex;align-items:flex-start;gap:28px">${SHEETS[name].map((_, i) => `<img width=412 style="border-radius:16px" src="data:image/png;base64,${shots[name + i]}">`).join('')}`);
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
  }
  await browser.close();
})().catch((err) => { console.log(err); process.exit(1); });
