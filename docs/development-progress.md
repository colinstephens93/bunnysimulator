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
