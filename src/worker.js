// Hwindi's Worker: serves the game from public/ and answers one route, POST /api/haggle,
// where a passenger's reply comes from a language model on Workers AI. The game's money rules
// (haggle.js clampReply) are applied to every reply, so the model can never break them.
// A daily cap on model calls (KV counter) keeps spending bounded; past it the game's own rules reply.
import { clampReply, lineFor, localReply, madeUpWords, MEMORY, modelMessages, money, parseOffer, VOICES } from '../public/src/haggle.js';

export const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const DAILY_CAP = 400;
export const VOICE_MODEL = '@cf/deepgram/aura-2-en';
const VOICE_CAP = 600; // spoken replies per UTC day (the Cache API stores repeats only on a custom domain, not on workers.dev)

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' },
  });

// Only the fields the rules need, each checked; anything odd is a 400.
export function readHaggle(b) {
  const n = (v, lo, hi) => (Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : null);
  const h = b && b.haggle;
  if (!h) return null;
  const fare = n(h.fare, 0.1, 5), budget = n(h.budget, 0.05, 5), stretch = n(h.stretch, 0.05, 5), last = n(h.last, 0, 5);
  const rounds = n(h.rounds, 0, 10);
  if ([fare, budget, stretch, last, rounds].includes(null) || typeof h.persona !== 'string') return null;
  const history = (Array.isArray(h.history) ? h.history : [])
    .slice(-8)
    .filter((m) => m && (m.who === 'hwindi' || m.who === 'passenger'))
    .map((m) => ({ who: m.who, text: String(m.text || '').slice(0, 220) }));
  const mood = typeof h.mood === 'string' && Object.hasOwn(MEMORY, h.mood) ? h.mood : null;
  return { persona: h.persona.slice(0, 20), mood, fare, budget: Math.min(budget, fare), stretch: Math.min(stretch, fare), last, rounds, history };
}

export function parseModel(text) {
  const m = String(text || '').match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch {
    return null;
  }
}

async function underCap(env, kind = 'calls', cap = DAILY_CAP) {
  if (!env.CAP) return false;
  const key = `${kind}:${new Date().toISOString().slice(0, 10)}`;
  const n = Number((await env.CAP.get(key)) || 0);
  if (n >= cap) return false;
  await env.CAP.put(key, String(n + 1), { expirationTtl: 3 * 86400 });
  return true;
}

async function haggle(request, env) {
  let b;
  try {
    b = await request.json();
  } catch {
    return json({ error: 'bad json' }, 400);
  }
  const h = readHaggle(b);
  const said = String((b && b.said) || '').slice(0, 200);
  if (!h || !said.trim()) return json({ error: 'bad haggle' }, 400);
  const offer = parseOffer(said);
  if (!env.AI || !(await underCap(env))) return json({ ...localReply(h, offer), source: 'rules' });
  try {
    const out = await env.AI.run(MODEL, { messages: modelMessages(h, said, offer), max_tokens: 120, temperature: 0.8 });
    let text = out?.choices?.[0]?.message?.content ?? out?.response; // OpenAI-style or classic Workers AI shape
    if (text && typeof text === 'object') text = JSON.stringify(text);
    const d = parseModel(text);
    if (!d || !d.line) throw new Error('no reply');
    const c = clampReply(h, offer, d);
    // If the rules had to change the model's deal, say the changed deal instead of the model's words.
    const kept = !madeUpWords(c.line) && c.decision === d.decision && Math.abs(c.price - Number(d.price)) < 0.01;
    let line = kept ? c.line : lineFor(c.decision, c.price);
    if (c.decision === 'counter' && !/\d/.test(line)) line = `${line} ${money(c.price)}.`; // a counter always names its price
    return json({ ...c, line, source: kept ? 'model' : 'model+rules' });
  } catch (e) {
    console.log('haggle model failed:', String(e && e.message || e).slice(0, 300));
    return json({ ...localReply(h, offer), source: 'rules' });
  }
}

// A spoken line: { persona, text }. Only a known passenger and a short line; anything else is a 400.
export function readVoice(b) {
  const v = b && typeof b.persona === 'string' && Object.hasOwn(VOICES, b.persona) ? VOICES[b.persona] : null;
  const text = String((b && b.text) || '').replace(/\s+/g, ' ').trim();
  if (!v || !text || text.length > 220) return null;
  return { speaker: v.speaker, text };
}

async function audioBytes(out) {
  if (out instanceof ReadableStream) return new Response(out).arrayBuffer();
  if (out instanceof ArrayBuffer || ArrayBuffer.isView(out)) return out;
  if (out && typeof out.audio === 'string') return Uint8Array.from(atob(out.audio), (c) => c.charCodeAt(0));
  throw new Error('no audio');
}

async function voice(request, env, ctx) {
  // a GET, so the browser's own player can start on the first bytes: waiting for the whole file took 3 to 7 seconds
  const q = new URL(request.url).searchParams;
  const v = readVoice({ persona: q.get('persona'), text: q.get('text') });
  if (!v) return json({ error: 'bad voice' }, 400);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${v.speaker}|${v.text}`));
  const id = [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
  const key = new Request(`https://hwindi-voice.cache/${id}.mp3`);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const hit = cache && (await cache.match(key));
  if (hit) return hit;
  // No audio past the cap or when the model fails: the game shows the words and stays quiet.
  if (!env.AI || !(await underCap(env, 'voice', VOICE_CAP))) return new Response(null, { status: 204 });
  try {
    const out = await env.AI.run(VOICE_MODEL, { text: v.text, speaker: v.speaker, encoding: 'mp3' });
    const res = new Response(out instanceof ReadableStream ? out : await audioBytes(out), {
      headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=604800', 'x-robots-tag': 'noindex, nofollow' },
    });
    if (cache) ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  } catch (e) {
    console.log('voice failed:', String(e && e.message || e).slice(0, 300));
    return new Response(null, { status: 204 });
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/voice') {
      if (request.method !== 'GET') return json({ error: 'GET only' }, 405);
      return voice(request, env, ctx);
    }
    if (url.pathname === '/api/haggle') {
      if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
      return haggle(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
