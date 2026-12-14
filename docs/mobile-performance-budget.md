# Mobile Performance Budget & Reliability Plan

**Honest Measurement Policy:** Desktop browser numbers are useful for regression checks, draw-call accounting, and bundle analysis, **never** as proof of iPhone Safari performance. Every iPhone target below is explicitly labelled **Target (Physical Device Verification Pending)** until measured on actual iPhone hardware.

---

## 1. Frame Rate & Session Targets

| Device Class | FPS Target | Resolution Cap (`dpr`) | Session Stability Target |
| --- | --- | --- | --- |
| Modern iPhones (iPhone 13–16 Pro, iOS Safari) | **60 FPS** sustained (Target) | Up to `2.0` (Auto drops to `1.5` under thermal load) | ≥ 10 min active play, 0 crashes, 0 WebGL context loss loops |
| Minimum Supported iPhone (iPhone SE 2 / iPhone 11) | **≥ 30 FPS** sustained (Target) | `1.0–1.5` (Low / Medium) | ≥ 10 min active play, responsive touch, no stuck gestures |
| Desktop Browsers (Chrome / Safari / Firefox / Edge) | **60 FPS** | Up to `2.0` | Clean resize, portrait/landscape, zero console errors |

---

## 2. Per-Scene Rendering Budgets

### Bedroom (Primary Milestone Scene)
| Resource | Budget (High) | Budget (Low / Battery Saver) | Notes |
| --- | ---: | ---: | --- |
| Hero Bunny Triangles (Body + Eyes + Whiskers + Fur Cards) | ≤ 14,000 tris | ≤ 10,000 tris (fur cards optional) | Skinned mesh + 1 batched alpha-tested fur card mesh |
| Total Scene Triangles | ≤ 40,000 tris | ≤ 28,000 tris | Including bed, plushes, props, particles |
| Draw Calls | ≤ 65 | ≤ 45 | Batch static props where practical; zero `<ContactShadows>` extra render pass |
| Hero Bunny Textures (VRAM) | ≤ 12 MB decoded | ≤ 6 MB decoded | 1024² Albedo + Normal + Roughness/AO + 512² Fur Card Atlas + 256² Iris |
| Directional Shadow Map | `1024×1024`–`2048×2048` | Disabled (soft ground decal only) | Single shadow-casting key light |
| Post-processing | Subtle ACES ToneMapping + light Bloom (`mipmapBlur`, `multisampling={0}` on mobile WebGL2 to avoid MSAA resolve stalls) | Disabled (`toneMapping` on WebGLRenderer directly) | Avoid heavy DoF / SSAO / excessive bloom |
| GLB Download Size (`bunny-lifelike.glb`) | ≤ 2.5 MB (target ~0.8–1.8 MB) | Same | JPEG/PNG optimized embedded PBR textures; lazy-preload alternate models |

### Garden (3 Bunnies + Foliage)
- Instanced grass (`3,500` High / `1,200` Low) + instanced flowers (`120` High / `60` Low) = 3 instanced draw calls.
- Two garden friends share the loaded GLB geometries and immutable textures (`materials.js`), cloning only lightweight material wrappers.

---

## 3. Specific Mobile Bottlenecks Identified & Mitigations

| Bottleneck Found in Phase 0 | Root Cause | Mitigation |
| --- | --- | --- |
| **Extra per-frame RTT pass + square artifact** | Drei `<ContactShadows>` rendered the scene from underneath into a 256² shadow target every frame with z-fighting | Replace with zero-RTT radial-elliptical soft ground shadow mesh that scales/fades cleanly with bunny hop height |
| **Per-frame CPU normal recomputation** | `Bedroom.jsx` `Curtain` called `geo.computeVertexNormals()` inside `useFrame` every frame | Compute soft sway via vertex displacement without expensive full-mesh normal rebuild every frame (or subtle group/UV sway) |
| **Postprocessing MSAA cost on mobile GPUs** | `<EffectComposer multisampling={4}>` triggers expensive WebGL2 MSAA renderbuffer resolves on iOS Safari | Use `multisampling={0}` (or adaptive quality setting: High / Medium / Low / Auto) and moderate bloom intensity |
| **Unprotected WebGL Context Loss** | iOS Safari aggressively reclaims WebGL contexts after backgrounding or memory pressure; app had no handler | Add `webglcontextlost` (`e.preventDefault()`) + `webglcontextrestored` handling and a clean user recovery banner |
| **AudioContext Suspension on Background/Return** | iOS Safari suspends `AudioContext` on tab switch, lock screen, or phone call | Listen to `visibilitychange` + pointer gestures to cleanly suspend ambience timers while hidden and resume audio on return |
| **Memory Accumulation on Model/Scene Switch** | Cloned materials/geometries in `prepareBunny` and `Friends` were not explicitly disposed on unmount | Dispose owned cloned materials & procedural accessory geometries cleanly on unmount while keeping shared GLTF cache textures intact |

---

## 4. Physical iPhone Validation Checklist (To Be Completed on Real Hardware)

- [ ] Measure initial load time & time-to-interactive over mobile network / Wi-Fi.
- [ ] Run 10-minute continuous session in Bedroom + Garden; observe FPS, touch latency, thermal warmth.
- [ ] Switch `Lifelike` ↔ `New` ↔ `Classic` and `Bedroom` ↔ `Garden` 10× consecutively; verify zero memory crash or duplicate meshes.
- [ ] Test portrait ↔ landscape orientation changes on iPhone Safari (notch/Dynamic Island safe areas).
- [ ] Test Safari backgrounding (30s+), lock screen resume, incoming notification/audio interruption, and Low Power Mode.
- [ ] Test save persistence across full Safari tab kill & reload.
