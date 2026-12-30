import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { playShift } from '../scripts/balance.mjs';
import { newGame, step, SEATS, TICK, potholes, endHaggle, endChange, autopilot } from '../sim/game.js';
import { DAYS, newCampaign, settleDay, today, buy, UPGRADES } from '../sim/days.js';
import { stops, stopById, buildings, route, collide, roadAt, edges, nodeAt } from '../sim/city.js';
import { LINES, SHOUTS, OWNER, ownerClip, ASKS, askClip } from '../sim/riders.js';

test('the town: every stop has its landmark, can be reached, and stands clear', () => {
  for (const s of stops) {
    assert.ok(buildings.some((b) => b.stop === s.id), s.id);
    assert.ok(roadAt(s.road.x, s.road.z).over < 0);
    for (const o of stops) if (o !== s) assert.ok(route(s, o, { dirt: false }).length > 50);
  }
  for (const e of edges) for (const [x, z] of e.pts) assert.equal(collide(x, z, 1), null, `${e.a}${e.b}`);
  assert.ok(potholes.length > 20);
});
test('the same seed plays the same shift', () => {
  const a = playShift({ seed: 4, day: DAYS[0] }), b = playShift({ seed: 4, day: DAYS[0] });
  assert.deepEqual([a.cash, a.delivered, a.kombi.x], [b.cash, b.delivered, b.kombi.x]);
});
test('the clock waits while somebody argues', () => {
  const g = newGame({ seed: 1 });
  g.started = true;
  g.haggle = { persona: 'gogo' };
  step(g, {}, TICK);
  assert.equal(g.t, 0);
});
test('the week: targets, savings, garage, three misses and you are out', () => {
  const c = newCampaign();
  const g = { ...playShift({ seed: 1, day: today(c) }), cash: 12 };
  const r = settleDay(c, g);
  assert.ok(r.met && c.savings === 12 - DAYS[0].target && c.day === 1);
  assert.ok(buy(c, 'hooter') && c.up.hooter === 1);
  assert.equal(buy(c, 'nothing'), false);
  for (let i = 0; i < 3; i++) settleDay(c, { ...g, cash: 0 });
  assert.equal(c.over, 'fired');
  assert.ok(UPGRADES.every((u) => u.prices.length === 3));
});
test('every spoken line has its recording, and the music its loops', () => {
  const need = [];
  for (const w in LINES) for (const m in LINES[w]) LINES[w][m].forEach((_, i) => need.push(`ride/${w}-${m}-${i}`));
  for (const w in ASKS) for (const k in ASKS[w]) need.push(askClip(w, k));
  for (const w in SHOUTS) SHOUTS[w].forEach((_, i) => need.push(`ride/${w}-${i}`));
  for (const k in OWNER) [].concat(OWNER[k]).forEach((_, i) => need.push(ownerClip(k, i)));
  for (const f of need) assert.ok(existsSync(new URL(`../web/public/audio/voice/${f}.mp3`, import.meta.url)), f);
  const m = JSON.parse(readFileSync(new URL('../web/public/audio/music/manifest.json', import.meta.url)));
  for (const t of [m.title, ...m.drive, ...m.derby]) assert.ok(t.loopEnd > t.loopStart && existsSync(new URL(`../web/public/audio/music/${t.file}`, import.meta.url)));
});

test('nobody walks through the kombi, getting on or off', () => {
  for (const [seed, day] of [[9, 0], [4, 1], [3, 3]]) {
    const g = newGame({ seed, day: DAYS[day] });
    g.started = true;
    let inside = 0, seen = 0;
    while (!g.over && g.t < 75) {
      if (g.haggle) (g.haggle.result = { deal: true, price: g.haggle.last }), endHaggle(g);
      if (g.change) endChange(g, g.change.right);
      step(g, autopilot(g), 1 / 60);
      const k = g.kombi, s = Math.sin(k.heading), c = Math.cos(k.heading);
      if (k.speed > 0.3) continue;
      for (const r of [...g.leaving, ...g.waiting]) {
        const l = (r.x - k.x) * c - (r.z - k.z) * s, f = (r.x - k.x) * s + (r.z - k.z) * c;
        seen++;
        if (Math.abs(l) < 0.95 && Math.abs(f) < 2.6) inside++;
      }
    }
    assert.ok(seen > 100 && !inside, `seed ${seed}: ${inside} of ${seen}`);
  }
});

test('with only the pedal held, the kombi keeps left and stays on the road until the street ends', () => {
  const g = newGame({ seed: 9, day: DAYS[0] });
  g.started = true;
  g.waiting.length = 0;
  let wrong = 0, n = 0;
  while (g.t < 9) {
    if (g.haggle) (g.haggle.result = { deal: false }), endHaggle(g);
    step(g, { throttle: 1, steer: 0, handbrake: false }, 1 / 60);
    const k = g.kombi, r = roadAt(k.x, k.z);
    assert.ok(k.road, `off the road at ${g.t.toFixed(1)} s`);
    const e = edges[r.edge], left = (k.x - r.x) * Math.cos(k.heading) - (k.z - r.z) * Math.sin(k.heading);
    if (g.t > 3) n++, (wrong += left < 0.5 && !nodeAt(k.x, k.z, 16) ? 1 : 0);
  }
  assert.ok(wrong < n * 0.2, `${wrong} of ${n} ticks on the wrong side`);
});

// a new driver: pedal down, hands off the wheel, letting go near the ring
function novice(seed, day, help = true) {
  const g = newGame({ seed, day });
  g.started = true;
  while (!g.over) {
    if (g.haggle) { g.haggle.result = { deal: false }; endHaggle(g); continue; }
    if (g.change) endChange(g, g.change.right);
    const k = g.kombi, s = stopById[g.nav.stop].road;
    const busy = g.at && (g.aboard.some((r) => r.to === g.at) || (g.aboard.length < SEATS && g.waiting.some((r) => r.from === g.at)));
    const near = !g.at && Math.hypot(s.x - k.x, s.z - k.z) < k.speed ** 2 / 30 + 8;
    step(g, { throttle: busy || near ? 0 : 1, steer: 0, handbrake: false, help }, 1 / 60);
  }
  return g;
}
test('steering help takes a hands-off driver round the corners and into the ring', () => {
  for (const seed of [1, 2, 3]) {
    const g = novice(seed, DAYS[0]);
    assert.ok(g.delivered >= 6, `seed ${seed}: ${g.delivered} dropped off`);
  }
  assert.ok(novice(1, DAYS[0], false).delivered < 3, 'without help the wheel is yours');
});
test('your own steering always wins over the help', () => {
  const turn = (help) => {
    const g = newGame({ seed: 4, day: DAYS[0] });
    g.started = true;
    for (let i = 0; i < 90 && !g.haggle; i++) step(g, { throttle: 1, steer: i > 30 ? 0.6 : 0.05, handbrake: false, help }, 1 / 60);
    return g.kombi.heading;
  };
  assert.equal(turn(true), turn(false));
});
test('wedged against a house, the kombi is back on the road in about two seconds, and only then', () => {
  const g = newGame({ seed: 3, day: DAYS[0] });
  g.started = true;
  const behind = (q) => ({ x: q.x - Math.sin(q.heading) * (q.d / 2 + 2.8), z: q.z - Math.cos(q.heading) * (q.d / 2 + 2.8) });
  const b = buildings.find((q) => { const p = behind(q), r = roadAt(p.x, p.z); return !q.stop && !collide(p.x, p.z, 1) && (!r || r.over > 3); });
  Object.assign(g.kombi, behind(b), { heading: b.heading, vx: 0, vz: 0 });
  const from = g.t;
  let back = 0;
  while (!back && g.t < from + 7) {
    step(g, { throttle: 1, steer: 0, handbrake: false, help: true }, 1 / 60);
    if (g.events.some((e) => e.kind === 'rescue')) back = g.t - from;
  }
  assert.ok(back > 1.2 && back < 6.5, `after ${back.toFixed(1)} s`);
  assert.ok(roadAt(g.kombi.x, g.kombi.z).over < 0);
});
test('the first bump of the week costs nothing, the next one does', () => {
  const g = novice(2, DAYS[0]);
  const hits = g.events.filter((e) => e.kind === 'crash');
  assert.ok(hits.filter((e) => e.free).length <= 1);
  assert.ok(novice(2, DAYS[1]).events.every((e) => !e.free));
});
