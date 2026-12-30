// The body, the tyres, traffic with weight, loose things, style runs, races and what the regulars ask for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, step, TICK, endHaggle, hoot } from '../sim/game.js';
import { makeKombi, driveKombi, BASE } from '../sim/vehicle.js';
import { edges, along, heightAt, stopById, HUMPS, roadAt, RAIL_Y } from '../sim/city.js';
import { DAYS } from '../sim/days.js';
import { ASKS } from '../sim/riders.js';

const rail = edges.find((e) => e.a === 'N3' && e.b === 'M3');
const avenue = edges.find((e) => e.a === 'M2' && e.b === 'M3');
function roll(e, s, v, seconds, input, event = {}, watch) {
  const p = along(e, s), h = Math.atan2(p.fx, p.fz), k = makeKombi(p.x, p.z, h);
  Object.assign(k, { vx: Math.sin(h) * v, vz: Math.cos(h) * v });
  for (let i = 0; i < seconds * 60; i++) driveKombi(k, typeof input === 'function' ? input(i / 60, k) : input, TICK, BASE, event), watch && watch(k);
  return k;
}
function empty(seed = 3) {
  const g = newGame({ seed, day: DAYS[1] });
  g.started = true;
  g.waiting.length = g.cars.length = 0;
  g.named = [];
  g.spawnIn = 1e9;
  g.loose = [];
  return g;
}

test('fast over the railway the kombi flies and lands; slowly it only climbs', () => {
  const most = (v, throttle) => { let air = 0, end; end = roll(rail, rail.rail.s - 20, v, 2, { throttle, steer: 0 }, {}, (k) => (air = Math.max(air, k.air))); assert.ok(end.air === 0 && Math.abs(end.heave) < 0.2); return air; };
  assert.ok(most(20, 0.8) > 0.4);
  assert.ok(most(5, 0) < 0.12);
  assert.ok(Math.abs(heightAt(rail.rail.x, rail.rail.z) - RAIL_Y) < 1e-6 && HUMPS.length >= 6);
});
test('the body leans out of a bend, dips under the brakes, and leans more when full', () => {
  const right = (load) => roll(avenue, 20, 15, 0.8, { throttle: 0.5, steer: 0.5 }, { load });
  assert.ok(right(0).yaw < 0 && right(0).roll < -0.03, 'turning right, the left side goes down');
  assert.ok(right(14).roll < right(0).roll);
  assert.ok(roll(avenue, 20, 18, 0.5, { throttle: -1, steer: 0 }).pitch > 0.03);
});
test('a full kombi pulls away slower, and the handbrake lets the tail out', () => {
  const go = (load) => roll(avenue, 20, 0, 3, { throttle: 1, steer: 0 }, { load }).speed;
  assert.ok(go(14) < go(0) - 0.8);
  const spin = roll(avenue, 20, 17, 0.7, { throttle: 0.9, steer: 1, handbrake: true });
  assert.ok(spin.sliding && spin.drift > 0.8 && spin.speed < 17);
  assert.ok(!roll(avenue, 20, 12, 0.7, { throttle: 0.4, steer: 0.4 }).sliding);
});
test('a car that is hit is thrown, then finds its lane again', () => {
  const g = newGame({ seed: 5, day: DAYS[0] });
  g.started = true;
  g.waiting.length = 0;
  const c = g.cars.find((a) => a.kind !== 'truck' && !a.turn && a.s > 40 && edges[a.edge].length - a.s > 60);
  const e = edges[c.edge], s = Math.sin(c.heading), z = Math.cos(c.heading);
  Object.assign(g.kombi, { x: c.x - s * 7, z: c.z - z * 7, heading: c.heading, vx: s * 20, vz: z * 20 });
  let far = 0;
  for (let i = 0; i < 60 * 14; i++) {
    if (g.haggle) (g.haggle.result = { deal: false }), endHaggle(g);
    step(g, i < 40 ? { throttle: 1, steer: 0 } : { throttle: -1, steer: 0 }, TICK);
    far = Math.max(far, Math.hypot(c.px, c.pz));
  }
  assert.ok(g.events.some((x) => x.kind === 'crash'), 'hit');
  assert.ok(far > 0.8, `thrown ${far.toFixed(2)} m`);
  assert.ok(Math.hypot(c.px, c.pz) < 0.3 && Math.abs(roadAt(c.x, c.z).over + edges[roadAt(c.x, c.z).edge].width / 2) < 9 && e);
});
test('a rival hit while it loads is pushed too, and comes back', () => {
  const g = empty();
  const r = g.rivals[0], s = Math.sin(r.heading), c = Math.cos(r.heading);
  r.wait = 6;
  r.shove(s * 5, c * 5, 0.5);
  const from = { x: r.x, z: r.z };
  let far = 0;
  for (let i = 0; i < 330; i++) step(g, { throttle: 0, steer: 0, handbrake: true }, TICK), (far = Math.max(far, Math.hypot(r.x - from.x, r.z - from.z)));
  assert.ok(far > 0.7 && Math.hypot(r.x - from.x, r.z - from.z) < 0.3, `${far}`);
});
test('loose things fly, come to rest above the ground, and count once', () => {
  const g = newGame({ seed: 2, day: DAYS[1] });
  g.started = true;
  g.waiting.length = g.cars.length = 0;
  const o = g.loose.find((q) => q.kind === 'crate'), r = roadAt(o.x, o.z), p = along(edges[r.edge], r.s), h = Math.atan2(p.fx, p.fz); // along the kerb
  Object.assign(g.kombi, { x: o.x - Math.sin(h) * 5, z: o.z - Math.cos(h) * 5, heading: h, vx: Math.sin(h) * 14, vz: Math.cos(h) * 14 });
  const from = { x: o.x, z: o.z };
  for (let i = 0; i < 600; i++) step(g, { throttle: i < 30 ? 0.5 : -1, steer: 0 }, TICK);
  assert.ok(Math.hypot(o.x - from.x, o.z - from.z) > 1.5 && o.y > 0.1 && o.y < 1.2 && !o.moving, JSON.stringify(o));
  assert.ok(g.events.some((e) => e.kind === 'smash'));
  assert.ok(g.events.filter((e) => e.kind === 'smash').length <= g.loose.filter((q) => q.hit).length);
});
test('a style run is banked after calm seconds and lost in a crash', () => {
  const g = empty();
  const p = along(rail, rail.rail.s - 22), h = Math.atan2(p.fx, p.fz);
  Object.assign(g.kombi, { x: p.x, z: p.z, heading: h, vx: Math.sin(h) * 20, vz: Math.cos(h) * 20 });
  for (let i = 0; i < 60 * 2 && !g.combo; i++) step(g, { throttle: 0.6, steer: 0 }, TICK);
  assert.equal(g.combo?.last, 'air');
  for (let i = 0; i < 60 * 5 && g.combo; i++) step(g, { throttle: -0.4, steer: 0 }, TICK);
  assert.ok(g.events.some((e) => e.kind === 'bank' && e.points > 10));
});
test('first to the queue wins the race', () => {
  const g = empty();
  g.race = { rival: 'fast', name: 'Fast Lane', stop: 'market', you: 5, them: 60 };
  g.raceAt = 1e9;
  const s = stopById.market;
  Object.assign(g.kombi, { x: s.road.x, z: s.road.z, vx: 0, vz: 0 });
  const cash = g.cash;
  for (let i = 0; i < 20; i++) step(g, { throttle: 0, steer: 0 }, TICK);
  assert.ok(g.events.some((e) => e.kind === 'racewon') && g.cash > cash && !g.race);
});
test('a regular asks for something, and pays when it is done', () => {
  const g = newGame({ seed: 9, day: DAYS[0] });
  g.started = true;
  const r = g.waiting.find((x) => x.persona);
  g.waiting.splice(g.waiting.indexOf(r), 1);
  r.boardedAt = 0;
  g.aboard.push(r);
  g.haggle = { pid: r.id, persona: r.persona, budget: 1, result: { deal: true, price: 0.5 } };
  endHaggle(g);
  assert.equal(g.ask.text, ASKS[r.persona].gentle);
  assert.equal(r.persona, 'gogo');
  // an easy ride to her stop
  const s = stopById[r.to];
  Object.assign(g.kombi, { x: s.road.x, z: s.road.z, vx: 0, vz: 0 });
  for (let i = 0; i < 90 && g.ask; i++) step(g, { throttle: 0, steer: 0 }, TICK);
  assert.ok(g.events.some((e) => e.kind === 'askdone' && e.rider === r));
  hoot(g);
});
test('pulling away, the way leads on and not back to the stop just left', () => {
  const g = newGame({ seed: 9, day: DAYS[0] });
  g.started = true;
  const s = stopById.rank;
  Object.assign(g.kombi, { x: s.road.x, z: s.road.z });
  for (let i = 0; i < 60 && !g.haggle; i++) step(g, {}, TICK);
  if (g.haggle) (g.haggle.result = { deal: false }), endHaggle(g);
  for (let i = 0; i < 200; i++) {
    if (g.haggle) (g.haggle.result = { deal: false }), endHaggle(g);
    step(g, { throttle: 1, steer: 0 }, TICK);
    if (!g.at && g.t > 1.5) assert.notEqual(g.goal, 'rank');
  }
  assert.ok(g.events.some((e) => e.kind === 'depart'));
});
test('pedal held through a ring, the help drives on instead of circling', () => {
  for (const seed of [1, 4, 9]) {
    const g = newGame({ seed, day: DAYS[0] });
    g.started = true;
    g.cars.length = 0;
    const goals = new Set();
    let near = 0, most = 0;
    while (g.t < 45) {
      if (g.haggle) (g.haggle.result = { deal: false }), endHaggle(g);
      step(g, { throttle: 1, steer: 0, help: true }, TICK);
      goals.add(g.goal);
      const q = stopById.rank.road;
      near = Math.hypot(q.x - g.kombi.x, q.z - g.kombi.z) < 24 ? near + TICK : 0;
      most = Math.max(most, near);
    }
    assert.ok(goals.size >= 3 && most < 12, `seed ${seed}: ${goals.size} goals, ${most.toFixed(0)} s round the Rank`);
  }
});
