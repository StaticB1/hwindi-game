// Things people leave by the kerb. They stand still until the kombi (or something the kombi hit) sends them flying.
import { edges, along, stops, collide, heightAt, roadAt, nodeAt, RAIL_Z } from './city.js';
import { rng, clamp, wrap } from './rng.js';

// half height, radius, how much of the kombi's speed one costs, points when knocked
export const LOOSE = {
  cone: { half: 0.36, r: 0.3, drag: 0.004, points: 2 },
  crate: { half: 0.3, r: 0.42, drag: 0.012, points: 4 },
  bin: { half: 0.5, r: 0.38, drag: 0.018, points: 4 },
  drum: { half: 0.45, r: 0.36, drag: 0.03, points: 5 },
  stool: { half: 0.25, r: 0.3, drag: 0.005, points: 3 },
  box: { half: 0.28, r: 0.38, drag: 0.006, points: 3 },
};
const SETS = [['cone', 'cone', 'cone'], ['crate', 'crate', 'box', 'crate'], ['bin', 'bin'], ['drum', 'drum', 'drum'], ['stool', 'stool', 'box'], ['box', 'box', 'crate', 'stool'], ['bin', 'box']];

const places = (() => {
  const r = rng(4021), out = [];
  for (const e of edges)
    for (let s = 20 + r() * 14; s < e.length - 18; s += 22 + r() * 26) {
      const set = SETS[Math.floor(r() * SETS.length)], side = r() < 0.5 ? 1 : -1;
      set.forEach((kind, i) => {
        const p = along(e, s + i * (kind === 'cone' ? 2.2 : 1.05)), off = e.width / 2 + 0.75 + r() * 0.35;
        const x = p.x - p.fz * side * off, z = p.z + p.fx * side * off;
        if (collide(x, z, 0.75) || roadAt(x, z).over < 0.3 || nodeAt(x, z, 13) || Math.abs(z - RAIL_Z) < 11 || stops.some((q) => Math.hypot(q.queue.x - x, q.queue.z - z) < 9)) return;
        out.push({ kind, x, z, turn: r() * 6.28 });
      });
    }
  return out;
})();
export const makeLoose = () => places.map((p, id) => ({ id, kind: p.kind, x: p.x, y: LOOSE[p.kind].half + heightAt(p.x, p.z), z: p.z, rx: 0, ry: p.turn, rz: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, moving: false, hit: false }));

// One tick. Calls smash(thing) the first time the kombi knocks one.
export function stepLoose(g, dt, smash) {
  const k = g.kombi, sn = Math.sin(k.heading), cs = Math.cos(k.heading);
  for (const o of g.loose) {
    const dx = o.x - k.x, dz = o.z - k.z;
    const L = LOOSE[o.kind];
    if (k.speed > 0.5 && dx * dx + dz * dz < 12 && o.y < 2.2) {
      const f = dx * sn + dz * cs, l = dx * cs - dz * sn; // forward, left
      const ex = 2.42 + L.r - Math.abs(f), ez = 0.98 + L.r - Math.abs(l);
      if (ex > 0 && ez > 0) {
        const front = ex < ez + 0.5, nf = front ? Math.sign(f) : 0, nl = front ? l * 0.55 : Math.sign(l);
        const nx = sn * nf + cs * nl, nz = cs * nf - sn * nl;
        const push = k.vx * nx + k.vz * nz - (o.vx * nx + o.vz * nz);
        o.x += nx * (front ? ex : ez);
        o.z += nz * (front ? ex : ez);
        if (push > 0.4) {
          const v = push * 1.25, kick = g.luck();
          o.vx += nx * v;
          o.vz += nz * v;
          o.vy = Math.max(o.vy, 1.2 + push * (0.16 + kick * 0.2));
          o.wx = (g.luck() - 0.5) * push * 1.6;
          o.wy = (g.luck() - 0.5) * push;
          o.wz = (g.luck() - 0.5) * push * 1.6;
          o.moving = true;
          k.vx *= 1 - L.drag;
          k.vz *= 1 - L.drag;
          if (!o.hit && push > 2.5) (o.hit = true), smash(o, L, push);
        }
      }
    }
    if (!o.moving) continue;
    o.vy -= 14 * dt;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    o.z += o.vz * dt;
    o.rx += o.wx * dt;
    o.ry += o.wy * dt;
    o.rz += o.wz * dt;
    // lying on its side it is as high as it is wide
    const lie = Math.abs(Math.cos(o.rx) * Math.cos(o.rz)), floor = heightAt(o.x, o.z) + L.half * lie + L.r * (1 - lie);
    if (o.y <= floor) {
      o.y = floor;
      if (o.vy < -1.6) (o.vy *= -0.38), (o.wx *= 0.7), (o.wz *= 0.7);
      else o.vy = 0;
      const drag = Math.max(0, 1 - 2.6 * dt);
      o.vx *= drag;
      o.vz *= drag;
      // tip over onto the nearest flat side
      if (!o.vy) for (const a of ['rx', 'rz']) {
        const rest = Math.round(o[a] / (Math.PI / 2)) * (Math.PI / 2);
        o['w' + a[1]] *= drag * drag;
        o[a] += clamp(wrap(rest - o[a]), -5 * dt, 5 * dt);
      }
      o.wy *= drag;
      if (!o.vy && Math.hypot(o.vx, o.vz) < 0.15 && Math.abs(o.wx) + Math.abs(o.wz) < 0.2) (o.moving = false), (o.vx = o.vz = o.wx = o.wy = o.wz = 0);
    }
    const c = collide(o.x, o.z, L.r);
    if (c) {
      o.x = c.x;
      o.z = c.z;
      const into = o.vx * c.nx + o.vz * c.nz;
      if (into < 0) (o.vx -= c.nx * into * 1.5), (o.vz -= c.nz * into * 1.5);
    }
  }
}
