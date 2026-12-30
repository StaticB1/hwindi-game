// Hwindi: the shift. All the rules, no drawing. The screen reads this object and calls the functions below; it never changes it itself.
import { rng, clamp, wrap } from './rng.js';
import { stops, stopById, edges, along, route, roadAt, nodeAt, nodes, STOP_RADIUS, RAIL_Z, HUMPS } from './city.js';
import { makeKombi, driveKombi, knock } from './vehicle.js';
import { makeCars, makeRivals, makeWalkers, makeGoats, stepAgents, trainAt, robotAt, axisOf } from './agents.js';
import { makeLoose, stepLoose } from './loose.js';
import { makeRider, lineFor, KIND, SHOUTS, ASKS, askClip } from './riders.js';
import { makeHaggler, moodAfter, PERSONAS, remember } from './haggle.js';
import { makeChange, settleChange } from './change.js';
import { DAYS, SHIFT_SECONDS, carWith } from './days.js';

export const SEATS = 14;
export const TICK = 1 / 60;
const HAGGLES = 4, CHANGES = 6;
const CHECK_SPEED = 6, FINE = 2;

const routeLen = {};
export function stopDistance(a, b) {
  const k = a < b ? a + b : b + a;
  return (routeLen[k] ??= route(stopById[a], stopById[b], { dirt: false }).length);
}

function makePotholes() {
  const r = rng(77), out = [];
  for (const e of edges) {
    const n = e.kind === 'avenue' ? 1 : e.kind === 'street' ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const s = 22 + r() * (e.length - 44), p = along(e, s), off = (r() < 0.5 ? -1 : 1) * (e.lane + (r() - 0.5) * 1.6);
      if (stops.some((q) => Math.hypot(q.road.x - p.x, q.road.z - p.z) < 16) || (e.water && Math.abs(e.water.s - s) < 18)) continue;
      out.push({ id: out.length, x: p.x - p.fz * off, z: p.z + p.fx * off, r: 0.75 + r() * 0.5 });
    }
  }
  return out;
}
export const potholes = makePotholes();
// how deep the road is broken under a wheel
const holeGrid = new Map();
for (const h of potholes) for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
  const k = `${Math.floor(h.x / 8) + i},${Math.floor(h.z / 8) + j}`;
  holeGrid.has(k) ? holeGrid.get(k).push(h) : holeGrid.set(k, [h]);
}
function holeDepth(x, z) {
  for (const h of holeGrid.get(`${Math.floor(x / 8)},${Math.floor(z / 8)}`) || []) {
    const d = Math.hypot(h.x - x, h.z - z) / h.r;
    if (d < 1) return 0.13 * (1 - d * d);
  }
  return 0;
}
const checkEdge = edges.find((e) => e.a === 'M3' && e.b === 'M4');
const checkP = along(checkEdge, checkEdge.length * 0.5);
export const CHECKPOINT = { x: checkP.x, z: checkP.z, heading: Math.atan2(checkP.fx, checkP.fz), r: 9, limit: CHECK_SPEED, fine: FINE };

export function newGame({ seed = 1, day = DAYS[0], up = {}, memory = {} } = {}) {
  const rank = stopById.rank, e = edges[rank.edge];
  const at = along(e, rank.s - 46);
  const g = {
    seed, day, event: { wet: Boolean(day.wet), slow: day.slow }, car: carWith(up), rand: rng(seed), luck: rng(seed + 7919),
    t: 0, left: SHIFT_SECONDS, started: false, over: false, events: [], pid: 0,
    kombi: makeKombi(at.x + at.fz * e.lane, at.z - at.fx * e.lane, Math.atan2(at.fx, at.fz)),
    waiting: [], aboard: [], leaving: [],
    cash: 0, tips: 0, delivered: 0, rating: 5, ratings: [], vibe: 20, bestVibe: 20, chain: 0,
    haggle: null, haggles: 0, change: null, changes: 0,
    at: null, doors: 0, nextMove: 0, called: 0, hootAt: -9,
    goal: null, nav: null, navAt: 0, pinned: false,
    cars: [], rivals: [], walkers: [], goats: null, train: null, locks: {}, props: [],
    memory: { ...memory }, spawnIn: 0, named: [], checked: false, hurt: 0, holes: {}, near: {}, stats: { crashes: 0, holes: 0, close: 0, late: 0, fines: 0, reds: 0, longest: 0 },
    nodeIn: null, fastFor: 0,
    loose: makeLoose(), combo: null, ask: null, behind: {}, draft: 0, race: null, raceAt: 12, slideFor: 0, tricks: { best: 0, jumps: 0, longest: 0, races: 0, banked: 0, asks: 0 },
  };
  g.cars = makeCars(g.luck, day.cars || 14).filter((c) => Math.hypot(c.x - g.kombi.x, c.z - g.kombi.z) > 25 && Math.hypot(c.x - rank.x, c.z - rank.z) > 18);
  g.rivals = makeRivals(day.rival || 0);
  g.walkers = makeWalkers(g.luck, 60);
  g.goats = makeGoats(g.luck);
  // who of the named six is about today, and when: the first is waiting at the Rank as you pull in
  const cast = PERSONAS.map((p) => p.id);
  for (let i = cast.length - 1; i > 0; i--) {
    const j = Math.floor(g.rand() * (i + 1));
    [cast[i], cast[j]] = [cast[j], cast[i]];
  }
  if (day.id === 'mon') cast.sort((a, b) => (b === 'gogo') - (a === 'gogo')); // everybody meets Gogo first
  g.named = cast.slice(0, HAGGLES).map((id, i) => ({ id, at: i * 38 }));
  spawn(g, 'rank', null, g.named.shift().id);
  for (const s of ['rank', 'rank', 'rank', 'rank', 'market', 'market', 'market', 'mall', 'mall', 'clinic', 'clinic', 'church', 'church', 'college', 'flats', 'depot', 'stadium', 'heights', 'heights']) spawn(g, s);
  settle(g, true);
  plan(g);
  return g;
}

function spawn(g, from = null, to = null, persona = null) {
  const pick = () => stops[Math.floor(g.rand() * stops.length)];
  let a = from ? stopById[from] : pick();
  if (!from) for (let i = 0; i < 2; i++) { // people gather where the queue is short, so no stop stays empty
    const b = pick();
    if (count(g, b.id) < count(g, a.id)) a = b;
  }
  if (count(g, a.id) >= 9) return null;
  let b = to ? stopById[to] : null;
  if (!b && g.day.busy && a.id !== g.day.busy && g.rand() < 0.4) b = stopById[g.day.busy];
  if (!b) {
    // people at one stop mostly go the same two ways, and mostly not far, so a full kombi empties in handfuls
    const near = stops.filter((x) => x !== a).sort((x, y) => stopDistance(a.id, x.id) - stopDistance(a.id, y.id));
    const turn = Math.floor(g.t / 50) + a.edge;
    b = g.rand() < 0.68 ? near[(turn + (g.rand() < 0.6 ? 0 : 1)) % 4] : near[Math.floor(g.rand() * 7)];
  }
  const r = makeRider(g, a, b, stopDistance(a.id, b.id), persona);
  g.waiting.push(r);
  if (persona) g.events.push({ t: g.t, kind: 'named', rider: r, stop: a.id });
  return r;
}
const count = (g, id) => g.waiting.reduce((n, r) => n + (r.from === id), 0);

// Stand the queues along the kerb.
function settle(g, now = false) {
  const n = {};
  for (const r of g.waiting) {
    const s = stopById[r.from];
    r.slot = n[r.from] = (n[r.from] ?? -1) + 1;
    if (r.state !== 'waiting') continue;
    const k = r.slot - 2.5, row = r.slot % 2 ? 0.9 : 0;
    r.tx = s.queue.x + s.dir.x * k * 1.15 + s.out.x * row;
    r.tz = s.queue.z + s.dir.z * k * 1.15 + s.out.z * row;
    if (now || r.since === g.t) (r.x = r.tx), (r.z = r.tz);
    r.heading = Math.atan2(-s.out.x, -s.out.z);
  }
}
function walk(r, x, z, v, dt) {
  const dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz);
  r.moving = d > 0.15;
  if (d <= v * dt) return (r.x = x), (r.z = z), true;
  r.x += (dx / d) * v * dt;
  r.z += (dz / d) * v * dt;
  r.heading = Math.atan2(dx, dz);
  return false;
}
// The sliding door is on the left, the kerb side.
export function door(k) {
  const s = Math.sin(k.heading), c = Math.cos(k.heading);
  return { x: k.x + s * 0.3 + c * 1.5, z: k.z + c * 0.3 - s * 1.5 };
}

// The way from the kerb to the door: round the nearer end of the kombi when it stands with its door to the road.
function wayIn(r, k) {
  const s = Math.sin(k.heading), c = Math.cos(k.heading), dx = r.x - k.x, dz = r.z - k.z;
  const f = dx * s + dz * c, left = dx * c - dz * s;
  if (left > 1.25 || (left > -1.2 && Math.abs(f) > 2.9)) {
    if (left > 1.25 || Math.abs(f) < 2.9) return door(k);
    const e = Math.sign(f) * 3.1; // past the bumper: now to the door side
    return { x: k.x + s * e + c * 1.6, z: k.z + c * e - s * 1.6 };
  }
  const e = (Math.sign(f) || 1) * 3.2;
  return Math.abs(f) > 2.9 ? { x: k.x + s * e, z: k.z + c * e } : { x: k.x + s * e - c * 1.7, z: k.z + c * e + s * 1.7 };
}

// The way from the door to the kerb: straight there, or round the nearer bumper when the kombi stands in between.
function wayOut(r, k) {
  const s = Math.sin(k.heading), c = Math.cos(k.heading);
  const local = (x, z) => [(x - k.x) * c - (z - k.z) * s, (x - k.x) * s + (z - k.z) * c];
  const [l, f] = local(r.x, r.z), [tl, tf] = local(r.tx, r.tz);
  let blocked = false;
  for (let i = 1; i < 20; i++) blocked ||= Math.abs(l + ((tl - l) * i) / 20) < 1.35 && Math.abs(f + ((tf - f) * i) / 20) < 3;
  if (!blocked || (Math.abs(l) < 1.3 && Math.abs(f) < 2.8)) return { x: r.tx, z: r.tz };
  const e = (Math.abs(f) > 3.05 ? Math.sign(f) : Math.sign(tf) || 1) * 3.3;
  const a = Math.abs(f) > 3.05 ? Math.sign(tl) * 1.7 : Math.sign(l) * 1.75;
  return { x: k.x + s * e + c * a, z: k.z + c * e - s * a };
}

function say(g, r, moment, gap = 6) {
  if (!r || g.t < r.quiet || g.t < (g.talkAt || 0)) return;
  const l = lineFor(r.voice, moment, g.luck);
  if (!l) return;
  r.quiet = g.t + gap;
  g.talkAt = g.t + 2.6;
  g.events.push({ t: g.t, kind: 'say', rider: r, moment, ...l });
}
const someone = (g, want) => {
  const a = g.aboard.filter(want);
  const n = a.filter((r) => r.persona);
  const from = n.length && g.luck() < 0.8 ? n : a;
  return from[Math.floor(g.luck() * from.length)];
};
const feel = (r, d) => (r.mood = clamp(r.mood + d, 0, 1));
const note = (r, f) => r.facts.includes(f) || r.facts.push(f);
function vibe(g, d) {
  g.vibe = clamp(g.vibe + (d > 0 ? d * g.car.vibe : d), 0, 100);
  g.bestVibe = Math.max(g.bestVibe, g.vibe);
}
function rate(g, stars) {
  g.ratings.push(stars);
  const last = g.ratings.slice(-12);
  g.rating = Math.round((last.reduce((a, b) => a + b, 0) / last.length) * 10) / 10;
}

// Where to go next: the way to the stop most worth driving to. nextGoal lets the player choose instead.
function goals(g) {
  const v = {};
  for (const r of g.aboard) v[r.to] = (v[r.to] || 0) + 2;
  if (g.aboard.length < SEATS) for (const r of g.waiting) v[r.from] = (v[r.from] || 0) + (r.persona ? 2.2 : 0.7);
  return Object.entries(v).filter(([id], _, all) => id !== g.at && !(g.t < (g.behind[id] || 0) && all.some(([x]) => !(g.t < (g.behind[x] || 0))))).map(([id, w]) => {
    const s = stopById[id];
    return { id, w, v: w / (60 + Math.hypot(s.x - g.kombi.x, s.z - g.kombi.z)) };
  }).sort((a, b) => b.v - a.v);
}
export function plan(g) {
  const list = goals(g);
  if (!g.pinned || !list.some((x) => x.id === g.goal)) {
    g.pinned = false;
    const cur = list.find((x) => x.id === g.goal);
    if (!(g.race && cur) && (!cur || (list[0] && list[0].v > cur.v * 1.5))) g.goal = list[0] ? list[0].id : 'rank';
  }
  const r = roadAt(g.kombi.x, g.kombi.z);
  if (r) g.lastRoad = { edge: r.edge, s: r.s };
  g.nav = route(g.lastRoad, stopById[g.goal]);
  g.nav.stop = g.goal;
  g.navAt = g.t + 0.4;
}
export function nextGoal(g) {
  const list = goals(g).map((x) => x.id);
  if (!list.length) return;
  g.goal = list[(list.indexOf(g.goal) + 1) % list.length];
  g.pinned = true;
  plan(g);
}

// The hooter: calls the queue, scares goats, wakes up whoever is in front of you.
export function hoot(g) {
  if (g.over || g.t - g.hootAt < 0.35) return;
  const fresh = g.t - g.hootAt > 4;
  g.hootAt = g.t;
  g.events.push({ t: g.t, kind: 'hoot' });
  const k = g.kombi;
  if (g.goats.on && g.goats.herd.some((a) => Math.hypot(a.x - k.x, a.z - k.z) < 26)) g.goats.scared = 2.2;
  for (const c of g.cars) if (Math.hypot(c.x - k.x, c.z - k.z) < 14) c.stuck += 1.5;
  const s = stops.find((x) => Math.hypot(x.x - k.x, x.z - k.z) < g.car.call);
  if (s && count(g, s.id)) {
    g.called = g.t + 9;
    if (fresh) {
      const i = Math.floor(g.luck() * SHOUTS.hwindi.length);
      g.events.push({ t: g.t, kind: 'shout', who: 'hwindi', text: SHOUTS.hwindi[i], clip: `ride/hwindi-${i}`, stop: s.id });
    }
  }
}

export function endHaggle(g) {
  const h = g.haggle;
  if (!h) return;
  const mood = moodAfter(h);
  const r = g.aboard.find((x) => x.id === h.pid);
  if (mood) g.memory[h.persona] = { mood, facts: [] };
  if (r && h.result && h.result.deal) {
    r.fare = h.result.price;
    r.haggled = mood;
    feel(r, mood === 'kind' ? 0.15 : -0.2);
    if (h.charmed) vibe(g, 10);
    g.events.push({ t: g.t, kind: 'deal', rider: r, price: r.fare, mood });
    if (!h.insulted) ask(g, r);
  } else if (r) {
    g.aboard = g.aboard.filter((x) => x !== r);
    r.state = 'gone';
    leave(g, r);
    rate(g, 2);
    vibe(g, -10);
    g.events.push({ t: g.t, kind: 'gotoff', rider: r });
  }
  g.haggle = null;
}
// A regular who paid without a quarrel asks for one thing on the way. Do it before they get off and there is a dollar in it.
const REWARD = 1;
function ask(g, r) {
  const set = ASKS[r.persona];
  if (g.ask || !set) return;
  const over = (s) => Math.sign(s.z - RAIL_Z);
  const kind = set.air ? (over(stopById[r.from]) !== over(stopById[r.to]) ? 'air' : 'wild') : Object.keys(set)[0];
  const of = kind === 'quick' ? Math.round(r.par * 0.95) : null;
  g.ask = { rider: r.id, persona: r.persona, name: r.name, kind, text: set[kind], left: of, of, reward: REWARD };
  g.events.push({ t: g.t, kind: 'ask', rider: r, ask: kind, text: set[kind], clip: askClip(r.persona, kind) });
  g.talkAt = g.t + 4;
}
function endAsk(g, done, r = g.aboard.find((x) => x.id === g.ask.rider)) {
  const a = g.ask;
  g.ask = null;
  if (done) {
    g.tricks.asks += 1;
    g.cash += REWARD;
    g.tips += REWARD;
    vibe(g, 8);
    if (r) feel(r, 0.2);
  } else if (r) feel(r, -0.1);
  g.events.push({ t: g.t, kind: done ? 'askdone' : 'askfailed', rider: r, ask: a.kind, cash: done ? REWARD : 0 });
}
const bumped = (g) => g.ask && g.ask.kind === 'gentle' && endAsk(g, false);
export function endChange(g, given) {
  const c = g.change;
  if (!c) return null;
  const r = settleChange(c, given);
  g.cash = Math.max(0, g.cash + r.cash);
  rate(g, r.rating);
  if (r.kind === 'right') vibe(g, 6);
  g.change = null;
  g.events.push({ t: g.t, kind: 'change', how: r.kind, cash: r.cash });
  return r;
}

function leave(g, r) {
  const d = door(g.kombi), s = stopById[g.at] || stopById[r.to];
  r.x = d.x;
  r.z = d.z;
  r.state = 'gone';
  r.tx = s.queue.x + s.dir.x * (g.luck() - 0.5) * 26 + s.out.x * 2.5;
  r.tz = s.queue.z + s.dir.z * (g.luck() - 0.5) * 26 + s.out.z * 2.5;
  r.until = g.t + 7;
  g.leaving.push(r);
}

function deliver(g, r) {
  const k = KIND[r.kind], took = g.t - r.boardedAt;
  g.aboard = g.aboard.filter((x) => x !== r);
  const late = took > r.par * 1.35, early = took < r.par * 0.8;
  if (late) feel(r, -0.18 * k.hurry), note(r, 'late'), (g.stats.late += 1);
  if (early) feel(r, 0.12 * k.hurry), note(r, 'early');
  if (!r.facts.some((f) => ['crash', 'holes', 'fast'].includes(f)) && k.pace < 0.5) note(r, 'smooth'), feel(r, 0.08);
  if (g.ask && g.ask.rider === r.id) endAsk(g, g.ask.kind === 'gentle' || g.ask.kind === 'quick', r);
  const tip = Math.round(r.fare * r.mood * (g.vibe / 100) * 20) / 20;
  g.cash += r.fare + tip;
  g.tips += tip;
  g.delivered += 1;
  g.chain += 1;
  g.stats.longest = Math.max(g.stats.longest, g.chain);
  const stars = r.mood > 0.66 ? 5 : r.mood > 0.45 ? 4 : r.mood > 0.25 ? 3 : 1;
  const why = late ? 'late' : ['crash', 'holes', 'fine', 'fast', 'goats'].find((f) => r.facts.includes(f)) || 'rough';
  rate(g, stars);
  vibe(g, r.mood > 0.45 ? 5 : -6);
  if (r.persona) {
    const m = g.memory[r.persona] || { mood: 'kind' };
    if (m.mood === 'kind' && r.mood < 0.3) m.mood = 'dear';
    g.memory[r.persona] = { mood: m.mood, facts: r.facts.slice(-3) };
  }
  g.events.push({ t: g.t, kind: 'paid', rider: r, fare: r.fare, tip, mood: r.mood, late, early, stars, why, stop: r.to });
  if (r.persona || g.luck() < 0.3) say(g, r, late ? 'sad' : r.mood > 0.5 ? 'happy' : 'sad', 0);
  leave(g, r);
  if (!g.change && !r.persona && g.changes < CHANGES && r.fare <= 1 && g.luck() < 0.28) {
    g.change = makeChange(g.luck, r);
    g.changes += 1;
    g.events.push({ t: g.t, kind: 'note', rider: r });
  }
}

function atStop(g, dt) {
  const k = g.kombi;
  const s = stops.find((x) => Math.hypot(x.road.x - k.x, x.road.z - k.z) < STOP_RADIUS) || null;
  const still = k.speed < 1.4;
  if (g.at && (!s || s.id !== g.at || k.speed > 2.6)) {
    for (const r of g.waiting) if (r.state === 'coming') r.state = 'waiting';
    const missed = g.waiting.filter((r) => r.from === g.at).length;
    g.behind[g.at] = g.t + 20; // do not send the driver straight back to the queue just left behind
    g.events.push({ t: g.t, kind: 'depart', stop: g.at, left: missed });
    g.at = null;
    k.doorOpen = false;
    plan(g);
  }
  if (!s || !still) return;
  if (!g.at) {
    g.at = s.id;
    k.doorOpen = true;
    g.doors = g.t;
    g.nextMove = g.t + 0.3;
    g.pinned = false;
    g.events.push({ t: g.t, kind: 'arrive', stop: s.id });
    if (g.race && g.race.stop === s.id) endRace(g, true);
    plan(g);
  }
  if (g.t < g.nextMove) return;
  const off = g.aboard.find((r) => r.to === s.id);
  if (off) {
    deliver(g, off);
    g.nextMove = g.t + (KIND[off.kind].slow ? 0.5 : 0.3);
    if (!g.aboard.some((r) => r.to === s.id)) plan(g);
    return;
  }
  const quick = g.t < g.called;
  if (g.aboard.length < SEATS) {
    const coming = g.waiting.find((r) => r.state === 'coming');
    if (!coming) {
      const q = g.waiting.filter((r) => r.from === s.id).sort((a, b) => (b.persona ? 1 : 0) - (a.persona ? 1 : 0) || a.slot - b.slot)[0];
      if (q) q.state = 'coming';
    } else {
      const d = wayIn(coming, k), last = door(k);
      if (walk(coming, d.x, d.z, quick ? 7.5 : 4.6, dt) && Math.hypot(coming.x - last.x, coming.z - last.z) < 0.4) {
        g.waiting = g.waiting.filter((r) => r !== coming);
        coming.state = 'riding';
        coming.boardedAt = g.t;
        const taken = new Set(g.aboard.map((r) => r.seat));
        coming.seat = [...Array(SEATS).keys()].find((i) => !taken.has(i));
        g.aboard.push(coming);
        g.boarded = true;
        g.nextMove = g.t + g.car.boardTime * (quick ? 0.35 : 0.8) * (KIND[coming.kind].slow ? 1.5 : 1);
        g.events.push({ t: g.t, kind: 'board', rider: coming, stop: s.id });
        settle(g);
        if (g.aboard.length === SEATS) g.events.push({ t: g.t, kind: 'full' }), vibe(g, 12);
        if (coming.persona) {
          g.haggle = { pid: coming.id, to: coming.to, ...makeHaggler(g.rand, coming.fare, g.memory, coming.persona) };
          g.haggles += 1;
          g.events.push({ t: g.t, kind: 'haggle', rider: coming });
        }
      }
    }
  }
}

function crash(g, force, what) {
  const k = g.kombi;
  if (force < 3 || g.t < g.hurt) return;
  const big = force > 8;
  g.hurt = g.t + 1.2;
  g.stats.crashes += 1;
  k.bump = Math.min(1, force / 12);
  if (g.day.learn && g.stats.crashes === 1) { // the first bump of the week is a telling-off, nothing more
    g.events.push({ t: g.t, kind: 'crash', force, big, what, x: k.x, z: k.z, free: true });
    say(g, someone(g, () => true), 'crash', 5);
    return;
  }
  g.chain = 0;
  bumped(g);
  if (g.combo) g.events.push({ t: g.t, kind: 'dropped', points: g.combo.points * g.combo.times }), (g.combo = null);
  vibe(g, (big ? -32 : -14) * (g.day.learn ? 0.5 : 1)); // the first day forgives
  for (const r of g.aboard) feel(r, -(big ? 0.26 : 0.12) * KIND[r.kind].care * g.car.soft), note(r, 'crash');
  if (g.aboard.length) rate(g, big ? 2 : 3);
  g.events.push({ t: g.t, kind: 'crash', force, big, what, x: k.x, z: k.z, stars: g.aboard.length ? (big ? 2 : 3) : null });
  say(g, someone(g, () => true), 'crash', 5);
}

// A run of style: near misses, slides, jumps, slipstreams and knocked crates, one after another. Keep it going and it multiplies; a crash loses it; a few calm seconds bank it.
const HOLD = 3.6;
function trick(g, what, points) {
  const c = (g.combo ??= { points: 0, times: 0, left: 0, of: HOLD, last: null });
  c.points += Math.round(points);
  c.times += c.last === what && what === 'smash' ? 0 : 1; // a row of crates is one trick
  if (!c.times) c.times = 1;
  c.left = HOLD;
  c.last = what;
  g.events.push({ t: g.t, kind: 'trick', what, points: Math.round(points), times: c.times });
}
function stepCombo(g, dt) {
  const c = g.combo;
  if (!c || (c.left -= dt * (g.at ? 2 : 1)) > 0) return;
  const points = c.points * c.times;
  if (g.ask && g.ask.kind === 'wild' && points >= 60) endAsk(g, true);
  // the riders pass a little something forward, if anybody is there to see it
  const cash = g.aboard.length ? Math.round(Math.min(1, points / 400) * 20) / 20 : 0;
  g.cash += cash;
  g.tips += cash;
  g.tricks.banked += cash;
  g.tricks.best = Math.max(g.tricks.best, points);
  if (c.times > 1) vibe(g, Math.min(12, points / 12));
  g.events.push({ t: g.t, kind: 'bank', points, cash });
  g.combo = null;
}

// Tucked in close behind something, the air is easier: a pull along, and a trick if you hold it.
function stepDraft(g, dt) {
  const k = g.kombi, sn = Math.sin(k.heading), cs = Math.cos(k.heading);
  let tucked = false;
  if (k.forward > 10 && !k.air) for (const o of [...g.cars, ...g.rivals]) {
    const dx = o.x - k.x, dz = o.z - k.z, f = dx * sn + dz * cs;
    if (f > 4 && f < 17 && Math.abs(dx * cs - dz * sn) < 1.7 && o.v > 6 && Math.cos(o.heading - k.heading) > 0.85) tucked = true;
  }
  g.draft = clamp(g.draft + (tucked ? 1.1 : -0.8) * dt, 0, 1);
  g.draftFor = tucked && g.draft === 1 ? (g.draftFor || 0) + dt : 0;
  if (g.draftFor > 0.7) (g.draftFor = -0.9), trick(g, 'draft', 8);
}

// You and a rival, both heading for the same queue.
function rivalWay(g, r) {
  const s = stopById[r.to];
  return route({ edge: r.edge, s: r.s }, { edge: s.edge, s: s.s }, { dirt: r.dirt }).length;
}
function stepRace(g) {
  if (g.t < g.raceAt) return;
  g.raceAt = g.t + 0.4;
  if (!g.race) {
    if (g.at || g.nav.length < 45) return;
    const r = g.rivals.find((x) => x.to === g.goal && x.legs && !(x.wait > 0));
    if (!r || count(g, g.goal) < 2) return;
    const them = rivalWay(g, r);
    if (them < 45 || them > 330 || Math.abs(them - g.nav.length) > 80) return;
    g.race = { rival: r.id, name: r.name, stop: g.goal, you: g.nav.length, them };
    g.events.push({ t: g.t, kind: 'race', rival: r.id, name: r.name, stop: g.goal });
    return;
  }
  const r = g.rivals.find((x) => x.id === g.race.rival);
  if (r.boarding === g.race.stop) endRace(g, false);
  else if (r.to !== g.race.stop || g.goal !== g.race.stop) (g.race = null), (g.raceAt = g.t + 8);
  else (g.race.you = g.nav.length), (g.race.them = rivalWay(g, r));
}
function endRace(g, won) {
  const { rival, name, stop } = g.race;
  g.race = null;
  g.raceAt = g.t + 14;
  if (won) {
    g.tricks.races += 1;
    g.cash += 0.5;
    g.tips += 0.5;
    g.called = g.t + 9; // the queue is already cheering: they climb in fast
    vibe(g, 10);
    trick(g, 'race', 25);
  } else vibe(g, -5);
  g.events.push({ t: g.t, kind: won ? 'racewon' : 'racelost', rival, name, stop, cash: won ? 0.5 : 0 });
}

const firm = (k) => clamp(k.speed / 9, 1, 2.2); // the wheel does less the faster you go, so the help turns it further
const NO = { throttle: 0, steer: 0, handbrake: false };
// One tick of the shift. input: { throttle, steer, handbrake }. dt is TICK; call it as many times as the frame needs.
// Hands off the wheel, the kombi keeps to its lane instead of leaving the road at the first bend. Any steering of your own switches it off.
// It never turns at a junction for you.
export function laneHelp(k) {
  const r = k.road;
  if (!r || k.forward < 2.5 || k.handbrake || nodeAt(k.x, k.z, 13)) return 0;
  const e = edges[r.edge], here = along(e, r.s), hx = Math.sin(k.heading), hz = Math.cos(k.heading);
  const way = here.fx * hx + here.fz * hz;
  if (Math.abs(way) < 0.6) return 0;
  const d = Math.sign(way), p = along(e, r.s + d * (7 + k.forward * 0.55)), lane = e.lane; // keep left
  const x = p.x + p.fz * d * lane - k.x, z = p.z - p.fx * d * lane - k.z;
  return clamp(-wrap(Math.atan2(x, z) - k.heading) * 1.7 * firm(k), -0.75, 0.75);
}
// Steering help (input.help): hands off the wheel, the kombi follows the yellow route round the corners and slows for them.
// Stopping, traffic, trains, goats and potholes stay the driver's job, and any touch of the wheel takes over at once.
function routeHelp(g, throttle) {
  const k = g.kombi, { tx, tz } = ahead(g);
  const e = wrap(Math.atan2(tx - k.x, tz - k.z) - k.heading);
  const want = Math.max(4.5, g.car.top * (1 - Math.min(0.8, Math.abs(e) * 1.15)) * (g.event.wet ? 0.8 : 1));
  return { steer: clamp(-e * 2.2 * firm(k), -1, 1), throttle: Math.abs(e) > 0.22 ? Math.min(throttle, clamp((want - k.forward) * 0.5, -1, 1)) : throttle };
}
// Wedged against a wall, or lost behind the houses: back on the road, in lane, pointing the way the route goes.
export function rescue(g) {
  const k = g.kombi, e = edges[g.lastRoad.edge], dir = g.nav.legs[0].dir;
  const busy = [...g.cars, ...g.rivals];
  for (const off of [0, 8, -8, 16, -16, 24, -24, 32, -32]) {
    const p = along(e, clamp(g.lastRoad.s + off, 6, e.length - 6)), fx = p.fx * dir, fz = p.fz * dir;
    const x = p.x + fz * e.lane, z = p.z - fx * e.lane;
    if (Math.abs(z - RAIL_Z) < 9 || busy.some((o) => Math.hypot(o.x - x, o.z - z) < 8)) continue;
    Object.assign(k, makeKombi(x, z, Math.atan2(fx, fz)), { doorOpen: k.doorOpen });
    g.lost = 0;
    g.events.push({ t: g.t, kind: 'rescue' });
    return true;
  }
  return false;
}
export function step(g, input = NO, dt = TICK) {
  if (!g.started || g.over || g.haggle) return; // the clock waits while somebody argues
  g.t += dt;
  g.left = Math.max(0, SHIFT_SECONDS - g.t);
  g.help = Boolean(input.help);
  if (g.left <= 0) {
    g.over = true;
    g.change = null;
    g.kombi.doorOpen = false;
    g.events.push({ t: g.t, kind: 'end' });
    return;
  }
  const k = g.kombi;
  // people arrive at the stops
  g.spawnIn -= dt;
  if (g.spawnIn <= 0) {
    spawn(g);
    if (g.day.busy && g.rand() < 0.35) spawn(g, g.day.busy);
    settle(g);
    g.spawnIn = (1.0 + g.rand() * 1.2) / (g.day.crowd || 1);
  }
  if (g.named.length && g.t >= g.named[0].at && !g.waiting.some((r) => r.persona)) {
    const near = goals(g).map((x) => x.id).filter((id) => id !== g.at && count(g, id) < 9);
    const to = near[Math.min(near.length - 1, Math.floor(g.rand() * 3))] || 'market';
    if (spawn(g, to, null, g.named[0].id)) g.named.shift(), settle(g);
  }
  let walked = 0;
  for (const r of g.waiting) {
    if (r.state === 'coming') continue;
    r.patience -= dt * (g.at === r.from ? 0 : 1);
    walk(r, r.tx, r.tz, 2.2, dt);
    if (r.patience <= 0) (r.state = 'gone'), (walked += 1);
  }
  if (walked) {
    for (const r of g.waiting) if (r.state === 'gone') g.events.push({ t: g.t, kind: 'walked', rider: r, stop: r.from });
    g.waiting = g.waiting.filter((r) => r.state !== 'gone');
    settle(g);
  }
  for (const r of g.leaving) {
    const to = wayOut(r, k);
    walk(r, to.x, to.z, 1.9, dt);
  }
  g.leaving = g.leaving.filter((r) => r.until > g.t);

  // everybody else, then you
  g.train = trainAt(g.t);
  stepAgents(g, dt);
  const drive = { throttle: input.throttle || 0, steer: input.steer, handbrake: input.handbrake };
  if (Math.abs(input.steer || 0) < 0.04) {
    if (input.help && k.road && !g.at && !k.handbrake && k.forward > 1 && drive.throttle > 0) Object.assign(drive, routeHelp(g, drive.throttle));
    else drive.steer = laneHelp(k);
  }
  if (input.help && !drive.throttle && !g.at && k.forward > 0.6) { // let go near the ring and it pulls up inside
    const s = stopById[g.nav.stop].road, gap = Math.hypot(s.x - k.x, s.z - k.z);
    if (gap < STOP_RADIUS - 1 || (gap < 45 && k.speed ** 2 / 22 > gap - 2)) drive.throttle = -0.8;
  }
  stepDraft(g, dt);
  g.event.load = g.aboard.length;
  g.event.draft = g.draft;
  g.event.holes = holeDepth;
  const wasAir = k.air;
  const wall = driveKombi(k, drive, dt, g.car, g.event);
  if (k.air > 0.12 && wasAir <= 0.12) g.events.push({ t: g.t, kind: 'air' });
  if (k.landed) {
    const { air, force } = k.landed;
    g.events.push({ t: g.t, kind: 'land', air, force });
    if (air > 0.24) {
      g.tricks.jumps += 1;
      g.tricks.longest = Math.max(g.tricks.longest, air);
      trick(g, 'air', 6 + air * 30);
      if (g.ask && g.ask.kind === 'air') endAsk(g, true);
      bumped(g);
      vibe(g, 4);
      for (const r of g.aboard) feel(r, 0.05 * KIND[r.kind].pace - 0.03 * KIND[r.kind].care * g.car.soft);
      say(g, someone(g, (r) => Math.abs(KIND[r.kind].pace) > 0.3), 'close', 10);
    }
  }
  for (const h of HUMPS) if (Math.hypot(h.x - k.x, h.z - k.z) < h.width / 2 && Math.abs((h.x - k.x) * Math.sin(h.heading) + (h.z - k.z) * Math.cos(h.heading)) < 1.7 && !(g.holes['h' + h.id] > g.t)) {
    g.holes['h' + h.id] = g.t + 3;
    g.events.push({ t: g.t, kind: 'hump', fast: k.speed > 11 });
    if (k.speed > 11) for (const r of g.aboard) feel(r, -0.05 * KIND[r.kind].care * g.car.soft);
  }
  stepLoose(g, dt, (o, L, push) => {
    g.events.push({ t: g.t, kind: 'smash', what: o.kind, x: o.x, y: o.y, z: o.z, force: push });
    trick(g, 'smash', L.points);
  });
  // a slide counts for as long as you hold it
  g.slideFor = k.sliding && k.drift > 0.3 ? g.slideFor + dt : 0;
  if (g.slideFor > 0.7) (g.slideFor = 0), trick(g, 'slide', 6);
  // straight through the ring with the pedal down: that stop is behind you, so the way leads on instead of round and round it
  const ring = stopById[g.goal].road, rx = ring.x - k.x, rz = ring.z - k.z;
  if (!g.at && !g.pinned && input.throttle > 0.3 && k.speed > 2.6 && Math.hypot(rx, rz) < STOP_RADIUS && rx * Math.sin(k.heading) + rz * Math.cos(k.heading) < -4) {
    const stop = g.goal;
    g.behind[stop] = g.t + 30;
    plan(g);
    if (g.goal !== stop) g.events.push({ t: g.t, kind: 'passed', stop, next: g.goal });
  }
  stepCombo(g, dt);
  if (g.ask && g.ask.of && (g.ask.left -= dt) <= 0) endAsk(g, false);
  stepRace(g);
  if (input.help) {
    if (wall) g.scrape = g.t;
    const off = !roadAt(k.x, k.z) || roadAt(k.x, k.z).over > 1.5, pushing = Math.abs(drive.throttle) > 0.3;
    if (g.at || (!off && !(g.t - g.scrape < 0.5))) g.lost = 0;
    else if (pushing) g.lost = (g.lost || 0) + dt * (k.speed < 2 ? 3 : 1);
    if (g.lost > 6) rescue(g); // two seconds against a wall, or six off the road
  }
  if (wall) crash(g, wall.force, wall.what);
  for (const o of [...g.cars, ...g.rivals]) {
    const d = Math.hypot(o.x - k.x, o.z - k.z);
    if (d < 9) {
      const f = knock(k, o);
      if (f > 1) (o.stun = Math.max(o.stun, 0.8 + f * 0.12)), crash(g, f, o.kind === 'kombi' ? 'rival' : 'car'), (g.near[o.id] = g.t + 3);
      // a near miss: close, quick, and nobody touched
      else if (d < 3.6 && k.speed > 9 && g.t > (g.near[o.id] || 0)) {
        g.near[o.id] = g.t + 4;
        g.stats.close += 1;
        trick(g, 'close', 10);
        vibe(g, 7);
        for (const r of g.aboard) feel(r, 0.05 * KIND[r.kind].pace), KIND[r.kind].pace > 0.5 && note(r, 'thrill');
        g.events.push({ t: g.t, kind: 'close', x: o.x, z: o.z });
        say(g, someone(g, (r) => Math.abs(KIND[r.kind].pace) > 0.3), 'close', 12);
      }
    } else if (d > 14 && g.near[o.id] < g.t) delete g.near[o.id];
  }
  for (const a of g.goats.on ? g.goats.herd : []) {
    if (Math.hypot(a.x - k.x, a.z - k.z) < 2.4 && k.speed > 1) {
      const f = knock(k, { x: a.x, z: a.z, heading: 0, v: 0 }, 1.5);
      if (f > 2.5) (g.goats.scared = 2.5), crash(g, Math.min(f, 6), 'goat');
    }
  }
  if (g.goats.on && k.speed < 3 && g.goats.herd.some((a) => Math.hypot(a.x - k.x, a.z - k.z) < 13)) {
    for (const r of g.aboard) note(r, 'goats');
    if (!g.goats.said) (g.goats.said = true), say(g, someone(g, () => true), 'goats', 8);
  } else if (!g.goats.on) g.goats.said = false;
  // the train does not stop
  if (g.train && Math.abs(k.z - RAIL_Z) < 3.4 && Math.abs(k.x - g.train.x) < g.train.length / 2 + 1.5) {
    const side = Math.sign(k.z - RAIL_Z) || 1;
    k.z = RAIL_Z + side * 3.6;
    k.vx = g.train.dir * 9;
    k.vz = side * 11;
    k.body.vy = 4;
    k.body.vr = 2.5;
    crash(g, 14, 'train');
  }
  for (const h of potholes) {
    const d = Math.hypot(h.x - k.x, h.z - k.z);
    if (d < h.r + 0.95 && k.speed > 6 && !k.air && !(g.holes[h.id] > g.t)) {
      g.holes[h.id] = g.t + 3;
      g.stats.holes += 1;
      k.bump = Math.max(k.bump, 0.45);
      k.vx *= 0.93;
      k.vz *= 0.93;
      vibe(g, -5);
      bumped(g);
      for (const r of g.aboard) feel(r, -0.07 * KIND[r.kind].care * g.car.soft), (r.holes = (r.holes || 0) + 1) > 1 && note(r, 'holes');
      g.events.push({ t: g.t, kind: 'pothole', x: h.x, z: h.z });
      say(g, someone(g, () => true), 'pothole', 10);
    }
  }
  // jumping a robot
  const n = nodeAt(k.x, k.z, 8);
  if (n && n.robot && g.nodeIn !== n.id && k.speed > 5) {
    const light = robotAt(n, g.t)[axisOf(Math.sin(k.heading), Math.cos(k.heading))];
    if (light === 'red') {
      g.stats.reds += 1;
      for (const r of g.aboard) feel(r, 0.04 * KIND[r.kind].pace);
      g.events.push({ t: g.t, kind: 'red', node: n.id });
    }
  }
  g.nodeIn = n ? n.id : null;
  if (g.day.check) {
    const inside = Math.hypot(k.x - CHECKPOINT.x, k.z - CHECKPOINT.z) < CHECKPOINT.r;
    if (!inside) g.checked = false;
    else if (!g.checked && k.speed > CHECK_SPEED + 0.8) {
      g.checked = true;
      g.stats.fines += 1;
      g.cash = Math.max(0, g.cash - FINE);
      vibe(g, -15);
      for (const r of g.aboard) note(r, 'fine');
      g.events.push({ t: g.t, kind: 'fine', cost: FINE });
    }
  }
  // how the ride feels from the back seats
  const rough = Math.max(0, Math.abs(k.lateral) - 11) * 0.012 + Math.max(0, -k.accel - 13) * 0.02;
  const fast = k.speed > 17;
  g.fastFor = fast ? g.fastFor + dt : Math.max(0, g.fastFor - dt);
  for (const r of g.aboard) {
    const q = KIND[r.kind];
    if (rough) feel(r, -rough * q.care * g.car.soft * dt * (q.pace > 0.5 ? -0.5 : 1));
    if (fast) feel(r, 0.022 * q.pace * dt * (g.fastFor > 1.5 ? 1 : 0));
    const over = g.t - r.boardedAt > r.par;
    if (over) feel(r, -0.012 * q.hurry * dt);
    if (over && !r.warned) (r.warned = true), say(g, r, 'late', 10);
  }
  if (g.fastFor > 2.6 && !g.toldFast) {
    g.toldFast = g.t + 14;
    const r = someone(g, (x) => Math.abs(KIND[x.kind].pace) > 0.5);
    if (r) {
      if (KIND[r.kind].pace < 0) note(r, 'fast');
      say(g, r, 'fast', 12);
    }
  } else if (g.toldFast && g.t > g.toldFast) g.toldFast = 0;
  if (g.boarded) vibe(g, -(0.9 / g.car.vibe) * dt); // nobody aboard yet, nobody to bore
  if (k.sliding) vibe(g, 2.2 * dt);
  // rivals mock you when they empty your stop
  atStop(g, dt);
  if (g.change) {
    g.change.left -= dt;
    if (g.change.left <= 0) endChange(g, null);
  }
  if (g.t > g.navAt && !g.at) plan(g);
  if (g.events.length > 400) g.events.splice(0, 200);
}

// A driver made of rules: used by the tests, the balance run, the title screen and the film.
// the point to steer for: a little way along the yellow route, on the left of the road
function ahead(g) {
  const k = g.kombi, p = g.nav.points, look = 6 + k.speed * 0.55;
  let d = 0, i = 0, tx = p[p.length - 1][0], tz = p[p.length - 1][1];
  for (; i < p.length - 1; i++) {
    d += Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]);
    if (d >= look) { tx = p[i + 1][0]; tz = p[i + 1][1]; break; }
  }
  const a = p[Math.min(i, p.length - 2)] || p[0], b = p[Math.min(i + 1, p.length - 1)];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
  const r = roadAt(k.x, k.z), lane = r ? edges[r.edge].lane : 2.5;
  return { tx: tx + uz * lane, tz: tz - ux * lane, ux, uz, lane };
}
export function autopilot(g, skill = 1) {
  const k = g.kombi, s = stopById[g.nav.stop];
  if (g.at) {
    const busy = g.aboard.some((r) => r.to === g.at) || (g.aboard.length < SEATS && g.waiting.some((r) => r.from === g.at));
    if (busy) return { throttle: 0, steer: 0, handbrake: true };
  }
  let { tx, tz, ux, uz, lane } = ahead(g);
  const total = Math.hypot(s.road.x - k.x, s.road.z - k.z);
  // pull out round something slow when the other side is empty
  const ux2 = Math.sin(k.heading), uz2 = Math.cos(k.heading);
  const all = [...g.cars, ...g.rivals];
  const rel = (o) => ({ f: (o.x - k.x) * ux2 + (o.z - k.z) * uz2, r: -(o.x - k.x) * uz2 + (o.z - k.z) * ux2, o });
  const seen = all.map(rel);
  const block = seen.some((q) => q.f > -4 && q.f < 20 && Math.abs(q.r) < 2.4 && Math.cos(q.o.heading - k.heading) > 0.5 && q.o.v < k.speed + 3);
  const beside = g.wide && seen.some((q) => q.f > -6 && q.f < 12 && q.r < 0 && q.r > -5);
  const come = seen.some((q) => q.f > 0 && q.f < 42 && q.r > 1 && q.r < 8 && Math.cos(q.o.heading - k.heading) < -0.5);
  g.wide = !come && total > 40 && (block || beside) && !nodeAt(k.x, k.z, 16);
  if (g.wide) {
    tx -= uz * lane * 1.95;
    tz += ux * lane * 1.95;
  }
  const e = wrap(Math.atan2(tx - k.x, tz - k.z) - k.heading);
  let want = (10 + 9 * skill) * (1 - Math.min(0.72, Math.abs(e) * 1.1)) * (g.event.wet ? 0.8 : 1);
  if (total < 34) want = Math.min(want, Math.max(0, (total - 4) * 0.75));
  if (g.day.check && Math.hypot(k.x - CHECKPOINT.x, k.z - CHECKPOINT.z) < 26) want = Math.min(want, 5.5);
  const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
  for (const o of [...g.cars, ...g.rivals, ...(g.goats.on ? g.goats.herd : [])]) {
    const dx = o.x - k.x, dz = o.z - k.z, f = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
    if (f > 0 && f < 8 + k.speed * 1.1 && side < 1.9) want = Math.min(want, Math.max(0, (f - 5.5) * 1.1));
  }
  const t = trainAt(g.t);
  if (t && Math.abs(k.z - RAIL_Z) < 26 && Math.abs(k.z - RAIL_Z) > 5 && Math.sign(fz) === Math.sign(RAIL_Z - k.z)) {
    const ahead = (k.x - t.front) * t.dir;
    if (ahead < 75 && ahead > -t.length - 4) want = Math.min(want, Math.max(0, (Math.abs(k.z - RAIL_Z) - 8) * 0.8));
  }
  g.still = k.speed < 0.6 ? (g.still || 0) + 1 : 0;
  if (g.still > 240) g.back = g.t + 1.3;
  if (g.back > g.t) return { throttle: -1, steer: e > 0 ? 1 : -1, handbrake: false };
  const v = k.forward;
  return { throttle: clamp((want - v) * 0.5, -1, 1), steer: clamp(-e * 2.2, -1, 1), handbrake: want < 0.6 && v < 2 };
}
