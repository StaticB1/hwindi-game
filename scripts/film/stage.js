// Runs in the page before the game: time stands still between frames, for the picture and for the sound.
// The game's AudioContext becomes an offline one that is rendered one video frame at a time, so both stay in step
// however long a frame takes to draw. Recordings and live voices are waited for, never cut.
(() => {
  const FPS = 30, RATE = 48000, film = (window.__film = { frame: 0, log: [] });
  let pending = 0;
  const count = async (p) => { pending++; try { return await p; } finally { pending--; } };
  const holds = [];
  const net = window.fetch.bind(window);
  window.fetch = (url, opt) => {
    if (!/\/audio\/|\/api\//.test(String(url))) return net(url, opt);
    if (film.settle && /api\/haggle/.test(String(url))) { // unseen, on the way to a scene: take the offer, at no cost
      const h = hwindi.game.haggle;
      return Promise.resolve(new Response(JSON.stringify({ line: 'Okay.', decision: 'accept', price: h.last, tone: 'plain', source: 'settled' })));
    }
    if (film.settle && /api\/voice/.test(String(url))) return Promise.resolve(new Response(null, { status: 204 }));
    const whole = (async () => {
      const { signal, ...rest } = opt || {}; // a slow drawing must not time the reply out
      const r = await net(url, rest), body = await r.arrayBuffer();
      return new Response(r.status === 204 ? null : body, { status: r.status, headers: r.headers });
    })();
    if (!/api\/haggle/.test(String(url))) return count(whole);
    // the passenger's thinking time is shown as it was measured live, about a second
    film.thinking = whole;
    const until = film.frame + Math.round(1.0 * FPS);
    return new Promise((ok, no) => holds.push({ until, go: () => count(whole).then(ok, no) }));
  };
  // Voices are the only sources that play a recording once; loops and effects do not count.
  let voices = 0;
  film.speaking = () => voices > 0;
  let ctx = null, play, render;
  window.AudioContext = window.webkitAudioContext = function () {
    ctx = new OfflineAudioContext(2, RATE * (film.seconds || 60), RATE);
    play = ctx.resume.bind(ctx);
    film.halt = ctx.suspend.bind(ctx);
    ctx.resume = async () => {};
    ctx.suspend = async () => {};
    const source = ctx.createBufferSource.bind(ctx);
    ctx.createBufferSource = () => {
      const s = source(), start = s.start.bind(s);
      s.start = (...a) => {
        if (s.buffer && !s.loop) { voices++; s.addEventListener('ended', () => voices--); }
        start(...a);
      };
      return s;
    };
    const decode = ctx.decodeAudioData.bind(ctx);
    ctx.decodeAudioData = (b) => count(decode(b));
    film.began = film.frame;
    film.first = film.halt(0);
    render = ctx.startRendering();
    return ctx;
  };
  const beat = () => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = ok; c.port2.postMessage(0); });
  async function quiet() {
    for (let calm = 0; calm < 6; ) {
      if (pending) { calm = 0; await new Promise((ok) => setTimeout(ok, 15)); } else { calm++; await beat(); }
    }
  }
  film.next = async () => {
    if (ctx) await film.first;
    hwindi.frame(1 / FPS);
    film.frame++;
    for (const h of holds.splice(0)) h.until <= film.frame ? (await film.thinking.catch(() => {}), h.go()) : holds.push(h);
    await quiet();
    if (ctx) {
      const stop = film.halt((film.frame - film.began) / FPS);
      play();
      await stop;
      await quiet();
    }
  };
  // the sound from the frame it was switched on to now, as 16-bit samples
  film.sound = async () => {
    if (!ctx) return null;
    const n = Math.floor(((film.frame - film.began) / FPS) * RATE);
    play();
    const b = await render, out = new Int16Array(n * 2), l = b.getChannelData(0), r = b.getChannelData(1);
    for (let i = 0; i < n; i++) (out[2 * i] = Math.max(-1, Math.min(1, l[i])) * 32767), (out[2 * i + 1] = Math.max(-1, Math.min(1, r[i])) * 32767);
    const bytes = new Uint8Array(out.buffer);
    let s = '';
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return { began: film.began, data: btoa(s) };
  };
})();
