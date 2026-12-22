# Hwindi: the kombi game

You are the *hwindi* (conductor) and driver of a minibus taxi in an invented southern African city. One round is
one rush-hour shift: pick passengers up at the stops, drop them where they are going, keep them happy, beat the clock.

Entry for the Ultimate AI Game Hackathon (Starfield Labs), built from 22 December 2026.
The city, its stops, its people, art and sound are all made for this game.

## Run it

    npm start        # serves public/ at http://localhost:8090
    npm test         # rules tests: a scripted bot plays 20 seeded rounds
    npx wrangler deploy   # puts public/ live at https://hwindi-game.statotech.workers.dev (noindex)

No build step: plain JavaScript modules and a canvas in public/. Only public/ is served.

## Controls

Arrows or WASD to drive. Space (or tap) at a stop, when slow, to load and drop passengers.

## Status

- Day 1 (22 Dec 2026): city grid, 8 stops, kombi driving on the roads, passengers with destinations and patience,
  fares, ratings, 3-minute shift, end screen, bot tests, headless browser check.
- Day 2 (22 Dec 2026): judge link on Cloudflare Workers (free workers.dev address, no DNS record), noindex;
  checked live in headless Chromium, no console errors.
- Next: voiced passengers and the fare haggle (ElevenLabs and a language model), change in ZiG, rival kombis,
  daily route events, art and sound pass.

## Tools and models used, and what each did

| Tool | What it did |
| --- | --- |
| Claude Code (Claude Opus 5.5) | Wrote the game code, tests and this README |
| Playwright (headless Chromium) | Played the game in a real browser to check it runs without errors |
| Node.js test runner | Runs the scripted-bot rules tests |
| Cloudflare Workers (static assets) | Hosts the playable judge link |

This table grows with the game; every tool and model used is listed here.
