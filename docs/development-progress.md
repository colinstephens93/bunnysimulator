# Development Progress Log

## Entry 1 — Phase 0 Repository Assessment & Baseline (2026-12-13)

### What Was Discovered
- **Repository & Branch State:** `main` is at `3542106` (Merge PR #8). **PR #9** (`codex/bunny-material-foundation`, commit `d682540`) is an **open DRAFT PR**, not yet merged into `main`. It introduces `src/components/bunny/materials.js`, `materials.test.js`, `legacyFur: true`, and `docs/bunny-quality-plan.md`.
- **GLB Verification:** Independently parsed both bundled models:
  - `public/bunny.glb`: 9,636 tris, 4,910 verts, 19 joints, 10 clips, 0 textures, 0 morphs, **no UVs**.
  - `public/bunny-classic.glb`: 1,388 tris, 1,132 verts, 19 joints, 10 clips, 0 textures, 0 morphs, `TEXCOORD_0` present.
- **Local Tooling Verified:** Node `v24.16.0`, npm `12.0.2`, Python `3.14.5`, and **Blender 5.2.3 LTS** (`bpy` + `numpy 2.3.4` verified in headless mode).
- **Baseline Checks on `main`:** `npm run lint` PASS, `npm test` PASS (41/41), `npm run build` PASS (3.63s).
- **Live Browser Baseline Defects Found:**
  1. `bunny.glb` renders like a smooth vinyl figurine with a dark chin/neck crease, hollow chest gap, and zero fur/whiskers/eyelids.
  2. Detached eye highlight spheres (`Sphere.003`/`Sphere.004`) float in mid-air when eyes squash during blinking/squinting.
  3. React duplicate sibling key `key={model}` on `<Bunny>` and `<Friends>` in `src/App.jsx:193-194` causes console warnings and ghost overlapping bunnies after scene/model switching.
  4. `<ContactShadows>` produces a muddy grey/brown square & ring artifact beneath the bunny in both Bedroom and Garden.
  5. Hand-feeding (`touch.js`) renders no 3D treat; the bunny chews empty air.
  6. Late-night play locks users into dark night mode with no lighting option in Settings.
  7. No WebGL context-loss recovery UI or ErrorBoundary; `Curtain` recomputes normals on CPU every frame.

### What Was Changed
- Created dedicated branch `next-gen/phase-1-lifelike-bunny` directly from `origin/codex/bunny-material-foundation` (`d682540`) so PR #9's work is preserved intact.
- Authored all 8 initial architecture, art strategy, behavior, performance, roadmap, acceptance, and progress documents under `docs/`.

### What Comes Next
- Commit Phase 0 documentation cleanly.
- Execute Phase 1: build the reproducible Blender 5.2 Netherland Dwarf rabbit pipeline (`assets/blender/build_lifelike_bunny.py` → `public/bunny-lifelike.glb`), fix all 7 Phase 0 defects, upgrade morph-target facial animation, breathing/blinking/nose/ear micro-life, petting, visible 3D hand-feeding, and cozy bedroom lighting.
- Render and visually inspect in-browser across multiple angles and viewports, iterating until the rendered bunny genuinely looks alive and adorable.

---

## Entry 2 — Phase 1 Lifelike Character Pipeline, Core Milestone & Visual QA (2026-12-13)

### What Was Built & Iterated
1. **Reproducible Blender 5.2 Netherland Dwarf Pipeline (`assets/blender/build_lifelike_bunny.py` → `assets/blender/bunny-lifelike.blend` + `public/bunny-lifelike.glb`):**
   - Iterated through 5 studio turnaround render passes (`v1`–`v5`) before browser QA, solving metaball ear lumpiness (replaced with smooth cupped parametric ears), Blender 5.2 shape-key default `value = 1.0` eyelid closure bug, chest contour folds, front paw grounding, double-gamma fur card tinting, and iris depth.
   - Final asset metrics (verified via binary glTF JSON inspection):
     - **File size:** 1,561 KB (1.52 MB, JPEG-compressed opaque PBR maps + RGBA fur tuft atlas)
     - **Geometry:** 11,368 total triangles (9,200 body + 380 alpha-tested `Fur_Tufts` + 348 tapered `Whiskers` + 1,440 `Eye_L`/`Eye_R`)
     - **UVs & Textures:** Clean `TEXCOORD_0`, 1024×1024 directional fur Albedo, tangent-space Fur Normal, packed ORM (AO + Roughness), 256×256 espresso iris map, 512×512 wispy fur tuft atlas
     - **Morph Targets (6):** `Blink_L`, `Blink_R`, `Squint_Happy`, `Nose_Twitch`, `Mouth_Chew`, `Cheek_Puff`
     - **Rig & Clips:** Exact 19-joint compatible skeleton + 10 skeletal animation clips (`Idle`, `Walk`, `Run`, `Sit`, `Wave`, `Yes`, `No`, `Jump`, `Sniff`, `Loaf`)
2. **Material Preservation, Morph Animation & Micro-Life (`src/bunnyModels.js`, `materials.js`, `model.js`, `expression.js`, `behaviour.js`, `touch.js`, `Bunny.jsx`, `Friends.jsx`):**
   - Added `lifelike` as default bunny design while keeping `new` ("Plush") and `classic` ("Classic") intact and backward-compatible with existing saved settings.
   - Enforced Early-Z `alphaTest` (`transparent: false`, `depthWrite: true`, `receiveShadow: false`) on `Fur_Tufts` for iPhone TBDR compatibility and clean cheek fur shading.
   - Implemented irregular natural blinking (`updateBlink`), smooth morph-target eyelid melting, rhythmic breathing (`Chest`), rabbit nose-twitch bursts, independent ear listening, stroke-direction head lean, post-petting affectionate head lift/tilt, and utility-weighted anti-repetition autonomous idle selection.
   - Fixed legacy detached floating eye highlights (`Sphere.003`/`Sphere.004`) when legacy models squint/blink.
   - Added clean material/geometry disposal on unmount/model-switch.
3. **Visible 3D Hand-Feeding (`src/components/Toys.jsx`, `src/world.js`, `behaviour.js`):**
   - Hand-feeding now presents the chosen 3D treat right in front of the bunny's muzzle through a 0.45s sniff beat followed by aligned chewing bites that visibly shrink the treat down step by step with crumbs before celebrating. Dropped ground treats also shrink progressively as consumed.
4. **Cozy Bedroom Lighting, Shadow & Reliability Fixes (`src/App.jsx`, `Bedroom.jsx`, `UI.jsx`, `audio.js`):**
   - Fixed React duplicate sibling key bug (`key="bunny-{model}"` / `key="friends-{model}"`) eliminating console warnings and ghost bunny overlaps.
   - Replaced buggy Drei `<ContactShadows>` square/ring artifact with a zero-RTT soft radial ground shadow that responds to bunny hop height.
   - Closed bedroom side/back walls so orbiting horizontally never reveals a black void; removed per-frame CPU `computeVertexNormals()` on `Curtain`; added `Bedroom lighting` (`Auto / Day / Night`) setting; set `<EffectComposer multisampling={0}>` with moderate bloom; added `SceneErrorBoundary`, `webglcontextlost`/`webglcontextrestored` recovery UI, and visibility-aware audio pause/resume.

### What Was Tested & Verified
- **Automated Checks:**
  - `npm run lint`: PASS (0 errors, 0 warnings)
  - `npm test`: PASS (7 test files, 51/51 tests — including new `bunnyModels.test.js` GLB contract tests, `expression.test.js`, `behaviour.test.js`, and expanded `materials.test.js`)
  - `npm run build`: PASS (3.38s)
- **Live Browser Visual & Interactive QA (`http://localhost:5173/bunnysimulator/`):**
  - Inspected rendered screenshots across Golden Hour front hero, 3/4 close-up, side profile, mid-petting eyelid closure, mid-bite 3D carrot hand-feeding, Garden with Biscuit & Cocoa, post-model/scene switching, and 390×844 iPhone portrait layout.
  - Verified **0 console errors**, **0 ghost bunny duplicates**, **0 square shadow stains**, responsive petting (`Joy +13%`, eyelids closing, hearts, toast), visible 3D carrot hand-feeding (`Food +8%`, `Joy +11%`, crumbs, toast), and clean portrait HUD adaptation.
  - Applied follow-up polish from screenshot review (closed far-right bedroom wall void, disabled self-shadowing on `Fur_Tufts` cards to keep cheeks clean, refined hand-fed carrot angle).

### What Remains Unresolved / Next Steps
- **Physical iPhone Safari Benchmarking (Pending Hardware):** Real iPhone frame rate, 10-minute thermal stability, touch latency, lock-screen/backgrounding recovery, and Low Power Mode validation must be recorded on actual iPhone hardware.
- **Specialist Character-Art Ceiling:** While `bunny-lifelike.glb` is a major leap over `bunny.glb`, further photorealism (e.g., high-resolution hand-sculpted ZBrush/Blender fur groom baked to micro-strand maps + layered fine ear-rim fluff) remains an optional future upgrade cleanly supported by the editable `assets/blender/bunny-lifelike.blend` source.
- **Next Development Phases (After User Review):** Phase 2 deep personality memory & favorite-food learning, Phase 3 brushing coat sheen & toy physics depth, Phase 5 progression/photo album, and Phase 6 physical iPhone quality profiling.

---

## Entry 3 — Documentation Sync & Merge to `main` (2026-12-13)

- Updated `README.md`, `docs/bunny-quality-plan.md`, and `docs/development-progress.md` so all repository docs match the Phase 1 implementation (`bunny-lifelike.glb`, Lighting settings, morph-target animations, visible 3D hand-feeding, WebGL recovery UI, and 51 passing tests).
- Merged `next-gen/phase-1-lifelike-bunny` (including PR #9's `codex/bunny-material-foundation` commits) into `main` per user authorization.


