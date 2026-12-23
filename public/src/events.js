// One route event a day, the same for every player that day (UTC), so scores on a day compare.
export const EVENTS = [
  { id: 'clear', name: 'Clear roads', text: 'No trouble today. Just you, the clock and the rivals.' },
  { id: 'rain', name: 'First rains', text: 'Wet roads: the kombi slides, so brake early.', drag: 1.5, accel: 185 },
  { id: 'market', name: 'Market day', text: 'Everyone is going to Market with bags. Queues are longer there.', busy: 'market' },
  { id: 'checkpoint', name: 'Checkpoint', text: 'Roadside check between College and the east road: crawl through or pay a $1 fine.', zone: { x: 480, y: 300, r: 46 } },
  { id: 'fuel', name: 'Fuel queue', text: 'The tank is nearly empty, so top speed is lower. Plan your route.', accel: 310 },
  { id: 'exams', name: 'Exam day', text: 'Students are late for College and lose patience fast.', busy: 'college', patience: 0.7 },
];
export const CHECK_SPEED = 110;
export const FINE = 1;

export function eventFor(date = new Date()) {
  const day = Math.floor(date.getTime() / 86400000);
  return EVENTS[day % EVENTS.length];
}
