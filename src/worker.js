// Hwindi's Worker: serves the game from public/ and answers one route, POST /api/haggle,
// where a passenger's reply comes from a language model on Workers AI. The game's money rules
// (haggle.js clampReply) are applied to every reply, so the model can never break them.
// A daily cap on model calls (KV counter) keeps spending bounded; past it the game's own rules reply.
import { clampReply, lineFor, localReply, modelMessages, money, parseOffer } from '../public/src/haggle.js';

export const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const DAILY_CAP = 400;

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
  return { persona: h.persona.slice(0, 20), fare, budget: Math.min(budget, fare), stretch: Math.min(stretch, fare), last, rounds, history };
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

async function underCap(env) {
  if (!env.CAP) return false;
  const key = `calls:${new Date().toISOString().slice(0, 10)}`;
  const n = Number((await env.CAP.get(key)) || 0);
  if (n >= DAILY_CAP) return false;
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
    const kept = c.decision === d.decision && Math.abs(c.price - Number(d.price)) < 0.01;
    let line = kept ? c.line : lineFor(c.decision, c.price);
    if (c.decision === 'counter' && !/\d/.test(line)) line = `${line} ${money(c.price)}.`; // a counter always names its price
    return json({ ...c, line, source: kept ? 'model' : 'model+rules' });
  } catch (e) {
    console.log('haggle model failed:', String(e && e.message || e).slice(0, 300));
    return json({ ...localReply(h, offer), source: 'rules' });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/haggle') {
      if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
      return haggle(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
