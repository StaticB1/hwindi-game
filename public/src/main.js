import { W, H, ROAD, ROADS_X, ROADS_Y, STOPS, SEATS, ROUND_SECONDS, newGame, step, serveStop, rating, endHaggle } from './game.js';
import { persona, money, parseOffer, localReply, applyReply, VOICES } from './haggle.js';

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

// The fare haggle. The passenger's replies come from the Worker (a language model behind the game's
// money rules); if it cannot be reached, the same rules reply on their own with set lines.
let hagOpen = null;
let busy = false;

// Voices: the greeting is a file made once (public/voice/), replies are spoken by the Worker
// (Workers AI text-to-speech, daily cap). Mute with the button or M; the words always show.
let muted = localStorage.getItem('hwindi-muted') === '1';
let playing = null;
function showMute() {
  $('mute').textContent = muted ? 'Sound off' : 'Sound on';
  $('mute').setAttribute('aria-pressed', String(muted));
}
function toggleMute() {
  muted = !muted;
  localStorage.setItem('hwindi-muted', muted ? '1' : '0');
  if (muted && playing) playing.pause();
  showMute();
}
$('mute').addEventListener('click', toggleMute);
showMute();

function play(src) {
  if (muted) return;
  if (playing) playing.pause();
  playing = new Audio(src);
  playing.play().catch(() => {});
}

async function speak(id, text) {
  if (muted) return;
  try {
    const r = await fetch('api/voice', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ persona: id, text }),
    });
    if (r.status !== 200) return; // capped or failed: words only
    const url = URL.createObjectURL(await r.blob());
    if (g.haggle && g.haggle.persona === id) play(url);
  } catch {
    /* offline: words only */
  }
}

function hline(cls, text) {
  const d = document.createElement('div');
  d.className = cls;
  d.textContent = text;
  $('hlog').append(d);
  $('hlog').scrollTop = 1e6;
}

function quick() {
  const h = g.haggle;
  const q = $('hquick');
  q.replaceChildren();
  const add = (label, said, alt) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (alt) b.className = 'alt';
    b.onclick = () => talk(said);
    q.append(b);
  };
  add(`Deal, ${money(h.last)}`, `Okay, ${money(h.last)}. Deal.`, false);
  const mid = Math.round(((h.last + h.fare) / 2) * 20) / 20;
  if (mid > h.last && mid < h.fare) add(`Meet me at ${money(mid)}`, `Let us meet in the middle, ${money(mid)}.`, true);
  add(`${money(h.fare)}, it is the fare`, `It is ${money(h.fare)}, everybody pays ${money(h.fare)}.`, true);
}

function openHaggle() {
  const h = g.haggle;
  hagOpen = h;
  const p = persona(h.persona);
  $('hwho').textContent = `${p.name}, going to ${stopName[h.to]}`;
  $('hlog').replaceChildren();
  const v = VOICES[h.persona];
  hline('them', `${v.greet} ${money(h.fare)} to ${stopName[h.to]}? I have ${money(h.last)}.`);
  play(`voice/${h.persona}.mp3`);
  $('haggle').classList.add('on');
  quick();
  $('hsay').value = '';
  $('hsay').focus();
  say('A passenger is arguing the fare. The clock waits.');
}

async function talk(said) {
  const h = g.haggle;
  if (!h || busy || !String(said).trim()) return;
  busy = true;
  hline('you', said);
  const offer = /deal/i.test(said) && parseOffer(said) == null ? h.last : parseOffer(said);
  let reply;
  if (offer != null && offer <= h.last) {
    reply = { decision: 'accept', price: offer, line: 'Ngiyabonga! Now drive.' }; // they get their own price
  } else {
    try {
      const r = await fetch('api/haggle', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ haggle: h, said }),
      });
      if (!r.ok) throw new Error(r.status);
      reply = await r.json();
    } catch {
      reply = localReply(h, offer);
    }
  }
  hline('them', reply.line);
  speak(h.persona, reply.line);
  const state = applyReply(h, said, reply);
  busy = false;
  if (state === 'open') return quick();
  $('hquick').replaceChildren();
  setTimeout(() => {
    endHaggle(g);
    hagOpen = null;
    $('haggle').classList.remove('on');
    $('hsay').blur();
    say(state === 'deal' ? `Deal: ${money(reply.price)}. Drive on!` : 'The passenger got off. Seat empty.');
  }, 1100);
}

$('hform').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('hsay').value;
  $('hsay').value = '';
  talk(v);
});

function action() {
  if (g.haggle) return;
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
  if (g.haggle) return; // typing into the haggle box
  if (e.code === 'KeyM') return toggleMute();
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
  if (g.haggle && hagOpen !== g.haggle) {
    for (const k in keys) keys[k] = false;
    g.kombi.vx = g.kombi.vy = 0;
    openHaggle();
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__hwindi = () => g; // for tests and bots
