# Bunny Behavior & Personality Design

## 1. Design Goal

The bunny should feel like an **independent, living domestic rabbit**—not a stateless puppet waiting for clicks. Even if the player sets the phone down for several minutes, the bunny should naturally breathe, blink, twitch its nose, swivel its ears toward faint room sounds, sniff the bedding, groom its face/ears, hop to a cozy spot, settle into a relaxed loaf, or look up curiously at the player.

---

## 2. Internal State Model

The current game persists 5 core care stats (`food`, `water`, `clean`, `joy`, `bond`) in `src/store.js`. To build richer, believable animal intelligence **without breaking existing saves or cluttering the HUD**, we layer transient + derived behavioral drives inside `behaviour.js`:

| Drive | Source | Behavioral Effect |
| --- | --- | --- |
| **Hunger / Thirst** | `needs.food`, `needs.water` | Increases treat/bowl eagerness; gentle nose-sniffing and attentive ears when food appears. |
| **Cleanliness** | `needs.clean` | Lower cleanliness increases spontaneous face/paw grooming; dulls coat slightly until brushed. |
| **Happiness & Comfort** | `needs.joy` + petting `melt` + `calmness` | Governs ear relaxation, cheek puff, blinking cadence, loafing frequency, and binky chance. |
| **Trust & Confidence** | `bondLevel(needs.bond)` | Higher trust increases voluntary approaches toward the camera, faster melting during petting, and curiosity toward offered treats. |
| **Energy / Sleepiness** | Derived from active play (`nudges`, `tiredUntil`) + `night` + continuous activity timer | High play creates natural rest breaks (loaf/doze); late-night bedroom boosts cozy dozing. |
| **Curiosity & Attention** | Transient (`curiosity`, `attentionTarget`) | Triggers head tilts, ear swivels toward new objects (dropped treats, moving ball, camera motion, bedroom plushes), and investigative hops. |
| **Boredom** | Rises slowly during prolonged inactivity | Prompts wandering, plush visits, sniffing, stretching, or hopping closer to solicit pets. |

---

## 3. Layered Behavior & Animation Architecture

Real rabbits communicate through **simultaneous micro-behaviors** layered over macro postures:

### Layer 1: Continuous Autonomous Micro-Life (Always Active)
- **Breathing:** Subtle rhythmic ribcage/chest expansion (`Chest` / `Spine` scale & micro-pitch, ~0.35–0.45 Hz at rest, slower ~0.25 Hz when melting/dozing, slightly quicker after running/binkies).
- **Natural Blinking:** Irregular, realistic blink interval (every 2.8–6.5 seconds, occasional double-blink) using smooth asymmetric eyelid morph curves (fast close ~75ms, soft open ~140ms) rather than robotic 3-second loops.
- **Nose Twitching & Whisker Tremble:** Realistic rabbit nose-twitch bursts (3–6 Hz ripples that pause when deeply relaxed/sleeping and accelerate when sniffing a treat or curious!).
- **Independent Ear Listening:** Ears subtly swivel independently toward points of interest (camera, dropped food, ball, ambient sounds), perk forward when alert/sniffing, and soften gracefully backward when content or melting.
- **Eye & Head Tracking:** Gentle saccadic eye glances + soft damped head turns toward the player's camera, hand-held treat, or moving toy, with charming slight head tilts (`roll`) when curious.

### Layer 2: Macro Behavior State Machine (Utility-Weighted Idle Selection)
States: `idle`, `move`, `sniff`, `eat`, `groom`, `loaf`, `react`, `hold`, `twirl`.

Instead of purely uniform random rolls, idle decisions weight candidate behaviors by internal drives and cooldowns (preventing repetitive loops):
- **Curious Look / Head Tilt:** Look at camera or a bedroom detail with a subtle head tilt and nose twitch.
- **Sniff Around:** Lower nose gently toward the quilt/blanket, rapid nose twitch, ears angled forward.
- **Grooming:** Sit back slightly and wash face/paws (`Wave` / `Groom`), higher weight when `clean < 65` or after eating!
- **Cozy Loaf / Rest:** Tuck paws in (`Sit` / `Loaf`), slow breathing, half-closed eyelids; higher weight at night, after ball play, or at high comfort.
- **Voluntary Approach:** When trust (`bond`) is high and player hasn't interacted recently, hop gently closer to the player and look up warmly.
- **Plush Visit (Bedroom):** Hop over to Hello Kitty, Miffy, or the duck plush, sniff, and give a gentle nuzzle.

---

## 4. Deep Core Interactions (First Milestone Focus)

### Petting (Touch-First Emotional Core)
- **Zone-Aware & Direction-Sensitive:** Detects `face` (cheeks/nose), `head` (forehead/crown), `back`, `ears`, `rump`, `feet`, plus stroke velocity and stroke direction along the bunny's body.
- **Gradual Melting Response:**
  - Head gently leans *into* the hand's local side (`touchLocal.x`) and stroke flow.
  - Eyelids progressively close via `Squint_Happy` / `Blink` morphs as the streak builds.
  - Ears relax smoothly back; nose twitch slows down to serene stillness; breathing slows.
  - Soft tooth-purrs trigger once relaxed; subtle heart particles rise without overwhelming the face.
- **Natural Post-Petting Reaction:** When the player lifts their finger after a warm petting streak, the bunny lingers in a relaxed pose for ~0.8s, slowly opens its eyes, tilts its head slightly toward the player, and perks an ear—creating a genuine emotional beat.

### Hand-Feeding & Dropped Treats
- **Visible 3D Hand-Fed Treat:** Tapping the bunny with the Treat tool spawns the selected 3D treat (Carrot, Strawberry, Parsley, or Banana) held cleanly right in front of the bunny's nose/mouth.
- **Multi-Beat Consumption:**
  1. **Notice & Sniff (0.45s):** Bunny turns cleanly toward the treat, ears perk forward, nose twitches rapidly.
  2. **Bite & Chew (1.4s–2.2s):** Bunny leans muzzle slightly into the treat, jaw + `Mouth_Chew` morph animate crisp bites, crumbs puff out on each bite, and the **3D treat visibly shrinks / gets nibbled down** step by step until gone!
  3. **Finish Reaction:** Satisfied swallow, happy ear perk & gentle nod (or joyous binky for favorite strawberries!).
- **Dropped Treats:** Same visual sequence after the bunny notices the landed treat and hops right up to it.
