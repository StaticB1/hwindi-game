// The town, as data: roads, stops, river, railway, buildings. Invented for this game; no real street plan is used.
// Units are metres. x runs east, z runs south, y is up (three.js axes). A heading h points along (sin h, cos h).
import { rng, clamp } from './rng.js';

export const BOUNDS = { x: 300, z: 235 };
export const RAIL_Z = -135;

const N = {
  N1: [-245, -188], N2: [-130, -198], N3: [0, -186], N4: [128, -192],
  M1: [-255, -72], M2: [-140, -82], M3: [-20, -74], M4: [112, -86], M5: [248, -62],
  C1: [-248, 48], C2: [-134, 40], C3: [-14, 46], C4: [116, 34], C5: [252, 56],
  S1: [-238, 168], S2: [-122, 160], S3: [2, 176], S4: [126, 162], S5: [244, 172],
};
// [from, to, kind, ...points the road bends through]
const E = [
  ['N1', 'N2', 'street', [-190, -206]], ['N2', 'N3', 'avenue', [-62, -182]], ['N3', 'N4', 'street', [66, -200]],
  ['M1', 'M2', 'street', [-200, -66]], ['M2', 'M3', 'avenue', [-80, -88]], ['M3', 'M4', 'avenue', [44, -70]], ['M4', 'M5', 'avenue', [180, -84]],
  ['C1', 'C2', 'street', [-192, 56]], ['C2', 'C3', 'avenue', [-74, 34]], ['C3', 'C4', 'avenue', [52, 52]], ['C4', 'C5', 'dirt', [150, 62], [205, 40]],
  ['S1', 'S2', 'street', [-180, 178]], ['S2', 'S3', 'street', [-60, 184]], ['S3', 'S4', 'street', [64, 158]], ['S4', 'S5', 'avenue', [186, 180]],
  ['N1', 'M1', 'street', [-262, -130]], ['N2', 'M2', 'street', [-126, -140]], ['N3', 'M3', 'avenue', [-2, -130]], ['N4', 'M4', 'street', [128, -138]],
  ['M1', 'C1', 'street', [-240, -12]], ['M2', 'C2', 'street', [-148, -20]], ['M3', 'C3', 'avenue', [-28, -14]], ['M4', 'C4', 'street', [102, -26]], ['M5', 'C5', 'street', [264, 0]],
  ['C1', 'S1', 'street', [-256, 108]], ['C2', 'S2', 'street', [-120, 100]], ['C3', 'S3', 'avenue', [4, 112]], ['C4', 'S4', 'street', [130, 98]], ['C5', 'S5', 'street', [262, 114]],
  ['M1', 'C2', 'dirt', [-206, -18], [-176, 4]], ['C3', 'S2', 'dirt', [-52, 92], [-92, 116]], ['C4', 'S3', 'dirt', [80, 88], [44, 126]],
];
export const KINDS = {
  avenue: { width: 15, lane: 3.7 },
  street: { width: 11, lane: 2.8 },
  dirt: { width: 8, lane: 1.9 },
};

const catmull = (p0, p1, p2, p3, t) => {
  const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
};
function smooth(pts, step = 4) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const p0 = pts[i - 1] || [2 * a[0] - b[0], 2 * a[1] - b[1]];
    const p3 = pts[i + 2] || [2 * b[0] - a[0], 2 * b[1] - a[1]];
    const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push(catmull(p0, a, b, p3, k / n));
  }
  out.push(pts[pts.length - 1]);
  return out;
}
function line(pts) {
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, s, length: s[s.length - 1] };
}
// Point and unit direction at a distance along a polyline.
export function along(l, d) {
  d = clamp(d, 0, l.length);
  let lo = 0, hi = l.s.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (l.s[m] <= d) lo = m;
    else hi = m;
  }
  const a = l.pts[lo], b = l.pts[hi], len = l.s[hi] - l.s[lo] || 1, t = (d - l.s[lo]) / len;
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, fx: (b[0] - a[0]) / len, fz: (b[1] - a[1]) / len };
}

export const nodes = Object.entries(N).map(([id, [x, z]]) => ({ id, x, z, edges: [], robot: false }));
export const nodeById = Object.fromEntries(nodes.map((n) => [n.id, n]));
export const edges = E.map(([a, b, kind, ...mid], i) => {
  const l = line(smooth([N[a], ...mid, N[b]]));
  const e = { id: i, a, b, kind, width: KINDS[kind].width, lane: KINDS[kind].lane, ...l, rail: null, bridge: false, ford: false };
  nodeById[a].edges.push(i);
  nodeById[b].edges.push(i);
  return e;
});
// Traffic lights, which this part of the world calls robots.
for (const id of ['M2', 'M3', 'M4', 'C2', 'C3', 'C4']) nodeById[id].robot = true;

export const river = { width: 22, ...line(smooth([[212, -300], [182, -190], [192, -90], [176, 20], [186, 110], [172, 190], [184, 300]], 6)) };

const segDist = (px, pz, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return { t, x: a[0] + dx * t, z: a[1] + dz * t };
};
export function nearestOn(l, x, z) {
  let best = null, bd = Infinity;
  for (let i = 0; i < l.pts.length - 1; i++) {
    const q = segDist(x, z, l.pts[i], l.pts[i + 1]);
    const d = Math.hypot(q.x - x, q.z - z);
    if (d < bd) (bd = d), (best = { s: l.s[i] + q.t * (l.s[i + 1] - l.s[i]), x: q.x, z: q.z, i });
  }
  return { ...best, d: bd };
}

// Where roads meet the river and the railway.
for (const e of edges) {
  for (let i = 0; i < e.pts.length - 1; i++) {
    const a = e.pts[i], b = e.pts[i + 1];
    if ((a[1] - RAIL_Z) * (b[1] - RAIL_Z) < 0) {
      const t = (RAIL_Z - a[1]) / (b[1] - a[1]);
      e.rail = { x: a[0] + (b[0] - a[0]) * t, z: RAIL_Z, s: e.s[i] + t * (e.s[i + 1] - e.s[i]) };
    }
  }
  const wet = e.pts.map((p, i) => [nearestOn(river, p[0], p[1]).d, i]).sort((p, q) => p[0] - q[0])[0];
  if (wet[0] < 6) {
    e[e.kind === 'dirt' ? 'ford' : 'bridge'] = true;
    e.water = { s: e.s[wet[1]], x: e.pts[wet[1]][0], z: e.pts[wet[1]][1] };
  }
}
export const crossings = edges.filter((e) => e.rail).map((e) => ({ edge: e.id, ...e.rail }));

// The ground is flat but for three things worth driving over: the railway bank, the bridges and the speed humps.
export const RAIL_Y = 1; // the rails run on a low bank, so every level crossing is a small ramp
const rise = (d, half) => (Math.abs(d) >= half ? 0 : Math.cos((d / half) * (Math.PI / 2)) ** 2);
const BRIDGE = { half: 25, height: 1.3 };
export const HUMPS = []; // filled below, once the stops are known
const humpsOn = {};
export function heightAt(x, z) {
  const rail = Math.abs(z - RAIL_Z) - 1.7;
  if (rail < 7) return RAIL_Y * rise(Math.max(0, rail), 7);
  const r = roadAt(x, z);
  if (!r || r.over > 1.5) return 0;
  const e = edges[r.edge], side = r.over > 0 ? 1 - r.over / 1.5 : 1;
  if (e.bridge) return BRIDGE.height * rise(r.s - e.water.s, BRIDGE.half) * side;
  let y = 0;
  for (const h of humpsOn[e.id] || []) y = Math.max(y, h.height * rise(r.s - h.s, h.length / 2) * side);
  return y;
}

// A grid of road segments, so "what road am I on" is cheap.
const CELL = 24;
const grid = new Map();
const key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
for (const e of edges)
  for (let i = 0; i < e.pts.length - 1; i++) {
    const seen = new Set();
    for (const p of [e.pts[i], e.pts[i + 1]])
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) {
          const k = key(p[0] + dx * CELL, p[1] + dz * CELL);
          if (seen.has(k)) continue;
          seen.add(k);
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push([e, i]);
        }
  }
// The nearest road within about 24 m: { edge, s, d, x, z, over } where over < 0 means on the road. null if none.
export function roadAt(x, z) {
  let best = null;
  for (const [e, i] of grid.get(key(x, z)) || []) {
    const q = segDist(x, z, e.pts[i], e.pts[i + 1]);
    const d = Math.hypot(q.x - x, q.z - z);
    const over = d - e.width / 2;
    if (!best || over < best.over) best = { edge: e.id, s: e.s[i] + q.t * (e.s[i + 1] - e.s[i]), d, x: q.x, z: q.z, over };
  }
  return best;
}
export function nodeAt(x, z, r = 9) {
  return nodes.find((n) => Math.hypot(n.x - x, n.z - z) < r) || null;
}

// Stops. side is 1 for the right of the road from a to b, -1 for the left.
const STOP = [
  ['rank', 'Rank', 'M2', 'M3', 0.5, -1], ['market', 'Market', 'M3', 'C3', 0.52, 1], ['clinic', 'Clinic', 'C3', 'C4', 0.55, 1],
  ['college', 'College', 'S1', 'S2', 0.5, -1], ['flats', 'Flats', 'M5', 'C5', 0.5, -1], ['mall', 'Mall', 'N2', 'N3', 0.5, -1],
  ['depot', 'Depot', 'N3', 'N4', 0.55, 1], ['church', 'Church', 'C2', 'S2', 0.5, 1], ['stadium', 'Stadium', 'C5', 'S5', 0.5, -1],
  ['heights', 'Heights', 'M1', 'C1', 0.5, 1],
];
export const STOP_RADIUS = 16;
export const stops = STOP.map(([id, name, a, b, t, side]) => {
  const e = edges.find((x) => x.a === a && x.b === b);
  const p = along(e, e.length * t);
  const right = { x: -p.fz * side, z: p.fx * side };
  const off = e.width / 2;
  return {
    id, name, edge: e.id, s: e.length * t, side, road: { x: p.x, z: p.z }, dir: { x: p.fx, z: p.fz }, out: right,
    x: p.x + right.x * (off - 1.5), z: p.z + right.z * (off - 1.5), // the kerb where a kombi pulls in
    queue: { x: p.x + right.x * (off + 2.2), z: p.z + right.z * (off + 2.2) }, // where the queue stands
    heading: Math.atan2(p.fx, p.fz),
  };
});
export const stopById = Object.fromEntries(stops.map((s) => [s.id, s]));
// Speed humps where people cross on foot: a little before and after these stops.
for (const id of ['clinic', 'college', 'church', 'heights'])
  for (const way of [-1, 1]) {
    const q = stopById[id], e = edges[q.edge], s = q.s + way * 30, p = along(e, s);
    if (s < 18 || s > e.length - 18) continue;
    const h = { id: HUMPS.length, edge: e.id, s, x: p.x, z: p.z, heading: Math.atan2(p.fx, p.fz), width: e.width, length: 3.4, height: 0.14 };
    HUMPS.push(h);
    (humpsOn[e.id] ??= []).push(h);
  }

export function districtAt(x, z) {
  if (x > 196) return z < -10 ? 'flats' : 'riverside';
  if (z < RAIL_Z) return x < -40 ? 'mall' : 'industrial';
  if (x > -152 && x < 122 && z < 60) return 'downtown';
  if (x < -152 && z < 100) return 'township';
  return z > 100 && x < -60 ? 'college' : 'suburb';
}
const LOTS = {
  downtown: { w: [13, 22], d: [12, 18], h: [9, 34], gap: 2, back: 1, kinds: ['shop', 'office', 'office', 'tower'] },
  mall: { w: [16, 30], d: [14, 22], h: [6, 10], gap: 6, back: 5, kinds: ['shop', 'warehouse', 'shop'] },
  industrial: { w: [16, 30], d: [14, 24], h: [7, 12], gap: 5, back: 4, kinds: ['warehouse', 'warehouse', 'workshop'] },
  township: { w: [7, 10], d: [6, 9], h: [3, 4], gap: 3.5, back: 2.5, kinds: ['house', 'house', 'house', 'tuckshop'] },
  suburb: { w: [11, 16], d: [9, 13], h: [4, 7], gap: 8, back: 6, kinds: ['villa', 'villa', 'shop'] },
  college: { w: [14, 24], d: [10, 14], h: [6, 11], gap: 9, back: 6, kinds: ['hall', 'villa', 'hall'] },
  flats: { w: [16, 24], d: [10, 13], h: [12, 22], gap: 8, back: 5, kinds: ['flats', 'flats', 'shop'] },
  riverside: { w: [10, 16], d: [9, 12], h: [4, 7], gap: 9, back: 6, kinds: ['villa', 'house', 'shop'] },
};
const LANDMARK = {
  rank: [34, 16, 7], market: [36, 22, 5], clinic: [28, 16, 9], college: [40, 18, 12], flats: [30, 14, 26], mall: [46, 26, 12],
  depot: [36, 20, 10], church: [18, 26, 11], stadium: [44, 44, 16], heights: [20, 14, 8],
};

function corners(b, grow = 0) {
  const s = Math.sin(b.heading), c = Math.cos(b.heading), w = b.w / 2 + grow, d = b.d / 2 + grow;
  // local x is the building's width, local z its depth; heading turns local z onto (sin, cos)
  return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => [b.x + x * c + z * s, b.z - x * s + z * c]);
}
function overlap(a, b) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2 + 1.5) return false;
  const A = corners(a, 0.7), B = corners(b, 0.7);
  for (const h of [a.heading, a.heading + Math.PI / 2, b.heading, b.heading + Math.PI / 2]) {
    const ax = Math.sin(h), az = Math.cos(h);
    const pa = A.map((p) => p[0] * ax + p[1] * az), pb = B.map((p) => p[0] * ax + p[1] * az);
    if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
  }
  return true;
}
function clearOfRoads(b, room) {
  const cs = corners(b);
  const pts = [...cs, [b.x, b.z]];
  for (let i = 0; i < 4; i++) for (const t of [0.25, 0.5, 0.75]) pts.push([cs[i][0] + (cs[(i + 1) % 4][0] - cs[i][0]) * t, cs[i][1] + (cs[(i + 1) % 4][1] - cs[i][1]) * t]);
  return pts.every(([x, z]) => {
    if (Math.abs(x) > BOUNDS.x + 24 || Math.abs(z) > BOUNDS.z + 24 || Math.abs(z - RAIL_Z) < 7) return false;
    const r = roadAt(x, z);
    if (r && r.over < room) return false;
    return nearestOn(river, x, z).d > river.width / 2 + 5;
  });
}

export const buildings = [];
export const trees = [];
(function build() {
  const rand = rng(20270131);
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const range = ([a, b]) => a + rand() * (b - a);
  const add = (b, room) => {
    if (!clearOfRoads(b, room) || buildings.some((o) => overlap(o, b))) return false;
    buildings.push({ id: buildings.length, ...b });
    return true;
  };
  for (const s of stops) {
    const [w, d, h] = LANDMARK[s.id];
    const heading = Math.atan2(-s.out.x, -s.out.z); // its front looks at the road
    for (let back = 5; back < 30; back += 1) {
      const off = edges[s.edge].width / 2 + back + d / 2;
      if (add({ x: s.road.x + s.out.x * off, z: s.road.z + s.out.z * off, w, d, h, heading, kind: 'landmark', stop: s.id, district: districtAt(s.x, s.z), seed: Math.floor(rand() * 1e6) }, 3.5)) break;
    }
  }
  for (const e of edges)
    for (const side of [-1, 1])
      for (let s = 11; s < e.length - 8; ) {
        const p = along(e, s);
        const L = LOTS[districtAt(p.x, p.z)];
        const w = range(L.w), d = range(L.d);
        const mid = along(e, s + w / 2);
        const out = { x: -mid.fz * side, z: mid.fx * side };
        const off = e.width / 2 + 3.6 + rand() * L.back + d / 2;
        const ok = rand() < (e.kind === 'dirt' ? 0.4 : 0.93) && add({ x: mid.x + out.x * off, z: mid.z + out.z * off, w, d, h: range(L.h), heading: Math.atan2(-out.x, -out.z), kind: pick(L.kinds), stop: null, district: districtAt(mid.x, mid.z), seed: Math.floor(rand() * 1e6) }, 2.6);
        s += ok ? w + L.gap * (0.5 + rand()) : 5;
      }
  for (let i = 0; i < 1500 && buildings.length < 420; i++) {
    const x = (rand() * 2 - 1) * BOUNDS.x, z = (rand() * 2 - 1) * BOUNDS.z, D = districtAt(x, z), L = LOTS[D];
    if (D === 'downtown' && rand() < 0.4) continue;
    add({ x, z, w: range(L.w), d: range(L.d), h: range(L.h), heading: Math.floor(rand() * 4) * (Math.PI / 2) + (rand() - 0.5) * 0.2, kind: pick(L.kinds), stop: null, district: D, seed: Math.floor(rand() * 1e6) }, 9);
  }
  const clearSpot = (x, z) => !buildings.some((b) => overlap(b, { x, z, w: 1.6, d: 1.6, heading: 0 })) && !stops.some((s) => Math.hypot(s.queue.x - x, s.queue.z - z) < 13) && nearestOn(river, x, z).d > river.width / 2 + 2 && Math.abs(z - RAIL_Z) > 5;
  for (const e of edges)
    for (const side of [-1, 1])
      for (let s = 14; s < e.length - 12; s += 9 + rand() * 12) {
        const p = along(e, s), off = e.width / 2 + 2.9;
        const x = p.x - p.fz * side * off, z = p.z + p.fx * side * off;
        const r = roadAt(x, z);
        if (rand() < 0.6 && r && r.over > 2 && clearSpot(x, z)) trees.push({ x, z, r: 0.35, size: 0.7 + rand() * 0.6, street: true, seed: Math.floor(rand() * 1e6) });
      }
  for (let i = 0; i < 500; i++) {
    const x = (rand() * 2 - 1) * BOUNDS.x, z = (rand() * 2 - 1) * BOUNDS.z, r = roadAt(x, z);
    if ((!r || r.over > 5) && clearSpot(x, z)) trees.push({ x, z, r: 0.4, size: 0.7 + rand() * 0.9, street: false, seed: Math.floor(rand() * 1e6) });
  }
})();

// Solid things near a point, from a grid.
const solids = new Map();
const SC = 30;
const put = (x, z, o) => {
  const k = `${Math.floor(x / SC)},${Math.floor(z / SC)}`;
  if (!solids.has(k)) solids.set(k, []);
  if (!solids.get(k).includes(o)) solids.get(k).push(o);
};
for (const b of buildings) {
  const r = Math.hypot(b.w, b.d) / 2 + 3;
  for (let x = b.x - r; x <= b.x + r + SC; x += SC) for (let z = b.z - r; z <= b.z + r + SC; z += SC) put(Math.min(x, b.x + r), Math.min(z, b.z + r), b);
}
for (const t of trees) for (const dx of [-3, 3]) for (const dz of [-3, 3]) put(t.x + dx, t.z + dz, t);
// Push a circle out of anything solid. Returns { x, z, nx, nz, hit } with the wall's normal, or null.
export function collide(x, z, r) {
  let out = null;
  for (const o of solids.get(`${Math.floor(x / SC)},${Math.floor(z / SC)}`) || []) {
    let nx, nz, push;
    if (o.w) {
      const s = Math.sin(o.heading), c = Math.cos(o.heading), dx = x - o.x, dz = z - o.z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      const qx = clamp(lx, -o.w / 2, o.w / 2), qz = clamp(lz, -o.d / 2, o.d / 2);
      let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
      if (d >= r) continue;
      if (d < 1e-6) {
        const px = o.w / 2 - Math.abs(lx), pz = o.d / 2 - Math.abs(lz);
        if (px < pz) (ex = Math.sign(lx) || 1), (ez = 0), (push = px + r);
        else (ex = 0), (ez = Math.sign(lz) || 1), (push = pz + r);
      } else (ex /= d), (ez /= d), (push = r - d);
      nx = ex * c + ez * s;
      nz = -ex * s + ez * c;
    } else {
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz);
      if (d >= r + o.r) continue;
      nx = d ? dx / d : 1;
      nz = d ? dz / d : 0;
      push = r + o.r - d;
    }
    x += nx * push;
    z += nz * push;
    out = { x, z, nx, nz, hit: o };
  }
  const w = nearestOn(river, x, z);
  if (w.d < river.width / 2 + r - 0.5) {
    const road = roadAt(x, z);
    if (!road || road.over > -0.6) {
      // off the bridge or into the water: back onto the bank, or back onto the bridge
      const onBridge = road && road.over < 2.5;
      const cx = onBridge ? road.x : w.x, cz = onBridge ? road.z : w.z;
      const d = Math.hypot(x - cx, z - cz) || 1, sgn = onBridge ? -1 : 1;
      const nx = (sgn * (x - cx)) / d, nz = (sgn * (z - cz)) / d;
      const push = onBridge ? road.over + 0.6 : river.width / 2 + r - 0.5 - w.d;
      x += nx * push;
      z += nz * push;
      out = { x, z, nx, nz, hit: 'river' };
    }
  }
  if (Math.abs(x) > BOUNDS.x || Math.abs(z) > BOUNDS.z) {
    const nx = Math.abs(x) > BOUNDS.x ? -Math.sign(x) : 0, nz = Math.abs(z) > BOUNDS.z ? -Math.sign(z) : 0;
    out = { x: (x = clamp(x, -BOUNDS.x, BOUNDS.x)), z: (z = clamp(z, -BOUNDS.z, BOUNDS.z)), nx, nz, hit: 'edge' };
  }
  return out;
}

// Shortest way along the roads. from and to: { edge, s }. Returns { length, points: [[x, z]], legs: [{edge, dir, s0, s1}] }.
export function route(from, to, { dirt = true, dirtCost = 1.35 } = {}) {
  const cost = (e, len) => len * (e.kind === 'dirt' ? dirtCost : e.kind === 'avenue' ? 0.9 : 1);
  const fe = edges[from.edge], te = edges[to.edge];
  const legs = [];
  if (from.edge === to.edge) legs.push({ edge: fe.id, dir: to.s >= from.s ? 1 : -1, s0: from.s, s1: to.s });
  else {
    const dist = {}, prev = {}, done = new Set();
    dist[fe.a] = cost(fe, from.s);
    dist[fe.b] = cost(fe, fe.length - from.s);
    prev[fe.a] = prev[fe.b] = null;
    for (;;) {
      let u = null;
      for (const k in dist) if (!done.has(k) && (u == null || dist[k] < dist[u])) u = k;
      if (u == null) break;
      done.add(u);
      for (const id of nodeById[u].edges) {
        const e = edges[id];
        if (id === from.edge || (!dirt && e.kind === 'dirt' && id !== to.edge)) continue;
        const v = e.a === u ? e.b : e.a, d = dist[u] + cost(e, e.length);
        if (dist[v] == null || d < dist[v]) (dist[v] = d), (prev[v] = { edge: id, node: u });
      }
    }
    const viaA = (dist[te.a] ?? Infinity) + cost(te, to.s), viaB = (dist[te.b] ?? Infinity) + cost(te, te.length - to.s);
    let n = viaA <= viaB ? te.a : te.b;
    legs.unshift(n === te.a ? { edge: te.id, dir: 1, s0: 0, s1: to.s } : { edge: te.id, dir: -1, s0: te.length, s1: to.s });
    while (prev[n]) {
      const e = edges[prev[n].edge], dir = e.b === n ? 1 : -1;
      legs.unshift({ edge: e.id, dir, s0: dir > 0 ? 0 : e.length, s1: dir > 0 ? e.length : 0 });
      n = prev[n].node;
    }
    legs.unshift(n === fe.a ? { edge: fe.id, dir: -1, s0: from.s, s1: 0 } : { edge: fe.id, dir: 1, s0: from.s, s1: fe.length });
  }
  const points = [];
  let length = 0;
  for (const g of legs) {
    const e = edges[g.edge], n = Math.max(1, Math.ceil(Math.abs(g.s1 - g.s0) / 5));
    length += Math.abs(g.s1 - g.s0);
    for (let i = points.length ? 1 : 0; i <= n; i++) {
      const p = along(e, g.s0 + ((g.s1 - g.s0) * i) / n);
      points.push([p.x, p.z]);
    }
  }
  return { length, points, legs };
}
