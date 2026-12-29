// Records the pictures of images/demo.gif: RUN="node record.js" ./run.sh, then python3 gif.py
const { chromium } = require('playwright');
const { mkdirSync, rmSync, writeFileSync } = require('fs');
const path = require('path');
const home = require('./home.js');

const WIDTH = 412;
const HEIGHT = 620;
const frames = path.join(process.env.TEST_OUTPUT || path.join(__dirname, 'output'), 'frames');

(async () => {
  await home.setUp();
  await home.call('fan', 'set_direction', { entity_id: 'fan.living_room', direction: 'forward' });
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  const browser = await chromium.launch({ channel: 'chromium', args: ['--force-device-scale-factor=2'] });
  const context = await browser.newContext({ storageState: home.login().page, viewport: null });
  const page = await context.newPage();
  // The size of a phone. With "viewport" above, the pictures would have half the resolution.
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 0, mobile: false });
  await page.goto(`${home.URL}/demo-home/home`);
  await page.locator('dyson-tile ha-control-slider .slider').first().waitFor();
  await page.waitForTimeout(2500);

  // A fingertip above everything, also above pop-ups.
  await page.evaluate(() => {
    const finger = document.createElement('div');
    finger.popover = 'manual';
    finger.style.cssText = 'position:fixed;inset:auto;margin:0;padding:0;width:34px;height:34px;border-radius:50%;pointer-events:none;'
      + 'border:2px solid rgba(255,255,255,.9);background:rgba(60,60,60,.35);box-shadow:0 1px 4px rgba(0,0,0,.4);'
      + 'transform:translate(-50%,-50%);transition:scale .12s,background .12s;overflow:hidden';
    document.body.append(finger);
    const place = (ev) => { finger.style.left = `${ev.clientX}px`; finger.style.top = `${ev.clientY}px`; };
    window.addEventListener('pointermove', place, true);
    window.addEventListener('pointerdown', () => { finger.style.scale = '.75'; finger.style.background = 'rgba(60,60,60,.6)'; }, true);
    window.addEventListener('pointerup', () => { finger.style.scale = '1'; finger.style.background = 'rgba(60,60,60,.35)'; }, true);
    const raise = () => { finger.hidePopover(); finger.showPopover(); };
    finger.showPopover();
    window.raiseFinger = raise;
  });

  const times = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    writeFileSync(path.join(frames, `${String(times.length).padStart(5, '0')}.png`), Buffer.from(data, 'base64'));
    times.push(metadata.timestamp);
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });

  let at = { x: WIDTH / 2, y: HEIGHT - 120 };
  const glide = async (x, y, ms = 500) => {
    const steps = Math.round(ms / 25);
    for (let i = 1; i <= steps; i++) {
      const part = (1 - Math.cos((i / steps) * Math.PI)) / 2;
      await page.mouse.move(at.x + (x - at.x) * part, at.y + (y - at.y) * part);
      await page.waitForTimeout(20);
    }
    at = { x, y };
  };
  const point = async (locator, part = 0.5, ms) => {
    const box = await locator.boundingBox();
    await glide(box.x + box.width * part, box.y + box.height / 2, ms);
  };
  const tap = async (locator, part) => {
    await point(locator, part);
    await page.mouse.down();
    await page.waitForTimeout(110);
    await page.mouse.up();
  };
  const raise = async (ms) => {
    await page.waitForTimeout(120);
    await page.evaluate(() => window.raiseFinger());
    await page.waitForTimeout(ms);
  };
  const drag = async (locator, from, ...stops) => {
    await point(locator, from);
    await page.mouse.down();
    for (const stop of stops) await point(locator, stop, 650);
    await page.waitForTimeout(250);
    await page.mouse.up();
  };

  await page.mouse.move(at.x, at.y);
  await page.waitForTimeout(500);
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1, maxWidth: WIDTH * 2, maxHeight: HEIGHT * 2 });
  await page.waitForTimeout(700);
  const tile = page.locator('dyson-tile').first();
  const dialog = page.locator('dyson-tile-dialog');
  const row = (name) => dialog.locator('.row:visible').filter({ has: page.locator(`.name:text-is("${name}")`) });
  const back = async () => { await tap(dialog.locator('ha-icon-button-prev:visible')); await raise(800); };

  await drag(tile.locator('ha-control-slider'), 0.4, 0.8, 0.6);
  await page.waitForTimeout(700);
  await page.evaluate(require('./day.js'));
  await tap(tile.locator('ha-tile-info'), 0.4);
  await dialog.locator('.page').first().waitFor();
  await raise(1100);
  await tap(row('Oscillation').locator('ha-control-select-menu'));
  await raise(700);
  await tap(dialog.locator('ha-dropdown-item:visible', { hasText: 'Breeze' }));
  await page.waitForTimeout(1000);
  // The day in the graph.
  await tap(row('Good air'), 0.3);
  await dialog.locator('.air-graph svg').waitFor();
  await raise(1000);
  const graph = dialog.locator('.air-graph');
  await point(graph, 0.15);
  await page.mouse.down();
  await point(graph, 0.56, 1500);
  await page.waitForTimeout(500);
  await point(graph, 0.75, 700);
  await page.mouse.up();
  await page.waitForTimeout(300);
  await back();
  // Where it blows.
  await tap(row('Aim and width'), 0.3);
  await dialog.locator('.sweep').waitFor();
  await raise(900);
  await drag(row('Sweep width').locator('ha-control-slider'), 0.3, 0.55);
  await page.waitForTimeout(500);
  await drag(row('Aim').locator('ha-control-slider'), 0.5, 0.35);
  await page.waitForTimeout(500);
  for (let i = 0; i < 3; i += 1) await tap(row('Aim').locator('ha-control-button').nth(1));
  await page.waitForTimeout(1200);
  await back();
  await tap(dialog.locator('[data-dialog=close]:visible').first());
  await page.waitForTimeout(1300);
  await cdp.send('Page.stopScreencast');
  writeFileSync(path.join(frames, 'times.json'), JSON.stringify([...times, Date.now() / 1000]));
  console.log(`${times.length} pictures in ${(times.at(-1) - times[0]).toFixed(1)} s`);
  await browser.close();
})().catch((error) => { console.error(error); process.exit(1); });
