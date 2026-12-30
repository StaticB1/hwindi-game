// Plays the end of the week in a real browser, for each result, with keyboard, mouse and touch at laptop and phone size, then checks every
// screen between shifts. It presses only what a person could see and reach: nothing here scrolls a button into view for it.
// Usage: PLAYWRIGHT=<path to playwright> node scripts/screens.mjs [part, such as 1/4] [url]
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright').then((m) => (m.chromium ? m : m.default));
const [part = '1/1', url] = process.argv.slice(2);
const [nth, of] = part.split('/').map(Number);
let base = url, server;
if (!base) {
  const { createServer } = await import('vite');
  server = await createServer({ configFile: new URL('../vite.config.js', import.meta.url).pathname, root: new URL('../web', import.meta.url).pathname, server: { host: '127.0.0.1', port: 0 }, optimizeDeps: { include: ['three'] }, cacheDir: `/tmp/hwindi-vite-${process.pid}`, logLevel: 'error' });
  await server.listen();
  base = server.resolvedUrls.local[0];
}
const SHOTS = process.env.SHOTS;
const laptop = [1366, 625], small = [1280, 600], upright = [390, 664], sideways = [844, 390], tiny = [667, 320];
const runs = [
  ['week', 'mouse', laptop], ['king', 'key', laptop], ['fired', 'mouse', small], ['week', 'key', small],
  ['week', 'touch', upright], ['week', 'touch', sideways], ['king', 'touch', tiny], ['fired', 'touch', sideways],
].filter((_, i) => i % of === nth - 1);
const DAY = ['mon', 'tue', 'wed', 'thu', 'fri'];
let failed = 0;
const browser = await chromium.launch({ args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });

for (const [over, how, [width, height]] of runs) {
  const name = `${over}, ${how}, ${width}x${height}`, touch = how === 'touch';
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const p = await context.newPage(), errors = [];
  const bad = (what) => { failed++; console.log(`FAIL ${name}: ${what}`); };
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/api/**', (r) => r.abort());
  // Saturday, with five days behind us
  await p.addInitScript((week) => { if (!sessionStorage.done) { sessionStorage.done = 1; localStorage.setItem('hwindi-3d:week', JSON.stringify(week)); } }, {
    day: 5, savings: 4, up: {}, strikes: over === 'fired' ? 2 : 0, memory: {}, over: null, log: DAY.map((day, i) => ({ day, cash: 12, met: over !== 'fired' || i > 1, delivered: 9 })),
  });
  await p.goto(base);
  await p.waitForFunction(() => window.hwindi, null, { timeout: 60000 });
  const where = () => p.evaluate(() => document.querySelector('#ui').className.trim());
  const press = async (id) => {
    await p.waitForTimeout(350);
    const at = await p.evaluate((id) => {
      const b = document.querySelector(`#ui [data-do="${id}"]`);
      if (!b) return null;
      const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      return { x, y, seen: r.left > -12 && r.right < innerWidth + 12 && r.top >= 0 && r.bottom <= innerHeight, hit: b.contains(document.elementFromPoint(x, y)) };
    }, id);
    if (!at) return bad(`no "${id}" on ${await where()}`);
    if (!at.seen || !at.hit) { bad(`"${id}" cannot be seen and pressed on ${await where()} (${Math.round(at.x)}, ${Math.round(at.y)})`); return; }
    if (how === 'key') {
      for (let i = 0; i < 12 && (await p.evaluate(() => document.activeElement?.dataset?.do)) !== id; i++) await p.keyboard.press('ArrowDown');
      await p.keyboard.press('Enter');
    } else if (touch) await p.touchscreen.tap(at.x, at.y);
    else await p.mouse.click(at.x, at.y);
    await p.waitForTimeout(250);
  };
  const expect = async (screen) => { const now = await where(); if (!now.includes(screen)) bad(`expected ${screen}, got ${now}`); };
  for (const [id, screen] of [['garage', 'garage'], ['week', 'week'], ['start', 'hud']]) await press(id), await expect(screen);
  if (how === 'key') await p.keyboard.down('ArrowUp'); // still driving when the clock runs out
  await p.evaluate((over) => {
    const g = hwindi.game;
    g.waiting.length = g.named.length = 0;
    if (over !== 'fired') g.cash = 40;
    if (over === 'king') g.delivered = 99;
    g.t = 179;
  }, over);
  await p.waitForFunction(() => hwindi.game.over, null, { timeout: 30000 }).catch(() => bad('the shift never ended'));
  if (how === 'key') await p.keyboard.up('ArrowUp');
  await expect('summary');
  await press('ending');
  await expect('ending');
  if ((await p.evaluate(() => hwindi.campaign.over)) !== over) bad('another result');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/end-${name.replaceAll(', ', '-')}.png` });
  await press('new');
  await expect('hud');
  const t = await p.evaluate(() => hwindi.game.t);
  await p.waitForTimeout(1500);
  if (!((await p.evaluate(() => hwindi.game.t)) > t)) bad('the clock of the new week stands still');
  for (const e of errors) bad(`page error: ${e}`);
  console.log(`done ${name}`);
  await context.close();
}

// every screen between shifts: the button that leads on is in view at once, and nothing hangs over the side
const sizes = [laptop, small, [1920, 950], upright, [360, 560], sideways, tiny].filter((_, i) => i % of === nth - 1);
const page = await browser.newPage();
page.on('pageerror', (e) => { failed++; console.log('FAIL page error', e.message); });
await page.goto(`${base}?film=1`);
await page.waitForFunction(() => window.hwindi);
for (const screen of ['summary', 'garage', 'week', 'king', 'week-end', 'fired', 'pause']) {
  await page.evaluate((s) => { hwindi.show(s); hwindi.frame(0.4); }, screen); // the card has slid in
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const wrong = await page.evaluate(() => {
      const ui = document.querySelector('#ui'), out = [];
      ui.scrollTop = 0;
      if (ui.scrollWidth > ui.clientWidth + 12) out.push(`${ui.scrollWidth - ui.clientWidth} px too wide`);
      const r = ui.querySelector('.primary').getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight) out.push('the main button is out of view');
      ui.scrollTop = 1e5;
      for (const b of ui.querySelectorAll('[data-do]')) { const q = b.getBoundingClientRect(); if (q.right > innerWidth + 12 || q.left < -12 || q.bottom > innerHeight + 1) out.push(`${b.dataset.do} cannot be reached`); }
      ui.scrollTop = 0;
      return out;
    });
    for (const w of wrong) { failed++; console.log(`FAIL ${screen} ${width}x${height}: ${w}`); }
  }
}
await browser.close();
await server?.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
