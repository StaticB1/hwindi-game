import { W, H, ROAD, STOPS, SEATS, ROUND_SECONDS, newGame, step, serveStop, rating, score, endHaggle, endChange } from './game.js';
import { RATE, CHANGE_SECONDS } from './change.js';
import { EVENTS, eventFor } from './events.js';
import { PERSONAS, MEMORY, persona, money, parseOffer, localReply, applyReply, moodAfter, greeting, greetingFile } from './haggle.js';
import { face } from './faces.js';
import { paintCity, van, car, person, sign, rain, SIGN } from './art.js';
import { wake, hush, fx, drive } from './sound.js';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const $ = (id) => document.getElementById(id);
const stopName = Object.fromEntries(STOPS.map((s) => [s.id, s.name]));

// Today's event; ?event=rain (any id in events.js) picks one, for judges and tests.
const asked = new URLSearchParams(location.search).get('event');
const today = EVENTS.find((e) => e.id === asked) || eventFor();

// The named passengers remember you from one shift to the next, on this device only.
function remembered() {
  try {
    const m = JSON.parse(localStorage.getItem('hwindi-memory') || '{}');
    return Object.fromEntries(PERSONAS.filter((p) => Object.hasOwn(MEMORY, String(m[p.id]))).map((p) => [p.id, m[p.id]]));
  } catch {
    return {};
  }
}
let g = newGame(Date.now() % 100000, today, remembered());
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
  hush(muted);
  $('mute').blur(); // so Space goes back to the kombi
  showMute();
}
$('mute').addEventListener('click', toggleMute);
showMute();
hush(muted);

function play(src) {
  if (muted) return;
  if (playing) playing.pause();
  playing = new Audio(src);
  const lips = (on) => $('hface').classList.toggle('talking', on);
  playing.addEventListener('playing', () => lips(true));
  for (const e of ['ended', 'pause', 'error']) playing.addEventListener(e, () => lips(false));
  playing.play().catch(() => {});
}

// The reply plays as it arrives. Capped, failed or offline: words only.
function speak(id, text) {
  play(`api/voice?${new URLSearchParams({ persona: id, text })}`);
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

const REMEMBERS = {
  kind: 'Remembers a fair ride with you.',
  dear: 'Remembers paying you too much.',
  left: 'Remembers having to walk.',
};
function openHaggle() {
  const h = g.haggle;
  hagOpen = h;
  const p = persona(h.persona);
  $('hwho').textContent = `${p.name}, going to ${stopName[h.to]}`;
  $('hlog').replaceChildren();
  $('hface').innerHTML = face(h.persona, h.mood);
  $('hmem').textContent = REMEMBERS[h.mood] || 'You have not met before.';
  hline('them', `${greeting(h.persona, h.mood)} ${money(h.fare)} to ${stopName[h.to]}? I have ${money(h.last)}.`);
  play(greetingFile(h.persona, h.mood));
  $('haggle').classList.add('on');
  quick();
  $('hsay').value = '';
  $('hsay').focus();
  say('A passenger is arguing the fare. The clock waits.');
}

const SETTLED = [(m) => `${m}, as I said. Now drive!`, (m) => `Good. ${m}. Let us go!`, (m) => `${m}. Now we understand each other.`];
async function talk(said) {
  const h = g.haggle;
  if (!h || h.result || busy || !String(said).trim()) return;
  busy = true;
  hline('you', said);
  const offer = /deal/i.test(said) && parseOffer(said) == null ? h.last : parseOffer(said);
  let reply;
  if (offer != null && offer <= h.last) {
    reply = { decision: 'accept', price: h.last, line: SETTLED[h.rounds % SETTLED.length](money(h.last)) }; // never below what they offered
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
  if (reply.tone) $('hface').innerHTML = face(h.persona, reply.tone === 'rude' ? 'dear' : 'kind'); // the face follows what you just said
  if (state === 'open') return quick();
  $('hquick').replaceChildren();
  $('hface').innerHTML = face(h.persona, moodAfter(h));
  const end = document.createElement('div');
  end.className = state;
  end.textContent = state === 'deal' ? `Deal: ${money(reply.price)}` : 'Got off';
  $('hquick').append(end);
  const voice = playing;
  const settled = performance.now();
  const talking = () => voice && !muted && !voice.ended && !voice.error && (voice.currentTime > 0 ? !voice.paused : true);
  const close = () => {
    // long enough to read the last word and to hear it, but never more than nine seconds
    const waited = performance.now() - settled;
    if (waited < 2400 || (talking() && waited < 9000)) return setTimeout(close, 150);
    endHaggle(g);
    localStorage.setItem('hwindi-memory', JSON.stringify(g.memory));
    hagOpen = null;
    $('haggle').classList.remove('on');
    $('hsay').blur();
    say(state === 'deal' ? `Deal: ${money(reply.price)}. Drive on!` : 'The passenger got off. Seat empty.');
  };
  close();
}

$('hform').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('hsay').value;
  $('hsay').value = '';
  talk(v);
});

// Change in ZiG: three answers, keys 1 to 3 or a tap, against the clock.
let chOpen = null;
function openChange() {
  const c = g.change;
  chOpen = c;
  $('chtext').textContent = `The fare is ${money(c.fare)} and they give you a $${c.note} note. No US coins, so give the change in ZiG, at ${RATE.zigPerUsd.toFixed(2)} to the dollar.`;
  $('chopts').replaceChildren(
    ...c.options.map((z, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${i + 1}. ZiG ${z}`;
      b.onclick = () => giveChange(i);
      return b;
    }),
  );
  $('change').classList.add('on');
  say('Count the change. The clock is running!');
}
const CHANGE_SAY = {
  right: 'Correct change. "Ndatenda!"',
  short: 'You short-changed them. More cash, but they are telling everyone.',
  over: 'Too much change! They smile and you lose money.',
  slow: 'Too slow: they took the note back and left.',
};
function giveChange(i) {
  if (!g.change || !(i in g.change.options)) return;
  const { kind } = endChange(g, g.change.options[i]);
  fx(kind === 'right' ? 'coins' : 'wrong');
  say(CHANGE_SAY[kind]);
}

// Things that happen while you drive: say them once.
let seen = 0;
function news() {
  if (seen > g.events.length) seen = 0;
  for (; seen < g.events.length; seen++) {
    const e = g.events[seen];
    if (e.kind === 'rival') say(`Rival ${e.name} picked up ${e.n} waiting at ${stopName[e.stop]}.`);
    if (e.kind === 'walked') say(`${e.n === 1 ? 'Someone' : `${e.n} people`} gave up waiting at ${stopName[e.stop]}. Your rating drops.`);
    if (e.kind === 'bump') (fx('wrong'), say(`You hit ${e.name}! ${e.riders ? 'Your riders are not happy.' : 'They hoot at you.'}`));
    if (e.kind === 'fine') (fx('wrong'), say('Too fast through the check: $1 fine.'));
    if (e.kind === 'change' && e.how === 'slow') (fx('wrong'), say(CHANGE_SAY.slow));
  }
}

function action() {
  if (g.haggle || g.change) return;
  wake();
  if (!g.started) {
    g.started = true;
    fx('hoot');
    say('Town! Town! One dollar! Pick up at the stops.');
    return;
  }
  if (g.over) {
    g = newGame(Date.now() % 100000, today, g.memory);
    g.started = true;
    fx('hoot');
    say('New round. Town! Town!');
    return;
  }
  const r = serveStop(g);
  if (!r) return say(Math.hypot(g.kombi.vx, g.kombi.vy) > 20 ? 'Too fast: let the kombi roll to a stop first.' : 'Stop inside a ring to load.');
  if (r.on.length || r.off.length) fx('door');
  if (r.off.length) fx('coins');
  const parts = [];
  if (r.off.length) parts.push(`${r.off.length} off, $${r.off.reduce((a, p) => a + p.fare, 0).toFixed(2)}`);
  if (r.on.length) parts.push(`${r.on.length} on`);
  say(parts.length ? `${r.stop.name}: ${parts.join(', ')}.` : `${r.stop.name}: nobody here.`);
}

addEventListener('keydown', (e) => {
  if (g.haggle) return; // typing into the haggle box
  if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return; // the button's own click
  if (e.code === 'KeyM') return toggleMute();
  const n = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
  if (n) return giveChange(Number(n[1]) - 1);
  keys[e.code] = true;
  if (e.code === 'Space' || (e.code === 'Enter' && (!g.started || g.over))) {
    e.preventDefault();
    action();
  }
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => (keys[e.code] = false));
// Touch or mouse: a quick tap is Space; hold and the kombi drives towards your finger.
const TAP_MS = 200;
let finger = null;
// Where on the canvas (0 to 1 each way): the view moves under a still finger, so the place is worked out each frame.
function point(e) {
  const b = cv.getBoundingClientRect();
  return { fx: (e.clientX - b.left) / b.width, fy: (e.clientY - b.top) / b.height };
}
cv.addEventListener('pointerdown', (e) => {
  finger = { ...point(e), at: performance.now() };
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', (e) => finger && Object.assign(finger, point(e)));
cv.addEventListener('pointerup', () => {
  if (finger && performance.now() - finger.at < TAP_MS) action();
  finger = null;
});
cv.addEventListener('pointercancel', () => (finger = null));
function steer() {
  const held = finger && performance.now() - finger.at >= TAP_MS;
  const dx = held ? view.x + finger.fx * view.w - g.kombi.x : 0;
  const dy = held ? view.y + finger.fy * view.h - g.kombi.y : 0;
  const i = input();
  return { up: i.up || dy < -14, down: i.down || dy > 14, left: i.left || dx < -14, right: i.right || dx > 14 };
}

// What part of the city is on screen: the view follows the kombi, closer up on a phone.
const view = { x: 0, y: 0, w: W, h: H, scale: 1 };
const city = document.createElement('canvas');
function fit() {
  const phone = innerWidth < 700;
  view.w = phone ? 420 : 704;
  view.h = phone ? 540 : 440;
  view.scale = Math.min(2.5, Math.max(1, (cv.clientWidth / view.w) * (devicePixelRatio || 1))); // sharp at the size it is shown
  cv.width = view.w * view.scale;
  cv.height = view.h * view.scale;
  city.width = W * view.scale;
  city.height = H * view.scale;
  const c = city.getContext('2d');
  c.scale(view.scale, view.scale);
  paintCity(c);
}
addEventListener('resize', fit);
fit();
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const inView = (p) => p.x > view.x + 10 && p.x < view.x + view.w - 10 && p.y > view.y + 10 && p.y < view.y + view.h - 10;

// A sign at the edge of the screen for each place your passengers are going.
function pointer(s, text) {
  const x = clamp(s.x - view.x, 74, view.w - 74);
  const y = clamp(s.y - view.y, 26, view.h - 40);
  sign(ctx, x, y, text, SIGN[s.id], 13);
  const a = Math.atan2(s.y - view.y - y, s.x - view.x - x);
  ctx.save();
  ctx.translate(x + Math.cos(a) * 66, y - 3 + Math.sin(a) * 20);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-3, -6);
  ctx.lineTo(-3, 6);
  ctx.fill();
  ctx.restore();
}

let seatsShown = null;
function draw() {
  const k = g.kombi;
  view.x = clamp(k.x - view.w / 2, 0, W - view.w);
  view.y = clamp(k.y - view.h / 2, 0, H - view.h);
  const z = view.scale;
  const now = performance.now() / 1000;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(city, view.x * z, view.y * z, view.w * z, view.h * z, 0, 0, view.w * z, view.h * z);
  ctx.setTransform(z, 0, 0, z, -view.x * z, -view.y * z);

  const going = {};
  for (const p of g.aboard) going[p.to] = (going[p.to] || 0) + 1;
  for (const s of STOPS) {
    ctx.strokeStyle = SIGN[s.id];
    ctx.lineWidth = going[s.id] ? 4 : 2.5;
    ctx.globalAlpha = going[s.id] ? 0.65 + 0.35 * Math.sin(now * 5) : 0.8;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 27, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    g.waiting[s.id].slice(0, 16).forEach((p, i) => person(ctx, s.x + 29 + (i % 8) * 10, s.y + 30 + Math.floor(i / 8) * 13, p.id, p.patience < 8, now));
  }
  const zone = g.event.zone;
  if (zone) {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#f6f4ec' : '#d3261b';
      ctx.fillRect(zone.x - zone.r + (i * zone.r) / 4, zone.y - ROAD / 2, zone.r / 4, 4);
      ctx.fillRect(zone.x - zone.r + (i * zone.r) / 4, zone.y + ROAD / 2 - 4, zone.r / 4, 4);
    }
    sign(ctx, zone.x, zone.y - ROAD / 2 - 8, 'CHECK: go slow', '#a8201a', 12);
  }
  const late = g.t / ROUND_SECONDS; // the shift runs into the evening
  for (const c of g.cars) car(ctx, c.x, c.y, c.dir, c.colour, c.truck, late > 0.6);
  for (const r of g.rivals) van(ctx, r.x, r.y, r.dir, r.colour, late > 0.6);
  van(ctx, k.x, k.y, k.dir, '#2f7dc0', late > 0.6);
  ctx.strokeStyle = '#ffd36b'; // which one is you
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(k.x, k.y, 25, 0, Math.PI * 2);
  ctx.stroke();
  for (const s of STOPS) sign(ctx, clamp(s.x, 36, W - 36), s.y - 34, going[s.id] ? `${s.name} · ${going[s.id]}` : s.name, SIGN[s.id]);

  ctx.setTransform(z, 0, 0, z, 0, 0);
  ctx.fillStyle = `rgba(214, 92, 30, ${0.2 * late * late})`;
  ctx.fillRect(0, 0, view.w, view.h);
  if (g.event.id === 'rain') rain(ctx, view.w, view.h, now);
  for (const s of STOPS) if (going[s.id] && !inView(s)) pointer(s, `${s.name} · ${going[s.id]}`);
  if (g.started && !g.over && g.aboard.length < SEATS / 2) {
    // an empty kombi: show where the longest queue off the screen is
    const q = STOPS.filter((s) => !going[s.id] && !inView(s)).sort((a, b) => g.waiting[b.id].length - g.waiting[a.id].length)[0];
    if (q && g.waiting[q.id].length) pointer(q, `${q.name}: ${g.waiting[q.id].length} waiting`);
  }

  const left = Math.max(0, ROUND_SECONDS - g.t);
  $('time').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  $('cash').textContent = `$${g.cash.toFixed(2)}`;
  $('time').className = left <= 30 ? 'late' : '';
  $('mood').textContent = `★ ${rating(g).toFixed(1)}`;
  const seats = g.aboard.map((p) => p.to).sort().join();
  if (seats !== seatsShown) {
    // each seat takes the colour of the stop its passenger is going to
    seatsShown = seats;
    const to = seats ? seats.split(',') : [];
    $('dots').replaceChildren(...Array.from({ length: SEATS }, (_, i) => {
      const d = document.createElement('i');
      if (to[i]) d.style.background = SIGN[to[i]];
      return d;
    }));
    $('dots').setAttribute('aria-label', `${to.length} of ${SEATS} seats taken`);
  }
}

// The card over the city: how to play before a shift, the takings after it.
let card = '';
const WILL = { kind: 'will look for your kombi', dear: 'says you charge too much', left: 'had to walk' };
function showCard() {
  const want = !g.started ? 'start' : g.over ? 'end' : '';
  if (want === card) return;
  card = want;
  $('card').classList.toggle('on', Boolean(want));
  $('howto').hidden = want !== 'start';
  if (want === 'start') {
    $('ctitle').textContent = 'Hwindi';
    $('ctext').textContent = 'You drive the kombi and you collect the fares. Three minutes of rush hour. Go.';
    $('go').textContent = 'Start the shift';
  }
  const met = PERSONAS.filter((p) => g.memory[p.id]);
  $('riders').hidden = want !== 'end' || !met.length;
  $('riders').innerHTML = met.map((p) => `<div class="face">${face(p.id, g.memory[p.id])}<b>${p.name}</b>${WILL[g.memory[p.id]]}</div>`).join('');
  if (want === 'end') {
    fx('end');
    $('ctitle').textContent = `${score(g)} points`;
    $('ctext').textContent = `End of the shift: $${g.cash.toFixed(2)} from ${g.delivered} passengers, rating ${rating(g).toFixed(1)}. Rivals took ${g.rivals.reduce((a, r) => a + r.took, 0)} people off the stops first.`;
    $('go').textContent = 'Drive another shift';
  }
}
$('go').addEventListener('click', () => {
  $('go').blur();
  action();
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(g, steer(), dt);
  if (g.haggle && hagOpen !== g.haggle) {
    for (const k in keys) keys[k] = false;
    g.kombi.vx = g.kombi.vy = 0;
    openHaggle();
  }
  if (g.change && chOpen !== g.change) openChange();
  if (!g.change && chOpen) {
    chOpen = null;
    $('change').classList.remove('on');
  }
  if (g.change) $('chbar').style.width = `${(100 * g.change.left) / CHANGE_SECONDS}%`;
  news();
  draw();
  showCard();
  drive(Math.hypot(g.kombi.vx, g.kombi.vy), g.started && !g.over, Boolean(g.haggle));
  requestAnimationFrame(frame);
}
$('today').textContent = `Today: ${today.name}. ${today.text}`;
$('rate').textContent = `Change is counted at $1 = ZiG ${RATE.zigPerUsd} (${RATE.source}, ${RATE.date}).`;
requestAnimationFrame(frame);
window.__hwindi = () => g; // for tests and bots
window.__view = () => view;
