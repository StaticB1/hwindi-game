// Bots drive every day of the week; split over files so the days run side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { playShift } from '../scripts/balance.mjs';
import { SEATS } from '../sim/game.js';
import { DAYS } from '../sim/days.js';
export function days(...ids) {
  for (const day of DAYS.filter((d) => ids.includes(d.id)))
    test(`${day.name}: bots finish whole shifts and nothing goes missing`, () => {
      for (let seed = 1; seed <= 8; seed++) {
        const g = playShift({ seed, day }, seed % 2 ? 1 : 0.35, (g) => {
          assert.ok(g.aboard.length <= SEATS && g.vibe >= 0 && g.vibe <= 100 && g.cash >= 0);
          assert.ok(Number.isFinite(g.kombi.x + g.kombi.z + g.kombi.heading));
          assert.ok(g.cars.every((c) => c.stuck < 40), 'a jam that never clears');
          assert.ok(g.aboard.every((r) => r.mood >= 0 && r.mood <= 1));
        });
        assert.ok(g.over && g.delivered >= 5, `seed ${seed} carried ${g.delivered}`);
      }
    });
}
