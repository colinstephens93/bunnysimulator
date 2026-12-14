# Acceptance Criteria

## 1. First Implementation Milestone Acceptance Criteria

The First Milestone is complete **only when every criterion below passes via direct inspection or automated verification**:

### A. Character Visual Quality (`public/bunny-lifelike.glb`)
- [ ] **Anatomical Realism & Cuteness:** Clearly reads as an adorable young adult Netherland Dwarf rabbit from front, 3/4, and side close-ups—rounded face, plump fluffy cheeks, soft cream-fawn coat, compact pear-shaped body, smooth head-to-chest transition (zero harsh dark neck crease, zero hollow underside), delicate grounded paws, soft cotton tail.
- [ ] **Fur Surface & Silhouette:** Clean UV mapping (`TEXCOORD_0`), embedded PBR fur maps (Albedo + directional Fur Normal + Roughness/AO), zero plastic/vinyl gloss, soft velvety sheen, and alpha-tested silhouette fur tufts breaking up hard polygonal outlines.
- [ ] **Eyes & Whiskers:** Multi-part glossy dark espresso-brown eyes with iris depth and realistic room reflections, fine tapered whiskers, and **real sculpted eyelids driven by morph targets** (`Blink_L`, `Blink_R`, `Squint_Happy`) with zero floating catchlight artifacts.
- [ ] **Rig & Compatibility:** Preserves all 19 core skeleton joint names and 10 core animation clips; works for both the player bunny and garden friends (Biscuit & Cocoa), and supports all 4 closet accessories cleanly.

### B. Living Micro-Behavior & Autonomous Idle
- [ ] **Breathing:** Smooth, visible, rhythmic chest/torso breathing at rest.
- [ ] **Blinking:** Natural irregular eyelid blinking (not mechanical 3s eyeball squashing).
- [ ] **Nose & Ears:** Periodic subtle rabbit nose twitching + independent ear listening/flicks.
- [ ] **Attention & Tracking:** Bunny looks gently toward the player's camera with occasional curious head tilts.
- [ ] **Autonomous Variety:** Watching the bunny for 60+ seconds with zero input produces believable, non-repetitive idle life (breathing, blinking, ear swivels, nose twitches, sniffing, grooming, cozy loafing, gentle wandering).

### C. Core Interactions (Petting & Hand-Feeding)
- [ ] **Petting:** Zone-aware (`face`, `head`, `back`, `ears`, `rump`, `feet`), speed- & direction-sensitive; bunny leans softly into strokes, gradually closes eyelids via morph targets, relaxes ears back, tooth-purrs when melting, and reacts naturally when petting stops.
- [ ] **Hand-Feeding:** Tapping the bunny with the Treat tool presents the actual 3D selected treat (Carrot, Strawberry, Parsley, Banana) right at the bunny's muzzle; bunny sniffs, aligns mouth, takes visible chewing bites as the treat progressively shrinks away, emits crumbs, and celebrates upon finishing.

### D. Cozy Bedroom Presentation & Bug Fixes
- [ ] **Shadow Integrity:** Zero `<ContactShadows>` square/circular z-fighting stain on the quilt or picnic blanket.
- [ ] **Zero Duplicate-Key Glitch:** Switching between Bedroom/Garden and Lifelike/New/Classic produces zero React warnings and zero overlapping meshes.
- [ ] **Lighting & Dominance:** Warm, inviting golden-hour bedroom lighting (plus Lighting mode setting `Auto / Golden Hour / Moonlight`) where the bunny is unmistakably the visual hero.
- [ ] **Resilience:** WebGL context-loss handler, React ErrorBoundary, clean material disposal, and full backward compatibility with `hannahsBunny.save`, `goldenHourBunny.v2`, `goldenHourBunny`, and `hannahsBunny.settings`.

### E. Automated Engineering Gates
- [ ] `npm run lint` exits `0` with zero warnings/errors.
- [ ] `npm test` exits `0` with all existing + new regression tests passing.
- [ ] `npm run build` exits `0` cleanly for GitHub Pages (`/bunnysimulator/`).
- [ ] Visual inspection completed on rendered screenshots (both landscape and portrait viewports).

---

## 2. Physical iPhone Acceptance Criteria *(Requires Physical Hardware)*
- [ ] Sustained ≥ 60 FPS on modern iPhone Safari (or ≥ 30 FPS on minimum supported iPhone) over a 10-minute session.
- [ ] Clean portrait & landscape layout inside Safari safe areas with responsive touch petting/orbiting.
- [ ] Reliable recovery after app backgrounding, lock screen, and audio interruption.
