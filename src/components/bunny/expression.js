import * as THREE from 'three'
import { world } from '../../world'
import { rotateBoneInBunnyFrame } from './rig'
import { PREFS } from './touch'

const _v = new THREE.Vector3()
const _v2 = new THREE.Vector3()
const _e = new THREE.Euler()
const _q = new THREE.Quaternion()
const DIRTY = new THREE.Color('#8a7663')

// Set a named morph target safely if the mesh exposes it.
export function setMorph(mesh, name, value) {
  if (!mesh?.morphTargetDictionary || !mesh.morphTargetInfluences) return false
  const idx = mesh.morphTargetDictionary[name]
  if (idx === undefined) return false
  mesh.morphTargetInfluences[idx] = THREE.MathUtils.clamp(value, 0, 1)
  return true
}

// Compute smooth asymmetric natural blink envelope (fast close ~70ms, soft open ~140ms).
export function updateBlink(s, now, dt, sleepy, melting) {
  if (s.blinkPhase > 0) {
    s.blinkPhase += dt / (s.blinkDur || 0.21)
    if (s.blinkPhase >= 1) {
      s.blinkPhase = 0
      // Occasional cute quick double-blink (18% chance when awake)
      if (!sleepy && !melting && s.blinkDoubleLeft > 0) {
        s.blinkDoubleLeft = 0
        s.nextBlink = now + 0.14
      } else {
        s.nextBlink = now + (sleepy ? 3.8 + Math.random() * 3.5 : 2.6 + Math.random() * 4.2)
      }
    }
  } else if (now >= s.nextBlink) {
    s.blinkPhase = 0.001
    s.blinkDur = sleepy ? 0.30 : 0.20 + Math.random() * 0.05
    s.blinkDoubleLeft = !sleepy && !melting && Math.random() < 0.18 ? 1 : 0
  }
  if (s.blinkPhase <= 0) return 0
  // Asymmetric curve: close in first 34%, smoothly open in remaining 66%
  const p = s.blinkPhase
  if (p < 0.34) return Math.sin((p / 0.34) * Math.PI * 0.5)
  return Math.cos(((p - 0.34) / 0.66) * Math.PI * 0.5)
}

// Procedural layers drawn on top of the animation clips: natural breathing,
// morph-target eyelid blinking & happy squint, rabbit nose twitch bursts,
// chewing, independent ear listening, curious head tilts, blush, and coat tint.
export function applyExpression({ s, g, now, dt, camera, grp, bones, blushMat, furMats, morphMesh, eyeHighlights, design }) {
  const bun = world.bunny
  const liked = s.petDown && PREFS[s.zone] > 0 && now >= s.upsetUntil
  const melt = Math.min(1, s.streak / 18)
  const effectiveNight = g.settings.lighting === 'night' || (g.settings.lighting === 'auto' && g.night)
  const sleepy = now < s.tiredUntil || (s.state === 'hold' && s.loaf) || (effectiveNight && g.scene === 'bedroom' && s.state === 'idle' && !s.petDown)
  const upsetNow = now < s.upsetUntil
  const postPet = !s.petDown && now < s.postPetUntil && !upsetNow
  const sniffing = s.state === 'sniff' || (s.state === 'eat' && s.eatPhase === 'sniff')
  const k = (rate) => 1 - Math.exp(-rate * dt)

  // ---- Eyes & Eyelids (morph-driven on Lifelike, fallback eye-scale on legacy) ----
  const squintTarget = upsetNow ? 1.15 : liked ? THREE.MathUtils.lerp(0.55, 0.12, melt) : sleepy ? 0.34 : g.needs.joy > 85 ? 0.85 : 1
  s.squint = THREE.MathUtils.lerp(s.squint, squintTarget, k(7))

  const earTarget = upsetNow ? 1.0 : liked ? 0.32 + 0.62 * melt : sleepy ? 0.55 : sniffing ? -0.32 : 0
  s.earBack = THREE.MathUtils.lerp(s.earBack, earTarget, k(5))

  const blushScale = design?.softBlush ? 0.42 : 1
  const blushTarget = (liked ? 0.35 + 0.4 * melt : g.needs.joy > 80 ? 0.28 : 0) * blushScale
  s.blush = THREE.MathUtils.lerp(s.blush, blushTarget, k(4))
  blushMat.opacity = s.blush

  const eatPitchTarget = s.state === 'eat'
    ? (s.eat?.hand ? (s.eatPhase === 'sniff' ? 0.08 : 0.16) : 0.42)
    : sniffing ? 0.24 : 0
  s.eatPitch = THREE.MathUtils.lerp(s.eatPitch, eatPitchTarget, k(6))
  if (s.state !== 'eat') s.munch = 0

  // ---- Head gaze, stroke lean, and curious head tilt ----
  let yawT = 0
  let pitchT = 0
  let rollT = 0
  if (liked) {
    // Lean warmly into the player's hand & stroke direction!
    const strokeLean = THREE.MathUtils.clamp((s.touchVelX || 0) * 0.18, -0.18, 0.18)
    yawT = THREE.MathUtils.clamp(s.touchLocal.x * 2.3 + strokeLean, -0.48, 0.48)
    pitchT = 0.10 + 0.14 * melt + THREE.MathUtils.clamp((s.touchLocal.y - 0.36) * 0.6, -0.1, 0.12)
    rollT = THREE.MathUtils.clamp(-s.touchLocal.x * 2.6 - strokeLean * 0.7, -0.28, 0.28)
  } else if (postPet) {
    // Sweet "more pets please?" head lift & curious tilt toward the player
    _v.copy(camera.position).sub(bun.head)
    _v.applyAxisAngle(_v2.set(0, 1, 0), -bun.yaw)
    yawT = THREE.MathUtils.clamp(Math.atan2(_v.x, _v.z), -0.65, 0.65)
    pitchT = THREE.MathUtils.clamp(Math.atan2(_v.y, Math.hypot(_v.x, _v.z)) + 0.06, -0.25, 0.35)
    rollT = 0.14 * (s.postPetTiltSign || 1)
  } else if (s.state === 'eat' && s.eat?.hand && world.handTreat.active) {
    // Track the held treat right in front of the muzzle!
    _v.copy(world.handTreat.pos).sub(bun.head)
    _v.applyAxisAngle(_v2.set(0, 1, 0), -bun.yaw)
    yawT = THREE.MathUtils.clamp(Math.atan2(_v.x, _v.z), -0.45, 0.45)
    pitchT = THREE.MathUtils.clamp(Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -0.3, 0.25)
  } else if (now < s.lookUntil || s.lookMode === 'ball') {
    const target = s.lookMode === 'camera' ? camera.position : s.lookTarget
    _v.copy(target).sub(bun.head)
    _v.applyAxisAngle(_v2.set(0, 1, 0), -bun.yaw)
    yawT = THREE.MathUtils.clamp(Math.atan2(_v.x, _v.z), -0.78, 0.78)
    pitchT = THREE.MathUtils.clamp(Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -0.32, 0.35)
    if (s.lookMode === 'camera' && s.curiousTilt) rollT = s.curiousTilt
  }
  if (world.ball.active && s.state === 'idle' && !s.petDown && now >= s.lookUntil) {
    _v.copy(world.ball.pos).sub(bun.head)
    _v.applyAxisAngle(_v2.set(0, 1, 0), -bun.yaw)
    yawT = THREE.MathUtils.clamp(Math.atan2(_v.x, _v.z), -0.78, 0.78)
    pitchT = THREE.MathUtils.clamp(Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -0.32, 0.2)
  }
  if (s.state !== 'idle' && s.state !== 'hold' && s.state !== 'eat' && !liked && !postPet) {
    yawT *= 0.3
    pitchT *= 0.3
    rollT *= 0.2
  }
  s.look.yaw = THREE.MathUtils.lerp(s.look.yaw, yawT, k(5.5))
  s.look.pitch = THREE.MathUtils.lerp(s.look.pitch, pitchT, k(5.5))
  s.look.roll = THREE.MathUtils.lerp(s.look.roll, rollT, k(4.5))

  grp.updateMatrixWorld(true)
  grp.getWorldQuaternion(_q)

  // ---- Continuous rhythmic breathing (slows when calm/melting/dozing!) ----
  const breathRate = liked && melt > 0.4 ? 1.8 : sleepy ? 1.5 : s.state === 'move' ? 4.4 : 2.5
  s.breathPhase = (s.breathPhase || 0) + dt * breathRate
  const breath = Math.sin(s.breathPhase)
  if (bones.Chest) {
    const amp = sleepy || liked ? 0.014 : 0.011
    bones.Chest.scale.x *= 1 + breath * amp
    bones.Chest.scale.z *= 1 + breath * amp * 0.8
  }

  if (bones.Head) {
    _e.set(-s.look.pitch + s.eatPitch - breath * 0.008, s.look.yaw, s.look.roll, 'YXZ')
    rotateBoneInBunnyFrame(bones.Head, _q, _e)
  }

  // ---- Independent ear listening, alert perk, and soft relaxed fold ----
  if (now > s.nextEarTwitch) {
    s.nextEarTwitch = now + (sniffing ? 0.9 + Math.random() * 1.4 : 1.8 + Math.random() * 4.2)
    s.earTwitch[Math.random() < 0.5 ? 0 : 1] = 1
    // Independent subtle ear swivel angle when awake & listening
    s.earListen[0] = (Math.random() - 0.5) * 0.18
    s.earListen[1] = (Math.random() - 0.5) * 0.18
  }
  ;['L', 'R'].forEach((side, i) => {
    const ear = bones[`Ear_${side}`]
    if (!ear) return
    s.earTwitch[i] = Math.max(0, s.earTwitch[i] - dt * 4)
    const twitch = Math.sin(s.earTwitch[i] * Math.PI * 3) * 0.22 * s.earTwitch[i]
    const listenY = liked || sleepy ? 0 : (s.earListen?.[i] || 0)
    const sx = side === 'L' ? 1 : -1
    const postPerk = postPet && i === 0 ? 0.14 : 0
    _e.set(-s.earBack * 0.52 + twitch + postPerk, listenY, -sx * Math.max(0, s.earBack) * 0.22, 'XYZ')
    ear.updateWorldMatrix(true, false)
    rotateBoneInBunnyFrame(ear, _q, _e)
  })

  // ---- Realistic rabbit nose-twitch bursts & chewing ----
  const twitchActive = !sleepy && !(liked && melt > 0.7) && (sniffing || Math.sin(now * 0.85) > -0.15)
  const twitchFreq = sniffing ? 32 : 21
  const nosePulse = twitchActive ? (0.5 + 0.5 * Math.sin(now * twitchFreq)) * (sniffing ? 0.95 : 0.55) : 0
  const chewWave = s.munch ? Math.abs(Math.sin(now * 14.5)) : 0

  if (bones.Jaw) {
    const jawWiggle = nosePulse * 0.035
    const chewRot = chewWave * (morphMesh ? 0.14 : 0.22)
    _e.set(chewRot + jawWiggle, 0, 0, 'XYZ')
    rotateBoneInBunnyFrame(bones.Jaw, _q, _e)
  }

  // Happy tail wiggle.
  if (bones.Tail && (liked || s.state === 'move' || postPet)) {
    _e.set(0, Math.sin(now * 16) * 0.22, 0, 'XYZ')
    rotateBoneInBunnyFrame(bones.Tail, _q, _e)
  }

  // ---- Apply Morph Targets (Lifelike) OR Legacy Eye Scaling + Highlight Sync ----
  if (morphMesh) {
    const blinkAmt = updateBlink(s, now, dt, sleepy, liked && melt > 0.65)
    // Combine natural blinking with petting/sleepy eyelid closure cleanly (never exceeding 1.0!)
    const closeBase = liked ? THREE.MathUtils.lerp(0.18, 0.86, melt) : sleepy ? 0.52 : 0
    const blinkWeight = Math.min(1, Math.max(blinkAmt, closeBase * 0.72))
    const happySquint = liked ? THREE.MathUtils.lerp(0.25, 0.85, melt) : sleepy ? 0.45 : g.needs.joy > 85 ? 0.18 : 0
    setMorph(morphMesh, 'Blink_L', blinkWeight)
    setMorph(morphMesh, 'Blink_R', blinkWeight)
    setMorph(morphMesh, 'Squint_Happy', happySquint * (1 - blinkAmt * 0.5))
    setMorph(morphMesh, 'Nose_Twitch', nosePulse)
    setMorph(morphMesh, 'Mouth_Chew', chewWave * 0.85)
    setMorph(morphMesh, 'Cheek_Puff', liked ? 0.3 + 0.65 * melt : s.munch ? chewWave * 0.25 : 0)
  } else {
    if (bones.Eye_L) bones.Eye_L.scale.y *= s.squint
    if (bones.Eye_R) bones.Eye_R.scale.y *= s.squint
    // Fix Phase 0 Bug 3: never leave detached white highlight balls floating above squashed eyes!
    if (eyeHighlights?.length) {
      const showGlint = s.squint > 0.62
      for (const h of eyeHighlights) {
        h.visible = showGlint
        if (showGlint) h.scale.y = s.squint
      }
    }
  }

  // Track vertical hop height so the soft ground shadow scales & fades naturally during jumps!
  if (bones.Root) {
    bones.Root.getWorldPosition(_v)
    bun.hopY = Math.max(0, _v.y - 0.05)
  }

  bones.Head?.getWorldPosition(bun.head)
  bun.state = s.state
  bun.clip = s.clip
  bun.petting = liked
  bun.upset = upsetNow
  bun.spinning = s.spin > 0

  // A scruffy coat looks a little dull.
  s.dirtyTimer -= dt
  if (s.dirtyTimer <= 0) {
    s.dirtyTimer = 0.5
    const dirt = Math.max(0, 1 - g.needs.clean / 60) * 0.42
    for (const m of furMats) m.color.copy(m.userData.base).lerp(DIRTY, dirt)
  }
}
