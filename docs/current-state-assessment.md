# Current State Assessment

**Assessment Date:** December 13, 2026  
**Baseline `main` Commit:** `3542106` (Merge PR #8)  
**Open Draft PR #9 Commit:** `d682540` (`origin/codex/bunny-material-foundation`, **not yet merged** into `main`)  
**Working Branch:** `next-gen/phase-1-lifelike-bunny` (branched from PR #9 so PR #9's material-preservation foundation and `docs/bunny-quality-plan.md` are preserved intact)

---

## 1. Repository & Stack Overview

Hannah's Bunny Simulator is a static-hosted React + Three.js browser game built with Vite and deployed to GitHub Pages (`/bunnysimulator/`).

| Layer | Technology | Version (`package.json`) |
| --- | --- | --- |
| UI & App Shell | React / React DOM | `^18.3.1` |
| Bundler | Vite | `^5.4.10` (built with `5.4.21`) |
| 3D Engine | Three.js | `^0.169.0` |
| React 3D Binding | `@react-three/fiber`, `@react-three/drei` | `^8.17.10`, `^9.114.3` |
| Post-processing | `@react-three/postprocessing`, `postprocessing` | `^2.19.1`, `^6.39.6` |
| State Management | Zustand | `^4.5.7` |
| Audio | Custom procedural Web Audio API (`src/audio.js`) | Zero audio file downloads |
| Testing & Lint | Vitest `^2.1.9`, ESLint `^9.39.5` | CI on PRs + deploy on `main` |

### Codebase Modularity
PR #8 (`3542106`) refactored the player bunny cleanly into:
- `src/components/Bunny.jsx` — React Three Fiber bridge and animation mixer owner
- `src/components/bunny/model.js` — Skeleton cloning, material setup, blush circles, accessory attachment
- `src/components/bunny/materials.js` *(added in PR #9)* — Non-destructive fur material cloning (`createFurMaterial`) with `legacyFur` opt-in
- `src/components/bunny/behaviour.js` — Finite state machine (`idle`, `move`, `eat`, `react`, `hold`, `twirl`), trick execution, ball chase, idle habits
- `src/components/bunny/expression.js` — Per-frame procedural head tracking, ear fold/twitch, jaw chew/wiggle, tail wiggle, eye scaling, scruffy coat tinting
- `src/components/bunny/touch.js` — Bone-proximity petting zone classifier (`face`, `head`, `back`, `ears`, `rump`, `feet`), stroke speed/roughness checks, nose boop, hand-feed trigger
- `src/components/bunny/rig.js` — `SCALE = 1.25`, angle interpolation, bunny-frame bone rotation helper
- `src/components/bunny/accessories.js` — Procedural 3D ribbon bow, flower crown, party hat, knitted scarf
- `src/rules.js` & `src/store.js` — Pure unit-tested need decay, away-decay cap (6% speed, 8h cap, 30 floor), bond levels 1–5, daily goals, streaks, and multi-version localStorage save migration (`hannahsBunny.save`, `goldenHourBunny.v2`, `goldenHourBunny`).

**Stack Retention Decision:** Retain the existing React + Vite + Three.js + R3F + Drei + Zustand + Web Audio stack. No architectural bottleneck justifies a framework migration; every visual and behavioral shortcoming stems from character assets, lighting/shadows, animation fidelity, and state-machine depth rather than engine limitations.

---

## 2. Independent Programmatic Verification of Existing GLB Assets

Both bundled models were parsed directly from their binary glTF 2.0 JSON headers (`public/bunny.glb` and `public/bunny-classic.glb`). Every figure from the prior audit was independently confirmed:

| Metric | `public/bunny.glb` ("New") | `public/bunny-classic.glb` ("Classic") | Prior Audit Claim |
| --- | ---: | ---: | --- |
| File size | 379,352 bytes (370 KB) | 196,968 bytes (192 KB) | — |
| Total vertices | 4,910 | 1,132 | — |
| Total triangles | **9,636** | **1,388** | Confirmed (9,636 / 1,388) |
| Meshes / primitives | 5 meshes (body 3 prims: 7,776 + 320 + 388 tris; 4 eye/highlight spheres: 288 × 4 = 1,152 tris) | 7 meshes (body 3 prims + 2 ear-inner + 4 eye/highlight spheres) | Confirmed |
| UV sets (`TEXCOORD_0`) | **None (`[]`)** | Present (`TEXCOORD_0`) | Confirmed |
| Embedded textures / images | **0 / 0** | **0 / 0** | Confirmed |
| Facial morph targets | **0** | **0** | Confirmed |
| Skeleton joints | **19** | **19** | Confirmed |
| Animation clips | **10** | **10** | Confirmed |
| Bounding box (rest pose) | `X: [-0.195, 0.195]`, `Y: [0.007, 0.694]`, `Z: [-0.292, 0.268]` | `X: [-0.201, 0.201]`, `Y: [0.007, 0.695]`, `Z: [-0.252, 0.196]` | — |

### Shared Skeleton & Clip Contract
- **19 Joints:** `Root`, `Spine`, `Chest`, `Neck`, `Head`, `Jaw`, `Ear_L`, `Ear_Tip_L`, `Ear_R`, `Ear_Tip_R`, `Leg_FL_Upper`, `Leg_FL`, `Leg_FR_Upper`, `Leg_FR`, `Leg_BL_Upper`, `Leg_BL`, `Leg_BR_Upper`, `Leg_BR`, `Tail`.
- **10 Clips:** `Idle` (3.0s), `Walk` (1.0s), `Run` (0.5s), `Sit` (1.0s), `Wave` (1.333s), `Yes` (1.333s), `No` (1.0s), `Jump` (0.792s), `IdleBlink_Eye_L` (3.0s, scales `Eye_L`), `IdleBlink_Eye_R` (3.0s, scales `Eye_R`).
- **Materials:** `Fur_Cream`, `Fur_Light`, `Pink`, `Eye_Black`, `Eye_Highlight` (all uniform flat `baseColorFactor`, zero textures).

---

## 3. PR #9 Verification (`codex/bunny-material-foundation`)

- **Status:** Open **DRAFT** PR (`#9`), **not merged** into `main`.
- **Verified Code Changes:**
  - Added `src/components/bunny/materials.js` (`createFurMaterial`) and `src/components/bunny/materials.test.js` (3 unit tests).
  - Updated `src/components/bunny/model.js` and `src/components/Friends.jsx` to preserve authored PBR maps (`map`, `normalMap`, `roughnessMap`, `aoMap`, `alphaMap`), UV channels, `alphaTest`, `side`, and `MeshPhysicalMaterial` extensions instead of discarding them.
  - Added `legacyFur: true` to `new` and `classic` in `src/bunnyModels.js` so existing untextured models retain their plush styling while new textured models render with authored PBR maps by default.
  - Added `docs/bunny-quality-plan.md`.
- **Disposition:** **Retain and build directly on top of PR #9** in our dedicated branch.

---

## 4. Build, Lint, Test & Live Visual Baseline

### Automated Checks (Verified on `main` `3542106`)
- `npm run lint`: **PASS** (0 errors, 0 warnings)
- `npm test`: **PASS** (3 test files, 41 tests; +3 material tests on PR #9 branch = 44 tests)
- `npm run build`: **PASS** (3.63s; `dist/assets/three-*.js` 176.66 KB gzip, `react-*.js` 76.33 KB gzip, `r3f-*.js` 67.84 KB gzip, `index-*.js` 37.60 KB gzip, `postfx-*.js` 18.59 KB gzip, `index-*.css` 4.48 KB gzip)

### Live Browser Baseline Inspection (`http://localhost:5173/bunnysimulator/`, 1280×800)
Captured screenshots across Bedroom (night), petting, hand-feeding, 3/4 and side views of `bunny.glb`, `bunny-classic.glb`, and Garden with friends.

**Working Interactions Verified:**
- Start screen loads cleanly and transitions smoothly into the bedroom.
- Petting drag across head raises Joy (`59% -> 67%`), changes mood (`Content -> Happy`), and spawns hearts.
- Treat tap on bunny triggers hand-feeding toast (`"Bun nibbled it right from your hand"`), spawns hearts, and raises Food (`70% -> 78%`) and Joy (`66% -> 78%`).
- Design switching (`New` ↔ `Classic`) and scene switching (`Bedroom` ↔ `Garden`) function.

### Critical Visual & Engineering Defects Discovered in Live Baseline
1. **Plastic Vinyl Character Appearance (`bunny.glb`):** Smooth featureless InstantMesh-derived silhouette, glossy highlights, hard dark chin/neck shadow crease, hollow gap visible under the front chest when tilting up, zero fur strands/texture, no whiskers, and oversized balloon-head proportions.
2. **Detached Floating Eye Highlights During Blink/Squint:** `Sphere.003` and `Sphere.004` (`Eye_Highlight`) are sibling nodes of `Eye_L`/`Eye_R` under `Head`, not children. When blinking or squinting scales `Eye_L.scale.y` down to `0.1–0.3`, the white catchlight dots remain floating in mid-air above the flattened black eye slits.
3. **React Duplicate Key Bug (`src/App.jsx:193-194`):** `<Bunny key={model} />` and `<Friends key={model} />` share the exact same key `"new"` as sibling children of `<Scene />`. Entering the Garden emits a React duplicate-key warning, and switching models + scenes caused overlapping ghost bunny meshes on return to the Bedroom.
4. **Broken `<ContactShadows>` Ground Artifact (`src/App.jsx:68-70`):** `<ContactShadows scale={1.1} far={0.7} />` positioned at `y = 0.004` generates an unsightly dark grey/brown rectangular & concentric circular stain directly beneath the bunny on both the bedroom quilt and garden picnic blanket.
5. **Invisible Hand-Fed Treats (`src/components/bunny/touch.js:142`):** Hand-feeding passes `{ kind: 'treat', treat: g.treatKind, hand: true }` without spawning any 3D treat mesh; the bunny visibly chews empty air.
6. **Forced Night Lock Without Lighting Option:** Because `isNightHour` runs 21:00–06:00 with no Settings override, late-evening players only see dim purple moonlight with a perpetually squinting bunny.
7. **Missing WebGL Context-Loss & Asset Error Recovery + Per-Frame CPU Normal Recomputation:** No `webglcontextlost` listener or ErrorBoundary around `<Canvas>`/`useGLTF`, and `Bedroom.jsx`'s `Curtain` calls `geo.computeVertexNormals()` every animation frame on the CPU.

---

## 5. Retain / Improve / Replace / Remove Matrix

| System / Asset | Decision | Rationale |
| --- | --- | --- |
| React + Vite + R3F + Drei + Zustand + Web Audio | **Retain** | Proven static-hosting stack, small bundle, clean modular boundaries. |
| `src/rules.js`, `src/store.js`, save migration keys | **Retain & Extend** | Backward-compatible saves are non-negotiable; extend non-destructively. |
| PR #9 `materials.js` & `materials.test.js` | **Retain & Build Upon** | Correctly preserves authored PBR maps and physical shader extensions. |
| `public/bunny.glb` & `public/bunny-classic.glb` | **Retain as Legacy Options** | Keep selectable in Settings (`New`, `Classic`) so nothing breaks; supersede as default with new `public/bunny-lifelike.glb`. |
| `<Bunny>` / `<Friends>` keys & `<ContactShadows>` | **Fix / Replace** | Fix duplicate keys immediately; replace buggy `ContactShadows` with clean dynamic soft shadow decal + directional PCF shadows. |
| Hand-feeding & eating pipeline | **Upgrade** | Spawn actual 3D treat held near the mouth, sniff → bite → progressive nibble shrink → swallow. |
| Expression & eyelid system | **Upgrade** | Add morph-target eyelid/nose/mouth/cheek adapter alongside graceful fallback for legacy models. |
| Bedroom lighting & ambience | **Upgrade** | Softer golden-hour window bounce, crisp circular dust motes, gentle fur rim lighting, optional Lighting mode (`Auto / Golden Hour / Moonlight`). |
| Local Blender 5.2.3 LTS + Python (`bpy`, `numpy`) | **Adopt for Asset Pipeline** | Verified installed locally (`Blender 5.2.3 LTS`); enables reproducible, editable `.blend` + `.glb` character creation with clean UVs, PBR fur textures, morph targets, fur cards, whiskers, and 19-bone rig. |
