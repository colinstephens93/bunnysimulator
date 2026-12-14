# Development Roadmap

## Overview

Priorities strictly follow the product vision:
1. **Exceptionally cute, photorealistic bunny** (Highest priority)
2. **Believable animal behavior and animation**
3. **Fun, responsive, emotionally rewarding interactions**
4. **Beautiful, cozy environments**
5. **Reliability and smooth iPhone performance**
6. **Meaningful progression and replayability**
7. **Additional features and content**

---

## First Implementation Milestone (Current Active Target)

> Deliver **one exceptionally cute, realistic bunny in a beautifully lit bedroom** that breathes naturally, blinks, twitches its nose, moves its ears, looks toward the player, reacts convincingly to petting, and eats from the player's hand — enjoyable to watch even when the player does nothing, while maintaining all existing features and saves.

---

## Prioritized Phases & Tasks

### Phase 0 — Repository Assessment & Baseline *(Completed)*
| Task | Complexity | Benefit | Validation |
| --- | --- | --- | --- |
| Audit codebase, git history, PR #9, and `docs/bunny-quality-plan.md` | Low | Prevents overwriting PR #9; grounds decisions in facts | Verified against `3542106` & `d682540` |
| Programmatically inspect `bunny.glb` and `bunny-classic.glb` | Low | Exact triangle, UV, texture, rig, morph, clip inventory | Python glTF binary inspector |
| Run lint, tests, build, and live browser visual/interaction baseline | Medium | Exposed 7 concrete visual & functional defects | Vitest, ESLint, Vite build, browser screenshots |

### Phase 1 — Character Art, Photorealism & Rigging *(In Progress — Milestone Core)*
| Task | Dependencies | Complexity | Expected Benefit | Technical Risks | Acceptance Criteria | Validation |
| --- | --- | --- | --- | --- | --- | --- |
| **1.1** Fix Phase 0 critical visual regressions (duplicate `<Bunny>`/`<Friends>` keys, broken `<ContactShadows>` stain, detached eye highlights on legacy models) | Phase 0 | Low | Eliminates ghost bunny bug & ugly dark ground stain immediately | Low | Zero React duplicate-key warnings; clean soft shadow in Bedroom & Garden | Browser test + unit tests |
| **1.2** Build reproducible Blender 5.2 Python generator (`assets/blender/build_lifelike_bunny.py`) producing anatomically accurate **Netherland Dwarf** mesh, clean UVs, 19-joint skeleton, and 6 facial morph targets (`Blink_L`, `Blink_R`, `Squint_Happy`, `Nose_Twitch`, `Mouth_Chew`, `Cheek_Puff`) | Blender 5.2.3 LTS | High | Replaces plastic balloon toy with believable, adorable rabbit anatomy & real eyelid blinking | Sculptural quality via procedural Python requires visual iteration & refinement | Verified front/3-4/side silhouettes, zero neck crease or chest gap, smooth skinning | Programmatic GLB check + live Three.js screenshots |
| **1.3** Generate high-res directional PBR fur maps (1024² Albedo, Anisotropic Fur Normal, Roughness, AO), multi-part Iris + Cornea eyes, alpha-tested silhouette Fur Cards, and tapered Geometry Whiskers | 1.2 | High | Transforms surface from plastic to soft, fuzzy, directional fur with expressive dark glossy eyes | Alpha-test fringe artifacts or excessive roughness/gloss | Soft furry silhouette, clear window catchlights, zero plastic glare, ≤14k tris | Live Three.js close-ups (day & night) |
| **1.4** Author & bake smooth skeletal animations (`Idle`, `Walk`, `Run`, `Sit`, `Wave`, `Yes`, `No`, `Jump`, `Groom`, `Sniff`, `Loaf`, `Eat`) with zero foot-sliding | 1.2 | Medium | Believable organic hopping, breathing, grooming, loafing | Foot slip or stiff crossfades | Clean transitions across all states, grounded paws | Live playback + visual inspection |
| **1.5** Integrate `lifelike` design in `bunnyModels.js`, morph-target expression adapter in `expression.js`, accessory refitting, and proper resource disposal | 1.2–1.4, PR #9 `materials.js` | Medium | Default next-gen bunny works seamlessly across Bedroom, Garden, Closet, and Settings | Accessory/blush misalignment; friend tinting washes out fur | All 3 designs (`Lifelike`, `New`, `Classic`) switch cleanly; accessories & friends work | Vitest + browser switching test |

### Phase 2 — Bunny Intelligence, Micro-Life & Personality *(Milestone Core + Expansion)*
| Task | Dependencies | Complexity | Expected Benefit | Technical Risks | Acceptance Criteria | Validation |
| --- | --- | --- | --- | --- | --- | --- |
| **2.1** Continuous micro-life layer: rhythmic breathing, natural irregular blinking, nose twitch bursts, whisker subtle tremble, independent ear listening, eye + head camera tracking with curious head tilt | 1.5 | Medium | Bunny feels genuinely alive even with zero player input | Overly jittery motion or conflict with mixer clips | Watching idle bunny for 60s+ shows organic varied life | Live visual verification + unit tests |
| **2.2** Utility-weighted autonomous idle scheduler (curious gaze, sniff quilt, paw-wash groom, cozy loaf, voluntary approach at higher bond, plush visits) with cooldowns | 2.1 | Medium | Eliminates repetitive random loops; builds personality | State deadlocks or interrupting petting | Smooth autonomous cycles; petting always yields responsive feedback | Unit tests for behavior transitions + browser test |
| **2.3** Persistent personality traits & memory (favorite interaction recall, time-of-day mood curves, trust-scaled curiosity) *(Post-Milestone)* | 2.2 | Medium | Deeper long-term emotional bond | Save schema migration bugs | Backward-compatible saves; observable preference differences | Store/rules unit tests |

### Phase 3 — Core Interaction Polish *(Milestone Core)*
| Task | Dependencies | Complexity | Expected Benefit | Technical Risks | Acceptance Criteria | Validation |
| --- | --- | --- | --- | --- | --- | --- |
| **3.1** Tactile petting upgrades: direction- & speed-sensitive head lean, gradual morph eyelid melting, relaxed ears, slowed breathing, tooth-purrs, post-petting head lift & glance | 1.5, 2.1 | Medium | Emotionally rewarding, responsive touch-first petting | OrbitControls fighting touch drags | Smooth petting across zones, eyelid closure, zero stuck controls | Browser drag test + unit tests |
| **3.2** Visible 3D hand-feeding & progressive consumption: hold chosen treat right at bunny's mouth, sniff beat → aligned chewing bites → treat visibly shrinks until finished → happy reaction | 1.5, 2.1 | Medium | Replaces eating thin air with delightful Nintendogs-style hand-feeding | Treat clipping through head/camera | Visible 3D treat aligns with muzzle, shrinks across bites, rewards match treat type | Browser screenshot mid-bite + state checks |
| **3.3** Upgraded brushing & toy play polish (coat sheen/roughness feedback, curious toy investigation, gentle nudges) *(Post-Milestone)* | 3.1, 3.2 | Medium | Deeper grooming and play loops | Physics tunneling | Coat visually improves with brushing; toy chases feel natural | Unit + browser tests |

### Phase 4 — Cozy Bedroom Environment & Presentation *(Milestone Polish + Expansion)*
| Task | Dependencies | Complexity | Expected Benefit | Technical Risks | Acceptance Criteria | Validation |
| --- | --- | --- | --- | --- | --- | --- |
| **4.1** Cozy golden-hour bedroom lighting upgrade: warm soft window key + rim fill highlighting fur silhouette, crisp circular dust motes, richer fabric textures, remove curtain per-frame normal rebuild, add Settings Lighting mode (`Auto / Golden Hour / Moonlight`) | 1.1, 1.5 | Medium | Warm inviting Nintendogs-style showcase framing the bunny | Excessive bloom washing out cream fur | Bunny clearly visually dominant; warm balanced exposure in day & night | Before/after screenshots |
| **4.2** Garden & ambient audio polish (soft subtle fur/nature cues, day/night transitions) *(Post-Milestone)* | 4.1 | Medium | Cohesive visual quality across rooms | Draw call growth on mobile | Garden stays within mobile budget | Browser + device tests |

### Phase 5 — Meaningful Progression & Content *(Deferred Until Milestone Proven)*
- Persistent personality traits, favorite food discovery, trick mastery animations, photo album gallery, room customization, seasonal touches.

### Phase 6 — Mobile Performance, Quality Tiers & Reliability *(Continuous + Hardening)*
| Task | Dependencies | Complexity | Expected Benefit | Technical Risks | Acceptance Criteria | Validation |
| --- | --- | --- | --- | --- | --- | --- |
| **6.1** WebGL context-loss recovery, React ErrorBoundary, visibility-aware audio pause/resume, material disposal | Phase 1 | Low–Medium | Prevents blank screens, memory leaks, and iOS audio lockups | Context restore re-init edge cases | Simulated context loss recovers cleanly; zero leaks across switches | Automated + browser test |
| **6.2** Graphics quality presets (`Auto / High / Medium / Low`) compatible with existing `lowPower` setting + physical iPhone profiling | 6.1 | Medium | Sustains 60 FPS on modern iPhones & ≥30 FPS on older models | Needs real iPhone hardware testing | Measured on physical iPhone Safari | Real device test log |

### Phase 7 — Automated QA & Visual Regression *(Continuous)*
- Expand Vitest coverage (materials, morph/expression adapter, behavior state machine, touch classification, settings/save backward compatibility, GLB contract tests).
- Capture before/after desktop & portrait screenshots at every milestone.
