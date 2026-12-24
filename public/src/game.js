// Hwindi game rules, with no drawing, so tests and bots can run them in Node.
// The city, its stops and its people are invented for this game.
import { makeHaggler, moodAfter } from './haggle.js';
import { makeChange, settleChange, CHANGE_CHANCE, CHANGE_MAX } from './change.js';
import { makeRivals, stepRivals } from './rivals.js';
import { makeTraffic, stepTraffic, carHit } from './traffic.js';
import { EVENTS, CHECK_SPEED, FINE } from './events.js';

export const W = 960;
export const H = 600;
export const ROAD = 44; // road width in pixels
export const ROADS_X = [120, 360, 600, 840];
export const ROADS_Y = [100, 300, 500];
export const SEATS = 14;
export const ROUND_SECONDS = 180;
export const STOP_RADIUS = 34;

export const STOPS = [
  { id: 'rank', name: 'Rank', x: 120, y: 100 },
  { id: 'market', name: 'Market', x: 600, y: 100 },
  { id: 'clinic', name: 'Clinic', x: 840, y: 300 },
  { id: 'college', name: 'College', x: 360, y: 300 },
  { id: 'flats', name: 'Flats', x: 120, y: 500 },
  { id: 'mall', name: 'Mall', x: 600, y: 500 },
  { id: 'depot', name: 'Depot', x: 840, y: 100 },
  { id: 'church', name: 'Church', x: 360, y: 500 },
];

// Small seeded random generator (mulberry32), so a round can be replayed.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function onRoad(x, y) {
  const half = ROAD / 2;
  if (x < half || x > W - half || y < half || y > H - half) return false;
  return ROADS_X.some((rx) => Math.abs(x - rx) <= half) || ROADS_Y.some((ry) => Math.abs(y - ry) <= half);
}

// memory: how each named passenger was treated on earlier shifts (haggle.js); this shift adds to it.
export function newGame(seed = 1, event = EVENTS[0], memory = {}) {
  const road = rng(seed + 7919); // the traffic's own luck
  const g = {
    seed,
    rand: rng(seed),
    t: 0,
    over: false,
    started: false,
    kombi: { x: 120, y: 100, vx: 0, vy: 0, dir: 0 },
    aboard: [], // passengers in seats
    waiting: Object.fromEntries(STOPS.map((s) => [s.id, []])),
    cash: 0,
    delivered: 0,
    ratings: [],
    nextSpawn: 0,
    events: [], // what happened, for the screen and the voice later
    pid: 0,
    haggle: null, // an open fare argument; the clock stops while it is on
    haggles: 0,
    change: null, // a passenger waiting for change; the clock keeps running, the kombi stands
    changes: 0,
    rivals: makeRivals(),
    road,
    cars: makeTraffic(road, ROADS_X, ROADS_Y),
    event, // today's route event
    fined: 0,
    bumped: 0, // no second bump before this time
    inZone: false,
    memory: { ...memory },
  };
  // The shift opens on a busy street: two people at the Rank, where you start, and three elsewhere.
  for (const at of ['rank', 'rank', null, null, null]) spawn(g, at);
  return g;
}

const PATIENCE = [25, 45]; // seconds a waiting passenger waits before walking off
const RIDE_PATIENCE = 60; // seconds before a rider is unhappy

function spawn(g, at = null) {
  const from = at ? STOPS.find((s) => s.id === at) : STOPS[Math.floor(g.rand() * STOPS.length)];
  let to = from;
  if (g.event.busy && g.rand() < 0.45) to = STOPS.find((s) => s.id === g.event.busy);
  while (to.id === from.id) to = STOPS[Math.floor(g.rand() * STOPS.length)];
  const fare = g.rand() < 0.25 ? 0.5 : 1; // short trips and students pay less
  g.waiting[from.id].push({
    id: ++g.pid,
    from: from.id,
    to: to.id,
    fare,
    patience: (PATIENCE[0] + g.rand() * (PATIENCE[1] - PATIENCE[0])) * (g.event.patience || 1),
    boardedAt: null,
  });
}

export function rating(g) {
  if (!g.ratings.length) return 5;
  return g.ratings.reduce((a, b) => a + b, 0) / g.ratings.length;
}

// The shift's score: money counts, but only as far as passengers would ride with you again.
export const score = (g) => Math.round(g.cash * 20 * rating(g));

export const HAGGLE_CHANCE = 0.35; // share of loadings where one passenger argues the fare
export const HAGGLE_MAX = 6; // at most this many arguments a shift

// Settle an open haggle (see haggle.js applyReply): a deal sets the fare, a walk-off empties the seat.
export function endHaggle(g) {
  const h = g.haggle;
  if (!h) return;
  const mood = moodAfter(h);
  if (mood && h.persona) g.memory[h.persona] = mood;
  const p = g.aboard.find((x) => x.id === h.pid);
  if (p && h.result && h.result.deal) {
    p.fare = h.result.price;
    p.haggled = true;
    g.events.push({ t: g.t, kind: 'deal', pid: p.id, price: p.fare });
  } else if (p) {
    g.aboard = g.aboard.filter((x) => x.id !== p.id);
    g.ratings.push(2);
    g.events.push({ t: g.t, kind: 'gotoff', pid: p.id });
  }
  g.haggle = null;
}

// Give change: given is the ZiG handed over, or null when the player was too slow.
export function endChange(g, given) {
  const c = g.change;
  if (!c) return null;
  const r = settleChange(c, given);
  g.cash = Math.max(0, g.cash + r.cash);
  g.ratings.push(r.rating);
  g.events.push({ t: g.t, kind: 'change', how: r.kind, pid: c.pid });
  g.change = null;
  return r;
}

export function stopAt(x, y) {
  return STOPS.find((s) => Math.hypot(s.x - x, s.y - y) <= STOP_RADIUS) || null;
}

// Load and unload at the stop the kombi is on. Returns what changed.
export function serveStop(g) {
  const k = g.kombi;
  if (g.haggle || g.change) return null; // finish with this passenger first
  if (Math.hypot(k.vx, k.vy) > 20) return null; // must slow down first
  const s = stopAt(k.x, k.y);
  if (!s) return null;
  const off = g.aboard.filter((p) => p.to === s.id);
  g.aboard = g.aboard.filter((p) => p.to !== s.id);
  for (const p of off) {
    g.cash += p.fare;
    g.delivered += 1;
    const ride = g.t - p.boardedAt;
    g.ratings.push(ride <= RIDE_PATIENCE ? 5 : ride <= RIDE_PATIENCE * 1.5 ? 4 : 2);
  }
  const room = SEATS - g.aboard.length;
  const on = g.waiting[s.id].splice(0, room);
  for (const p of on) p.boardedAt = g.t;
  g.aboard.push(...on);
  // the first loading of a shift always brings an argument: it is the heart of the game
  if (on.length && g.haggles < HAGGLE_MAX && (!g.haggles || g.rand() < HAGGLE_CHANCE)) {
    const p = on[Math.floor(g.rand() * on.length)];
    g.haggle = { pid: p.id, to: p.to, ...makeHaggler(g.rand, p.fare, g.memory) };
    g.haggles += 1;
  }
  if (off.length && !g.haggle && g.changes < CHANGE_MAX && g.rand() < CHANGE_CHANCE) {
    g.change = makeChange(g.rand, off[Math.floor(g.rand() * off.length)]);
    g.changes += 1;
  }
  if (off.length || on.length) g.events.push({ t: g.t, kind: 'stop', stop: s.id, off: off.length, on: on.length });
  return { stop: s, off, on };
}

// Speed settles where the push equals the drag: ACCEL / DRAG, about 131 pixels a second on a dry road.
const ACCEL = 420;
const DRAG = 3.2;

// input: { up, down, left, right } booleans. dt in seconds.
export function step(g, input, dt) {
  if (!g.started || g.over || g.haggle) return;
  g.t += dt;
  if (g.t >= ROUND_SECONDS) {
    g.t = ROUND_SECONDS;
    g.change = null;
    g.over = true;
    g.events.push({ t: g.t, kind: 'end' });
    return;
  }
  // passengers
  g.nextSpawn -= dt;
  while (g.nextSpawn <= 0) {
    spawn(g);
    g.nextSpawn += 1.2 + g.rand() * 1.6;
  }
  for (const s of STOPS) {
    const q = g.waiting[s.id];
    for (const p of q) p.patience -= dt;
    const left = q.filter((p) => p.patience <= 0);
    if (left.length) {
      g.waiting[s.id] = q.filter((p) => p.patience > 0);
      for (let i = 0; i < left.length; i++) g.ratings.push(3);
      g.events.push({ t: g.t, kind: 'walked', stop: s.id, n: left.length });
    }
  }
  const k = g.kombi;
  const here = stopAt(k.x, k.y);
  stepRivals(g, STOPS, here && here.id, dt);
  stepTraffic(g.cars, k, g.road, ROADS_X, ROADS_Y, dt);
  if (g.change) {
    g.change.left -= dt;
    if (g.change.left <= 0) endChange(g, null);
    k.vx = k.vy = 0;
    return;
  }
  // driving
  const drag = g.event.drag || DRAG;
  const accel = g.event.accel || ACCEL;
  const ax = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const ay = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  k.vx += ax * accel * dt - k.vx * drag * dt;
  k.vy += ay * accel * dt - k.vy * drag * dt;
  const sp = Math.hypot(k.vx, k.vy);
  const nx = k.x + k.vx * dt;
  const ny = k.y + k.vy * dt;
  if (onRoad(nx, ny)) {
    k.x = nx;
    k.y = ny;
  } else if (onRoad(nx, k.y)) {
    k.x = nx;
    k.vy = 0;
  } else if (onRoad(k.x, ny)) {
    k.y = ny;
    k.vx = 0;
  } else {
    k.vx = 0;
    k.vy = 0;
  }
  // hitting a car or a moving rival throws you back, holds them up, and your riders feel it; parked rivals you can pass
  if (g.t > g.bumped && sp > 40) {
    const r = g.rivals.find((o) => o.wait <= 0 && o.to && Math.hypot(o.x - k.x, o.y - k.y) < 24);
    const c = r ? null : carHit(g.cars, k);
    const o = r || c;
    if (o) {
      const d = Math.hypot(k.x - o.x, k.y - o.y) || 1;
      k.vx = ((k.x - o.x) / d) * 110;
      k.vy = ((k.y - o.y) / d) * 110;
      if (r) r.wait = 1.5;
      g.bumped = g.t + 2;
      if (g.aboard.length) g.ratings.push(3);
      g.events.push({ t: g.t, kind: 'bump', name: r ? r.name : 'a car', riders: g.aboard.length });
    }
  }
  if (sp > 5) k.dir = Math.atan2(k.vy, k.vx);
  // the roadside check: one fine each time you pass through it too fast
  const z = g.event.zone;
  if (z) {
    const inside = Math.hypot(k.x - z.x, k.y - z.y) <= z.r;
    if (!inside) g.inZone = false;
    else if (!g.inZone && Math.hypot(k.vx, k.vy) > CHECK_SPEED) {
      g.inZone = true;
      g.fined += 1;
      g.cash = Math.max(0, g.cash - FINE);
      g.events.push({ t: g.t, kind: 'fine' });
    }
  }
}
