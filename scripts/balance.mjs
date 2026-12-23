// Plays seeded rounds with four scripted drivers on every daily event and prints how the scores spread.
// Usage: node scripts/balance.mjs [seeds]   (42 seeds = 1,008 rounds, a few seconds). Stops on any broken rule.
import * as H from '../public/src/haggle.js';
import { EVENTS } from '../public/src/events.js';
import { STOPS, SEATS, step, serveStop, newGame, onRoad, endHaggle, endChange, rating, score } from '../public/src/game.js';

const seeds = Number(process.argv[2] || 42);
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

function towards(k, s) {
  const dx = s.x - k.x;
  const dy = s.y - k.y;
  const onH = [100, 300, 500].some((y) => Math.abs(k.y - y) < 22);
  const onV = [120, 360, 600, 840].some((x) => Math.abs(k.x - x) < 22);
  const along = Math.abs(dx) > 8 && (onH || Math.abs(dy) <= 8 || !onV);
  return along ? { [dx > 0 ? 'right' : 'left']: true } : { [dy > 0 ? 'down' : 'up']: true };
}

// The stop worth driving to next: people to drop there, people to load there, and how far it is.
function best(g) {
  let pick = 0;
  let top = -Infinity;
  STOPS.forEach((s, i) => {
    if (dist(s, g.kombi) < 25) return;
    const off = g.aboard.filter((p) => p.to === s.id).length;
    const v = off * 160 + Math.min(SEATS - g.aboard.length, g.waiting[s.id].length) * 90 - dist(s, g.kombi);
    if (v > top) (top = v), (pick = i);
  });
  return pick;
}

const bots = {
  careful: { next: best, change: (c) => c.right, ask: (h) => h.budget }, // plans, right change, fair fares
  greedy: { next: best, change: (c) => Math.min(...c.options), ask: (h) => h.fare }, // plans, short-changes, full fare
  loop: { next: (g, n) => (n + 1) % STOPS.length, change: (c) => c.right, ask: (h) => h.fare }, // the same circle
  slow: { next: (g) => Math.floor(g.rand() * STOPS.length), change: () => null, ask: (h) => h.fare, pause: 2.5 }, // lost
};

function play(seed, event, bot) {
  const g = newGame(seed, event);
  g.started = true;
  let n = 0;
  let pause = 0;
  const dt = 1 / 30;
  while (!g.over) {
    const k = g.kombi;
    const s = STOPS[n];
    if (g.haggle) {
      const h = g.haggle;
      let st = 'open';
      while (st === 'open') st = H.applyReply(h, 'x', H.localReply(h, bot.ask(h), g.rand));
      endHaggle(g);
    } else if (g.change) {
      const given = bot.change(g.change);
      for (let i = 0; i < 60 && g.change; i++) step(g, {}, dt); // two seconds to do the sum
      if (g.change && given != null) endChange(g, given);
    } else if (pause > 0) {
      pause -= dt;
      step(g, {}, dt);
    } else if (Math.hypot(s.x - k.x, s.y - k.y) < 20) {
      k.vx *= 0.5;
      k.vy *= 0.5;
      if (serveStop(g)) (n = bot.next(g, n)), (pause = bot.pause || 0.4);
      step(g, {}, dt);
    } else step(g, towards(k, s), dt);
    if (!onRoad(k.x, k.y) || g.aboard.length > SEATS || g.cash < 0) throw new Error(`rule broken: seed ${seed}, ${event.id}`);
  }
  const walked = g.events.filter((e) => e.kind === 'walked').reduce((a, e) => a + e.n, 0);
  return { score: score(g), delivered: g.delivered, rating: rating(g), walked, rivals: g.rivals.reduce((a, r) => a + r.took, 0), people: g.pid };
}

const rows = [];
for (let seed = 1; seed <= seeds; seed++) for (const e of EVENTS) for (const b in bots) rows.push({ bot: b, event: e.id, ...play(seed, e, bots[b]) });
const mean = (l, k) => (l.reduce((a, r) => a + r[k], 0) / l.length).toFixed(1);
function line(name, l) {
  const v = l.map((r) => r.score).sort((a, b) => a - b);
  const q = (p) => String(v[Math.floor(v.length * p)]).padStart(5);
  console.log(`${name.padEnd(20)} score low ${q(0.1)}  middle ${q(0.5)}  high ${q(0.9)}   carried ${mean(l, 'delivered')}  rivals ${mean(l, 'rivals')}  walked off ${mean(l, 'walked')}  of ${mean(l, 'people')}  rating ${mean(l, 'rating')}`);
}
console.log(`${rows.length} rounds, no rule broken`);
for (const b in bots) line(b, rows.filter((r) => r.bot === b));
for (const e of EVENTS) line(`careful, ${e.id}`, rows.filter((r) => r.bot === 'careful' && r.event === e.id));
