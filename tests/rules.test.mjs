// Bot rounds: a scripted driver plays seeded rounds; checks the rules hold.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newGame, step, serveStop, STOPS, SEATS, ROUND_SECONDS, onRoad, stopAt } from '../public/src/game.js';

// Drive toward a point along the road grid: first along the current road, then turn.
function towards(k, tx, ty) {
  const dx = tx - k.x;
  const dy = ty - k.y;
  const onH = onRoad(k.x, k.y) && [100, 300, 500].some((y) => Math.abs(k.y - y) < 22);
  const onV = [120, 360, 600, 840].some((x) => Math.abs(k.x - x) < 22);
  const inp = { up: false, down: false, left: false, right: false };
  if (Math.abs(dx) > 8 && onH) inp[dx > 0 ? 'right' : 'left'] = true;
  else if (Math.abs(dy) > 8 && onV) inp[dy > 0 ? 'down' : 'up'] = true;
  else if (Math.abs(dx) > 8) inp[dx > 0 ? 'right' : 'left'] = true;
  else if (Math.abs(dy) > 8) inp[dy > 0 ? 'down' : 'up'] = true;
  return inp;
}

function playRound(seed) {
  const g = newGame(seed);
  g.started = true;
  let target = 0;
  const dt = 1 / 30;
  while (!g.over) {
    const s = STOPS[target];
    const k = g.kombi;
    const near = Math.hypot(s.x - k.x, s.y - k.y) < 20;
    if (near) {
      k.vx *= 0.5;
      k.vy *= 0.5;
      if (serveStop(g)) target = (target + 1) % STOPS.length;
      step(g, {}, dt);
    } else {
      step(g, towards(k, s.x, s.y), dt);
    }
    assert.ok(onRoad(k.x, k.y), `kombi off road at ${k.x},${k.y} seed ${seed}`);
    assert.ok(g.aboard.length <= SEATS);
  }
  return g;
}

test('stops sit on roads', () => {
  for (const s of STOPS) assert.ok(onRoad(s.x, s.y), s.id);
});

test('a round ends at the clock and the bot earns fares', () => {
  let total = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const g = playRound(seed);
    assert.equal(g.t, ROUND_SECONDS);
    total += g.cash;
  }
  assert.ok(total > 0, 'bot earned nothing in 20 rounds');
});

test('same seed, same round', () => {
  assert.equal(playRound(7).cash, playRound(7).cash);
});

test('cannot load while moving fast', () => {
  const g = newGame(3);
  g.started = true;
  g.kombi.vx = 200;
  assert.equal(serveStop(g), null);
  assert.ok(stopAt(120, 100));
});
