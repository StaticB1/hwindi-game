# Hwindi: the kombi game

You are the *hwindi* (conductor) and driver of a minibus taxi in an invented southern African city. One round is
one rush-hour shift: pick passengers up at the stops, drop them where they are going, keep them happy, beat the clock.

Entry for the Ultimate AI Game Hackathon (Starfield Labs), built from 22 December 2026.
The city, its stops, its people, art and sound are all made for this game.

## Run it

    npm start        # serves public/ at http://localhost:8090
    npm test         # rules tests: a scripted bot plays 20 seeded rounds
    node scripts/balance.mjs   # 1,008 bot rounds: how scores spread by driver and by daily event
    npx wrangler deploy   # puts public/ live at https://hwindi-game.statotech.workers.dev (noindex)

No build step: plain JavaScript modules and a canvas in public/. Only public/ is served.

## Controls

Arrows or WASD to drive, or hold a finger (or the mouse) where you want to go. Space (or a quick tap) at a stop, when slow, to load and drop passengers.
Some passengers argue the fare: type what you say (name a price, make a promise) or tap a quick reply.

## How AI plays in the game: the fare haggle

On the first loading of a shift, and about one in three after that, a passenger argues the fare. Each is an invented character (`public/src/haggle.js`)
with a hidden budget and a higher "stretch" price that kindness, humour or a real offer can unlock. What you type
goes to `POST /api/haggle` on the game's Worker (`src/worker.js`), which asks a language model on Cloudflare Workers
AI (Llama 3.3 70B) to answer in character. The game's money rules (`clampReply`) are applied to every reply, so the
model can voice and judge the argument but never pay more than the stretch, go back on its own offer, reward an insult, or be talked
into anything by text that tries to give it orders. A daily cap on model calls (a KV counter, 400 a day) bounds the
cost; past it, or offline, the same rules answer with set lines. The clock stops while you argue.

The six passengers remember how you treated them (`MEMORY` in `public/src/haggle.js`): a fair ride opens the purse next time,
a squeezed or abandoned passenger is wary. The memory stays in the player's browser.

Each passenger has a voice. Their greeting is an mp3 made once (`public/voice/`, by `scripts/voices.mjs`), so opening
an argument costs nothing; each reply is streamed from `GET /api/voice` on the Worker (Workers AI text-to-speech,
Deepgram Aura-2, a different speaker per passenger, 600 a day). Past the cap or offline the words show without sound.
The Sound button or M turns the voices off, and the choice is remembered.

## Change, rivals and the day's event

- **Change in ZiG** (`public/src/change.js`): some passengers pay with a US dollar note, and there are no US coins, so you
  pick the right change in ZiG while the clock runs. Short-change them and you keep the difference but lose rating; the
  score counts money only as far as your rating holds. The rate is a dated snapshot of the Reserve Bank of Zimbabwe's
  official rate, read from our own ZimRate site: 26.3479 on 21 December 2026.
- **Rival kombis** (`public/src/rivals.js`): two scripted drivers go for the longest queue. They are plain rules, not AI. Hit a moving one and you are both thrown back; your riders mark you down.
- **Other traffic** (`public/src/traffic.js`): five cars keep to the left and turn at the crossings, by plain rules. They wait behind you when you stand still.
  Down the middle there is just room to pass; drift into their lane and you are thrown back and marked down.
- **Daily event** (`public/src/events.js`): one a day, the same for everyone (UTC). `?event=rain`, `market`,
  `checkpoint`, `fuel`, `exams` or `clear` picks one.

## Art and sound

Every picture is drawn by code on the canvas (`public/src/art.js`) and every effect, the engine and the music are made by
the browser as you play (`public/src/sound.js`). The faces are drawn by code too (`public/src/faces.js`). There are no image files, samples or recordings apart from the
passengers' greetings in `public/voice/`. The sound button or M turns everything off.

## Status

- Day 1 (22 Dec 2026): city grid, 8 stops, kombi driving on the roads, passengers with destinations and patience,
  fares, ratings, 3-minute shift, end screen, bot tests, headless browser check.
- Day 2 (22 Dec 2026): judge link on Cloudflare Workers (free workers.dev address, no DNS record), noindex;
  checked live in headless Chromium, no console errors.
- Day 3 (22 Dec 2026): the fare haggle, text first: characters with hidden budgets, a language model behind the
  game's money rules, daily cap, offline fallback; 10 tests; checked in headless Chromium against the live model.
- Day 4 (23 Dec 2026): voiced passengers: a greeting file per character and live spoken replies, daily cap,
  mute button (M); 11 tests; checked in headless Chromium against the live Worker (greeting and reply audio 200,
  no console errors).
- Day 5 (23 Dec 2026): change in ZiG, two rival kombis, a route event a day, a score, hold-to-steer on phones;
  16 tests; `scripts/check-browser.mjs` plays it at laptop and phone size.
- Day 6 (23 Dec 2026): the city drawn in full (`public/src/art.js`), sound and a short thumb-piano loop made in the
  browser (`public/src/sound.js`), a start card that teaches the game, an end card, a closer view that follows the kombi
  on phones with signs pointing to stops off the screen, rain and evening light; 16 tests; checked at laptop and phone size.
- Day 7 (23 Dec 2026): balance. `node scripts/balance.mjs` plays 1,008 seeded rounds with four scripted drivers on every
  daily event and prints the spread of scores. It found three faults, now fixed: rain made the kombi faster instead of only
  sliding, the fuel day changed nothing, and the two rivals took two passengers in three. A driver who plans now carries
  more people than either rival; planning and fair play beats short-changing, which beats driving in a circle. 17 tests.
- Day 8 (24 Dec 2026): the named passengers remember you between shifts (fair, squeezed or left to walk): it changes their
  greeting, their budget and what the model is told, and is kept only on the player's device. Drawn faces, a dashboard whose
  seats take the colour of each rider's stop, people waiting from the first second. A test judge that did not know whose game
  was whose played five entries; its findings are fixed: "$20" was read as 20 cents, the first loading now always brings an
  argument, and the last word and the agreed fare stay on screen. 21 tests.
- Day 9 (24 Dec 2026): cover, presentation and video (`media/`), all made by `scripts/film/`. Filming the live game found five
  faults, now fixed: a passenger could turn down a price they were happy to pay, one took "$20" for 20 cents, the engine drowned
  the music, spoken replies often came after the panel had closed (they now stream, and the panel waits for them), and the sound
  button was cut off on narrow phones. Kindness now moves a passenger's offer. 22 tests.
- Day 10 (24 Dec 2026): a second test judge that could hold keys down played five entries without knowing whose was whose, and
  another compared two videos. Fixed from what they found: the language model invented sayings in Shona and Ndebele, so it now has a short
  list of words and a check in code drops anything else; hitting a moving rival throws both back and costs rating; a rating drop says why;
  faces follow what you say; an insult never earns a better offer; a passenger you charmed leaves happy; the view follows the kombi closer
  up on wide screens too; a bigger argument panel. The video went from 2:52 to 1:21. 26 tests, 1,008 bot rounds.
- Day 11 (24 Dec 2026, night): other traffic on the roads, from the second test judge's remark that the driving was thin. 27 tests, 1,008 bot rounds
  (a careful driver still comes first); the video filmed again (1:22).
- Next: move the voices to ElevenLabs once
  the hackathon's Creator code arrives (its side prize is for ElevenLabs builds).

## The cover, presentation and video

`media/cover.png`, `media/hwindi-presentation.pdf` and `media/hwindi-demo.mp4` are made by code in `scripts/film/`. The video is the
live game: a script types, presses the keys and shows the captions; the passengers' lines and voices are what the models said in that
take, and the sound is the game's own. The card "Hidden from the player" reads the passenger's real numbers from the game.

    export PLAYWRIGHT=<path to playwright/index.mjs> OUT=/tmp/hwindi-film
    node scripts/film/cover.mjs
    TAKE=shift  xvfb-run -a -s "-screen 0 1920x1300x24" node scripts/film/record.mjs   # about 5 minutes
    TAKE=phones xvfb-run -a -s "-screen 0 1920x1300x24" node scripts/film/record.mjs
    python3 scripts/film/cut.py
    SHOTS=media/shots node scripts/film/deck.mjs

## Tools and models used, and what each did

| Tool | What it did |
| --- | --- |
| Claude Code (Claude Opus 5.5, then Opus 5.6 from day 5) | Wrote the game code, tests and this README, including the code that draws the city and makes the sound and music |
| Playwright (headless Chromium) | Played the game in a real browser to check it runs without errors, and to film it |
| ZimRate (our own site, built before the hackathon) | Source of the dated USD to ZiG rate used for change |
| ffmpeg | Records and cuts the video |
| Bowlby One and Rubik (SIL Open Font License, `media/fonts/`) | Lettering on the cover, presentation and video |
| Cloudflare Workers AI, Whisper large v3 turbo | Wrote down the finished video's speech, to check the voices can be understood |
| Node.js test runner | Runs the scripted-bot rules tests |
| Cloudflare Workers (static assets) | Hosts the playable judge link |
| Cloudflare Workers AI, Llama 3.3 70B Instruct (fp8 fast) | Plays the passengers in the fare haggle, live in the game |
| Cloudflare Workers AI, Deepgram Aura-2 (English) | Speaks the passengers' greetings and replies |
| Cloudflare Workers KV | Counts model and voice calls a day, for the cost caps |

This table grows with the game; every tool and model used is listed here.
