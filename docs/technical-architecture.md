# Technical Architecture

## 1. Architectural Principles

1. **Preserve the Proven Web Stack:** React 18 + Vite 5 + Three.js 0.169 + React Three Fiber 8 + Drei 9 + Zustand 4 + procedural Web Audio API. Zero server dependencies, 100% static GitHub Pages compatible (`base: process.env.BASE_PATH || '/bunnysimulator/'`).
2. **Zero Per-Frame React Re-renders:** All 60 Hz simulation, physics, bone poses, morph targets, and camera tracking live in mutable refs and `src/world.js`, never in Zustand state updates. Zustand is reserved for low-frequency UI state (needs, tools, settings, items, toasts, panels).
3. **Backward-Compatible Save & Asset Contracts:** Existing localStorage keys (`hannahsBunny.save`, `goldenHourBunny.v2`, `goldenHourBunny`, `hannahsBunny.settings`) continue to load cleanly. Any new fields have safe defaults and never break older saves.
4. **Asset-Driven, Non-Destructive Material Pipeline:** Authored PBR maps (`map`, `normalMap`, `roughnessMap`, `aoMap`, `alphaMap`), UV channels, `alphaTest`, and physical properties (`sheen`, `clearcoat`, `ior`) are preserved from GLB via `src/components/bunny/materials.js`. Legacy untextured models explicitly opt in with `legacyFur: true`.
5. **Graceful Degradation & Resilience:** Graphics quality tiers (`auto`, `high`, `medium`, `low` — mapped cleanly to legacy `lowPower` toggle), WebGL context-loss recovery UI, asset ErrorBoundary, and iOS Safari audio-resume handling.

---

## 2. System Architecture Diagram

```
+-----------------------------------------------------------------------+
|  App.jsx (ErrorBoundary + WebGL Context Loss Guard + R3F <Canvas>)    |
|   ├── Quality Controller (dpr, shadows, postfx, lighting mode)        |
|   ├── CameraRig (portrait/landscape FOV, smooth target, orbit lock)   |
|   ├── GestureHandler (tap, double-tap goto, swipe ball fling)         |
|   └── Scene                                                           |
|        ├── Bedroom / Garden (lighting, cozy room/outdoor props)       |
|        ├── Bunny (key="bunny-{model}")                                |
|        │    ├── model.js + materials.js (PBR fur, eyes, accessories)  |
|        │    ├── behaviour.js (autonomous needs/habits/eating/tricks)  |
|        │    ├── touch.js (zone hit classification, strokes, boops)    |
|        │    ├── expression.js (morph eyelids/nose/chew + bones/ears)  |
|        │    └── HandTreat (3D held treat shrinking bite-by-bite)      |
|        ├── Friends (key="friends-{model}", Garden only)               |
|        ├── Toys (Ball physics, dropped Treats, Food/Water Bowls)      |
|        ├── Particles (pooled InstancedMesh bursts)                    |
|        └── BunnyGroundShadow (clean soft shadow, zero z-fighting)     |
+-----------------------------------------------------------------------+
         ▲  per-frame mutable state (src/world.js)
         ▼  low-frequency UI / save state (src/store.js + src/rules.js)
+-----------------------------------------------------------------------+
|  UI.jsx (HUD, Need Meters, Treat Picker, Settings, Closet, Photo)     |
|  audio.js (Web Audio procedural SFX + ambience + visibility pause)    |
+-----------------------------------------------------------------------+
```

---

## 3. Character Rig, Material & Morph Target Contract

Every next-generation bunny model (starting with `public/bunny-lifelike.glb`) implements a superset of the legacy contract so petting zones, accessories, garden friends, and all existing tricks work without breaking:

### Required Skeleton (19 Core Joints)
`Root` → `Spine` → `Chest` → `Neck` → `Head` (children: `Jaw`, `Ear_L` → `Ear_Tip_L`, `Ear_R` → `Ear_Tip_R`, `Eye_L`, `Eye_R`), `Chest` → `Leg_FL_Upper` → `Leg_FL`, `Leg_FR_Upper` → `Leg_FR`, `Spine` → `Leg_BL_Upper` → `Leg_BL`, `Leg_BR_Upper` → `Leg_BR`, `Tail`.

### Optional Morph Targets (Automatically Detected by `expression.js`)
When present on the main skinned mesh (`morphTargetDictionary` + `morphTargetInfluences`), `expression.js` drives anatomical facial deformation instead of squashing eyeball nodes:
- `Blink_L`, `Blink_R` — natural curved upper + lower eyelid closure over the cornea
- `Squint_Happy` — gentle relaxed half-closed almond eyes during petting / melting
- `Nose_Twitch` — subtle realistic rabbit Y-nose twitching & vertical nostril lift
- `Mouth_Chew` — soft lower-lip / cheek nibble compression synchronized with jaw chewing
- `Cheek_Puff` — subtle soft cheek rounding when contented / purring

For legacy models (`bunny.glb`, `bunny-classic.glb`) lacking morph targets, `expression.js` falls back cleanly to `Eye_L`/`Eye_R` vertical scaling while ALSO hiding/scaling detached highlight meshes (`Sphere.003`/`Sphere.004`) so catchlights never float above closed eyes.

### Material Naming Conventions
- `Fur_*` — Primary coat and alpha-tested silhouette fur tuft materials; registered in `furMats` for scruffy-coat dulling and friend coat tinting (tinting multiplies cleanly over authored albedo textures).
- `Pink_InnerEar` — Soft velvety inner ear skin with warm subtle sheen / backlit warmth.
- `Nose_Pink` — Soft velvet-matte pink nose leather.
- `Eye_Iris` — Deep warm espresso-brown textured iris + dark pupil.
- `Eye_Cornea` — Glossy clear refractive-look outer eye dome (`clearcoat: 1`, `roughness: 0.03`) reflecting bedroom window & lamp naturally.
- `Whiskers` — Fine semi-translucent warm ivory tapered whisker strands.

### Required Animation Clips
All 10 core clips (`Idle`, `Walk`, `Run`, `Sit`, `Wave`, `Yes`, `No`, `Jump`, `IdleBlink_Eye_L`, `IdleBlink_Eye_R`) plus optional richer clips (`Groom`, `Sniff`, `Loaf`, `Eat`, `Stretch`) discovered automatically by `behaviour.js`.

---

## 4. Reproducible Asset Authoring Pipeline

```
assets/blender/build_lifelike_bunny.py  (Python + bpy + numpy)
        │  Executed via Blender 5.2.3 LTS headless CLI
        ▼
  1. Procedural anatomical Netherland Dwarf mesh (head, cheeks, muzzle, eyelids, ears, body, paws, tail)
  2. Clean seam-aware UV projection + vertex weight skinning (19 joints)
  3. 1024x1024 directional fur PBR maps (Albedo, Normal, Roughness, AO) + 512x512 Fur Card Atlas + Iris Texture
  4. Anatomical morph targets (Blink_L, Blink_R, Squint_Happy, Nose_Twitch, Mouth_Chew, Cheek_Puff)
  5. Skinned alpha-tested silhouette fur cards + tapered geometry whiskers
  6. Procedural multi-clip skeletal animations (Idle, Walk, Run, Sit, Wave, Yes, No, Jump, Groom, Sniff, Loaf, Eat)
        │
        ├──► assets/blender/bunny-lifelike.blend  (editable artist source)
        └──► public/bunny-lifelike.glb            (optimized game-ready GLB)
```

---

## 5. Key Reliability Upgrades

- **Unique Sibling Keys:** `<Bunny key={`bunny-${model}`} />` and `<Friends key={`friends-${model}`} />` eliminate React reconciler collisions.
- **Shadow Architecture:** Directional light `2048×2048` (high) / `1024×1024` (medium) soft PCF shadow map + lightweight custom radial-elliptical contact shadow plane anchored cleanly at `y = 0.002` with `polygonOffset` and `depthWrite: false` (zero `<ContactShadows>` render-target stalls or square artifacts).
- **WebGL Context Loss & Recovery:** `webglcontextlost` / `webglcontextrestored` listeners on the `<Canvas>` element plus a React `ErrorBoundary` display a friendly recovery overlay rather than a blank screen.
- **Visibility Lifecycle:** Pause animation/audio clocks cleanly when backgrounded (`document.visibilitychange`), resume AudioContext cleanly on next pointer tap on iOS Safari.
