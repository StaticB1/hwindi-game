# Hwindi — The Kombi Game

Original game and artwork by Statotech Systems. All game-specific artwork and
effects are created for this project, not sourced from an asset marketplace.

- Front-end code, design and art: GPT-6.3 Astra in Codex.
- Game core, Worker and direction: Claude Code.
- Passengers’ live answers: gpt-5.4-mini on Azure.
- Recorded and live voices: Cartesia Sonic (Gogo Ndlovu, Sister Chipo, Pastor Banda) and ElevenLabs voice design (everybody else). Music: Google Lyria.

| Asset | Source | Terms |
| --- | --- | --- |
| City, streets, buildings, signs, plants, traffic, train, goats, crowds, Sunrise and rival kombis | `city.js`, `people.js`, `vehicles.js`, `view.js` and `shapes.js`, generated from the original `sim/` town and characters | Original project assets, all rights reserved |
| Gardens, terrain, concrete, road repairs, kerbs, river ripples and wet street reflections | Seeded canvas textures, height meshes and shaders in `yards.js`, `ground.js` and `surfaces.js` | Original project assets, all rights reserved |
| Traffic cones, produce crates, wheelie bins, drums, stools and parcels | Original mesh designs in `props.js` using `sim/loose.js` dimensions | Original project assets, all rights reserved |
| Tyre spray, smoke, landing dust, rubber tracks, rain and slipstream streaks | Generated particles and mesh effects in `view.js` | Original project assets, all rights reserved |
| Hand-painted leaf clusters, tree silhouettes, river reeds and roadside grasses | Canvas brushwork and generated geometry in `grove.js` | Original project assets, all rights reserved |
| Hill country, distant rooftops, clouds, sun and atmospheric colour | Seeded panoramic paintings and sky shader in `sky.js` | Original project assets, all rights reserved |
| Brickwork, corrugated iron, painted advertisements, shop interiors, blinds, glass, shutters and produce stands | Original canvas atlas and facade shader in `frontages.js`, street architecture in `city.js` | Original project assets, all rights reserved |
| Title illustration, livery, logos, animated fare close-ups, icons, map, typography treatments and interface | `poster.js`, `encounter.js`, `fare.js`, `ui.js`, `hud.js`, `index.html` and client CSS | Original project assets, all rights reserved |
| Engine harmonics, transmission, suspension, tyres, landing, street props, weather, street, hooter, doors, impact and feedback sounds | Real-time Web Audio synthesis in `sound.js` | Original project assets, all rights reserved |
| Title, weekday and derby music | `public/audio/music/`, generated for Hwindi using Google Lyria; loops and bands prepared with `scripts/music.py` | Project-supplied generated audio under the provider's output terms; no separate redistribution licence granted |
| Owner, crew, rivals and passengers | `public/audio/voice/` and live responses; Cartesia library voices and ElevenLabs voice design, `scripts/cast.mjs`, `scripts/record.mjs`, `src/voice.js` | Project-supplied generated audio under the provider's output terms; no separate redistribution licence granted |
| Barlow and Barlow Condensed, Latin subsets | Jeremy Tribby / Barlow Project, bundled from `@fontsource/barlow` and `@fontsource/barlow-condensed` | SIL Open Font License 1.1 |
| Renderer and RoundedBoxGeometry | `three` package, three.js authors | MIT |
| Development server and build tool | Vite, VoidZero Inc. and Vite contributors | MIT |

The build appends the third-party licence texts to `credits.txt`.
