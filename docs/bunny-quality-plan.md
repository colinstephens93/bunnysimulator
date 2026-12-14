# Bunny quality plan

Goal: a robust, fun browser companion with a cute, lifelike bunny on iPhone.
Keep React Three Fiber / Three.js. Prove character quality in one room before
adding content. An engine migration is not needed to begin this work.

## Repository audit

Reviewed against main commit `3542106cf1ebcbe4630153cc7b23235ea2e57fb2`.
This is a source and GLB data inspection, not a visual or device-performance review.

The app now separates model preparation, behaviour, expressions, and touch.
Tests cover rules, persistence, and rig math; CI checks lint, tests, and build.
Petting/nuzzling, chewing, ear flicks, nose motion, ball chasing, and idle habits
already exist. Improve their motion and timing rather than duplicating them.

| Asset | Triangles | Skin joints | Clips | Textures | UVs | Morph targets |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| bunny-lifelike.glb *(Phase 1 default)* | 11,368 | 19 | 10 | 5 | TEXCOORD_0 present | 6 |
| bunny.glb *(legacy "Plush")* | 9,636 | 19 | 10 | 0 | None | 0 |
| bunny-classic.glb *(legacy "Classic")* | 1,388 | 19 | 10 | 0 | TEXCOORD_0 present | 0 |

*(Updated 2026-12-13: `bunny-lifelike.glb`, the morph-target expression adapter, visible 3D hand-feeding, WebGL context-loss recovery UI, and ErrorBoundary have been delivered in Phase 1. See `docs/development-progress.md` and `docs/development-roadmap.md` for ongoing Phase 2–7 tracking. Physical iPhone Safari validation remains pending hardware testing.)*

Counts come from each GLB's JSON: indexed triangle primitives, skin joints,
animation entries, textures, vertex attributes, and mesh weights/targets.
These numbers describe the assets; they do not establish rendering performance.
Both files use named, uniform-color materials. A material fix cannot reveal fur
textures that are absent. The newer model needs UV unwrapping for conventional
painted/baked fur maps. Existing eyelid reactions scale the eye objects; natural
lid deformation needs authored geometry and rig controls or morph targets.

Previously, player and friend preparation replaced fur materials and discarded
maps. The shared material helper now preserves authored maps, alpha settings,
UV channels and physical properties. Existing designs explicitly opt into their
original plush look with `legacyFur: true`. New assets should omit that flag.
This is an asset-pipeline correction, not a photorealism upgrade.

## Work order and acceptance

1. Character look: choose real-rabbit photo references and a consistent breed,
   coat and proportions. Develop one UV-mapped, textured bunny in the bedroom.
   Review close-ups from front, side and three-quarter views in the browser.
   Require soft fur direction/silhouette, convincing eyes and recognizable
   rabbit anatomy. Add restrained fur cards only after profiling their cost.
2. Motion: author breathing, sniffing, grooming, resting, locomotion and binky
   clips, plus eyelid controls. Layer head/ear reactions without deforming eyes
   unnaturally. Check foot sliding, transitions and accessory attachment.
3. Interaction: polish petting, feeding and toy play. Petting must react where
   touched; food should be noticed, approached, sniffed and chewed; toy reactions
   should vary without interrupting strokes or trapping the bunny in a state.
4. Reliability: verify interrupted gestures/audio, save recovery, scene/model
   switching, orientation, background/resume and sustained use on actual iPhones.
   Profile before selecting fur, shadow and postprocessing budgets.

First milestone: one attractive bunny in one room, responsive petting and feeding,
convincing autonomous idle motion, and a stable sustained iPhone session. Existing
locations and features can remain; defer expanding them until this milestone.

## Replacement asset handoff

Deliver the editable source, textures, export settings, redistribution license,
and a rigged animated GLB demonstrated in this app. A still render is insufficient.
A generated concept image is an art reference, not a game-ready rigged asset.

The current app assumes a specific coordinate system, scale and skeleton:
- `Head`, `Neck`, `Jaw`, `Ear_L`, `Ear_R`, ear-tip, spine/chest, tail and leg names
  are used by expressions, petting classification and accessories. See `touch.js`
  for `ZONE_OF_BONE`, and `rig.js` for scale and rotation helpers.
- `Eye_L` and `Eye_R` currently receive scaling and blinking. New eyelid morph
  targets require an expression adapter; importing them does not activate them.
- Clips: `Idle`, `Walk`, `Run`, `Sit`, `Wave`, `Yes`, `No`, `Jump`,
  `IdleBlink_Eye_L`, `IdleBlink_Eye_R`. Supply compatible clips or an explicit map.
- Fur names begin with `Fur`. Scruffiness tints them from their saved base color.
  Rename/map artist materials explicitly rather than losing that interaction.
- Refit accessory anchors and cheek offsets in `bunnyModels.js`; recalibrate touch
  distances, floor contact, camera framing and mouth/item placement for the model.
- Test both the player and garden friends. They share assets but own their materials.

Do not accept a model merely because the loader opens it. Validate the above
interactions and lighting in the browser before replacing either bundled design.

## Device validation still required

Proposed acceptance target: at least 30 fps during a ten-minute normal session on
the oldest supported iPhone, without crashes, stuck touches or accumulating memory
across repeated scene/model changes. This is a target, not a measured result.
Record device, iOS version, scene, quality setting, load time, frame timing and
memory observations. Compare against a baseline build on the same device.

Exercise petting followed by camera rotation, feeding during other actions,
portrait/landscape, mute/unmute, an interruption during sound playback,
background/return, reload with saved progress, and battery-saver mode.
Check load failures and WebGL context loss separately; the app still needs
recovery UI for those cases. A web manifest does not establish offline support.
