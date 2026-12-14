import * as THREE from 'three'
import { useGame } from '../../store'
import { buzz } from '../../haptics'
import { world } from '../../world'
import { fx } from '../Particles'
import { sfx } from '../../audio'
import { SCALE } from './rig'
import { pick } from './rig'

// How much the bunny enjoys being touched in each area (negative = dislikes).
export const PREFS = { face: 1.5, head: 1.3, back: 1.0, ears: 0.45, rump: -1, feet: -1 }
export const ZONE_OF_BONE = {
  Head: 'head', Neck: 'head', Jaw: 'face',
  Ear_L: 'ears', Ear_Tip_L: 'ears', Ear_R: 'ears', Ear_Tip_R: 'ears',
  Chest: 'back', Spine: 'back', Leg_FL_Upper: 'back', Leg_FR_Upper: 'back',
  Tail: 'rump', Leg_BL: 'rump', Leg_BR: 'rump', Leg_BL_Upper: 'rump', Leg_BR_Upper: 'rump',
  Leg_FL: 'feet', Leg_FR: 'feet'
}
export const LIKE_LINES = {
  face: ['{n} loves cheek rubs', 'Nose rubs! {n} is in heaven', '{n} leans into your hand'],
  head: ['Forehead strokes are {n}\'s favourite', '{n} closes their eyes happily', 'So soft...'],
  back: ['Long back strokes, just right', '{n} flops a little lower'],
  ears: ['Gently! Ears are sensitive', 'Try the forehead instead']
}
export const DISLIKE_LINES = {
  rump: '{n} would rather not be touched there',
  feet: 'Bunnies don\'t love paw touches',
  rough: 'Slower, gentler strokes'
}

export const EAR_REACH = 0.07 * SCALE // how far from an ear's axis still counts as the ear
export const BROW = 0.03 * SCALE // the face/forehead boundary sits this far above the eyes

export const TICK_DIST = 0.07 // world units of stroke per "pet"
export const ROUGH_SPEED = 5 // world units / second
export const ANNOY_LIMIT = 6 // annoyances in quick succession before the bunny gets upset
export const ANNOY_DECAY = 1 // annoyances forgiven per second
export const BRUSH_ROUGH_MULT = 1.7 // brush strokes are naturally quicker than petting
export const BRUSH_TOLERANCE = 0.2 // a brush is fine on the rump and paws, just not exciting

const _v = new THREE.Vector3()
const _v2 = new THREE.Vector3()
const _v3 = new THREE.Vector3()

// Petting and brushing: which part of the bunny is being touched, whether the
// bunny likes it, and how it reacts. `group` is a ref to the bunny's root
// group; `brain` comes from createBehaviour().
export function createTouch(s, brain, bones, group) {
  const { toast, toIdle, startEat, binky, upset } = brain

  // Is the point within reach of either ear? The ear mesh runs well past the
  // tip bone, so measure to the ear's axis extended 1.6x past the joint-to-tip.
  const onEar = (point) => {
    for (const side of ['L', 'R']) {
      const base = bones[`Ear_${side}`]
      const tip = bones[`Ear_Tip_${side}`]
      if (!base || !tip) continue
      base.getWorldPosition(_v2)
      tip.getWorldPosition(_v3).sub(_v2)
      const t = THREE.MathUtils.clamp(_v.copy(point).sub(_v2).dot(_v3) / _v3.lengthSq(), 0, 1.6)
      if (_v.copy(point).sub(_v2).addScaledVector(_v3, -t).length() < EAR_REACH) return true
    }
    return false
  }

  const classify = (point) => {
    let best = null
    let bestD = Infinity
    for (const name in ZONE_OF_BONE) {
      const bone = bones[name]
      if (!bone) continue
      bone.getWorldPosition(_v2)
      const d = _v2.distanceToSquared(point)
      if (d < bestD) { bestD = d; best = name }
    }
    let zone = ZONE_OF_BONE[best] || 'back'
    // The ear joints sit on top of the skull, so the dome and forehead are
    // nearer to them than to any head joint. Only call it an ear when the
    // point is really on the ear itself.
    if (zone === 'ears' && !onEar(point)) zone = 'head'
    if (zone === 'head' || zone === 'face') {
      zone = 'head'
      if (best !== 'Neck') {
        // In front of the head pivot, below the brow line is the face
        // (cheeks, nose, chin); above it is the forehead.
        const lp = group.current.worldToLocal(_v.copy(point))
        const hp = group.current.worldToLocal(bones.Head.getWorldPosition(_v2))
        const eye = group.current.worldToLocal(bones.Eye_L.getWorldPosition(_v3))
        if (lp.z > hp.z + 0.06 && lp.y < eye.y + BROW) zone = 'face'
      }
    }
    return zone
  }

  const petTick = (zone, point) => {
    const g = useGame.getState()
    const brush = g.tool === 'brush'
    // Brushing the rump or paws is part of grooming, so it never annoys.
    const pref = brush && PREFS[zone] < 0 ? BRUSH_TOLERANCE : PREFS[zone]
    if (s.now < s.upsetUntil) return
    if (pref < 0) {
      s.annoy += 1
      fx.burst('grump', point, 1)
      sfx.nope()
      if (s.annoy >= ANNOY_LIMIT) upset(zone)
      else toast(DISLIKE_LINES[zone], 2.5)
      return
    }
    s.streak += 1
    s.lastTickAt = s.now
    g.change({ joy: 1.8 * pref, bond: 0.14 * pref })
    g.progress(brush ? 'brush' : 'pet')
    s.squashV -= 0.6
    if (brush) {
      const cleanGain = zone === 'back' || zone === 'head' ? 1.6 : 0.6
      g.change({ clean: cleanGain })
      fx.burst('puff', point, 2)
      if (s.streak % 3 === 0) fx.burst('sparkle', point, 2, { scale: 0.7 })
      sfx.brush()
      if (g.needs.clean >= 99.5 && s.streak > 3) toast('{n}\'s coat is gleaming', 6)
    } else {
      fx.burst('heart', point, zone === 'face' || zone === 'head' ? 2 : 1)
      buzz(6)
      sfx.pet(Math.floor(s.streak / 3) % 11)
    }
    if (s.streak === 4 && LIKE_LINES[zone]) toast(pick(LIKE_LINES[zone]), 4)
    if (s.streak === 18) { toast('{n} is melting...', 0); sfx.purr() }
    if (s.streak > 18 && s.streak % 10 === 0) sfx.purr()
    if (s.streak === 40) toast('Tooth purrs! The happiest bunny sound', 0)
    if (g.hint === 'pet' && s.streak >= 8) g.setHint('tools')
    if (s.streak >= 30 && g.needs.joy >= 95 && s.now - s.lastBinky > 25) binky()
  }

  const onPointerDown = (e) => {
    e.stopPropagation()
    const g = useGame.getState()
    world.gesture = null // touching the bunny is never a ball swipe
    world.holdCamera = false
    s.nextIdleAct = s.now + 6
    if (g.tool === 'treat') {
      if (s.state !== 'eat') {
        startEat({ kind: 'treat', treat: g.treatKind, hand: true }, e.camera)
        sfx.pop()
      }
      return
    }
    if (s.state === 'move' && !s.follow) toIdle()
    s.petDown = true
    world.petting = true
    if (world.controls) world.controls.enabled = false
    s.downAt = s.now
    s.downPoint.copy(e.point)
    s.lastPoint.copy(e.point)
    s.lastTime = s.now
    s.moved = 0
    s.accum = 0
    s.speedAvg = 0
    s.touchVelX = 0
    s.zone = classify(e.point)
    group.current.worldToLocal(s.touchLocal.copy(e.point))
  }

  const onPointerMove = (e) => {
    if (!s.petDown) return
    e.stopPropagation()
    const dt = Math.max(1 / 120, s.now - s.lastTime)
    const d = e.point.distanceTo(s.lastPoint)
    if (d < 0.003) return
    s.speedAvg = THREE.MathUtils.lerp(s.speedAvg, d / dt, 0.35)
    s.lastPoint.copy(e.point)
    s.lastTime = s.now
    s.moved += d
    s.accum += d
    s.zone = classify(e.point)
    const prevX = s.touchLocal.x
    group.current.worldToLocal(s.touchLocal.copy(e.point))
    s.touchVelX = THREE.MathUtils.lerp(s.touchVelX || 0, (s.touchLocal.x - prevX) / dt, 0.4)
    const roughLimit = useGame.getState().tool === 'brush' ? ROUGH_SPEED * BRUSH_ROUGH_MULT : ROUGH_SPEED
    if (s.speedAvg > roughLimit && s.moved > 0.15) {
      s.speedAvg = 0
      s.annoy += 1
      if (s.annoy >= ANNOY_LIMIT) upset('rough')
      else { toast(DISLIKE_LINES.rough, 2.5); sfx.nope() }
      return
    }
    if (s.accum > TICK_DIST) {
      s.accum = 0
      petTick(s.zone, e.point)
    }
  }

  const onPointerUp = () => {
    if (!s.petDown) return
    s.petDown = false
    world.petting = false
    // Natural emotional beat after a warm petting session: linger, lift head & look fondly!
    if (s.streak >= 4 && s.now > s.upsetUntil) {
      s.postPetUntil = s.now + 1.35
      s.postPetTiltSign = s.touchLocal.x >= 0 ? -1 : 1
    }
    // A quick tap (not a stroke).
    if (s.moved < 0.03 && s.now - s.downAt < 0.35 && s.now > s.upsetUntil) {
      const zone = s.zone
      if (zone === 'face') {
        sfx.boop()
        buzz(15)
        fx.burst('heart', s.downPoint, 3)
        s.squashV -= 1.4
        useGame.getState().change({ joy: 2, bond: 0.3 })
        useGame.getState().progress('boop')
        toast(pick(['Boop!', 'Nose boop!', '*wiggles nose*']), 1)
      } else if (PREFS[zone] > 0) {
        fx.burst('heart', s.downPoint, 1)
        sfx.pet(0)
        s.squashV -= 0.8
        useGame.getState().change({ joy: 0.8 })
        if (useGame.getState().hint === 'pet') toast('Try stroking slowly instead of tapping', 4)
      } else {
        petTick(zone, s.downPoint)
      }
    }
  }

  return { classify, onPointerDown, onPointerMove, onPointerUp }
}
