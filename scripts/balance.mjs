// Bots drive whole shifts on every day and print what they earn. node scripts/balance.mjs [seeds]
import { newGame, step, autopilot, endHaggle, endChange, hoot, TICK } from '../sim/game.js';
import { applyReply, localReply } from '../sim/haggle.js';
import { DAYS } from '../sim/days.js';
export function playShift(opt, skill = 1, watch) {
  const g = newGame(opt);
  g.started = true;
  let hooted = null;
  while (!g.over) {
    if (g.haggle) {
      const h = g.haggle;
      let ask = h.last;
      if (skill >= 1 && h.rounds < 1) ask = Math.min(h.fare, h.last + 0.2);
      if (applyReply(h, `$${ask}`, localReply(h, ask, g.luck)) !== 'open') endHaggle(g);
    }
    if (g.change && g.change.left < 9) endChange(g, skill > 0.5 ? g.change.right : g.change.options[0]);
    if (g.at && hooted !== g.at && skill >= 1) hoot(g), (hooted = g.at);
    if (!g.at) hooted = null;
    step(g, autopilot(g, skill), TICK);
    if (watch) watch(g);
  }
  return g;
}
if (process.argv[1].endsWith('balance.mjs')) {
  const n = Number(process.argv[2] || 6);
  console.log('day  skill  cash (min avg max)  target  met  carried  rivals  rating  crashes holes close late reds');
  for (const day of DAYS)
    for (const skill of [0.35, 1]) {
      const r = Array.from({ length: n }, (_, i) => playShift({ seed: i + 1, day }, skill));
      const a = (f) => (r.reduce((s, g) => s + f(g), 0) / n).toFixed(1);
      const c = r.map((g) => g.cash).sort((x, y) => x - y);
      console.log(day.id, skill, c[0].toFixed(1), a((g) => g.cash), c[n - 1].toFixed(1), ' ', day.target, r.filter((g) => g.cash >= day.target).length + '/' + n, ' ', a((g) => g.delivered), a((g) => g.rivals[0].took) + '+' + a((g) => g.rivals[1].took), a((g) => g.rating), ' ', a((g) => g.stats.crashes), a((g) => g.stats.holes), a((g) => g.stats.close), a((g) => g.stats.late), a((g) => g.stats.reds));
    }
}
