// Plays the game in headless Chromium at a URL and checks each panel. Usage: node scripts/check-browser.mjs <url>
// Needs Playwright: PLAYWRIGHT=<path to playwright/index.mjs> if it is not installed here.
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const url = process.argv[2] || 'http://localhost:8090/';
// Just after a deploy the new files reach the edge one by one: wait until every script served is the one here.
const src = new URL('../public/src/', import.meta.url);
const stale = async () => {
  const same = await Promise.all(readdirSync(src).map(async (f) => {
    const r = await fetch(new URL(`src/${f}`, url), { cache: 'no-store' });
    return r.ok && (await r.text()) === readFileSync(new URL(f, src), 'utf8');
  }));
  return same.includes(false);
};
for (let i = 0; await stale(); i++) {
  assert.ok(i < 20, `${url} does not serve the files in this checkout`);
  await new Promise((r) => setTimeout(r, 1000));
}
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const b = await chromium.launch();
await Promise.all([[1366, 900], [390, 844]].map(async ([width, height]) => {
  const p = await b.newPage({ viewport: { width, height } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const shot = (n) => shots && p.screenshot({ path: `${shots}/${width}-${n}.png` });
  await p.goto(`${url}?event=checkpoint`);
  assert.match(await p.textContent('#today'), /Checkpoint/);
  assert.match(await p.textContent('#rate'), /ZiG 26\.3479/);
  await p.waitForSelector('#card.on');
  await shot('start');
  await p.click('#go');
  await p.waitForSelector('#card', { state: 'hidden' });
  const x0 = await p.evaluate(() => window.__hwindi().kombi.x);
  await p.keyboard.down('ArrowRight');
  await p.waitForFunction((x) => window.__hwindi().kombi.x > x + 60, x0);
  await p.keyboard.up('ArrowRight');
  await p.waitForFunction(() => window.__hwindi().rivals.some((r) => r.took > 0), null, { timeout: 40000 });
  await shot('drive');
  // hold to steer: down the first road, back to the left
  const box = await p.locator('#game').boundingBox();
  await p.evaluate(() => Object.assign(window.__hwindi().kombi, { x: 120, y: 100, vx: 0, vy: 0 }));
  await p.waitForTimeout(100); // the phone's view follows the kombi
  const v = await p.evaluate(() => ({ ...window.__view() }));
  await p.mouse.move(box.x + ((120 - v.x) * box.width) / v.w, box.y + ((260 - v.y) * box.height) / v.h);
  await p.mouse.down();
  await p.waitForFunction(() => window.__hwindi().kombi.y > 160);
  await p.mouse.up();
  // a drop-off that needs change
  const open = async () => {
    await p.evaluate(async () => {
      const { makeChange } = await import(new URL('src/change.js', location.href));
      const g = window.__hwindi();
      g.haggle = null;
      g.change = makeChange(Math.random, { id: 999, fare: 0.75 });
    });
    await p.waitForSelector('#change.on');
  };
  await open();
  await shot('change');
  const i = await p.evaluate(() => { const c = window.__hwindi().change; return c.options.indexOf(c.right); });
  await p.keyboard.press(String(i + 1));
  await p.waitForSelector('#change', { state: 'hidden' });
  assert.match(await p.textContent('#msg'), /Correct change/);
  await open();
  await p.click('#chopts button');
  await p.waitForSelector('#change', { state: 'hidden' });
  await p.evaluate(() => { window.__hwindi().t = 179.8; });
  await p.waitForFunction(() => window.__hwindi().over);
  await p.waitForTimeout(200);
  await shot('end');
  await p.waitForSelector('#card.on');
  assert.match(await p.textContent('#ctitle'), /points/);
  await p.keyboard.press('Space');
  await p.waitForSelector('#card', { state: 'hidden' });
  assert.deepEqual(errors, []);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sideways scroll');
  console.log(width, 'ok');
}));
await b.close();
