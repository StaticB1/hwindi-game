// The week. The owner wants his money at the end of every shift; what is left over is yours.
import { BASE } from './vehicle.js';

export const DAYS = [
  { id: 'mon', name: 'Monday', title: 'First day', text: 'Clear roads. Learn the town, make the owner his money.', target: 6, cars: 11, learn: true },
  { id: 'tue', name: 'Tuesday', title: 'Market day', text: 'Everybody is going to Market with bags. Queues are long there and at the Rank.', target: 9, cars: 13, busy: 'market' },
  { id: 'wed', name: 'Wednesday', title: 'First rains', text: 'Wet tar. The kombi slides, so brake early.', target: 8, cars: 12, wet: true },
  { id: 'thu', name: 'Thursday', title: 'Roadblock', text: 'Police between the Rank and the Clinic side. Crawl through or pay the fine.', target: 10, cars: 13, check: true },
  { id: 'fri', name: 'Friday', title: 'Month end', text: 'Payday. The whole town is out, and so is every car.', target: 10, cars: 18, crowd: 1.35 },
  { id: 'sat', name: 'Saturday', title: 'Derby day', text: 'The big match. Carry more people than Fast Lane and the Rank is yours.', target: 15, cars: 14, busy: 'stadium', crowd: 1.25, derby: true, rival: 1.5 },
];
export const SHIFT_SECONDS = 180;

// What the garage sells. effect(level) changes the car; every level is one more of the same.
export const UPGRADES = [
  { id: 'engine', name: 'Engine', text: 'Quicker off the stop, faster on the avenue.', prices: [3, 6, 10] },
  { id: 'brakes', name: 'Brakes and tyres', text: 'Stops shorter, holds in the wet.', prices: [3, 5, 8] },
  { id: 'shocks', name: 'Shock absorbers', text: 'Potholes and hard corners upset people less.', prices: [3, 5, 8] },
  { id: 'sound', name: 'Sound system', text: 'The vibe builds faster and fades slower.', prices: [4, 6, 9] },
  { id: 'hooter', name: 'Hooter', text: 'Calls people from further away, and they climb in faster.', prices: [2, 4, 7] },
];
export function carWith(up = {}) {
  const n = (k) => Math.max(0, Math.min(3, up[k] || 0));
  return {
    ...BASE,
    top: BASE.top + n('engine') * 1.6,
    power: BASE.power + n('engine') * 1.6,
    brake: BASE.brake + n('brakes') * 2.5,
    grip: BASE.grip + n('brakes') * 0.7,
    wet: 0.5 + n('brakes') * 0.12,
    soft: 1 - n('shocks') * 0.2,
    vibe: 1 + n('sound') * 0.25,
    call: 34 + n('hooter') * 12,
    boardTime: 0.4 - n('hooter') * 0.06,
  };
}

export const newCampaign = () => ({ day: 0, savings: 0, up: {}, strikes: 0, memory: {}, log: [], over: null });
export const today = (c) => DAYS[Math.min(c.day, DAYS.length - 1)];

// Settle a finished shift with the owner. Mutates the campaign and returns what the end card needs.
export function settleDay(c, g) {
  const d = today(c);
  const cash = Math.round(g.cash * 100) / 100;
  const beat = !d.derby || g.delivered > g.rivals.find((r) => r.id === 'fast').took;
  const met = cash >= d.target;
  const kept = Math.max(0, Math.round((cash - d.target) * 100) / 100);
  c.savings = Math.round((c.savings + kept) * 100) / 100;
  if (!met) c.strikes += 1;
  c.memory = { ...g.memory };
  const r = { day: d, cash, target: d.target, met, kept, strikes: c.strikes, delivered: g.delivered, rating: g.rating, best: g.bestVibe, stolen: g.rivals.reduce((n, x) => n + x.took, 0), rivals: g.rivals.map((x) => ({ name: x.name, took: x.took })), stats: { ...g.stats }, tricks: { ...g.tricks }, beat };
  c.log.push({ day: d.id, cash, met, delivered: g.delivered });
  if (c.strikes >= 3) c.over = 'fired'; // the owner gives the keys to his nephew
  else if (c.day >= DAYS.length - 1) c.over = met && beat ? 'king' : 'week';
  if (!c.over) c.day += 1;
  return r;
}
export function buy(c, id) {
  const u = UPGRADES.find((x) => x.id === id);
  const n = c.up[id] || 0;
  if (!u || n >= u.prices.length || c.savings < u.prices[n]) return false;
  c.savings = Math.round((c.savings - u.prices[n]) * 100) / 100;
  c.up[id] = n + 1;
  return true;
}
