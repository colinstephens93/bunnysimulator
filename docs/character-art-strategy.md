# Character Art Strategy

## 1. Visual North Star

The bunny is the centerpiece of Hannah's Bunny Simulator. Every engineering and art decision serves one goal: an exceptionally cute, believable, emotionally warm young adult domestic rabbit (**Netherland Dwarf** proportions with soft, plush cream-fawn coat) that feels alive at close range on an iPhone screen.

### Target Anatomical & Surface Traits
- **Head & Face:** Compact, rounded skull with gentle nasal bridge, plump fluffy cheeks (subtle natural asymmetry), delicate split rabbit upper lip (philtrum), small velvety pink V-shaped nose leather, and fine tapered whiskers (6 per side + subtle brow feelers).
- **Eyes:** Large, expressive, anatomically seated dark espresso-brown eyes with radial iris detail, dark pupil, glossy curved cornea catching real bedroom window/lamp reflections, dark lash-line fur rim, and **sculpted furry eyelids** driven by morph targets.
- **Ears:** Compact upright-tilted Netherland Dwarf ears with softly rounded tips, recessed concave inner ear cup transitioning naturally from warm cream-fawn outer fur to soft downy peachy-pink inner skin, and fine fluffy rim tufts.
- **Body & Paws:** Compact pear-shaped seated torso with no harsh neck crease, soft fluffy ivory chest ruff (dewlap), gently arched back curving smoothly into tucked haunches, neat small front paws with subtle toe contours planted cleanly on the bedding, tucked hind feet, and a soft upturned cotton tail.
- **Coat Color & Micro-Detail:** Warm cream/oatmeal-fawn dorsal coat (`#dec4a6`–`#c9a682`) blending smoothly into warm ivory-cream (`#f6eee3`) on cheeks, muzzle, chest bib, belly, paws, and tail underside, with fine agouti strand variation and directional fur normal detail.

### Explicit Anti-Goals
- No plastic/vinyl gloss or smooth featureless clay silhouette.
- No detached floating highlight balls or eyeball-squashing "blinks".
- No dark hollow gaps under chest or hard dark neck seams.
- No uncanny human expressions or exaggerated cartoon proportions.

---

## 2. Objective Evaluation of Character Asset Strategies

| Approach | Visual Ceiling | Rig & Morph Compatibility | License / Redistribution Risk | Mobile Performance Control | Verdict |
| --- | --- | --- | --- | --- | --- |
| **1. Retexture existing `bunny.glb`** | Low — InstantMesh topology has balloon head, neck crease, hollow chest underside, and zero UVs | Already 19 joints, 0 morphs | Owned | Good (9.6k tris) | **Insufficient.** Baking textures onto a flawed vinyl-toy silhouette still looks like a textured toy. |
| **2. Build new original rabbit via Blender 5.2 + Python (`bpy`)** | High for stylized-realistic / soft photoreal PBR if anatomically sculpted with directional fur maps, silhouette fur cards, real cornea/iris eyes, eyelids, and whiskers | **100% exact** 19-joint contract + custom morph targets + custom animations | **Zero risk** — 100% original asset + editable `.blend` + reproducible generator script | **Complete control** over tri count, texture resolution, and alpha-tested fur card density | **Selected for Phase 1 Milestone.** Immediately executable locally using verified Blender 5.2.3 LTS. |
| **3. Integrate a free/CC0 third-party realistic rabbit** | High if a true photoreal scan/sculpt exists | High integration cost — rarely rigged, almost never matches 19-joint contract or eyelid morphs | Verified search across Sketchfab, OpenGameArt, Blendswap, Poly Haven found no ready-to-ship CC0 rigged + animated realistic domestic rabbit GLB | Often high-poly (50k–200k tris) or unoptimized | **Deferred / Optional Future Upgrade.** Worth revisiting only if an artist-commissioned or verified CC0/CC-BY high-res groom becomes available. |
| **4. Hybrid (Blender procedural sculpt + hand-art polish / external artist refinement)** | Highest long-term ceiling | Preserves exact rig/morph/material contract | Zero risk when built on our `.blend` source | Full LOD control | **Long-Term Path.** Exporting an editable `assets/blender/bunny-lifelike.blend` means a specialist character artist can later refine sculpt/groom in Blender while keeping our rig, UVs, morphs, and app pipeline intact. |

**Honest Limitation Note:** Procedurally scripted 3D geometry in Blender—even carefully anatomically sculpted with subdivision, PBR strand textures, alpha-tested silhouette fur cards, multi-part cornea/iris eyes, and morph targets—can achieve a dramatic leap from a plastic vinyl figure to a warm, fuzzy, charming, realistic companion, but **feature-film / Nintendogs-tier hero organic sculpting & hand-combed ZBrush/Blender hair-groom baking still benefits from specialist character-artist polish** in future iterations. Our pipeline guarantees every technical prerequisite (clean UVs, non-destructive PBR materials, morph-target facial rig, silhouette fur-card support, editable `.blend`) is production-ready and visually verified in-browser.

---

## 3. Mobile-Compatible Fur Rendering Strategy (iPhone Safari)

Apple GPUs use **Tile-Based Deferred Rendering (TBDR)**, which excels at opaque/alpha-tested geometry with Early-Z rejection and degrades severely under high transparent fragment overdraw.

| Technique | Visual Impact | iPhone Safari Cost | Decision |
| --- | --- | --- | --- |
| **Directional PBR Fur Maps** (Albedo + Anisotropic Fur Normal + Roughness + AO) | High — replaces plastic sheen with fine strand grain & depth | **Very Low** (1 draw call, standard PBR shader, 1024² maps) | **Core Foundation (All Quality Tiers)** |
| **Physical Velvet Sheen** (`MeshPhysicalMaterial.sheen`) | High — realistic soft rim light across fur silhouette | **Low** (built-in Three.js sheen BRDF) | **Core Foundation (Medium/High)** |
| **Restrained Alpha-Tested Silhouette Fur Cards** (`alphaTest: 0.42`, `depthWrite: true`) | High — breaks hard polygonal edges on cheeks, ears, ruff, back, tail | **Low–Moderate** (~1,200–1,800 tris, 1 batched skinned draw call, Early-Z friendly, zero alpha-blend sorting) | **Enabled on Medium/High; toggleable/reduced on Low** |
| **Geometry-Based Tapered Whiskers** | Medium–High — essential realistic rabbit cue at close range | **Negligible** (~160 tris, 1 draw call) | **Core Foundation (All Tiers)** |
| **16–32 Layer Full-Body Shell Texturing** | High close-up volume | **Prohibitive on mobile** (16×–32× fragment overdraw stalls iPhone TBDR fill-rate) | **Rejected for mobile production** |

---

## 4. Visual Inspection Protocol

Every iteration of `bunny-lifelike.glb` MUST be inspected in the live Three.js bedroom scene (golden-hour daylight + moonlight) from:
1. Front hero close-up (eyes, cheeks, nose, whiskers, ears, chest ruff)
2. 3/4 portrait (silhouette fluff, head-to-body flow, paw contact)
3. Side profile (back arch, ear angle, chin-neck continuity, tail)
4. Petting & blinking state (eyelid morph closure, zero floating catchlights, relaxed ears)
5. Hand-feeding state (visible 3D treat aligned with mouth, chewing motion)
6. Garden scene with Biscuit & Cocoa (coat tinting over authored fur texture without washing out detail)
