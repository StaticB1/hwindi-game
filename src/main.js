import { W, H, ROAD, ROADS_X, ROADS_Y, STOPS, SEATS, ROUND_SECONDS, newGame, step, serveStop, rating } from './game.js';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const $ = (id) => document.getElementById(id);
const stopName = Object.fromEntries(STOPS.map((s) => [s.id, s.name]));

let g = newGame(Date.now() % 100000);
const keys = {};
const input = () => ({
  up: keys.ArrowUp || keys.KeyW,
  down: keys.ArrowDown || keys.KeyS,
  left: keys.ArrowLeft || keys.KeyA,
  right: keys.ArrowRight || keys.KeyD,
});

function say(text) {
  $('msg').textContent = text;
}

function action() {
  if (!g.started) {
    g.started = true;
    say('Town! Town! One dollar! Pick up at the stops.');
    return;
  }
  if (g.over) {
    g = newGame(Date.now() % 100000);
    g.started = true;
    say('New round. Town! Town!');
    return;
  }
  const r = serveStop(g);
  if (!r) return say('Slow down at a stop to load.');
  const parts = [];
  if (r.off.length) parts.push(`${r.off.length} off, $${r.off.reduce((a, p) => a + p.fare, 0).toFixed(2)}`);
  if (r.on.length) parts.push(`${r.on.length} on`);
  say(parts.length ? `${r.stop.name}: ${parts.join(', ')}.` : `${r.stop.name}: nobody here.`);
}

addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Space') {
    e.preventDefault();
    action();
  }
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => (keys[e.code] = false));
cv.addEventListener('pointerdown', action);

function draw() {
  ctx.fillStyle = '#3c5a2e';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#4a4540';
  for (const x of ROADS_X) ctx.fillRect(x - ROAD / 2, 0, ROAD, H);
  for (const y of ROADS_Y) ctx.fillRect(0, y - ROAD / 2, W, ROAD);
  ctx.strokeStyle = '#d9cfa8';
  ctx.setLineDash([10, 12]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const x of ROADS_X) (ctx.moveTo(x, 0), ctx.lineTo(x, H));
  for (const y of ROADS_Y) (ctx.moveTo(0, y), ctx.lineTo(W, y));
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = '13px system-ui';
  ctx.textAlign = 'center';
  for (const s of STOPS) {
    ctx.fillStyle = '#e8a33d';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 26, 0, Math.PI * 2);
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff6e0';
    ctx.fillText(s.name, s.x, s.y - 30);
    const q = g.waiting[s.id];
    q.forEach((p, i) => {
      ctx.fillStyle = p.patience < 8 ? '#e5533d' : '#f4ead8';
      ctx.beginPath();
      ctx.arc(s.x - 22 + (i % 8) * 6, s.y + 34 + Math.floor(i / 8) * 7, 2.6, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  const k = g.kombi;
  ctx.save();
  ctx.translate(k.x, k.y);
  ctx.rotate(k.dir);
  ctx.fillStyle = '#f1f1ec';
  ctx.fillRect(-18, -10, 36, 20);
  ctx.fillStyle = '#2f7dc0';
  ctx.fillRect(-18, -2, 36, 4);
  ctx.fillStyle = '#9ad1f0';
  ctx.fillRect(10, -8, 7, 16);
  ctx.restore();

  const left = Math.max(0, ROUND_SECONDS - g.t);
  $('time').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  $('cash').textContent = `$${g.cash.toFixed(2)}`;
  $('seats').textContent = `${g.aboard.length}/${SEATS} seats`;
  $('mood').textContent = `Rating ${rating(g).toFixed(1)}`;

  if (g.aboard.length) {
    const dests = {};
    for (const p of g.aboard) dests[p.to] = (dests[p.to] || 0) + 1;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff6e0';
    ctx.fillText('Aboard: ' + Object.entries(dests).map(([d, n]) => `${stopName[d]} ${n}`).join(' · '), 12, H - 10);
  }
  if (g.over) {
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffd36b';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px system-ui';
    ctx.fillText('End of the shift', W / 2, H / 2 - 30);
    ctx.font = '18px system-ui';
    ctx.fillText(`$${g.cash.toFixed(2)} from ${g.delivered} passengers · rating ${rating(g).toFixed(1)}`, W / 2, H / 2 + 8);
    ctx.fillText('Space or tap for another round', W / 2, H / 2 + 40);
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(g, input(), dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__hwindi = () => g; // for tests and bots
