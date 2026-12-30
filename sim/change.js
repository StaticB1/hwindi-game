// Change paid in ZiG. A passenger pays a US dollar note, US coins are scarce, so the hwindi gives the
// change in ZiG at the day's rate. A quick sum under pressure: the clock keeps running while you count.

// A dated snapshot, not a live feed: the Reserve Bank of Zimbabwe's official rate as shown on ZimRate.
export const RATE = { zigPerUsd: 26.3479, date: '2026-12-21', source: 'Reserve Bank of Zimbabwe, via zimrate.statotec.com' };

export const CHANGE_CHANCE = 0.45; // share of drop-offs where someone pays with a note
export const CHANGE_MAX = 8; // at most this many a shift
export const CHANGE_SECONDS = 12;
const NOTES = [1, 2, 5, 10];

export const zig = (usd) => Math.round(usd * RATE.zigPerUsd);

// p: a passenger getting off. Returns the sum to do, with three answers in a shuffled order.
export function makeChange(rand, p) {
  const notes = NOTES.filter((n) => n > p.fare);
  const note = notes[Math.floor(rand() * Math.min(2, notes.length))];
  const right = zig(note - p.fare);
  const gap = Math.max(3, Math.round(right * (0.15 + rand() * 0.2)));
  const options = [right, right - gap, right + gap];
  for (let i = 2; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return { pid: p.id, fare: p.fare, note, right, options, left: CHANGE_SECONDS };
}

// What an answer does. cash is in US dollars on top of the fare already counted; given null = too slow.
export function settleChange(c, given) {
  if (given == null) return { kind: 'slow', cash: -c.fare, rating: 2 }; // they take the note back and go
  const diff = (c.right - given) / RATE.zigPerUsd;
  if (given < c.right) return { kind: 'short', cash: diff, rating: 1 }; // you keep the difference, they tell everyone
  if (given > c.right) return { kind: 'over', cash: diff, rating: 5 }; // they smile, you lose money
  return { kind: 'right', cash: 0, rating: 5 };
}
