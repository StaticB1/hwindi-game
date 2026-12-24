// Runs in the game's page while the video is recorded: catches the game's own sound, drives the kombi with
// ordinary key presses, and shows the captions beside the game. It changes nothing in the rules.
(() => {
  const F = (window.__film = { seed: window.__seed ?? null, media: 0 });
  const now = Date.now;
  Date.now = () => F.seed ?? now(); // the game picks its shift from the clock; the film asks for a known one

  // Sound: everything the page plays is also fed to one recorder in the top page.
  const connect = AudioNode.prototype.connect;
  let R = null;
  F.rec = () => {
    if (R) return R;
    if (window !== top) return (R = top.__film.rec());
    const ctx = new AudioContext();
    const out = ctx.createMediaStreamDestination();
    const still = ctx.createConstantSource(); // keeps the track running through silence
    const zero = ctx.createGain();
    zero.gain.value = 0;
    connect.call(connect.call(still, zero), out);
    still.start();
    return (R = { ctx, out });
  };
  AudioNode.prototype.connect = function (to, ...a) {
    if (to === this.context.destination && !(R && this.context === R.ctx)) {
      const c = this.context;
      if (!c.__tap) {
        c.__tap = c.createMediaStreamDestination();
        const r = F.rec();
        connect.call(r.ctx.createMediaStreamSource(c.__tap.stream), r.out);
      }
      connect.call(this, c.__tap);
    }
    return connect.call(this, to, ...a);
  };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    if (!this.__tap && window === top) {
      this.__tap = true;
      const r = F.rec();
      connect.call(r.ctx.createMediaElementSource(this), r.out);
      this.addEventListener('playing', () => (F.media = 1));
      for (const e of ['ended', 'pause', 'error']) this.addEventListener(e, () => (F.media = 0));
    }
    return play.call(this);
  };
  let mr;
  const parts = [];
  F.start = () => {
    mr = new MediaRecorder(F.rec().out.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 });
    mr.ondataavailable = (e) => parts.push(e.data);
    mr.start();
    document.getElementById('f-sync').hidden = true;
    F.t0 = performance.now();
  };
  F.stop = () =>
    new Promise((done) => {
      mr.onstop = async () => {
        const b = new Uint8Array(await new Blob(parts).arrayBuffer());
        let s = '';
        for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
        done(btoa(s));
      };
      mr.stop();
    });
  F.at = () => (performance.now() - F.t0) / 1000;

  // The driver: looks at the street, holds arrow keys, presses Space at a stop.
  let held = [];
  const key = (type, code) => document.body.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  const hold = (want) => {
    for (const k of held) if (!want.includes(k)) key('keyup', k);
    for (const k of want) if (!held.includes(k)) key('keydown', k);
    held = want;
  };
  F.space = () => {
    key('keydown', 'Space');
    key('keyup', 'Space');
  };
  const near = (roads, v) => roads.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
  F.driving = false;
  F.drive = async (load = true) => {
    const { STOPS, SEATS } = await import(new URL('src/game.js', location.href));
    const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    const best = (g) => {
      let pick = STOPS[0];
      let high = -1e9;
      for (const s of STOPS) {
        if (dist(s, g.kombi) < 40) continue;
        const v = g.aboard.filter((p) => p.to === s.id).length * 160 + Math.min(SEATS - g.aboard.length, g.waiting[s.id].length) * 90 - dist(s, g.kombi);
        if (v > high) {
          high = v;
          pick = s;
        }
      }
      return pick;
    };
    F.driving = true;
    let to = null;
    let rest = 0;
    const frame = () => {
      if (!F.driving) return hold([]);
      requestAnimationFrame(frame);
      const g = window.__hwindi();
      if (g.haggle || g.change || g.over || !g.started || performance.now() < rest) return hold([]);
      const k = g.kombi;
      to = to || best(g);
      const d = Math.hypot(to.x - k.x, to.y - k.y);
      const v = Math.hypot(k.vx, k.vy);
      if (d < 30 && v < 18) {
        hold([]);
        if (load) F.space();
        to = null;
        rest = performance.now() + (load ? 700 : 100);
        return;
      }
      if (d < v / 3.2 + 6) return hold([]); // roll to a stop
      const dx = to.x - k.x;
      const dy = to.y - k.y;
      const onH = [100, 300, 500].some((y) => Math.abs(k.y - y) < 14);
      const onV = [120, 360, 600, 840].some((x) => Math.abs(k.x - x) < 14);
      const along = Math.abs(dx) > 8 && (onH || Math.abs(dy) <= 8 || !onV);
      const keys = [along ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : dy > 0 ? 'ArrowDown' : 'ArrowUp'];
      // keep to the middle of the road, where there is room to pass the traffic
      const off = along ? k.y - near([100, 300, 500], k.y) : k.x - near([120, 360, 600, 840], k.x);
      if (Math.abs(off) > 3) keys.push(along ? (off > 0 ? 'ArrowUp' : 'ArrowDown') : off > 0 ? 'ArrowLeft' : 'ArrowRight');
      hold(keys);
    };
    frame();
  };

  // Captions and cards.
  F.cap = (title, body, purse = false) => {
    const c = document.getElementById('f-cap');
    c.innerHTML = `<div class="in"><h2>${title}</h2><p>${body}</p></div>${purse ? '<div id="f-purse"></div>' : ''}`;
  };
  // What the player never sees: the passenger's hidden purse, read from the game as they argue.
  const cents = (v) => (v >= 1 ? `$${v.toFixed(2)}` : `${Math.round(v * 100)}c`);
  const purse = () => {
    requestAnimationFrame(purse);
    const el = document.getElementById('f-purse');
    const h = el && window.__hwindi && window.__hwindi().haggle;
    if (!h) return;
    const deal = Boolean(h.result && h.result.deal);
    const at = deal ? h.result.price : h.last;
    const pc = (v) => (100 * v) / h.fare;
    const html = `<b>Judge’s view: players never see this</b>
      <div class="bar"><i style="width:${pc(at)}%"></i><u style="left:${pc(h.budget)}%"></u><u class="max" style="left:${pc(h.stretch)}%"></u></div>
      <dl><dt>${deal ? 'Deal' : 'Offering now'}</dt><dd>${cents(at)}</dd><dt><s></s>Happy to pay</dt><dd>${cents(h.budget)}</dd>
      <dt><s class="max"></s>The most, if you charm them</dt><dd>${cents(h.stretch)}</dd><dt>You asked</dt><dd>${cents(h.fare)}</dd></dl>`;
    if (el.dataset.html !== html) {
      el.dataset.html = html;
      el.innerHTML = html;
    }
  };
  // the game's own tune under a card
  F.band = false;
  import(new URL('src/sound.js', location.href)).then((sound) => {
    const bed = () => {
      requestAnimationFrame(bed);
      if (F.band) (sound.wake(), sound.tune(true));
    };
    bed();
  });
  F.card = (html) => {
    const c = document.getElementById('f-card');
    c.innerHTML = html;
    c.hidden = !html;
  };
  if (window === top)
    addEventListener('DOMContentLoaded', () => {
      const d = document.createElement('div');
      d.innerHTML = '<div id="f-cap"></div><div id="f-card" hidden></div><div id="f-sync"></div>';
      document.body.append(...d.children);
      requestAnimationFrame(purse);
    });
})();
