# Hannah’s Bunny Simulator

A cozy 3D bunny companion for mobile Safari (landscape or portrait) and desktop browsers.

Play it at https://colinstephens93.github.io/bunnysimulator/

Visit your bunny in a sunlit bedroom or a golden-hour garden (switch with the tree or house button at the top right). Stroke it, brush it, feed it carrots from your hand, toss a ball for it to chase, and teach it tricks as your bond grows.

## How to play

- **Pet**: stroke slowly with your finger. Forehead and cheeks are favourites, back strokes are nice, ears are sensitive, and the rump and paws are off limits. Keep a gentle streak going and the bunny melts: eyes close, ears relax, cheeks blush, and it tooth-purrs. Max out its joy and it does a binky.
- **Tap the nose** for a boop.
- **Brush** along the back to clean the coat (a scruffy coat looks dull).
- **Treat**: pick a carrot, strawberry (a favourite that sparks a binky), parsley or banana, then tap the floor to drop it or tap the bunny to hand-feed it right at its mouth as it sniffs and nibbles the treat away.
- **Ball**: tap to toss a woven ball, or swipe to fling it. The bunny chases and nudges it around, and takes a breather after a while.
- **Feed / Water** place bowls next to the bunny.
- **Tricks** (Come, Sit up, Wave, Binky, Twirl) unlock with bond levels 1 to 5.
- **Daily goals** (star button): three small goals each day, each rewarding bond hearts.
- **Closet** (bow button): a ribbon bow, cozy scarf, flower crown and party hat unlock as your bond grows.
- Buttons gently bounce when the bunny needs food, water, brushing or attention. Tap a stat bar for a tip.
- **Double-tap the floor** to call the bunny over to that spot.
- **Bedroom plushes**: a duck, Hello Kitty and Miffy sit on the bed. Tap one for a squish; the bunny sometimes wanders over to nuzzle them.
- **Garden friends**: two bunny friends live in the garden and copy what your bunny does (eating, sitting, binkies, waving), and come over when it is petted or upset.
- **Photo mode** (camera button): the bunny poses and you can save or share the picture.
- **Re-centre** (target button) glides the camera back in front of the bunny.
- **Night time & lighting**: after 9pm the bedroom turns to moonlight and the bunny gets sleepy (override anytime via **Settings > Bedroom lighting**: Auto, Day, or Night).
- **Visit streaks**: coming back on consecutive days gives bonus bond, and you get a note if the bunny got hungry while you were away.
- **Settings** (gear button): bunny design (Lifelike, Plush, or Classic), bedroom lighting (Auto, Day, or Night), sound, music and effects volume, vibration (Android), reduce motion, and battery saver.
- Can be added to the home screen as an app (manifest and icons included).

Needs (food, water, coat, joy) drift down slowly over time, and progress is saved in the browser. While you are away they fall at 6% of the normal speed and never below 30, so a bunny left overnight comes back hungry and thirsty but never in crisis.

## Stack

- Vite + React
- React Three Fiber, Drei, @react-three/postprocessing (bloom, vignette, ACES tone mapping)
- Zustand for game state
- Web Audio API for all sound (procedural, no audio files)
- Vitest and ESLint for checks; GitHub Actions deploys to GitHub Pages

## Code layout

- `src/rules.js`: pure game rules (need decay, time away, bond levels, daily goals, visit streaks), unit tested
- `src/store.js`: game state, toasts, saving and loading
- `src/world.js`: per-frame shared state (bunny position, ball, commands)
- `src/audio.js`: sound effects and ambient music box
- `src/haptics.js`: short vibrations (Android only; iOS Safari has none)
- `src/textures.js`: small procedural canvas textures
- `src/bunnyModels.js`: the bunny designs and their fit values; only the chosen design loads before the game starts
- `src/components/Bunny.jsx`: wires the player's bunny together from `src/components/bunny/`:
  - `model.js`, `materials.js`, `accessories.js`: PBR fur material preservation, morph-mesh discovery, soft cheeks, resource disposal and outfits on a fresh copy of the model
  - `behaviour.js`: utility-weighted autonomous idle habits, sniff/bite hand-feeding, ball play, and tricks
  - `touch.js`: petting zones, stroke velocity/direction, likes and dislikes, boops
  - `expression.js`: morph-target natural eyelid blinking/squinting, rabbit nose twitching, chewing, rhythmic breathing, independent ear listening, head tracking and scruffy coat tinting
  - `rig.js`: shared bone and angle helpers
- `src/components/Friends.jsx`: the two garden bunny friends (Biscuit and Cocoa)
- `src/components/Plush.jsx`, `SittingPlushes.jsx`: the duck, Hello Kitty and Miffy plushes on the bed
- `src/components/Toys.jsx`: ball physics, visible hand-fed and dropped treats, bowls
- `src/components/Particles.jsx`: pooled instanced hearts, sparkles, fur puffs, confetti
- `src/components/Bedroom.jsx`, `Garden.jsx`: environments
- `src/components/UI.jsx`, `Icons.jsx`, `src/index.css`: HUD, panels and icons
- `assets/blender/`: reproducible Blender 5.2 Python generator (`build_lifelike_bunny.py`) and editable source (`bunny-lifelike.blend`)
- `public/`: the three bunny models (`bunny-lifelike.glb`, `bunny.glb`, `bunny-classic.glb`), app icons and web manifest
- `docs/`: architecture, art strategy, behavior design, mobile performance budget, roadmap, acceptance criteria, and progress log
- `reference/`: reference photos used when modelling the plushes (not shipped)
- Tests sit next to the code they cover (`*.test.js`)

## Development

```bash
npm install
npm run dev      # local dev server
npm test         # unit tests (Vitest)
npm run lint     # ESLint
npm run build    # production build
```

Lint and tests run on every pull request (`.github/workflows/ci.yml`). Every push to `main` is linted, tested, built and deployed to GitHub Pages (`.github/workflows/deploy.yml`); if a check fails, the live site is left as it was.

The build serves from `/bunnysimulator/` to match GitHub Pages. To serve from somewhere else, set `BASE_PATH`, e.g. `BASE_PATH=/ npm run build`.

### Saved progress

Progress is saved in the browser under `hannahsBunny.save` and settings under
`hannahsBunny.settings`. Saves from before the rename (`goldenHourBunny.v2`, and the
original `goldenHourBunny` format) are still read when no newer save exists, and are
left untouched, so nobody loses their bunny.

### Bunny visual quality & documentation

The default **Lifelike** Netherland Dwarf bunny (`public/bunny-lifelike.glb`) is built from a reproducible Blender 5.2+ script (`assets/blender/build_lifelike_bunny.py`, editable source `assets/blender/bunny-lifelike.blend`) with 1024×1024 directional PBR fur maps, glossy espresso eyes, 6 facial morph targets, tapered whiskers, alpha-tested silhouette fur tufts, and 10 animation clips on the shared 19-joint skeleton. Legacy designs (`Plush` and `Classic`) remain available in Settings and opt into their original untextured plush styling via `legacyFur: true` in `src/bunnyModels.js`.

Project documentation lives in `docs/`:
- [Current state assessment](docs/current-state-assessment.md)
- [Technical architecture](docs/technical-architecture.md)
- [Character art strategy](docs/character-art-strategy.md)
- [Bunny behavior design](docs/bunny-behavior-design.md)
- [Mobile performance budget](docs/mobile-performance-budget.md)
- [Development roadmap](docs/development-roadmap.md)
- [Acceptance criteria](docs/acceptance-criteria.md)
- [Development progress](docs/development-progress.md)
- [Original bunny quality plan](docs/bunny-quality-plan.md)
