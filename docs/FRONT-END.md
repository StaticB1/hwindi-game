# Hwindi: brief for the front end

You own the whole front end of this game: how it looks, moves, sounds and feels, every screen and every control. The design is yours.
This page gives the concept, what the game core offers, and how the back end connects. It does not tell you how to design it.

## Why we are doing this

Hwindi is our entry for the Ultimate AI Game Hackathon (theme "inspired by GTA VI": your own city, your own crew). The first version was
flat, top-down and drawn with simple shapes. This one has to look and feel like the work of a professional game studio.
The judges are people who make games. They judge "how it plays, how it looks and sounds, how AI is used, and how it is built", with side
quests for world design, game mechanics, controls and characters. They open a link in a browser and decide in the first half minute.

## The concept

In much of southern Africa the city moves by *kombi*, a fourteen-seat minibus taxi. The *hwindi* is its conductor: he hangs out of the door, calls
the route, packs people in and argues about fares. You drive the kombi and you are the hwindi. It is morning rush hour in an invented
town. Two rival kombis want your passengers. The owner wants his money at the end of every shift. Six people in town know you by name, argue
their fare with you out loud (a language model plays them) and remember how you treated them. The mood is warm, funny, loud and a bit chaotic, and made with love for the place: it is never poverty tourism and never a joke at the people's expense.

One shift is three minutes of 3D driving. A week is six shifts, each with its own trouble (market day, first rains, roadblock, month end, derby),
with a garage between them where you spend what the owner left you.

**The loop.** Drive to a stop, brake inside it, the door opens by itself. Riders for this stop get off and pay, the queue climbs in one by one, and you leave
whenever you like: people still outside are left behind. Everybody aboard wants a different drive: grandmothers want it gentle, students want it wild,
workers are late. The **vibe** (0 to 100) rises with near misses, slides, full loads and happy riders, falls with crashes and potholes, and
multiplies tips. Hooting near a stop makes the hwindi call and people board much faster. When a named passenger boards, the clock stops and you argue the fare: type,
speak or tap. Some riders pay with a big note and you have a few seconds to pick the right change in ZiG while you keep driving. Goats, a train, robots (traffic lights), police.

## The game core: `sim/` (not yours to change; ask Claude)

Pure JavaScript modules, no dependencies, 60 ticks a second, deterministic for a seed. The screen reads the state and never writes it. Read the code: it is short.

- `sim/city.js` the town in metres (x east, z south, y up, as in three.js; heading h points along (sin h, cos h)). Drives on the left.
  `BOUNDS`, `nodes` (junctions; `robot: true` has traffic lights), `edges` (roads: `pts`, `width`, `kind` avenue/street/dirt, `bridge`, `ford` with `water`, `rail`), `river`, `RAIL_Z` and `crossings` (level crossings), `stops`
  (`x,z` the kerb, `queue`, `out` away from the road, `STOP_RADIUS` around `road`), `buildings` (oriented boxes: `x,z,w,d,h,heading`, front along +heading, `kind`, `district`, `seed`, and `stop` on the ten landmarks: Rank, Market, Clinic, College, Flats, Mall, Depot, Church, Stadium, Heights), `trees`.
  Buildings and trees are solid, exactly where the data says. Anything you add that a player can reach must be something a kombi can pass through or knock aside harmlessly.
- `sim/game.js`
  - `newGame({ seed, day, up, memory })`, then `g.started = true`; `step(g, input, TICK)` with a fixed-step accumulator; `input = { throttle: -1..1, steer: -1..1 (right +), handbrake, help }`. With `help` true, a driver who leaves the wheel alone is steered along `g.nav` and slowed for corners, letting go near the stop pulls up in the ring, and a kombi wedged or lost for a few seconds is put back on the road (event `rescue`).
  - `hoot(g)`, `nextGoal(g)` (choose the next destination), `endHaggle(g)`, `endChange(g, amount)`, `autopilot(g)` returns an input (use it for a title screen or attract mode), `potholes`, `CHECKPOINT` (only when `g.day.check`), `door(k)`.
  - State: `g.kombi` (`x,z,heading,speed,forward,side,steer,yaw,accel,lateral,braking,handbrake,sliding,surface,bump,doorOpen`), `g.left` seconds, `g.cash`, `g.tips`, `g.vibe`, `g.rating`, `g.chain`, `g.delivered`, `g.aboard` / `g.waiting` / `g.leaving` (riders: `x,z,heading,moving,state,kind,persona,name,to,fare,mood 0..1,look` (a seed for their appearance), `seat,bags`), `g.cars` and `g.rivals` (`x,z,heading,v,kind,seed,braking,stun`), `g.walkers` (`leap` > 0 while jumping clear), `g.goats` (`on`, `herd`), `g.train`, `g.nav` (`points` of the way to `g.nav.stop`), `g.at` the stop you stand at, `g.change`, `g.haggle`.
  - `g.events`: things that just happened, each `{ t, kind, ... }`: arrive, depart, board, paid, full, haggle, deal, gotoff, note, change, close (near miss), crash, pothole, red, fine, goats, leap, carhoot, hoot, shout, say, named, walked, stolen, rivalstop, end. Read new ones each frame (the array is trimmed: keep the last object you saw, not an index). `say` and `shout` carry `text` and `clip`.
- `sim/agents.js` `robotAt(node, t)` gives `{ ew, ns }` lights; `crossingClosed(t, x)`; `SIZE` of vehicles.
- `sim/days.js` `DAYS`, `UPGRADES`, `newCampaign()`, `today(c)`, `settleDay(c, g)` (what the end card needs), `buy(c, id)`. `c.over` is 'fired', 'week' or 'king'. Save the campaign in localStorage; pass `c.up` and `c.memory` to `newGame`.
- `sim/haggle.js` `PERSONAS`, `greeting(id, mood)`, `greetingFile(id, mood)`, `money(v)`. `g.haggle`: `persona, fare, last` (their offer now), `rounds, history, mood, facts`. Never show `budget` or `stretch`: they are the passenger's secret.
- `sim/change.js` `g.change`: `note, fare, options` (ZiG), `left` seconds, `right` (secret).
- `sim/talk.js` `await talk(g, text)` sends what the player said and moves the haggle on; `quickReplies(g.haggle)`; `setBase(url)`.

## The back end

A Cloudflare Worker (`src/worker.js`, Claude's) serves the built site from `dist/` and two routes, already wrapped by `sim/talk.js`:
- `POST /api/haggle`: a language model answers as the passenger; the game's money rules bind it. About 1 to 3 seconds. Falls back to set lines when it cannot answer.
- The `audio` URL in a reply is signed and streams raw 24 kHz samples: play it with `sim/speech.js`. 204 means no audio, show the words.
In development use `setBase('https://hwindi-game.statotech.workers.dev')` or play offline.
No other network calls at run time: no CDN, no analytics, no web fonts from other hosts.

Recordings and music are Claude's and will land in `web/public/audio/` while you work: `voice/greet/*.mp3`, `voice/<clip>.mp3` for every `clip` in an event, and `music/manifest.json`
(title music, and drive music as layers of equal length that can be mixed in with the vibe; each entry has `loopStart` and `loopEnd` in seconds for a WebAudio buffer source). A missing file must fail quietly. Engine, tyres, hooter, crowd, UI and every other sound effect are yours.
Speaking to a passenger with the microphone, where the browser offers speech recognition, is wanted; typing and tapping must always work.

## What must hold

- Runs from a link in Chrome, Edge, Firefox and Safari, with keyboard, gamepad and touch (phone, held sideways or upright). 60 fps on an ordinary laptop with integrated graphics, 30 or better on a mid-range phone, scaling itself down if it must. First playable within about 5 seconds on a normal connection; total download under 15 MB before audio.
- three.js with Vite is the expected stack (`npm run build` writes `dist/`), unless you have a better reason. Everything bundled.
- Every asset is made by you in code, generated for this game, or under a licence that allows it (CC0 or similar), and listed in `web/CREDITS.md` with its source and licence. Nothing from GTA or any other game. No real brands.
- Words on screen: plain English, few of them. Apart from words already in the code (hwindi, kombi, gogo, mukoma...), do not write Shona or Ndebele: we cannot check it.
- Accessible: reduced motion respected, captions for everything spoken, sound can be turned off, keys shown.
- A filming hook: with `?film=1` the page does not run its own clock; `window.hwindi.frame(dt)` advances and draws exactly `dt` seconds (animation, camera and particles included), and `window.hwindi` also exposes `game`, `campaign`, `start({ day, seed })`, `input` (an object we can set) and `talk(text)` (as if the player said it). `?auto=1` lets `autopilot` drive.
- Tests in this environment run headless Chromium with software WebGL, which is slow: judge the look from screenshots, and performance from draw calls, triangles and frame cost, not from frames a second here.

## How to work

Work only in `web/`, `package.json` and `vite.config.js`, on this branch. Look at your own screenshots, often and critically, at laptop and phone size: title, driving in several districts, a full stop, a haggle, change, rain, the end card, the garage. Compare them with games you respect and go again until you would put your name on it. Commit as you go, with short plain messages and no attribution lines. Do not push, deploy or call paid services.

# Next round: push it further (30 December)

The last build plays well; this round pushes the gameplay, driving, physics, characters and textures further. So keep what works (the mood, the palette, the music, the haggle at the door) and raise the level.

## What the core will add (Claude, in `sim/`; it lands while you work, so build against this)

Fields may be missing until it lands: read them with a fallback.

- **Ground height.** `heightAt(x, z)` from `sim/city.js`, in metres, 0 almost everywhere. It rises over the level crossings, over the river bridges and over `HUMPS`
  (speed humps: `{ x, z, heading, width, length, height }`, painted ones across the road). The kombi can leave the ground on these. Everything standing or driving there must follow it, and the road must be seen to rise.
- **The kombi has a body on springs.** `g.kombi`: `y` (metres above zero of the point between the wheels), `air` (seconds since the wheels left the ground, 0 when down), `heave` (body travel on the springs, + up),
  `pitch` (+ nose down, radians, three.js rotation.x), `roll` (+ left side up, rotation.z), `wheels` (front left, front right, rear left, rear right: `{ travel, skid, load }`, travel in metres + up, skid 0..1),
  `rpm` 0..1, `gear` (-1, 1..5), `skid` 0..1. These replace every made-up lean and bounce: use them as they are. Note that the old roll leaned into bends; it must lean out.
- **Traffic has weight.** A car that is hit is pushed and spun, then finds its lane again: use `x, z, y, heading` as given, plus `lean`.
- **Loose things.** `g.loose`: `{ id, kind: 'cone'|'crate'|'bin'|'drum'|'stool'|'box', x, y, z, rx, ry, rz, moving }`, `y` the height of its centre. They stand by the kerb and fly when hit. Sizes in `LOOSE` in `sim/loose.js`.
- **Style run.** Near misses, slides, jumps, slipstreams and knocked crates chain: `g.combo` = `null` or `{ points, times, left, of, last }` (seconds left before it is banked). Events `trick` `{ what: 'close'|'slide'|'air'|'draft'|'smash'|'race', points, times }`, `bank` `{ points, cash }`, `dropped` `{ points }`.
- **Slipstream.** `g.draft` 0..1 while tucked in behind a vehicle; it pulls you along.
- **Races.** When you and a rival are heading for the same queue: `g.race` = `null` or `{ rival, name, stop, you, them }` (metres left for each). Events `race`, `racewon` `{ cash }`, `racelost`.
- **A regular's wish.** After a fare settled without an insult the regular asks for one thing on the way: `g.ask` = `null` or `{ persona, name, kind, text, left, of, reward }`.
  `gentle` (no bump, crash or jump until they get off), `quick` (`left` of `of` seconds), `air` (jump the railway), `wild` (bank a style run of 60 or more). Events `ask` (has `text` and `clip`, like `say`), `askdone` `{ cash }`, `askfailed`. The player must be able to see what was asked and how it stands.
- `settleDay` returns `tricks`: `{ best, jumps, longest, races, banked, asks }` for the end card.
- Events `air`, `land` `{ air, force }`, `smash` `{ what, x, y, z }`, `hump`.
