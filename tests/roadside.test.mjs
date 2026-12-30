import test from 'node:test';
import assert from 'node:assert/strict';
import { robots, lamps, stopSigns, gates, roadblock, clearOfRoad } from '../sim/roadside.js';
import { nodes, edges, roadAt, collide, crossings, RAIL_Z, trees } from '../sim/city.js';
import { DAYS } from '../sim/days.js';
import { playShift } from '../scripts/balance.mjs';

// what stands on the ground, and how far it reaches from its middle
const posts = [
  ...robots.map((p) => ({ what: `light ${p.node.id} ${edges[p.edge].a}${edges[p.edge].b}`, r: 0.35, ...p })),
  ...lamps.map((p) => ({ what: `lamp ${edges[p.edge].a}${edges[p.edge].b} ${p.s}`, r: 0.1, ...p })),
  ...stopSigns.map((p) => ({ what: `stop sign ${p.stop}`, r: 0.72, ...p })),
  ...gates.map((p) => ({ what: `barrier ${edges[p.crossing.edge].a}${edges[p.crossing.edge].b}`, r: 0.4, ...p })),
  ...roadblock.drums.map((p) => ({ what: 'roadblock drum', r: 0.34, ...p })),
  ...roadblock.boards.map((p) => ({ what: 'roadblock board', r: 0.74, ...p })),
];

test('no light, pole, barrier or sign stands in a road, a building or the railway', () => {
  for (const p of posts) {
    assert.ok(roadAt(p.x, p.z).over >= p.r, `${p.what} is ${(p.r - roadAt(p.x, p.z).over).toFixed(2)} m into the road`);
    if (!p.what.startsWith('stop')) assert.equal(collide(p.x, p.z, 0.15), null, `${p.what} stands in something`);
    assert.ok(Math.abs(p.z - RAIL_Z) > 3.4, `${p.what} stands where the train runs`);
  }
  for (const t of trees) assert.ok(clearOfRoad(t.x, t.z, t.r), 'a tree in the road');
});

test('every road into a junction with lights has one near it, facing the traffic', () => {
  for (const n of nodes.filter((x) => x.robot)) for (const id of n.edges) {
    const own = robots.filter((r) => r.node === n && r.edge === id);
    assert.equal(own.length, 1, `${n.id} ${id}`);
    const [r] = own, dx = r.x - n.x, dz = r.z - n.z;
    assert.ok(Math.hypot(dx, dz) < 20, `${n.id} ${id} is ${Math.hypot(dx, dz).toFixed(0)} m away`);
    assert.ok(Math.sin(r.heading) * dx + Math.cos(r.heading) * dz > 0, `${n.id} ${id} faces the junction`);
  }
});

test('a closed barrier covers the lane that drives at the railway, and no more than its half', () => {
  assert.equal(gates.length, crossings.length * 2);
  for (const g of gates) {
    const e = edges[g.crossing.edge], tip = g.x + g.side * g.length;
    assert.ok(roadAt(g.x + g.side * g.length * 0.5, g.z).over < -1);
    assert.ok(roadAt(tip, g.z).d < 0.6, `${e.a}${e.b}`);
  }
});

for (const day of [DAYS[0], DAYS[3], DAYS[4]])
  test(`${day.name}: nothing drives through a light, pole or sign`, () => {
    let seen = 0, tick = 0;
    playShift({ seed: 3, day }, 1, (g) => {
      if (tick++ % 6) return;
      for (const a of [...g.cars, ...g.rivals]) {
        if (a.px || a.pz || a.ph) continue; // knocked off its line by the player
        seen++;
        const s = Math.sin(a.heading), c = Math.cos(a.heading);
        for (const p of posts) {
          const dx = p.x - a.x, dz = p.z - a.z;
          if (dx * dx + dz * dz > 25) continue;
          const f = Math.abs(dx * s + dz * c), l = Math.abs(dx * c - dz * s);
          assert.ok(f > a.size[0] / 2 || l > a.size[1] / 2 + 0.08, `a ${a.kind} drives through the ${p.what}`);
        }
      }
    });
    assert.ok(seen > 5000);
  });
