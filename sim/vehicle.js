// The kombi: an arcade car with a real body. Tyres that let go, four springs, gears, and weight that grows with every passenger.
import { clamp } from './rng.js';
import { roadAt, collide, edges, heightAt } from './city.js';

export const BASE = { top: 23, power: 10.5, brake: 17, grip: 8.5, turn: 2.0, soft: 1 };
export const GRAVITY = 14; // a little more than real: short hops, no floating
// springs, per wheel and per unit of mass
const K = 26, C = 1.9, SAG = GRAVITY / 4 / K, STOP = 0.15;
const WHEELS = [[0.89, 1.57], [-0.89, 1.57], [0.89, -1.55], [-0.89, -1.55]]; // left, forward: front left, front right, rear left, rear right
const GEARS = [0, 6.5, 11.5, 16.5, 21, 99];
const PULL = [1, 1.3, 1.08, 0.98, 0.92, 0.88];

export function makeKombi(x, z, heading) {
  const y = heightAt(x, z);
  return {
    x, z, heading, vx: 0, vz: 0, speed: 0, forward: 0, side: 0, yaw: 0, steer: 0, throttle: 0, braking: false, handbrake: false, sliding: false, surface: 'tar', accel: 0, lateral: 0, size: [4.8, 1.8], v: 0, doorOpen: false, bump: 0,
    y, air: 0, heave: 0, pitch: 0, roll: 0, wheels: WHEELS.map(() => ({ travel: 0, skid: 0, load: 1 })), rpm: 0.15, gear: 1, skid: 0, drift: 0, mass: 1, landed: null,
    body: { y, vy: 0, vp: 0, vr: 0, shift: 0, was: WHEELS.map(() => 0) },
  };
}

// The body on its four springs. holes: a function giving how deep the road is broken at a point.
function ride(k, dt, ax, ay, holes) {
  const b = k.body, sn = Math.sin(k.heading), cs = Math.cos(k.heading), rough = { tar: 0.004, dirt: 0.035, verge: 0.05, water: 0.03 }[k.surface] * clamp(k.speed / 8, 0, 1);
  let up = 0, nose = 0, left = 0, down = 0, mean = 0, fall = 0;
  WHEELS.forEach(([l, f], i) => {
    const x = k.x + sn * f + cs * l, z = k.z + cs * f - sn * l;
    const ground = heightAt(x, z) + rough * Math.sin(x * 1.9 + i) * Math.cos(z * 2.3 - i) - (holes ? holes(x, z) : 0);
    const c = ground - (b.y + k.roll * l - k.pitch * f), dc = clamp((c - b.was[i]) / dt, -7, 7);
    b.was[i] = c;
    const load = Math.max(0, GRAVITY / 4 + K * c + C * dc + (c > STOP ? (c - STOP) * K * 5 : 0));
    const w = k.wheels[i];
    w.load = load / (GRAVITY / 4);
    w.y = c > -SAG ? ground : ground - c - SAG; // hanging at full stretch when the ground is further away
    if (c > -SAG) down++;
    fall = Math.max(fall, -b.vy);
    up += load;
    nose -= load * f;
    left += load * l;
    mean += w.y / 4;
  });
  b.vy += (up - GRAVITY) * dt;
  // weight moves back when you pull away, forward when you brake, and out when you corner
  b.vp += (nose * 0.5 - (down ? ax * 0.52 : 0) - b.vp * 2.4) * dt;
  b.vr += (left * 1.3 + (down ? ay * 0.85 * k.mass : 0) - b.vr * 1.4) * dt;
  b.y += b.vy * dt;
  k.pitch = clamp(k.pitch + b.vp * dt, -0.32, 0.32);
  k.roll = clamp(k.roll + b.vr * dt, -0.24, 0.24);
  k.y = mean;
  k.heave = clamp(b.y - mean, -0.3, 0.3);
  if (b.y < mean - 0.3) (b.y = mean - 0.3), (b.vy = Math.max(b.vy, 0));
  for (const w of k.wheels) w.travel = w.y - mean;
  k.landed = null;
  if (!down) k.air += dt;
  else {
    if (k.air > 0.12) k.landed = { air: k.air, force: fall };
    k.air = 0;
  }
}

// input: { throttle: -1..1 (back is brake, then reverse), steer: -1..1 (right is +), handbrake }. car: BASE plus upgrades. event: { wet, slow, load (people aboard), draft 0..1, holes }.
export function driveKombi(k, input, dt, car, event) {
  const road = roadAt(k.x, k.z);
  const on = road && road.over < 0.4;
  const kind = on ? edges[road.edge].kind : 'verge';
  const e = on ? edges[road.edge] : null;
  k.surface = e && e.ford && Math.abs(road.s - e.water.s) < 12 ? 'water' : kind === 'dirt' ? 'dirt' : kind === 'verge' ? 'verge' : 'tar';
  k.road = on ? road : null;
  k.mass = 1 + (event.load || 0) * 0.018; // a full kombi weighs a quarter more
  const S = { tar: [1, 1], dirt: [0.86, 0.62], verge: [0.55, 0.62], water: [0.4, 0.55] }[k.surface];
  const wet = event.wet ? car.wet || 0.5 : 1;
  const flying = k.air > 0.04;
  const grip = flying ? 0 : car.grip * S[1] * wet;
  const draft = event.draft || 0;
  const top = car.top * S[0] * (event.slow || 1) + draft * 3;
  const sn = Math.sin(k.heading), cs = Math.cos(k.heading);
  let f = k.vx * sn + k.vz * cs, s = -k.vx * cs + k.vz * sn; // forward, and to the right
  const f0 = f;
  k.steer += clamp(clamp(input.steer || 0, -1, 1) - k.steer, -7 * dt, 7 * dt);
  const th = clamp(input.throttle || 0, -1, 1);
  k.throttle = th;
  k.handbrake = Boolean(input.handbrake);
  k.braking = (th < 0 && f > 0.5) || k.handbrake;

  // gears: strong at the bottom, a breath between each
  const b = k.body;
  b.shift = Math.max(0, b.shift - dt);
  if (f < -0.5) k.gear = -1;
  else {
    if (k.gear < 1) k.gear = 1;
    if (f > GEARS[k.gear] && k.gear < 5 && !b.shift && !flying) (k.gear += 1), (b.shift = 0.16);
    else if (k.gear > 1 && f < GEARS[k.gear - 1] - 2.2) k.gear -= 1;
  }
  const low = k.gear > 1 ? GEARS[k.gear - 1] : 0, high = k.gear === 5 ? car.top + 2 : GEARS[Math.max(1, k.gear)];
  const spin = clamp(0.3 + (0.62 * (Math.abs(f) - low * 0.55)) / (high - low * 0.55) + (flying && th > 0 ? 0.3 : 0), 0.12, 1);
  k.rpm += ((Math.abs(f) < 0.6 ? 0.15 + Math.max(0, th) * 0.3 : spin) - k.rpm) * Math.min(1, 14 * dt);
  const pull = (PULL[Math.max(1, k.gear)] * (b.shift ? 0.25 : 1) * (1 + draft * 0.3)) / k.mass, bite0 = 1 / (1 + (k.mass - 1) * 0.5);
  if (!flying) {
    if (th > 0) f += f < 0 ? car.brake * dt : car.power * th * pull * Math.max(0, 1 - (f / top) ** 2) * dt * (k.handbrake ? 0.45 : 1);
    else if (th < 0) f += f > 0.5 ? car.brake * bite0 * (event.wet ? 0.65 : 1) * th * dt : f > -5 ? 7 * th * dt : 0;
    if (f > top) f -= (f - top) * 2.2 * dt; // rough ground holds it back
    f -= f * (th === 0 ? 0.55 : 0.04) * dt;
    if (th === 0 && Math.abs(f) < 0.25) f = 0;
    if (k.handbrake) f -= clamp(f, -1, 1) * (Math.abs(k.steer) > 0.35 && k.speed > 6 ? 2.5 : 11) * dt; // held straight it stops you; with the wheel over it swings the tail
  }

  // The tail lets go on the handbrake, on a hard brake with the wheel over, or on power where the ground is loose. Power keeps it out, letting go gathers it up.
  const turnIn = Math.abs(k.steer), slipAngle = Math.atan2(s, Math.max(2, Math.abs(f)));
  const loose = S[1] * wet < 0.75;
  const kick = !flying && k.speed > 6 && ((k.handbrake && turnIn > 0.3) || (th < -0.7 && turnIn > 0.75 && k.speed > 12) || (loose && th > 0.8 && turnIn > 0.7 && k.speed > 8));
  const holds = k.speed > 5 && Math.abs(slipAngle) > 0.16 && th > 0.2 && turnIn > 0.15;
  k.drift = clamp(k.drift + (kick ? 7 : holds ? 0.6 : -2.6) * dt, 0, 1);

  const most = grip * 1.75 * (1 - 0.5 * k.drift) * (k.handbrake ? 0.6 : 1); // the hardest the tyres can push sideways
  const pace = Math.abs(f), bite = clamp(pace / 5, 0, 1);
  const wanted = Math.min(car.turn, (grip * 1.75 * 1.12) / Math.max(4, pace)); // steer no harder than the front tyres hold
  let target = -k.steer * Math.sign(f || 1) * bite * (wanted + k.drift * 0.75);
  target -= slipAngle * k.drift * 1.5; // the nose is drawn back to where you are going, so a slide can be held
  if (!flying) k.yaw += (target - k.yaw) * Math.min(1, (10 - 4 * k.drift) * dt);
  else k.yaw *= 1 - 0.4 * dt;
  k.heading += k.yaw * dt;
  // turning the body leaves the old velocity behind: that is the slide, and grip pulls it back
  const vx = f * sn - s * cs, vz = f * cs + s * sn;
  const s2 = Math.sin(k.heading), c2 = Math.cos(k.heading);
  f = vx * s2 + vz * c2;
  s = -vx * c2 + vz * s2;
  const had = Math.hypot(f, s);
  const lost = clamp(s * Math.min(1, grip * 1.3 * dt), -most * dt, most * dt);
  s -= lost;
  if (f > 1 && !flying) f = Math.max(f, Math.min(f + Math.abs(lost) * 0.45, had * (1 - 0.3 * dt))); // a slide caught well keeps most of its speed
  if (!flying) f *= 1 - 0.55 * k.drift * Math.min(1, Math.abs(s) / 6) * dt; // rubber left on the road is speed left behind
  k.vx = f * s2 - s * c2;
  k.vz = f * c2 + s * s2;
  k.x += k.vx * dt;
  k.z += k.vz * dt;
  k.forward = f;
  k.side = s;
  k.speed = k.v = Math.hypot(k.vx, k.vz);
  k.sliding = !flying && Math.abs(s) > 2 && k.speed > 5;
  k.accel += (clamp((f - f0) / dt, -25, 25) - k.accel) * Math.min(1, 12 * dt);
  k.lateral = k.yaw * f;
  const spinUp = !flying && th > 0.9 && f < 4 && f > 0.2 ? 0.5 : 0;
  k.skid = flying ? 0 : clamp((Math.abs(s) - 1.2) / 5, 0, 1);
  k.wheels.forEach((w, i) => { w.skid = flying ? 0 : Math.max(k.skid, i > 1 ? Math.max(spinUp, k.handbrake && k.speed > 3 ? 0.8 : 0) : 0, th < -0.8 && f > 9 ? 0.45 : 0); });
  if (k.bump > 0) k.bump = Math.max(0, k.bump - dt * 3);
  ride(k, dt, k.accel, clamp(k.lateral, -18, 18), event.holes);

  // walls: two circles, nose and tail
  let hit = null;
  for (const o of [1.45, -1.45]) {
    const c = collide(k.x + s2 * o, k.z + c2 * o, 1.0);
    if (!c) continue;
    k.x = c.x - s2 * o;
    k.z = c.z - c2 * o;
    const into = k.vx * c.nx + k.vz * c.nz;
    if (into < 0) {
      k.vx -= c.nx * into * 1.25;
      k.vz -= c.nz * into * 1.25;
      k.vx *= 0.94;
      k.vz *= 0.94;
      if (!hit || -into > hit.force) hit = { force: -into, what: typeof c.hit === 'string' ? c.hit : c.hit.w ? 'wall' : 'tree' };
      // a glancing wall turns the nose along it instead of stopping you dead
      const side = c.nx * c2 - c.nz * s2;
      k.heading += clamp(side * o * 0.05 * -into, -0.09, 0.09);
      jolt(k, -into, c.nx, c.nz);
    }
  }
  k.speed = k.v = Math.hypot(k.vx, k.vz);
  return hit;
}

// A blow rocks the body on its springs. n is the way the blow pushes.
export function jolt(k, force, nx, nz) {
  const s = Math.sin(k.heading), c = Math.cos(k.heading), f = Math.min(force, 14);
  k.body.vp += (nx * s + nz * c) * f * -0.09; // pushed back: the nose dips
  k.body.vr += (nx * c - nz * s) * f * -0.16;
  k.body.vy += f * 0.05;
}

const MASS = { hatch: 0.75, saloon: 0.9, pickup: 1, truck: 3, kombi: 1.3 };
// Two bodies touching: separate them and share the push by weight. Returns the closing speed, or 0.
export function knock(k, o, r = 1.75) {
  let worst = 0;
  const hl = Math.max(0, (o.size ? o.size[0] : 1) / 2 - 0.9), sx = Math.sin(o.heading || 0), sz = Math.cos(o.heading || 0);
  const heavy = MASS[o.kind], share = heavy ? heavy / (heavy + 1.3 * k.mass) : 0.55;
  for (const a of [1.4, -1.4])
    for (const b of hl ? [hl, 0, -hl] : [0]) {
      const kx = k.x + Math.sin(k.heading) * a, kz = k.z + Math.cos(k.heading) * a;
      const dx = kx - (o.x + sx * b), dz = kz - (o.z + sz * b), d = Math.hypot(dx, dz);
      if (d >= r || d === 0) continue;
      const nx = dx / d, nz = dz / d;
      const ovx = sx * (o.v || 0) + (o.pvx || 0), ovz = sz * (o.v || 0) + (o.pvz || 0);
      const rel = (k.vx - ovx) * nx + (k.vz - ovz) * nz;
      k.x += nx * (r - d);
      k.z += nz * (r - d);
      if (rel < 0) {
        const j = -rel * 1.35;
        k.vx += nx * j * share;
        k.vz += nz * j * share;
        if (o.shove && -rel > 1) o.shove(-nx * j * (1 - share), -nz * j * (1 - share), (sx * nz - sz * nx) * b * j * (1 - share) * 0.22);
        jolt(k, -rel * share, nx, nz);
        worst = Math.max(worst, -rel);
      }
    }
  k.speed = k.v = Math.hypot(k.vx, k.vz);
  return worst;
}
