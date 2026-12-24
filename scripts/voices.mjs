// Makes the passengers' greeting files, public/voice/<id>.mp3 and <id>-<memory>.mp3, once (skips files that exist; --all remakes), with Workers AI text-to-speech.
// Run: CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... node scripts/voices.mjs
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { MEMORY, PERSONAS, VOICES, greeting, greetingFile } from '../public/src/haggle.js';

const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = process.env;
if (!token || !account) throw new Error('CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are needed');
const jobs = PERSONAS.flatMap((p) => [null, ...Object.keys(MEMORY)].map((mood) => ({ id: p.id, mood, file: new URL(`../public/${greetingFile(p.id, mood)}`, import.meta.url) })))
  .filter((j) => process.argv.includes('--all') || !existsSync(j.file));
async function make({ id, mood, file }) {
  const { speaker } = VOICES[id];
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/deepgram/aura-2-en`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ text: greeting(id, mood), speaker, encoding: 'mp3' }),
  });
  if (!r.ok || !String(r.headers.get('content-type')).startsWith('audio/')) throw new Error(`${id} ${mood}: ${r.status} ${await r.text()}`);
  const buf = Buffer.from(await r.arrayBuffer());
  await writeFile(file, buf);
  console.log(id, mood || 'first', speaker, buf.length, 'bytes');
}
for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map(make)); // three at a time
