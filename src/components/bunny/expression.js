import * as THREE from 'three'
import { world } from '../../world'
import { rotateBoneInBunnyFrame } from './rig'
import { PREFS } from './touch'

const _v = new THREE.Vector3()
const _v2 = new THREE.Vector3()
const _e = new THREE.Euler()
const DIRTY = new THREE.Color('#8a7663')

// Procedural layers drawn on top of the animation clips: head turns, eyes,
// ears, chewing, tail wiggle, blush, and a dull coat when scruffy. Runs every
// frame after the mixer has posed the skeleton.
export function applyExpression({ s, g, now, dt, camera, grp, bones, blushMat, furMats }) {
  const bun = world.bunny
  // ---- procedural layers on top of the animation ----
  const liked = s.petDown && PREFS[s.zone] > 0 && now >= s.upsetUntil
  const melt = Math.min(1, s.streak / 18)
  const sleepy = now < s.tiredUntil || (s.state === 'hold' && s.loaf) || (g.night && s.state === 'idle' && !s.petDown)
  const upsetNow = now < s.upsetUntil
  const k = (rate) => 1 - Math.exp(-rate * dt)

  const squintTarget = upsetNow ? 1.15 : liked ? THREE.MathUtils.lerp(0.55, 0.1, melt) : sleepy ? 0.3 : g.needs.joy > 85 ? 0.8 : 1
  s.squint = THREE.MathUtils.lerp(s.squint, squintTarget, k(8))
  const earTarget = upsetNow ? 1.0 : liked ? 0.35 + 0.65 * melt : sleepy ? 0.6 : 0
  s.earBack = THREE.MathUtils.lerp(s.earBack, earTarget, k(5))
  const blushTarget = liked ? 0.35 + 0.4 * melt : g.needs.joy > 80 ? 0.35 : 0
  s.blush = THREE.MathUtils.lerp(s.blush, blushTarget, k(4))
  blushMat.opacity = s.blush
  s.eatPitch = THREE.MathUtils.lerp(s.eatPitch, s.state === 'eat' ? 0.42 : 0, k(6))
  if (s.state !== 'eat') s.munch = 0

  // Where should the head point?
  let yawT = 0
  let pitchT = 0
  let rollT = 0
  if (liked) {
    // Nuzzle up into the hand, tilting toward it.
    yawT = THREE.MathUtils.clamp(s.touchLocal.x * 2.5, -0.5, 0.5)
    pitchT = 0.12 + 0.12 * melt
    rollT = THREE.MathUtils.clamp(-s.touchLocal.x * 3, -0.3, 0.3)
  } else if (now < s.lookUntil || s.lookMode === 'ball') {
    const target = s.lookMode === 'camera' ? camera.position : s.lookTarget
    _v.copy(target).sub(bun.head)
    _v.applyAxisAngle(_v2.set(0, 1, 0), -bun.yaw)
    yawT = THREE.MathUtils.clamp(Math.atan2(_v.x, _v.z), -0.8, 0.8)
    pitchT = THREE.MathUtils.clamp(Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -0.35, 0.35)
  }
  if (world.ball.active && s.state === 'idle' && !s.petDown && now >= s.lookUntil) {
    _v.copy(world.ball.pos).sub(bun.head)
    _v.applyAxisAngle(_v2.set(0, 1, 0), -bun.yaw)
    yawT = THREE.MathUtils.clamp(Math.atan2(_v.x, _v.z), -0.8, 0.8)
    pitchT = THREE.MathUtils.clamp(Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -0.35, 0.2)
  }
  if (s.state !== 'idle' && s.state !== 'hold' && !liked) { yawT *= 0.3; pitchT *= 0.3 }
  s.look.yaw = THREE.MathUtils.lerp(s.look.yaw, yawT, k(5))
  s.look.pitch = THREE.MathUtils.lerp(s.look.pitch, pitchT, k(5))
  s.look.roll = THREE.MathUtils.lerp(s.look.roll, rollT, k(5))

  grp.updateMatrixWorld(true)
  const gq = grp.getWorldQuaternion(new THREE.Quaternion())
  if (bones.Head) {
    _e.set(-s.look.pitch + s.eatPitch, s.look.yaw, s.look.roll, 'YXZ')
    rotateBoneInBunnyFrame(bones.Head, gq, _e)
  }

  // Ears: relax backward when content, little random flicks otherwise.
  if (now > s.nextEarTwitch) {
    s.nextEarTwitch = now + 1.5 + Math.random() * 4
    s.earTwitch[Math.random() < 0.5 ? 0 : 1] = 1
  }
  ;['L', 'R'].forEach((side, i) => {
    const ear = bones[`Ear_${side}`]
    if (!ear) return
    s.earTwitch[i] = Math.max(0, s.earTwitch[i] - dt * 4)
    const twitch = Math.sin(s.earTwitch[i] * Math.PI * 3) * 0.25 * s.earTwitch[i]
    const sx = side === 'L' ? 1 : -1
    _e.set(-s.earBack * 0.55 + twitch, 0, -sx * s.earBack * 0.22, 'XYZ')
    ear.updateWorldMatrix(true, false)
    rotateBoneInBunnyFrame(ear, gq, _e)
  })

  // Jaw: munching while eating, plus a constant tiny nose wiggle.
  if (bones.Jaw) {
    const wiggle = Math.sin(now * 22) * 0.04 * (Math.sin(now * 0.9) > 0.2 ? 1 : 0)
    const chew = s.munch ? Math.abs(Math.sin(now * 14)) * 0.22 : 0
    _e.set(chew + wiggle, 0, 0, 'XYZ')
    rotateBoneInBunnyFrame(bones.Jaw, gq, _e)
  }

  // Happy tail wiggle.
  if (bones.Tail && (liked || s.state === 'move')) {
    _e.set(0, Math.sin(now * 18) * 0.25, 0, 'XYZ')
    rotateBoneInBunnyFrame(bones.Tail, gq, _e)
  }

  // Eyes.
  if (bones.Eye_L) bones.Eye_L.scale.y *= s.squint
  if (bones.Eye_R) bones.Eye_R.scale.y *= s.squint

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
    const dirt = Math.max(0, 1 - g.needs.clean / 60) * 0.5
    for (const m of furMats) m.color.copy(m.userData.base).lerp(DIRTY, dirt)
  }
}
