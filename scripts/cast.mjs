// Designs the ElevenLabs voices of the game from written descriptions; none copies a real person. Gogo, the nurse and the pastor use Cartesia's own voices (src/cast.json).
// Writes three auditions of each to OUT, with the id of each in <file>.id: listen, choose, and save the chosen one.
// The accent holds best when the description says who the person is, not how English is pronounced.
// ELEVENLABS_API_KEY_STATOTEC=.. OUT=<folder> node scripts/cast.mjs [who ...]
import fs from 'node:fs';
const Z = 'a Shona speaker, talking English with a strong Zimbabwean accent';
const ZH = 'from Harare, Zimbabwe, a Shona speaker with a strong, natural Zimbabwean English accent: evenly stressed syllables, rolled r.';
export const DESIGN = {
  student: [`A 20-year-old young man ${ZH} College student, light, fast, cheeky voice with a grin, very casual.`, 'Mukoma, come on, I am a student! Forty cents, that is everything I have. Next week I pay double, I promise you, mukoma.'],
  clerk: [`A 40-year-old man ${ZH} A bank clerk: medium voice, brisk, impatient, complaining.`, 'My friend, my friend! Even the bus is not that much. Forty cents, and we go. Eish, I am late already, my manager is at the door.'],
  vendor: [`A Black market woman of 45 from rural Zimbabwe, ${Z}. Loud, chesty, blunt voice, haggling and complaining.`, 'Aiwa! My bags take one seat only. Why that price? Fifty-five cents, mukoma, and we go. Ndapota, mind my tomatoes!'],
  hwindi: [`A young Black man from Harare, Zimbabwe, ${Z}. A minibus conductor at the bus rank, hoarse and loud, calling people over with a big smile.`, 'Town! Town! One dollar, let us go! Two more, mukoma, two more and we fly! Come, come, come! Aiwa, there is plenty of space inside!'],
  fast: [`A young Black man from Harare, Zimbabwe, ${Z}. A cocky minibus driver laughing at his rivals out of the window, loud and quick.`, 'Too slow, mukoma, too slow! They are mine! Thank you for warming them up for me! Aiwa, eat my dust! Next time wake up early!'],
  slow: [`An old Black man from rural Zimbabwe, ${Z}. A sleepy minibus driver, low, husky, amused voice, never in a hurry.`, 'Aiwa, mukoma, no rush, no rush. I will take these ones. Slowly, slowly, and I still got them. You see how it is?'],
  owner: [`A 60-year-old man ${ZH} Deep, warm, slightly rough voice, unhurried, amused.`, 'My friend, that kombi is my child. Bring it back in one piece, and bring me my money. Ah, beautiful. We are a family, mukoma.'],
  ma: [`A 48-year-old man ${ZH} An ordinary bus passenger: rough, warm baritone, grumbling, expressive.`, 'Eish, driver! There are people in this kombi! Are we going today or tomorrow, mukoma? Watch the road! Thank you, driver. Go well.'],
  mb: [`A 23-year-old man ${ZH} A bus passenger: relaxed, friendly, amused youthful voice.`, 'Yes, driver! Show them! Eish, that was a big one, mukoma. Ooh, you missed him by a finger! Sharp, driver, good one.'],
  fa: [`A Black woman of 40 from Harare, Zimbabwe, ${Z}. A cheerful schoolteacher riding a bus, expressive, quick to laugh and quick to be shocked.`, 'Eish, that hole! Please, driver, slowly! My heart, mukoma, my heart! Oh look, goats! Ah, that was a nice ride. Ndapota, thank you!'],
  fb: [`A young Black woman of 21 from rural Zimbabwe, ${Z}. Bright, quick, playful, laughing with friends.`, 'Faster, driver, I love it! Hey, hey, hey, mukoma, careful! Did you see his face? Aiwa, I bit my tongue! Lovely, see you tomorrow!'],
};
if (process.argv[1].endsWith('cast.mjs')) {
  const out = process.env.OUT;
  fs.mkdirSync(out, { recursive: true });
  for (const who of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(DESIGN)) {
    const [voice_description, text] = DESIGN[who];
    const r = await fetch('https://api.elevenlabs.io/v1/text-to-voice/design', { method: 'POST', headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY_STATOTEC, 'content-type': 'application/json' }, body: JSON.stringify({ voice_description, text, model_id: 'eleven_ttv_v3' }) });
    const j = await r.json();
    if (!j.previews) { console.log(who, r.status, JSON.stringify(j).slice(0, 300)); continue; }
    j.previews.forEach((p, i) => { fs.writeFileSync(`${out}/${who}-${i}.mp3`, Buffer.from(p.audio_base_64, 'base64')); fs.writeFileSync(`${out}/${who}-${i}.mp3.id`, p.generated_voice_id); });
    console.log(who, j.previews.length, 'auditions');
  }
}
