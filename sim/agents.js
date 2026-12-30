// Everything on the road that is not you: cars, rival kombis, people on the pavement, goats and the train. Plain rules, no AI.
import { edges, nodeById, along, RAIL_Z, stops, route, collide, heightAt } from './city.js';
import { clamp, wrap } from './rng.js';
import { SHOUTS } from './riders.js';

const TRIM = 10; // metres from a junction where a lane ends
const TRAIN = { period: 58, first: 24, speed: 19, length: 78, span: 330 };

export function trainAt(t) {
  const k = Math.floor((t - TRAIN.first) / TRAIN.period);
  if (k < 0) return null;
  const u = t - TRAIN.first - k * TRAIN.period;
  const dir = k % 2 ? -1 : 1, front = -TRAIN.span + u * TRAIN.speed;
  if (front - TRAIN.length > TRAIN.span) return null;
  return { x: dir * (front - TRAIN.length / 2), front: dir * front, z: RAIL_Z, dir, length: TRAIN.length, speed: TRAIN.speed };
}
export function crossingClosed(t, x) {
  const n = trainAt(t);
  if (!n) return false;
  const ahead = (x - n.front) * n.dir;
  return ahead < 95 && ahead > -(n.length + 6);
}

// Robots (traffic lights): east-west and north-south take turns.
const CYCLE = 18;
export function robotAt(node, t) {
  const u = (t + (node.x * 7 + node.z * 3 + 9000) * 0.13) % CYCLE;
  return u < 7.5 ? { ew: 'green', ns: 'red' } : u < 9 ? { ew: 'amber', ns: 'red' } : u < 16.5 ? { ew: 'red', ns: 'green' } : { ew: 'red', ns: 'amber' };
}
export const axisOf = (fx, fz) => (Math.abs(fx) > Math.abs(fz) ? 'ew' : 'ns');

function lanePoint(e, dir, s, off) {
  const p = along(e, s);
  const fx = p.fx * dir, fz = p.fz * dir;
  return { x: p.x + fz * off, z: p.z - fx * off, fx, fz }; // left of the way it travels: this town drives on the left
}
const startS = (e, dir) => (dir > 0 ? TRIM : e.length - TRIM);
const endNode = (e, dir) => nodeById[dir > 0 ? e.b : e.a];

const CAR = ['hatch', 'hatch', 'saloon', 'saloon', 'pickup', 'truck'];
export const SIZE = { hatch: [3.7, 1.7], saloon: [4.4, 1.75], pickup: [5, 1.85], truck: [7.2, 2.3], kombi: [4.8, 1.8] };

function makeTurn(a, ea, da, eb, db) {
  const p0 = lanePoint(ea, da, da > 0 ? ea.length - TRIM : TRIM, a.off), p1 = lanePoint(eb, db, startS(eb, db), eb.lane);
  const det = p0.fx * p1.fz - p0.fz * p1.fx;
  let c = { x: (p0.x + p1.x) / 2, z: (p0.z + p1.z) / 2 };
  if (Math.abs(det) > 0.15) {
    const t = ((p1.x - p0.x) * p1.fz - (p1.z - p0.z) * p1.fx) / det;
    if (t > 0 && t < 40) c = { x: p0.x + p0.fx * t, z: p0.z + p0.fz * t };
  }
  const len = Math.hypot(c.x - p0.x, c.z - p0.z) + Math.hypot(p1.x - c.x, p1.z - c.z);
  return { p0, c, p1, len: Math.max(3, len * 0.93), u: 0 };
}

function place(a) {
  if (a.turn) {
    const { p0, c, p1, u } = a.turn, v = 1 - u;
    a.x = v * v * p0.x + 2 * v * u * c.x + u * u * p1.x;
    a.z = v * v * p0.z + 2 * v * u * c.z + u * u * p1.z;
    const fx = 2 * v * (c.x - p0.x) + 2 * u * (p1.x - c.x), fz = 2 * v * (c.z - p0.z) + 2 * u * (p1.z - c.z);
    if (fx || fz) a.heading = Math.atan2(fx, fz);
  } else {
    const p = lanePoint(edges[a.edge], a.dir, a.s, a.off);
    a.x = p.x;
    a.z = p.z;
    a.heading = Math.atan2(p.fx, p.fz);
  }
  // knocked off its line: where the blow has carried it
  if (a.px || a.pz || a.ph) {
    a.x += a.px;
    a.z += a.pz;
    a.heading += a.ph;
  }
  a.y = heightAt(a.x, a.z);
}

// A car that is hit keeps its own weight: it is thrown, spins, scrubs to a halt, waits a moment and drives back to its lane.
const still = { px: 0, pz: 0, ph: 0, pvx: 0, pvz: 0, pvh: 0, lean: 0, y: 0 };
function shove(vx, vz, spin) {
  this.pvx += vx + Math.sin(this.heading) * this.v * 0.7;
  this.pvz += vz + Math.cos(this.heading) * this.v * 0.7;
  this.pvh = clamp(this.pvh + spin, -4, 4);
  this.v = 0;
  this.stun = Math.max(this.stun, 0.9);
}
function settleBlow(a, dt) {
  const v = Math.hypot(a.pvx, a.pvz);
  a.lean += (clamp((a.pvx * Math.cos(a.heading) - a.pvz * Math.sin(a.heading)) * -0.05, -0.2, 0.2) - a.lean) * Math.min(1, 10 * dt);
  if (v > 0.05 || Math.abs(a.pvh) > 0.05) {
    a.px += a.pvx * dt;
    a.pz += a.pvz * dt;
    a.ph += a.pvh * dt;
    const keep = Math.max(0, 1 - (9 * dt) / Math.max(v, 0.01));
    a.pvx *= keep;
    a.pvz *= keep;
    a.pvh *= Math.max(0, 1 - 3.2 * dt);
    const c = collide(a.x + a.pvx * dt, a.z + a.pvz * dt, 1.1);
    if (c) {
      const into = a.pvx * c.nx + a.pvz * c.nz;
      if (into < 0) (a.pvx -= c.nx * into * 1.3), (a.pvz -= c.nz * into * 1.3);
    }
    a.stun = Math.max(a.stun, 0.5);
  } else if (a.stun <= 0 && (a.px || a.pz || a.ph)) {
    // back to its lane, no faster than it could drive there
    const d = Math.hypot(a.px, a.pz), step = Math.min(1, (3.2 * dt) / Math.max(d, 0.01));
    a.px -= a.px * step;
    a.pz -= a.pz * step;
    a.ph = wrap(a.ph) * Math.max(0, 1 - 2.4 * dt);
    if (d < 0.05 && Math.abs(a.ph) < 0.03) a.px = a.pz = a.ph = 0;
  }
}

export function makeCars(rand, n) {
  const cars = [];
  const roads = edges.filter((e) => e.kind !== 'dirt');
  for (let i = 0; cars.length < n && i < n * 12; i++) {
    const e = roads[Math.floor(rand() * roads.length)], dir = rand() < 0.5 ? 1 : -1;
    const kind = CAR[Math.floor(rand() * CAR.length)];
    const a = { id: cars.length + 1, kind, size: SIZE[kind], seed: Math.floor(rand() * 1e6), edge: e.id, dir, s: TRIM + rand() * (e.length - 2 * TRIM), off: e.lane, v: 0, top: kind === 'truck' ? 8 : 9.5 + rand() * 3, turn: null, stun: 0, stuck: 0, braking: false, hoot: 0, ...still, shove };
    place(a);
    if (cars.some((o) => Math.hypot(o.x - a.x, o.z - a.z) < 14)) continue;
    cars.push(a);
  }
  return cars;
}

export function makeRivals(boost = 0) {
  return [
    { id: 'fast', name: 'Fast Lane', top: 14.5 + boost, dirt: true, start: 'flats' },
    { id: 'slow', name: 'No Hurry', top: 11.5 + boost, dirt: false, start: 'college' },
  ].map((r) => {
    const s = stops.find((x) => x.id === r.start), e = edges[s.edge];
    const a = { ...r, kind: 'kombi', size: SIZE.kombi, edge: e.id, dir: 1, s: s.s, off: e.lane, v: 0, turn: null, stun: 0, stuck: 0, braking: false, hoot: 0, to: null, legs: null, wait: 2, took: 0, seats: 0, ...still, shove };
    place(a);
    return a;
  });
}

export function makeWalkers(rand, n) {
  const roads = edges.filter((e) => e.kind !== 'dirt');
  return Array.from({ length: n }, (_, i) => {
    const e = roads[Math.floor(rand() * roads.length)];
    const w = { id: i + 1, seed: Math.floor(rand() * 1e6), edge: e.id, side: rand() < 0.5 ? 1 : -1, s: 12 + rand() * (e.length - 24), dir: rand() < 0.5 ? 1 : -1, v: 1 + rand() * 0.6, x: 0, z: 0, heading: 0, leap: 0, lx: 0, lz: 0 };
    walkerPlace(w);
    return w;
  });
}
function walkerPlace(w) {
  const e = edges[w.edge], p = along(e, w.s), off = e.width / 2 + 1.7;
  w.x = p.x - p.fz * w.side * off + w.lx;
  w.z = p.z + p.fx * w.side * off + w.lz;
  w.heading = Math.atan2(p.fx * w.dir, p.fz * w.dir);
}

// Goats wander over the road in the Heights now and then. They do not care about your target.
export function makeGoats(rand) {
  const e = edges.find((x) => x.a === 'C1' && x.b === 'S1');
  return { edge: e.id, s: e.length * 0.45, next: 20 + rand() * 25, u: 0, on: false, side: 1, herd: Array.from({ length: 7 }, (_, i) => ({ id: i, lag: i * 1.1 + rand(), wob: (rand() - 0.5) * 7, x: 0, z: -999, heading: 0, scale: i > 4 ? 0.65 : 0.9 + rand() * 0.2 })) };
}
function stepGoats(g, dt) {
  const h = g.goats, e = edges[h.edge];
  if (!h.on) {
    h.next -= dt;
    if (h.next <= 0) (h.on = true), (h.u = 0), (h.side = -h.side), g.events.push({ t: g.t, kind: 'goats' });
    else return;
  }
  h.u += dt * (h.scared > 0 ? 4.2 : 1.5);
  h.scared = Math.max(0, (h.scared || 0) - dt);
  const p = along(e, h.s), half = e.width / 2 + 7;
  let all = true;
  for (const a of h.herd) {
    const c = clamp(h.u - a.lag - half, -half, half);
    if (c < half) all = false;
    const q = along(e, h.s + a.wob);
    a.x = q.x - q.fz * h.side * c;
    a.z = q.z + q.fx * h.side * c;
    a.heading = Math.atan2(-p.fz * h.side, p.fx * h.side);
    a.moving = h.u > a.lag && c < half;
  }
  if (all) (h.on = false), (h.next = 28 + g.rand() * 30);
}

const queueFor = (g, s) => g.waiting.filter((r) => r.from === s.id).length;

function rivalPlan(g, r) {
  let best = null, top = -Infinity;
  for (const s of stops) {
    if (g.rivals.some((o) => o !== r && o.to === s.id) || (r.last === s.id)) continue;
    const q = queueFor(g, s);
    const score = q * 55 - Math.hypot(s.x - r.x, s.z - r.z) * 0.5 + g.rand() * 20;
    if (score > top) (top = score), (best = s);
  }
  if (!best) return;
  r.to = best.id;
  const w = route({ edge: r.edge, s: r.s }, { edge: best.edge, s: best.s }, { dirt: r.dirt });
  r.legs = w.legs;
  if (r.legs[0]) r.dir = r.legs[0].dir;
}

// One road agent for one tick. others: everything it should not drive into.
function drive(g, a, dt, others, rival) {
  if (a.hoot > 0) a.hoot -= dt;
  settleBlow(a, dt);
  if (a.stun > 0) {
    a.stun -= dt;
    a.v = 0;
    place(a);
    return;
  }
  const e = edges[a.edge];
  const fx = Math.sin(a.heading), fz = Math.cos(a.heading);
  let want = a.top * (e.kind === 'dirt' ? 0.75 : 1) * (g.event.wet ? 0.85 : 1);
  if (a.turn) want = Math.min(want, 6.5);
  let gap = Infinity, you = false;
  const look = 5 + a.v * 1.3;
  for (const o of others) {
    if (o === a) continue;
    const dx = o.x - a.x, dz = o.z - a.z;
    const f = dx * fx + dz * fz;
    if (f <= 0 || f > look + 5) continue;
    const l = Math.abs(dx * fz - dz * fx);
    if (l > (rival ? 1.5 : 1.9)) continue;
    if (o.v !== undefined && !a.turn && Math.cos(wrap((o.heading || 0) - a.heading)) < -0.5 && o !== g.kombi) continue; // the other way, in the other lane
    const room = f - a.size[0] / 2 - (o.size ? o.size[0] / 2 : 0.5);
    if (room < gap) (gap = room), (you = o === g.kombi || !o.size);
  }
  // a kombi loading at a stop: wait a little, then go round it when the other side is empty
  const k = g.kombi;
  if (!rival && !a.turn) {
    const f = (k.x - a.x) * fx + (k.z - a.z) * fz, room = a.dir > 0 ? e.length - TRIM - a.s : a.s - TRIM;
    if (!a.pass && a.stuck > 2.2 && k.speed < 1 && f > 0 && f < 14 && room > 26 && !others.some((o) => o !== a && o !== k && (o.x - a.x) * fx + (o.z - a.z) * fz > -3 && Math.hypot(o.x - a.x, o.z - a.z) < 34 && (Math.cos((o.heading || 0) - a.heading) < 0.5 || Math.hypot(o.x - k.x, o.z - k.z) < 12))) a.pass = true;
    if (a.pass && (f < -7 || f > 24 || room < 6)) a.pass = false;
    a.off += clamp((a.pass ? -e.lane * 0.95 : e.lane) - a.off, -2.6 * dt, 2.6 * dt);
    if (a.pass && gap < 3 && Math.abs((k.x - a.x) * fz - (k.z - a.z) * fx) > 0.4 && gap > 0.2) (gap = 6), (you = false); // pulling out
  }
  // the end of the lane: robots, junctions, the level crossing
  let left = Infinity;
  if (!a.turn) {
    left = a.dir > 0 ? e.length - TRIM - a.s : a.s - TRIM;
    const n = endNode(e, a.dir);
    if (left < 26 && !a.go) {
      let halt = false;
      if (n.robot && !(rival && a.id === 'fast')) {
        const c = robotAt(n, g.t)[axisOf(fx, fz)];
        halt = c !== 'green' && !(c === 'amber' && left < 4);
      }
      const lock = g.locks[n.id];
      if (!halt && !n.robot && lock && lock.who !== a && lock.until > g.t) halt = true;
      // never drive into a junction somebody is still crossing
      if (!halt && [...g.cars, ...g.rivals].some((o) => o !== a && o.turn && o.turn.from !== a.edge && Math.hypot(o.x - n.x, o.z - n.z) < 11)) halt = left < 8;
      if (halt) (gap = Math.min(gap, left)), (you = true);
      else if (left < 9) (g.locks[n.id] = { who: a, until: g.t + 2.2 }), (a.go = true);
    }
    if (e.rail) {
      const d = (e.rail.s - a.s) * a.dir - 6;
      if (d > -1.5 && d < 30 && crossingClosed(g.t, e.rail.x)) (gap = Math.min(gap, d)), (you = true);
    }
  }
  if (gap < Infinity) want = Math.min(want, gap < 1.2 ? 0 : Math.sqrt(2 * 5 * Math.max(0, gap - 1)));
  if (want < 0.4 && gap < 6) {
    a.stuck += dt;
    if (a.stuck > 3 && a.hoot <= 0 && Math.hypot(g.kombi.x - a.x, g.kombi.z - a.z) < 12) (a.hoot = 3 + (a.seed || 1) % 3), g.events.push({ t: g.t, kind: 'carhoot', x: a.x, z: a.z });
    if (a.stuck > (a.turn ? 2.5 : 8) && !you) want = 3.5; // a knot of cars frees itself; nobody ever creeps into you, a goat, a red robot or the train
  } else a.stuck = Math.max(0, a.stuck - dt * 3);
  a.braking = want < a.v - 0.4;
  a.v += clamp(want - a.v, -9 * dt, (rival ? 5 : 3) * dt);
  const d = Math.max(0, a.v) * dt;
  if (a.turn) {
    a.turn.u += d / a.turn.len;
    if (a.turn.u >= 1) {
      a.edge = a.turn.edge;
      a.dir = a.turn.dir;
      a.off = edges[a.edge].lane;
      a.s = startS(edges[a.edge], a.dir);
      a.turn = null;
      a.go = false;
    }
  } else {
    a.s += d * a.dir;
    if (left - d <= 0 && !(rival && a.legs && a.legs.length <= 1)) {
      const n = endNode(e, a.dir);
      let next;
      if (rival && a.legs && a.legs.length > 1) {
        a.legs.shift();
        next = { edge: a.legs[0].edge, dir: a.legs[0].dir };
      } else {
        const opts = n.edges.filter((id) => id !== e.id && edges[id].kind !== 'dirt');
        const id = opts.length ? opts[Math.floor(g.rand() * opts.length)] : e.id;
        next = { edge: id, dir: edges[id].a === n.id && !(id === e.id && a.dir < 0) ? 1 : -1 };
        if (id === e.id) next.dir = -a.dir;
      }
      a.turn = { ...makeTurn(a, e, a.dir, edges[next.edge], next.dir), ...next, from: e.id };
    }
  }
  place(a);
}

export function stepAgents(g, dt) {
  const k = g.kombi;
  const herd = g.goats.on ? g.goats.herd : [];
  const all = [...g.cars, ...g.rivals, k, ...herd, ...(g.props || [])];
  for (const a of g.cars) {
    // far-off cars look around less often: nobody sees them
    drive(g, a, dt, all, false);
  }
  for (const r of g.rivals) {
    if (r.wait > 0) {
      r.wait -= dt;
      r.v = 0;
      r.stun = Math.max(0, r.stun - dt);
      settleBlow(r, dt);
      place(r);
      if (r.boarding && g.t > r.nextOn && r.boarded < 3) {
        r.nextOn = g.t + 0.9;
        const s = stops.find((x) => x.id === r.boarding);
        const p = Math.hypot(k.x - s.x, k.z - s.z) < 13 && k.speed < 3 ? null : g.waiting.find((x) => x.from === s.id && x.state === 'waiting' && !x.persona);
        if (p) {
          g.waiting = g.waiting.filter((x) => x !== p);
          r.took += 1;
          r.boarded += 1;
          g.events.push({ t: g.t, kind: 'stolen', rival: r.id, name: r.name, stop: s.id, rider: p });
        }
      }
      continue;
    }
    r.boarding = null;
    if (!r.to) rivalPlan(g, r);
    if (!r.to) continue;
    const s = stops.find((x) => x.id === r.to);
    if (!r.turn && r.edge === s.edge && r.legs.length <= 1 && (r.s - s.s) * r.dir > -2.5) {
      r.last = r.to;
      r.to = null;
      r.legs = null;
      r.wait = 4.2;
      r.boarding = s.id;
      r.boarded = 0;
      r.nextOn = g.t + 0.6;
      g.events.push({ t: g.t, kind: 'rivalstop', rival: r.id, name: r.name, stop: s.id });
      if (Math.hypot(k.x - r.x, k.z - r.z) < 55 && g.waiting.some((x) => x.from === s.id) && g.t > (g.mockAt || 0)) {
        const i = Math.floor(g.luck() * SHOUTS[r.id].length);
        g.mockAt = g.t + 20;
        g.events.push({ t: g.t, kind: 'shout', who: r.id, text: SHOUTS[r.id][i], clip: `ride/${r.id}-${i}`, stop: s.id });
      }
      continue;
    }
    drive(g, r, dt, all, true);
    // on the last stretch, a rival at the wrong end of its lane turns straight round
    if (!r.turn && r.legs && r.legs.length === 1) r.dir = Math.sign(s.s - r.s) || 1;
  }
  for (const w of g.walkers) {
    if (w.leap > 0) {
      w.leap -= dt;
      w.lx *= 1 - dt * (w.leap < 0.5 ? 3 : 0);
      w.lz *= 1 - dt * (w.leap < 0.5 ? 3 : 0);
      if (w.leap <= 0) w.lx = w.lz = 0;
    } else {
      const e = edges[w.edge];
      w.s += w.v * w.dir * dt;
      if (w.s < 12 || w.s > e.length - 12) w.dir = w.s < 12 ? 1 : -1;
      const dx = w.x - k.x, dz = w.z - k.z, d = Math.hypot(dx, dz);
      if (d < 3.4 && k.speed > 3) {
        w.leap = 1.1;
        w.lx = (dx / (d || 1)) * 2.4;
        w.lz = (dz / (d || 1)) * 2.4;
        g.events.push({ t: g.t, kind: 'leap', id: w.id, x: w.x, z: w.z });
      }
    }
    walkerPlace(w);
  }
  stepGoats(g, dt);
}
