# Hwindi: the kombi game

In much of southern Africa the city moves by *kombi*, a fourteen-seat minibus taxi. The *hwindi* is the conductor, who calls the route, packs
people in and argues about fares. In this game you are both the driver and the hwindi, in morning rush hour, in a town invented for the game.

Play: https://hwindi-game.statotech.workers.dev (keyboard, gamepad or touch; sound on)

Entry for the Ultimate AI Game Hackathon (Starfield Labs). Built from 22 December 2026; rebuilt from the ground up in 3D on 29 December; new driving model, people, vehicles and surfaces on 30 December.

## How it plays

- **Drive to a stop and brake.** The door opens by itself, riders get off and pay, the queue climbs in. Leave when you like. Hoot near a stop and your hwindi
  calls the crowd over.
- **Everybody aboard wants a different drive.** Grandmothers want it gentle, students want it wild, workers are late. The *vibe* rises with near misses,
  slides, full loads and happy riders, falls with crashes and potholes, and multiplies your tips. The kombi's radio opens up with it.
- **A van with weight.** Four springs, five gears, tyres that let go: it leans out of bends, dips under the brakes, slides on the handbrake, and gets heavier with every
  passenger. Hit the railway bank fast and it leaves the ground. Cars you hit are thrown and find their lane again; cones, crates and drums fly.
- **Style runs.** Near misses, slides, jumps, slipstreams and knocked crates chain into a run. A few calm seconds bank it as tips; a crash loses it.
- **Wishes and races.** Settle a fare without an insult and a regular asks for one thing: no bumps for Gogo's eggs, the railway line at full speed for Tendai. When a rival
  is heading for the same queue, it is a race.
- **Steering help** (on by default, in Settings): leave the wheel alone and the kombi follows the route round the corners; let go near the ring and it pulls up. Touch the
  wheel and it is yours. Wedged behind a house, it is put back on the road after a moment. Traffic, trains, goats and potholes stay your problem.
- **Argue the fare.** Six named passengers board during the week. Type, speak or tap: a language model answers in character, out loud. They remember how you
  treated them and how you drove, and bring it up next time.
- **Count multi-currency change** against the clock, while still driving.
- **Six days, each with its own trouble:** clear roads, market day, first rains, a roadblock, month end, the derby. Two rival kombis steal your
  queues, goats cross in the Heights, and the train does not stop for you.
- **The owner wants his money.** What is left over is yours to spend in the garage. Miss his target three times and his nephew gets the keys.

## Run it

    npm install
    npm run dev        # the game, playable offline: passengers answer with set lines and no live voice
    npm test           # the rules, the Worker, and bots driving every day of the week
    npm run test:screens  # the end of a week and every card between shifts, in a real browser (needs Playwright)
    npm run balance    # what bots of two skills earn on each day
    npm run build && npx wrangler dev   # with the Worker: put AZURE_URL, AZURE_KEY, CARTESIA_KEY, ELEVEN_KEY and SIGN_KEY in .dev.vars

## Where AI plays in the game

Each named passenger has a purse you never see and a higher price that kindness, humour or a real offer can unlock. What you say goes to the game's
Worker (`src/worker.js`), which asks a language model (GPT-5.4 mini) to answer as that passenger, knowing what happened on your last ride together:
potholes, a crash, a smooth run, goats. The game's own money rules (`clampReply` in `sim/haggle.js`) are applied to every reply, so the model can voice and
judge the argument but can never pay past the limit, take back an offer, reward an insult or be ordered about by what a player types. Replies are then
spoken in that passenger's own voice, streamed so the first word comes in well under a second. A price is always turned into words first, so "55c" is said "fifty-five cents". Limits bound the use: model calls
per day, and spoken lines per person, per day and per month. Past them the words still show; with no model or no network, each passenger falls back on set lines of their own.

Rivals, traffic, goats and crowds are plain rules, not AI.

## How it is built

- `sim/` is the whole game with no drawing: the town as data, the driving model, traffic, riders, the week. It runs at 60 ticks a second, gives the same shift for the same
  seed, and runs in Node, so bots can play it (`tests/`, `scripts/balance.mjs`).
- `web/` is everything you see and hear besides voices and music: three.js, built with Vite. It reads the state of `sim/` and never writes it.
- `src/` is the Cloudflare Worker: the two routes behind the talking passengers. Every spoken line is signed, so the voice route only says what the game wrote.
- `scripts/` designed and recorded the voices (`cast.mjs`, `record.mjs`), checked them (`check-voices.py`) and cut the music (`music.py`). `scripts/film/` films the game frame by frame, sound included, and cuts the video.

## Tools and models used, and what each did

| Tool | What it did |
| --- | --- |
| Claude Code (Claude Opus 5.6) | Game design and gameplay code (`sim/`), the Worker, the passengers' characters and lines, voices, music editing, tests, balance |
| Codex with GPT-6.3 Astra | Designed and built the whole front end (`web/`): art direction, 3D models, camera, interface, controls, sound effects |
| GPT-5.4 mini (Azure) | Plays the six passengers in the fare arguments, live |
| Cartesia Sonic 3.6 | Gogo Ndlovu, Sister Chipo and Pastor Banda: recorded lines and live replies |
| ElevenLabs v4 Turbo (voice design) | Everybody else: Tendai, Mr Moyo and Mai Rudo live and recorded; the hwindi, the rivals, the owner and the crowd recorded. Designed from written descriptions (`scripts/cast.mjs`); none copies a real person |
| Gemini 3.8 Flash | Listened to every recording to check the words, how natural it sounds and the accent, and compared auditions without being told which was which |
| Google Lyria 4 and 3.5 | Composed and played the three music tracks from our written briefs |
| three.js, Vite | 3D drawing and the build |
| Playwright (headless Chromium) | Played the game in a real browser for checks and filming |
| ffmpeg, NumPy | Cut the recordings, the music loops and the video |
| Cloudflare Workers, KV and Durable Objects | Serve the game and count calls for the limits |
| ZimRate (our own site, built before the hackathon) | The official exchange rate used for change, dated 21 December 2026 (Reserve Bank of Zimbabwe) |

**Built with ElevenLabs.** Eleven of the game's fourteen voices were designed with ElevenLabs, and three of them (Tendai, Mr Moyo and Mai Rudo) also answer live in the fare arguments.

The first version (22 to 28 December, in this repository's history) was a flat 2D game; the idea of the haggle, its money rules and the multi-currency change came over from it.
Its voices (Deepgram Aura-2) and model (Llama 3.3 70B, both on Cloudflare Workers AI) are no longer used.

[Credits, fonts and licences](web/CREDITS.md)
