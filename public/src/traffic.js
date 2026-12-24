// Other traffic: a few cars that keep to the left, as southern Africa does, and turn at the crossings.
// They are plain rules, not AI. They wait behind a kombi that is standing still; run into one and it costs you.
// Down the middle of the road there is just room to pass them.
export const CARS = 5;
export const LANE = 15; // from the middle of the road to the middle of a car
const LOOK = 44; // how far ahead a driver watches
const FED_UP = 3; // seconds a car waits before it squeezes past
const COLOURS = ['#d9dde0', '#3aa17e', '#e0b13c', '#8a2f3f', '#46607a'];
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // right, down, left, up: the next one round is a right turn

// rand is the traffic's own generator, so cars never change who waits at the stops.
export function makeTraffic(rand, xs, ys) {
  const cars = [];
  for (let i = 0; i < CARS; i++) {
    // start at a crossing away from the Rank, where the player starts
    const c = { ix: 1 + (i % (xs.length - 1)), iy: i % ys.length, h: 0, gone: 0, speed: 58 + rand() * 24, held: 0, truck: i === 2, colour: COLOURS[i % COLOURS.length] };
    c.h = turn(c, rand, xs, ys);
    const [dx, dy] = DIRS[c.h];
    Object.assign(c, { ox: dy * LANE, oy: -dx * LANE });
    place(c, xs, ys);
    cars.push(c);
  }
  return cars;
}

const open = (c, h, xs, ys) => {
  const x = c.ix + DIRS[h][0];
  const y = c.iy + DIRS[h][1];
  return x >= 0 && x < xs.length && y >= 0 && y < ys.length;
};

// Straight on, left or right, whichever stays on the map; never back the way it came.
function turn(c, rand, xs, ys) {
  const ways = [0, 0, 1, 3].map((d) => (c.h + d) % 4).filter((h) => open(c, h, xs, ys));
  return ways[Math.floor(rand() * ways.length)];
}

function place(c, xs, ys) {
  const [dx, dy] = DIRS[c.h];
  c.x = xs[c.ix] + dx * c.gone + c.ox;
  c.y = ys[c.iy] + dy * c.gone + c.oy;
  c.dir = Math.atan2(dy, dx);
}

// Where something is as this car sees it: how far ahead, and how far to the side.
function seen(c, o) {
  const [dx, dy] = DIRS[c.h];
  const x = o.x - c.x;
  const y = o.y - c.y;
  return { ahead: x * dx + y * dy, aside: Math.abs(x * dy - y * dx) };
}

export function stepTraffic(cars, kombi, rand, xs, ys, dt) {
  for (const c of cars) {
    const blocks = (o, aside) => {
      const s = seen(c, o);
      return s.ahead > 0 && s.ahead < LOOK && s.aside < aside;
    };
    if (blocks(kombi, 16) || cars.some((o) => o !== c && o.h === c.h && blocks(o, 10))) {
      c.held += dt;
      if (c.held < FED_UP) continue;
    } else c.held = 0;
    const [dx, dy] = DIRS[c.h];
    const long = dx ? Math.abs(xs[c.ix + dx] - xs[c.ix]) : Math.abs(ys[c.iy + dy] - ys[c.iy]);
    c.gone += c.speed * dt;
    if (c.gone >= long) {
      c.gone -= long;
      c.ix += dx;
      c.iy += dy;
      c.h = turn(c, rand, xs, ys);
    }
    // slide across to the left of the new road instead of jumping there
    const [nx, ny] = DIRS[c.h];
    const slide = Math.min(1, dt * 6);
    c.ox += (ny * LANE - c.ox) * slide;
    c.oy += (-nx * LANE - c.oy) * slide;
    place(c, xs, ys);
  }
}

// The car the kombi is running into, if any. A kombi across a car's path is longer than one beside it.
export function carHit(cars, k) {
  const along = Math.abs(k.vx) > Math.abs(k.vy);
  return cars.find((c) => {
    const same = along === (c.h % 2 === 0);
    const s = seen(c, k);
    return Math.abs(s.ahead) < (same ? 30 : 22) && s.aside < (same ? 11 : 22);
  });
}
