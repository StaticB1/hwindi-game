// Makes the passengers' greeting files, public/voice/<id>.mp3, once, with Workers AI text-to-speech.
// Run: CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... node scripts/voices.mjs
import { writeFile } from 'node:fs/promises';
import { VOICES } from '../public/src/haggle.js';

const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = process.env;
if (!token || !account) throw new Error('CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are needed');
for (const [id, v] of Object.entries(VOICES)) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/deepgram/aura-2-en`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ text: v.greet, speaker: v.speaker, encoding: 'mp3' }),
  });
  if (!r.ok || !String(r.headers.get('content-type')).startsWith('audio/')) throw new Error(`${id}: ${r.status} ${await r.text()}`);
  const buf = Buffer.from(await r.arrayBuffer());
  await writeFile(new URL(`../public/voice/${id}.mp3`, import.meta.url), buf);
  console.log(id, v.speaker, buf.length, 'bytes');
}
