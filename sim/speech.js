// Plays a passenger's live reply as it arrives (raw 24 kHz 16-bit mono), through WebAudio, so it starts at once in every browser.
// speak(ctx, out, url) -> { ended: Promise<boolean>, stop(), level() }. ended gives false when there was no sound to play.
export function speak(ctx, out, url) {
  const gain = ctx.createGain(), meter = ctx.createAnalyser(), abort = new AbortController(), nodes = new Set();
  meter.fftSize = 512;
  gain.connect(meter);
  meter.connect(out);
  const wave = new Uint8Array(meter.fftSize);
  let at = 0, heard = false, over = Promise.resolve();
  const ended = (async () => {
    try {
      const r = await fetch(url, { signal: abort.signal });
      if (r.status !== 200 || !r.body) return false;
      gain.gain.value = Number(r.headers.get('x-gain')) || 1;
      const reader = r.body.getReader();
      let rest = new Uint8Array(0);
      for (;;) {
        const { done, value } = await reader.read();
        const all = new Uint8Array(rest.length + (value ? value.length : 0));
        all.set(rest);
        if (value) all.set(value, rest.length);
        const n = all.length >> 1;
        if (n && (done || n > 2400)) {
          const v = new DataView(all.buffer), b = ctx.createBuffer(1, n, 24000), f = b.getChannelData(0);
          for (let i = 0; i < n; i++) f[i] = v.getInt16(i * 2, true) / 32768;
          const s = ctx.createBufferSource();
          s.buffer = b;
          s.connect(gain);
          at = Math.max(at, ctx.currentTime + (heard ? 0.02 : 0.12));
          s.start(at);
          at += b.duration;
          nodes.add(s);
          over = new Promise((ok) => (s.onended = () => (nodes.delete(s), ok())));
          heard = true;
          rest = all.slice(n * 2);
        } else rest = all;
        if (done) break;
      }
      await over; // the last piece has been heard
      return heard;
    } catch {
      return heard;
    } finally {
      meter.disconnect();
    }
  })();
  return {
    ended,
    stop() {
      abort.abort();
      for (const s of nodes) s.stop();
    },
    level() {
      meter.getByteTimeDomainData(wave); // 0 to 1, for a mouth that moves
      let m = 0;
      for (const x of wave) m = Math.max(m, Math.abs(x - 128));
      return m / 128;
    },
  };
}
