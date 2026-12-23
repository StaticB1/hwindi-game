// Rival kombis, driven by a short script. They go for the longest queue, keep to the roads and take
// passengers you were too slow to reach. They never load at a stop you are already standing at.
export const RIVAL_SEATS = 3; // most they take at one stop
const SPEED = 125;
const LOAD_SECONDS = 4.5; // set by scripts/balance.mjs: at 1.6 the two of them took two passengers in three

export function makeRivals() {
  return [
    { name: 'Fast Lane', colour: '#c0392b', x: 840, y: 500, dir: 0, to: null, wait: 2, took: 0 },
    { name: 'No Hurry', colour: '#7d5fb2', x: 600, y: 300, dir: 0, to: null, wait: 5, took: 0 },
  ];
}

// The stop worth driving to: long queue, short way, not the one another rival is heading for.
function pick(g, r, stops) {
  let best = null;
  let top = -Infinity;
  for (const s of stops) {
    if (g.rivals.some((o) => o !== r && o.to === s.id)) continue;
    if (s.x === r.x && s.y === r.y) continue;
    const score = g.waiting[s.id].length * 120 - Math.abs(s.x - r.x) - Math.abs(s.y - r.y);
    if (score > top) (top = score), (best = s);
  }
  return best;
}

const towards = (from, to, d) => (Math.abs(to - from) <= d ? to : from + Math.sign(to - from) * d);

export function stepRivals(g, stops, playerStop, dt) {
  for (const r of g.rivals) {
    if (r.wait > 0) {
      r.wait -= dt;
      continue;
    }
    const s = stops.find((x) => x.id === r.to);
    if (!s) {
      const next = pick(g, r, stops);
      if (next) r.to = next.id;
      continue;
    }
    // Every stop is on a crossing, so along the row first and then the column stays on the road.
    const d = SPEED * dt;
    if (r.x !== s.x) {
      r.dir = s.x > r.x ? 0 : Math.PI;
      r.x = towards(r.x, s.x, d);
    } else if (r.y !== s.y) {
      r.dir = s.y > r.y ? Math.PI / 2 : -Math.PI / 2;
      r.y = towards(r.y, s.y, d);
    } else {
      if (playerStop !== s.id) {
        const n = g.waiting[s.id].splice(0, RIVAL_SEATS).length;
        r.took += n;
        if (n) g.events.push({ t: g.t, kind: 'rival', name: r.name, stop: s.id, n });
      }
      r.to = null;
      r.wait = LOAD_SECONDS;
    }
  }
}
