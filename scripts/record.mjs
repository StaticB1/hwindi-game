// Records every fixed line in the game into web/public/audio/voice/. Skips files that exist.
// CARTESIA_API_KEY_STATOTEC=.. ELEVENLABS_API_KEY_STATOTEC=.. [ONCE=<file>] node scripts/record.mjs [who ...]
// The six regulars use the voices in src/cast.json, which the live replies use too. Everybody else only ever speaks in recordings, and the
// ElevenLabs plan keeps three voices at a time: ONCE is a JSON file { who: designed voice id } (scripts/cast.mjs makes it), and each of
// those voices is saved, recorded and taken off again.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { LINES, SHOUTS, OWNER, ASKS, askClip } from '../sim/riders.js';
import { GREET, MEMORY } from '../sim/haggle.js';
import CAST from '../src/cast.json' with { type: 'json' };
import { voiceRequest } from '../src/voice.js';
import { DESIGN } from './cast.mjs';

// [Cartesia emotion, ElevenLabs tag] for each kind of moment.
const HOW = { fast: ['alarmed', 'shouting'], crash: ['outraged', 'shocked'], pothole: ['surprised', 'exclaims'], close: ['scared', 'gasps'], late: ['frustrated', 'impatient'], happy: ['content', 'happy'], sad: ['disappointed', 'disappointed'], goats: ['sarcastic', 'amused'] };
const FEEL = { fast: { student: 'excited', clerk: 'pleased', mb: 'excited', fb: 'laughing' }, close: { student: 'excited', mb: 'excited', fb: 'laughing' }, pothole: { student: 'laughing' } };
const jobs = [];
for (const [who, set] of Object.entries(LINES)) for (const [m, lines] of Object.entries(set)) lines.forEach((t, i) => jobs.push([`ride/${who}-${m}-${i}`, who, t, { emotion: HOW[m][0], tag: FEEL[m]?.[who] || HOW[m][1] }]));
const ASKING = { gentle: ['serious', 'firm'], quick: ['anxious', 'urgent'], air: ['excited', 'excited'], wild: ['excited', 'mischievous'] };
for (const [who, set] of Object.entries(ASKS)) for (const [k, t] of Object.entries(set)) jobs.push([askClip(who, k), who, t, { emotion: ASKING[k][0], tag: ASKING[k][1] }]);
for (const [who, lines] of Object.entries(SHOUTS)) lines.forEach((t, i) => jobs.push([`ride/${who}-${i}`, who, t, { tag: who === 'slow' ? 'amused' : who === 'fast' ? 'laughing' : 'shouting' }]));
for (const [k, v] of Object.entries(OWNER)) [].concat(v).forEach((t, i) => jobs.push([`ride/owner-${k}${Array.isArray(v) ? `-${i}` : ''}`, 'owner', t, { tag: { missed: 'disappointed', fired: 'cold', king: 'excited' }[k] }]));
for (const [id, t] of Object.entries(GREET)) {
  jobs.push([`greet/${id}`, id, t, {}]);
  for (const mood of Object.keys(MEMORY)) jobs.push([`greet/${id}-${mood}`, id, MEMORY[mood][id], mood === 'kind' ? { emotion: 'affectionate', tag: 'happy' } : { emotion: 'hurt', tag: 'accusing' }]);
}
const dir = new URL('../web/public/audio/voice/', import.meta.url).pathname;
fs.mkdirSync(dir + 'ride', { recursive: true });
fs.mkdirSync(dir + 'greet', { recursive: true });
const who = process.argv.slice(2);
const todo = jobs.filter(([f, w]) => !fs.existsSync(`${dir}${f}.mp3`) && (!who.length || who.includes(w)));
console.log(jobs.length, 'lines,', todo.length, 'to record');
const keys = { cartesia: process.env.CARTESIA_API_KEY_STATOTEC, eleven: process.env.ELEVENLABS_API_KEY_STATOTEC };
const once = process.env.ONCE ? JSON.parse(fs.readFileSync(process.env.ONCE)) : {};
const head = { 'xi-api-key': keys.eleven, 'content-type': 'application/json' };

async function one([f, w, text, how]) {
  for (let n = 0; n < 5; n++) {
    const r = await fetch(...voiceRequest(w, text, keys, how, false));
    if (!r.ok) {
      if (n === 4) return console.log('FAILED', f, r.status, (await r.text()).slice(0, 200));
      await new Promise((ok) => setTimeout(ok, 1500 * (n + 1)));
      continue;
    }
    const sound = Buffer.from(await r.arrayBuffer());
    return new Promise((ok) => {
      const p = spawn('ffmpeg', ['-v', 'error', '-y', '-i', '-', '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-17:TP=-1.5:LRA=9,apad=pad_dur=0.05', '-ar', '24000', '-ac', '1', '-b:a', '56k', `${dir}${f}.mp3`], { stdio: ['pipe', 'inherit', 'inherit'] });
      p.on('close', ok);
      p.stdin.end(sound);
    });
  }
}
// ElevenLabs takes two requests at a time on this plan.
const run = async (list, lanes) => { list = [...list]; await Promise.all(Array.from({ length: lanes }, async () => { while (list.length) await one(list.shift()); })); };
const by = (w) => CAST[w]?.by || 'eleven';
await Promise.all([run(todo.filter(([, w]) => by(w) === 'cartesia'), 6), (async () => {
  await run(todo.filter(([, w]) => CAST[w]?.by === 'eleven' && CAST[w].id), 2);
  for (const w of [...new Set(todo.map(([, w]) => w))].filter((w) => !CAST[w] && once[w])) {
    const r = await (await fetch('https://api.elevenlabs.io/v1/text-to-voice', { method: 'POST', headers: head, body: JSON.stringify({ voice_name: `hwindi-${w}`, voice_description: DESIGN[w][0], generated_voice_id: once[w] }) })).json();
    if (!r.voice_id) { console.log('NOT SAVED', w, JSON.stringify(r).slice(0, 200)); continue; }
    CAST[w] = { by: 'eleven', id: r.voice_id };
    await run(todo.filter(([, x]) => x === w), 2);
    await fetch(`https://api.elevenlabs.io/v1/voices/${r.voice_id}`, { method: 'DELETE', headers: head }); // the one just saved, nothing else
    console.log(w, 'recorded');
  }
})()]);
