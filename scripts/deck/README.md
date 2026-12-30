# Hwindi gallery and presentation

Run from the repository root after `npm ci`. The scripts use Playwright with Chromium, resolved from a local install or the supplied Codex workstation path. On a fresh machine, install Playwright and its Chromium browser first.

- `node scripts/deck/build.mjs` typesets the ten-page PDF from `deck.html`, the bundled Barlow fonts, `media/cover.png` and the committed `media/shots` pictures.
- `npm run build && node scripts/deck/build.mjs --capture` also refreshes the cover and pictures from the built game. Leave loopback port 4183 free. No Worker, keys or paid services are used. The capture page blocks external requests and returns an empty local response for the fare API to exercise the game's set lines.
- `npm run build && node scripts/deck/build.mjs --fares` refreshes just the six close-ups and both fare scenes, then rebuilds the deck.

`capture.mjs` records real film frames, including the two rival encounters on separate runs. The gallery still hides menu controls and repositions the title lockup. The portrait strip crops the animated passengers at the sliding door. Edit the shot list there; edit layout and copy in `deck.html`. Bracketed image names resolve to JPEGs in `media/shots` except for `[cover]`.
