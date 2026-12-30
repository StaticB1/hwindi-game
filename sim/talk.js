// The player talks to a passenger: what they typed or said goes to the game's Worker, and the passenger's answer comes back.
// Works with no network too: the same money rules answer with set lines.
import { applyReply, askedPrice, localReply, money } from './haggle.js';

let base = '';
export const setBase = (url) => (base = url); // for a page not served by the Worker (dev): e.g. https://hwindi-game.statotech.workers.dev

// Call once when a shift starts: it wakes the language model up, so the first passenger does not keep the player waiting.
export const warm = () => fetch(`${base}/api/haggle`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"warm":true}' }).catch(() => {});

// said: free text. Resolves { line, decision: 'accept'|'counter'|'refuse', price, tone, state: 'deal'|'gone'|'open', source, audio }.
// audio is a URL for speak() in sim/speech.js (or null: show the words only). The haggle in g is moved on by this call; when state is not 'open',
// let the last words be heard, then call endHaggle(g) and the clock starts again.
export async function talk(g, said) {
  const h = g.haggle;
  const text = String(said).trim().slice(0, 200);
  if (!h || !text || h.busy) return null;
  h.busy = true;
  let r;
  try {
    const { persona, mood, facts, fare, budget, stretch, last, rounds, history } = h;
    const res = await fetch(`${base}/api/haggle`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(7000),
      body: JSON.stringify({ said: text, haggle: { persona, mood, facts, fare, budget, stretch, last, rounds, history } }),
    });
    if (!res.ok) throw new Error(String(res.status));
    r = await res.json();
  } catch {
    r = { ...localReply(h, askedPrice(h, text)), source: 'offline' };
  }
  h.busy = false;
  if (g.haggle !== h) return null;
  const state = applyReply(h, text, r);
  const audio = r.audio ? base + r.audio : null;
  return { ...r, state, audio };
}

const r05 = (x) => Math.round(x * 20) / 20;
// Ready-made things to say, for a phone, a gamepad or a player in a hurry: different every round.
export function quickReplies(h) {
  const mid = Math.min(h.fare, Math.max(r05((h.last + h.fare) / 2), r05(h.last + 0.1)));
  const warm = {
    gogo: 'Gogo, you sit in front with me', student: 'I was a student too, my friend', vendor: 'I will carry those bags myself',
    clerk: 'I will get you there on time', preacher: 'Say a prayer for my tyres, Pastor', nurse: 'You sleep, I will wake you',
  }[h.persona];
  const list = [{ id: 'take', text: `Deal, ${money(h.last)}` }];
  if (mid < h.fare && mid > h.last) list.push({ id: 'warm', text: `${warm}. ${money(mid)}?` });
  list.push({ id: 'firm', text: `${money(h.fare)}. That is the fare` });
  return list;
}
