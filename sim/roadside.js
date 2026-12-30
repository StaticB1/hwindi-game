// Everything that stands beside the road: traffic lights, lamp posts, stop signs, level-crossing barriers and the police roadblock.
// The screen draws exactly these, and tests/roadside.test.mjs checks that none of them stands where anything drives.
import { nodes, edges, along, roadAt, collide, stops, crossings, RAIL_Z } from './city.js';
import { CHECKPOINT } from './game.js';

const KERB = 0.95; // from the edge of the tar to the middle of a post
const beside = (e, s, off) => {
  const p = along(e, s);
  return { x: p.x + p.fz * off, z: p.z - p.fx * off, heading: Math.atan2(p.fx, p.fz) };
};
export const clearOfRoad = (x, z, room = 0) => (roadAt(x, z)?.over ?? Infinity) >= room;

// One light for each road into a junction, facing the traffic that comes in: on its left at the kerb, or across from there when another road
// runs through that corner, and as near the junction as there is pavement to stand on.
export const robots = [];
for (const node of nodes) for (const id of node.robot ? node.edges : []) {
  const e = edges[id], dir = node.id === e.a ? 1 : -1;
  const spot = (side, far) => {
    for (let d = 8; d <= far; d += 0.5) {
      const p = beside(e, dir > 0 ? d : e.length - d, -dir * side * (e.width / 2 + KERB));
      if (clearOfRoad(p.x, p.z, KERB - 0.05) && !collide(p.x, p.z, 0.45) && robots.every((r) => Math.hypot(r.x - p.x, r.z - p.z) > 2.5)) return { ...p, side, d };
    }
    return null;
  };
  const at = spot(1, 14.5) || spot(-1, 18) || spot(1, 24) || spot(-1, 24);
  if (at) robots.push({ ...at, node, edge: id, heading: at.heading + (dir > 0 ? 0 : Math.PI) });
}

export const lamps = [];
for (const e of edges) {
  if (e.kind === 'dirt') continue;
  for (let s = 24; s < e.length - 7; s += 31) {
    const p = beside(e, s, e.width / 2 + 2.53);
    if (stops.some((q) => Math.hypot(q.queue.x - p.x, q.queue.z - p.z) < 13)) continue;
    if (!clearOfRoad(p.x, p.z, 0.8) || Math.abs(p.z - RAIL_Z) < 4.5 || collide(p.x, p.z, 0.15)) continue; // another road, the railway, a wall or a tree is here
    lamps.push({ ...p, edge: e.id, s });
  }
}

export const stopSigns = stops.map((s) => ({
  stop: s.id, heading: s.heading,
  x: s.queue.x + s.out.x * 1.7 + Math.sin(s.heading) * 4, z: s.queue.z + s.out.z * 1.7 + Math.cos(s.heading) * 4,
}));

// A barrier each side of the line, across the half of the road that drives at it. side is 1 when the arm reaches east from its post.
export const gates = crossings.flatMap((crossing) => [-1, 1].map((side) => {
  const z = RAIL_Z + side * 5, e = edges[crossing.edge];
  const middle = e.pts.map((a, i) => [a, e.pts[i + 1]]).find(([a, b]) => b && (a[1] - z) * (b[1] - z) <= 0);
  const [a, b] = middle, mid = a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]);
  let x = mid;
  while (!clearOfRoad(x, z, KERB - 0.05)) x -= side * 0.1;
  return { x, z, side, crossing, length: Math.abs(mid - x) - 0.2 };
}));

// The roadblock keeps the lanes open: drums and a board along both kerbs.
const block = edges[roadAt(CHECKPOINT.x, CHECKPOINT.z).edge], blockAt = roadAt(CHECKPOINT.x, CHECKPOINT.z).s;
export const roadblock = { drums: [], boards: [] };
for (const side of [-1, 1]) {
  for (const s of [-8, -4, 4, 8]) roadblock.drums.push(beside(block, blockAt + s, side * (block.width / 2 + KERB)));
  roadblock.boards.push(beside(block, blockAt, side * (block.width / 2 + 1.1)));
}
