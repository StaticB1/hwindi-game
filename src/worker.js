// Hwindi's Worker: serves the built game (dist/) and two routes.
//   POST /api/haggle  a passenger answers what the player said. A language model speaks; the game's money rules
//                     (sim/haggle.js clampReply) are applied to every reply, so it can never break them.
//   GET  /api/voice   that answer out loud, streamed as raw 24 kHz 16-bit mono sound. Only lines this Worker itself
//                     wrote are spoken: each comes with a signature.
// Caps keep the cost bounded. Past them, or when a service is down, the game answers with its own lines.
// Secrets: AZURE_URL, AZURE_KEY (language model), CARTESIA_KEY and ELEVEN_KEY (voices), SIGN_KEY.
import { askedPrice, clampReply, lineFor, localReply, madeUpWords, MEMORY, FACTS, modelMessages, names, parseOffer, PERSONAS, sayPrices, spoken } from '../sim/haggle.js';
import { gain, service, voiceRequest } from './voice.js';

const MODEL = 'gpt-5.4-mini';
const CAPS = { talk: 600 }; // a UTC day, everybody together
const EACH = { talk: 90 }; // a UTC day, one address
// Spoken lines, counted exactly. Both plans have a fixed monthly allowance and cannot run up a bill; these keep one busy day from using it all.
// day, each: lines a UTC day, everybody and one address. month: characters a UTC month.
const VOICE = { cartesia: { day: 800, each: 90, month: 900000 }, eleven: { day: 90, each: 30, month: 12000 } };
const HEAD = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...HEAD } });

// Only the fields the rules need, each checked; anything odd is a 400.
export function readHaggle(b) {
  const n = (v, lo, hi) => (v !== null && Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : null);
  const h = b && b.haggle;
  if (!h) return null;
  const fare = n(h.fare, 0.1, 5), budget = n(h.budget, 0.05, 5), stretch = n(h.stretch, 0.05, 5), last = n(h.last, 0, 5), rounds = n(h.rounds, 0, 10);
  if ([fare, budget, stretch, last, rounds].includes(null) || !PERSONAS.some((p) => p.id === h.persona)) return null;
  const history = (Array.isArray(h.history) ? h.history : []).slice(-8).filter((m) => m && (m.who === 'hwindi' || m.who === 'passenger')).map((m) => ({ who: m.who, text: String(m.text || '').slice(0, 220) }));
  const mood = typeof h.mood === 'string' && Object.hasOwn(MEMORY, h.mood) ? h.mood : null;
  const facts = (Array.isArray(h.facts) ? h.facts : []).filter((f) => typeof f === 'string' && Object.hasOwn(FACTS, f)).slice(0, 3);
  return { persona: h.persona, mood, facts, fare, budget: Math.min(budget, fare), stretch: Math.min(stretch, fare), last, rounds, history };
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

// Counted in steps of five, one call in five, so a busy day does not use up the free store's writes.
async function underCap(env, kind, who) {
  if (!env.CAP) return false;
  const day = new Date().toISOString().slice(0, 10), all = `${kind}:${day}`, one = `${kind}:${day}:${who}`;
  const [a, b] = (await Promise.all([env.CAP.get(all), env.CAP.get(one)])).map(Number);
  if (a >= CAPS[kind] || b >= EACH[kind]) return false;
  if (Math.random() < 0.2) await Promise.all([env.CAP.put(all, String(a + 5), { expirationTtl: 172800 }), env.CAP.put(one, String(b + 5), { expirationTtl: 172800 })]);
  return true;
}

// The voice budget is one object with one exact count, so a burst of requests cannot slip past it.
export class Budget {
  constructor(state) {
    this.store = state.storage;
  }
  async fetch(request) {
    const q = new URL(request.url).searchParams, who = q.get('who'), by = q.get('by'), long = Number(q.get('long')), cap = VOICE[by];
    const now = new Date().toISOString(), day = now.slice(0, 10), month = now.slice(0, 7);
    const c = (await this.store.get(by)) || { month, chars: 0, day, today: 0, each: {} };
    if (c.month !== month) (c.month = month), (c.chars = 0);
    if (c.day !== day) (c.day = day), (c.today = 0), (c.each = {});
    if (c.chars + long > cap.month || c.today >= cap.day || (c.each[who] || 0) >= cap.each) return new Response(null, { status: 429 });
    c.chars += long;
    c.today += 1;
    c.each[who] = (c.each[who] || 0) + 1;
    await this.store.put(by, c);
    return new Response(String(c.chars));
  }
}
const mayTalk = async (env, who, by, long) => Boolean(env.VOICE) && (await env.VOICE.get(env.VOICE.idFromName('voice')).fetch(`https://budget/?who=${who}&by=${by}&long=${long}`)).ok;

const enc = new TextEncoder();
async function sign(env, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(env.SIGN_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text)))].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
}
const visitor = async (request) => {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(`hwindi ${request.headers.get('cf-connecting-ip') || ''}`));
  return [...new Uint8Array(d)].slice(0, 6).map((x) => x.toString(16).padStart(2, '0')).join(''); // the address itself is never kept
};

// The first call of the day to the model is slow, so the game knocks once when a shift starts.
async function warm(request, env) {
  if (env.AZURE_KEY && (await underCap(env, 'talk', await visitor(request))))
    await fetch(`${env.AZURE_URL}/chat/completions`, { method: 'POST', headers: { 'api-key': env.AZURE_KEY, 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ model: MODEL, messages: [{ role: 'user', content: 'Say ok.' }], max_completion_tokens: 16, reasoning_effort: 'none' }) }).catch(() => {});
  return json({ ok: true });
}

async function answer(request, env) {
  let b;
  try {
    b = await request.json();
  } catch {
    return json({ error: 'bad json' }, 400);
  }
  if (b && b.warm) return warm(request, env);
  const h = readHaggle(b);
  const said = String((b && b.said) || '').slice(0, 200);
  if (!h || !said.trim()) return json({ error: 'bad haggle' }, 400);
  const offer = askedPrice(h, said);
  let reply = null;
  if (env.AZURE_KEY && (await underCap(env, 'talk', await visitor(request)))) {
    try {
      const r = await fetch(`${env.AZURE_URL}/chat/completions`, {
        method: 'POST', headers: { 'api-key': env.AZURE_KEY, 'content-type': 'application/json' }, signal: AbortSignal.timeout(5500),
        body: JSON.stringify({ model: MODEL, messages: modelMessages(h, said, offer), max_completion_tokens: 160, reasoning_effort: 'none', response_format: { type: 'json_object' } }),
      });
      if (!r.ok) throw new Error(`model ${r.status}`);
      const d = parseModel((await r.json()).choices?.[0]?.message?.content);
      if (!d || !d.line) throw new Error('no reply');
      const c = clampReply(h, offer, d);
      // If the rules had to change the model's deal, say the changed deal instead of the model's words.
      const kept = !madeUpWords(c.line) && c.decision === d.decision && Math.abs(c.price - Number(d.price)) < 0.01;
      let line = kept ? sayPrices(c.line) : lineFor(h.persona, c.decision, c.price);
      if (c.decision === 'counter' && !names(line, c.price)) // a counter names its own price, and no other as its last word
        line = parseOffer(line) == null ? `${line} ${spoken(c.price).replace(/^./, (x) => x.toUpperCase())}.` : lineFor(h.persona, c.decision, c.price);
      reply = { ...c, line, source: kept ? 'model' : 'model+rules' };
    } catch (e) {
      console.log('model failed:', String((e && e.message) || e).slice(0, 200));
    }
  }
  reply ||= { ...localReply(h, offer), source: 'rules' };
  if (canSpeak(env, h.persona)) reply.audio = `/api/voice?persona=${h.persona}&text=${encodeURIComponent(reply.line)}&sig=${await sign(env, `${h.persona}|${reply.line}`)}`;
  return json(reply);
}

const keys = (env) => ({ cartesia: env.CARTESIA_KEY, eleven: env.ELEVEN_KEY });
const canSpeak = (env, who) => Boolean(env.SIGN_KEY && keys(env)[service(who)]);

async function voice(request, env) {
  const q = new URL(request.url).searchParams, persona = q.get('persona') || '', text = q.get('text') || '';
  if (!PERSONAS.some((p) => p.id === persona) || !text || text.length > 240) return json({ error: 'bad voice' }, 400);
  if (!canSpeak(env, persona)) return new Response(null, { status: 204 });
  if (q.get('sig') !== (await sign(env, `${persona}|${text}`))) return json({ error: 'not our line' }, 403);
  if (!(await mayTalk(env, await visitor(request), service(persona), text.length))) return new Response(null, { status: 204 });
  try {
    const r = await fetch(...voiceRequest(persona, text, keys(env)));
    if (!r.ok) throw new Error(`voice ${r.status}`);
    return new Response(r.body, { headers: { 'content-type': 'audio/l16; rate=24000; channels=1', 'x-gain': String(gain(persona)), ...HEAD } });
  } catch (e) {
    console.log('voice failed:', String((e && e.message) || e).slice(0, 200));
    return new Response(null, { status: 204 });
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/voice') return request.method === 'GET' ? voice(request, env) : json({ error: 'GET only' }, 405);
    if (pathname === '/api/haggle') return request.method === 'POST' ? answer(request, env) : json({ error: 'POST only' }, 405);
    return env.ASSETS.fetch(request);
  },
};
