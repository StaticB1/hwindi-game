// The passengers' voices: Cartesia or ElevenLabs, whichever sounded more like a person in blind listening (tune by ear: scripts/check-voices.py).
// Shared by the recording script and the Worker, so the live replies sound like the recordings.
import CAST from './cast.json' with { type: 'json' };

const EL = 'https://api.elevenlabs.io/v1/text-to-speech';
// A request for one line. keys: { cartesia, eleven }. how: { emotion } for Cartesia, { tag } for ElevenLabs ("shouting"); both optional.
// raw: 24 kHz 16-bit mono samples, streamed as they are made (the live replies). Otherwise a file to be edited (the recordings).
export function voiceRequest(who, text, keys, how = {}, raw = true) {
  if (!Object.hasOwn(CAST, who)) return null;
  const v = CAST[who], json = { 'content-type': 'application/json' };
  if (v.by === 'cartesia') {
    const generation_config = { speed: v.speed || 1, ...(how.emotion ? { emotion: how.emotion } : {}) };
    return ['https://api.cartesia.ai/tts/bytes', {
      method: 'POST', headers: { ...json, authorization: `Bearer ${keys.cartesia}`, 'cartesia-version': '2025-04-16' },
      body: JSON.stringify({ model_id: 'sonic-3.6', transcript: text, language: 'en', voice: { mode: 'id', id: v.id }, generation_config, output_format: { container: raw ? 'raw' : 'wav', encoding: 'pcm_s16le', sample_rate: 24000 } }),
    }];
  }
  return [`${EL}/${v.id}${raw ? '/stream?output_format=pcm_24000' : '?output_format=mp3_44100_128'}`, {
    method: 'POST', headers: { ...json, 'xi-api-key': keys.eleven },
    body: JSON.stringify({ text: how.tag ? `[${how.tag}] ${text}` : text, model_id: 'eleven_v4_turbo' }),
  }];
}
export const gain = (who) => CAST[who]?.gain || 1; // measured, so that live and recorded lines are equally loud
export const service = (who) => CAST[who]?.by || null;
