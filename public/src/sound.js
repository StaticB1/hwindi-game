// Every sound here is made by the browser as you play (Web Audio): no recordings, no samples.
let ac = null;
let master, engine, engineGain, noise, band;
let quiet = false;

// Browsers allow sound only after a tap or a key, so this is called from the first one.
export function wake() {
  if (ac) return void ac.resume();
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain();
  master.gain.value = quiet ? 0 : 0.5;
  master.connect(ac.destination);
  band = ac.createGain(); // the music, on its own fader so it can drop under a voice
  band.connect(master);
  engine = ac.createOscillator();
  engine.type = 'sawtooth';
  const low = ac.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 260;
  engineGain = ac.createGain();
  engineGain.gain.value = 0;
  engine.connect(low).connect(engineGain).connect(master);
  engine.start();
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function hush(on) {
  quiet = on;
  if (ac) master.gain.setTargetAtTime(on ? 0 : 0.5, ac.currentTime, 0.03);
}

function tone(freq, at, long, vol, type = 'sine', to = master) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + long);
  o.connect(g).connect(to);
  o.start(at);
  o.stop(at + long + 0.02);
}

const FX = {
  hoot: (t) => [0, 0.16].forEach((d) => (tone(415, t + d, 0.12, 0.16, 'square'), tone(523, t + d, 0.12, 0.12, 'square'))),
  coins: (t) => [1568, 2093, 2637].forEach((f, i) => tone(f, t + i * 0.06, 0.22, 0.18)),
  wrong: (t) => [220, 165].forEach((f, i) => tone(f, t + i * 0.14, 0.2, 0.2, 'triangle')),
  end: (t) => [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.13, 0.5, 0.2, 'triangle')),
  door(t) {
    const s = ac.createBufferSource();
    const f = ac.createBiquadFilter();
    const g = ac.createGain();
    s.buffer = noise;
    f.type = 'bandpass';
    f.frequency.setValueAtTime(500, t);
    f.frequency.linearRampToValueAtTime(1500, t + 0.22);
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    s.connect(f).connect(g).connect(master);
    s.start(t);
    s.stop(t + 0.28);
  },
};
export function fx(name) {
  if (ac && !quiet) FX[name](ac.currentTime + 0.01);
}

// A short thumb-piano loop, written for this game: two interlocking lines over four bars.
const HIGH = [0, 4, 7, 4, 9, 7, 4, 2, 0, 4, 7, 9, 12, 9, 7, 4];
const LOW = [0, null, null, 7, null, null, 5, null, null, 0, null, null, 7, null, 5, null];
const note = (n) => 392 * 2 ** (n / 12);
let next = 0;
let beat = 0;

// Called every frame while there should be music. soft: someone is talking.
export function tune(soft) {
  if (!ac || quiet) return;
  band.gain.setTargetAtTime(soft ? 0.3 : 1, ac.currentTime, 0.15);
  if (next < ac.currentTime) next = ac.currentTime + 0.05;
  while (next < ac.currentTime + 0.2) {
    const i = beat++ % 16;
    tone(note(HIGH[i]), next, 0.5, 0.12, 'triangle', band);
    if (LOW[i] != null) tone(note(LOW[i] - 12), next, 0.7, 0.16, 'sine', band);
    next += 0.19;
  }
}

// Called every frame. speed: the kombi's, 0 to about 130. on: a shift is being driven. talking: a fare argument is open.
export function drive(speed, on, talking) {
  if (!ac) return;
  engine.frequency.setTargetAtTime(46 + speed * 0.32, ac.currentTime, 0.06);
  engineGain.gain.setTargetAtTime(on && !talking ? 0.03 + speed * 0.0002 : 0, ac.currentTime, 0.1);
  if (on) tune(talking);
}
