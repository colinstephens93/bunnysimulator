import * as THREE from 'three'
import { useGame, TREATS } from '../../store'
import { buzz } from '../../haptics'
import { world, clampToBounds } from '../../world'
import { fx } from '../Particles'
import { sfx } from '../../audio'
import { lerpAngle, angleDiff, pick } from './rig'
import { DISLIKE_LINES, ANNOY_DECAY } from './touch'

const _v = new THREE.Vector3()
const _v2 = new THREE.Vector3()

const fmt = (s) => s.replaceAll('{n}', useGame.getState().name)

// All behaviour state lives in one mutable object (no per-frame React renders).
export function createBunnyState() {
  return {
    state: 'idle', stateStart: 0, clip: null, clipDone: false, afterReact: null, loaf: false,
    moveTarget: new THREE.Vector3(), follow: null, speed: 0.5, arrive: 0.2, onArrive: null,
    nextIdleAct: 3, holdUntil: 0, lookUntil: 0, lookTarget: new THREE.Vector3(), lookMode: 'none',
    look: { yaw: 0, pitch: 0, roll: 0 },
    squint: 1, earBack: 0, blush: 0, munch: 0, eatPitch: 0,
    squash: 0, squashV: 0, spin: 0, spinSpeed: 0,
    petDown: false, downAt: 0, downPoint: new THREE.Vector3(), lastPoint: new THREE.Vector3(), lastTime: 0,
    moved: 0, accum: 0, speedAvg: 0, zone: null, touchLocal: new THREE.Vector3(),
    streak: 0, lastTickAt: -10, annoy: 0, upsetUntil: 0, lastToast: -10, lastBinky: -30,
    makeUp: false, makeUpTipShown: false,
    eat: null, eatUntil: 0, nextMunch: 0,
    nudges: 0, nudgeCooldown: 0, tiredUntil: 0,
    twirlUntil: 0, earTwitch: [0, 0], nextEarTwitch: 2,
    now: 0, dirtyTimer: 0, greeted: false
  }
}

// The bunny's brain: animation choice, moving around, eating, playing, tricks
// and idle habits. `s` is the state from createBunnyState(); `actions` are the
// model's animation actions by clip name.
export function createBehaviour(s, actions) {
  const play = (name, { loop = true, fade = 0.25, speed = 1 } = {}) => {
    const next = actions[name]
    if (!next) return
    if (s.clip === name && loop) { next.timeScale = speed; return }
    const prev = actions[s.clip]
    next.reset()
    next.enabled = true
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1)
    next.clampWhenFinished = !loop
    next.timeScale = speed
    next.setEffectiveWeight(1)
    if (prev && prev !== next) next.crossFadeFrom(prev, fade, false)
    else next.fadeIn(fade)
    next.play()
    s.clip = name
    s.clipDone = false
  }

  const toast = (text, gap = 3, kind) => {
    if (s.now - s.lastToast < gap) return
    s.lastToast = s.now
    useGame.getState().toast(fmt(text), kind)
  }

  const setState = (state) => {
    s.state = state
    s.stateStart = s.now
  }

  const toIdle = () => {
    setState('idle')
    s.follow = null
    s.onArrive = null
    s.loaf = false
    play('Idle', { fade: 0.35 })
  }

  const goTo = (x, z, { speed = 0.5, clip = 'Walk', arrive = 0.15, onArrive = null, follow = null, clipSpeed = 1 } = {}) => {
    s.moveTarget.set(x, 0, z)
    clampToBounds(s.moveTarget, 0.12)
    s.follow = follow
    s.speed = speed
    s.arrive = arrive
    s.onArrive = onArrive
    setState('move')
    play(clip, { speed: clipSpeed })
  }

  const react = (clip, opts) => {
    setState('react')
    play(clip, { loop: false, fade: 0.2, ...opts })
  }

  const hold = (clip, seconds) => {
    setState('hold')
    s.holdUntil = s.now + seconds
    play(clip, { loop: false, fade: 0.3 })
  }

  const mouthPos = (out) => {
    const bun = world.bunny
    return out.set(bun.pos.x + Math.sin(bun.yaw) * 0.2, 0.16, bun.pos.z + Math.cos(bun.yaw) * 0.2)
  }

  const startEat = (item) => {
    const bun = world.bunny
    if (item.x !== undefined) bun.yaw = Math.atan2(item.x - bun.pos.x, item.z - bun.pos.z)
    setState('eat')
    s.eat = item
    s.eatUntil = s.now + (item.kind === 'treat' ? 1.8 : 3.2)
    s.nextMunch = s.now
    play('Idle', { fade: 0.3 })
  }

  const finishEat = () => {
    const g = useGame.getState()
    const item = s.eat
    s.eat = null
    s.munch = 0
    if (item.id) g.removeItem(item.id)
    g.progress(item.kind === 'treat' ? 'treat' : 'meal')
    if (item.kind === 'treat') {
      const t = TREATS.find((x) => x.id === item.treat) || TREATS[0]
      g.change({ food: t.food, joy: t.joy, bond: item.hand ? 3 : 1.5 })
      if (s.makeUp) {
        s.makeUp = false
        g.change({ bond: 1, joy: 10 })
        toast('All is forgiven. {n} snuggles up again', 0)
      } else if (item.hand) toast(t.id === 'carrot' ? '{n} nibbled it right from your hand' : t.line, 0)
      else if (t.line) toast(t.line, 2)
      if (t.id === 'strawberry' && s.now - s.lastBinky > 12) {
        fx.burst('heart', _v.copy(world.bunny.head).add(_v2.set(0, 0.12, 0)), 5)
        binky()
        return
      }
    } else if (item.kind === 'food') {
      g.change({ food: 45, joy: 5, bond: 1 })
      toast('Yum! {n} cleaned the bowl', 0)
    } else {
      g.change({ water: 50, joy: 4, bond: 1 })
      toast('Ahh, refreshing', 0)
    }
    fx.burst('heart', _v.copy(world.bunny.head).add(_v2.set(0, 0.12, 0)), 5)
    fx.burst('sparkle', mouthPos(_v), 6)
    sfx.happy()
    react('Yes')
  }

  const nudgeBall = () => {
    const ball = world.ball
    const bun = world.bunny
    const dir = _v.copy(ball.pos).sub(bun.pos).setY(0)
    if (dir.lengthSq() < 1e-4) dir.set(Math.sin(bun.yaw), 0, Math.cos(bun.yaw))
    dir.normalize().applyAxisAngle(_v2.set(0, 1, 0), (Math.random() - 0.5) * 1.2)
    ball.vel.copy(dir).multiplyScalar(1.4 + Math.random() * 0.9)
    ball.vy = 1.3 + Math.random() * 0.6
    s.nudges++
    s.nudgeCooldown = s.now + 1.0
    fx.burst('sparkle', ball.pos, 8)
    sfx.happy()
    buzz(12)
    useGame.getState().change({ joy: 4, bond: 0.6 })
    useGame.getState().progress('fetch')
    react('Jump', { speed: 1.1 })
    if (s.nudges % 6 === 0) {
      s.tiredUntil = s.now + 7
      s.afterReact = () => { hold('Sit', 6); s.loaf = true }
      toast('{n} is taking a little break', 0)
    } else if (s.nudges % 3 === 0) {
      toast(pick(['{n} loves this game!', 'Zoomies!', 'What a good bun']), 2)
    }
  }

  const binky = () => {
    s.lastBinky = s.now
    s.petDown = false
    world.petting = false
    s.spin = Math.PI * 2
    s.spinSpeed = (Math.PI * 2) / 0.7
    react('Jump', { speed: 1.0 })
    fx.burst('confetti', _v.copy(world.bunny.pos).setY(0.4), 50)
    fx.burst('heart', world.bunny.head, 8)
    sfx.binky()
    buzz([20, 40, 30])
    toast('Binky! {n} is overjoyed', 0, 'big')
    useGame.getState().change({ bond: 2 })
  }

  const upset = (kind) => {
    s.annoy = 0
    s.upsetUntil = s.now + 3
    s.streak = 0
    s.petDown = false
    world.petting = false
    useGame.getState().change({ joy: -6 })
    fx.burst('grump', world.bunny.head, 6)
    sfx.thump()
    buzz(40)
    s.makeUp = true
    toast(DISLIKE_LINES[kind] || DISLIKE_LINES.rough, 0)
    if (!s.makeUpTipShown) {
      s.makeUpTipShown = true
      setTimeout(() => useGame.getState().toast('Tip: offer a treat to make up'), 2600)
    }
    react('No')
    s.afterReact = () => {
      // Hop a short distance away from the camera.
      const bun = world.bunny
      const away = Math.random() < 0.5 ? -1 : 1
      goTo(bun.pos.x + away * 0.5, bun.pos.z - 0.35, { speed: 0.9, clip: 'Run' })
    }
  }

  const runTrick = (id, camera) => {
    const g = useGame.getState()
    if (g.needs.food < 12 || g.needs.water < 12) {
      toast('{n} is too hungry and thirsty for tricks', 0)
      sfx.nope()
      return
    }
    s.eat = null
    s.munch = 0
    g.progress('trick')
    const bun = world.bunny
    const reward = () => {
      g.change({ joy: 4, bond: 1.2 })
      fx.burst('sparkle', _v.copy(bun.head).add(_v2.set(0, 0.15, 0)), 10)
    }
    if (id === 'come') {
      const dir = _v.set(camera.position.x - bun.pos.x, 0, camera.position.z - bun.pos.z)
      const dist = dir.length()
      dir.normalize().multiplyScalar(Math.max(0, Math.min(dist - 1.7, 1.4)))
      s.lookMode = 'camera'
      s.lookUntil = s.now + 4
      goTo(bun.pos.x + dir.x, bun.pos.z + dir.z, {
        speed: 0.7,
        clip: 'Walk',
        clipSpeed: 1.2,
        onArrive: () => {
          bun.yaw = Math.atan2(camera.position.x - bun.pos.x, camera.position.z - bun.pos.z)
          fx.burst('heart', bun.head, 4)
          sfx.happy()
          g.change({ joy: 3, bond: 0.8 })
          react('Yes')
        }
      })
      return
    }
    // Face the camera before performing.
    bun.yaw = Math.atan2(camera.position.x - bun.pos.x, camera.position.z - bun.pos.z)
    s.lookMode = 'camera'
    s.lookUntil = s.now + 3
    reward()
    if (id === 'sit') { hold('Sit', 3); sfx.happy() }
    else if (id === 'wave') { react('Wave'); sfx.happy() }
    else if (id === 'binky') binky()
    else if (id === 'twirl') {
      setState('twirl')
      s.twirlUntil = s.now + 1.3
      s.spin = Math.PI * 2
      s.spinSpeed = (Math.PI * 2) / 1.3
      play('Walk', { speed: 1.6 })
      sfx.binky()
    }
  }

  const idleAct = () => {
    const g = useGame.getState()
    const r = Math.random()
    s.nextIdleAct = s.now + 3.5 + Math.random() * 4.5
    if (g.night && g.scene === 'bedroom' && Math.random() < 0.55) {
      // Late at night the bunny mostly dozes in a loaf.
      hold('Sit', 6 + Math.random() * 4)
      s.loaf = true
      s.nextIdleAct = s.now + 8
      if (Math.random() < 0.5) sfx.yawn()
      return
    }
    if (g.scene === 'bedroom' && Math.random() < 0.12) {
      // Visit one of the plushes on the bed and give it a nuzzle.
      const [px, pz, ax, az] = pick([
        [1.0, -0.5, 0.68, -0.38], // duck
        [-1.12, -0.98, -1.0, -0.62], // Hello Kitty
        [-0.5, -1.0, -0.45, -0.62] // Miffy
      ])
      goTo(ax, az, {
        speed: 0.5,
        arrive: 0.08,
        onArrive: () => {
          world.bunny.yaw = Math.atan2(px - world.bunny.pos.x, pz - world.bunny.pos.z)
          fx.burst('heart', _v.set((px + ax) / 2, 0.3, (pz + az) / 2), 3, { scale: 0.8 })
          react('Yes', { speed: 0.8 })
        }
      })
      return
    }
    if (r < 0.32) {
      // Wander, mostly staying near the middle where it is easy to pet.
      const bun = world.bunny
      const x = THREE.MathUtils.clamp(bun.pos.x + (Math.random() - 0.5) * 1.2, -0.8, 0.8)
      const z = THREE.MathUtils.clamp(bun.pos.z + (Math.random() - 0.5) * 0.9, -0.5, 0.6)
      goTo(x, z, { speed: 0.45 })
    } else if (r < 0.58) {
      s.lookMode = 'point'
      s.lookTarget.set(world.bunny.pos.x + (Math.random() - 0.5) * 3, Math.random() * 0.8, world.bunny.pos.z + (Math.random() - 0.3) * 3)
      s.lookUntil = s.now + 2 + Math.random() * 2
    } else if (r < 0.78) {
      s.lookMode = 'camera'
      s.lookUntil = s.now + 2.5
      if (g.needs.joy > 70 && Math.random() < 0.5) react('Yes', { speed: 0.9 })
    } else if (r < 0.9) {
      react('Wave', { speed: 0.7 }) // paw-washing groom
    } else {
      hold('Sit', 4 + Math.random() * 3)
      s.loaf = true
    }
  }


  // One frame of behaviour: handle UI commands, then advance the state machine.
  const update = (now, dt, camera) => {
    const g = useGame.getState()
    const bun = world.bunny

    // Commands from the UI.
    while (world.commands.length) {
      const cmd = world.commands.shift()
      if (cmd.type === 'trick') runTrick(cmd.id, camera)
      else if (cmd.type === 'goto') {
        s.eat = null
        s.munch = 0
        s.lookMode = 'camera'
        s.lookUntil = now + 3
        goTo(cmd.x, cmd.z, {
          speed: 0.9,
          clip: 'Run',
          clipSpeed: 0.9,
          onArrive: () => {
            bun.yaw = Math.atan2(camera.position.x - bun.pos.x, camera.position.z - bun.pos.z)
            fx.burst('heart', bun.head, 3)
            sfx.happy()
            react('Yes')
          }
        })
      } else if (cmd.type === 'pose') {
        // Photo pose: stop, face the camera and look cute.
        s.eat = null
        s.munch = 0
        bun.yaw = Math.atan2(camera.position.x - bun.pos.x, camera.position.z - bun.pos.z)
        s.lookMode = 'camera'
        s.lookUntil = now + 4
        s.nextIdleAct = now + 6
        hold('Idle', 2.5)
        play('Idle')
      }
    }

    // First-visit greeting: hop toward the camera.
    if (!s.greeted && world.started) {
      s.greeted = true
      if (g.firstVisit) runTrick('come', camera)
      else { s.lookMode = 'camera'; s.lookUntil = now + 3; react('Yes') }
    }

    if (s.petDown && now - s.lastTickAt > 1.5) s.streak = Math.max(0, s.streak - 1)
    if (!s.petDown && now - s.lastTickAt > 2) s.streak = 0
    if (now - s.lastTickAt > 2) s.annoy = Math.max(0, s.annoy - dt * ANNOY_DECAY)
    const dozing = g.night && s.state === 'hold' && s.loaf
    g.setBubble(now < s.tiredUntil || dozing ? 'tired' : s.streak >= 18 ? 'melting' : null)

    if (s.spin > 0) {
      const step = Math.min(s.spin, s.spinSpeed * dt)
      bun.yaw += step
      s.spin -= step
    }

    switch (s.state) {
      case 'idle': {
        if (s.clip !== 'Idle') play('Idle')
        if (s.petDown) break
        if (g.items.length) {
          let best = null
          let bd = Infinity
          for (const it of g.items) {
            if (!it.landed) continue
            const d = (it.x - bun.pos.x) ** 2 + (it.z - bun.pos.z) ** 2
            if (d < bd) { bd = d; best = it }
          }
          if (best) {
            const reach = best.kind === 'treat' ? 0.24 : 0.36
            goTo(best.x, best.z, { speed: 0.75, clip: 'Run', clipSpeed: 0.8, arrive: reach, onArrive: () => startEat(best) })
            break
          }
        }
        const ball = world.ball
        if (ball.active && now > s.tiredUntil && now > s.nudgeCooldown && ball.vel.length() < 1.6) {
          goTo(ball.pos.x, ball.pos.z, {
            speed: 1.15,
            clip: 'Run',
            arrive: 0.24,
            follow: () => world.ball.pos,
            onArrive: () => (world.ball.active ? nudgeBall() : toIdle())
          })
          break
        }
        if (now > s.nextIdleAct) idleAct()
        break
      }
      case 'move': {
        const target = s.follow ? s.follow() : s.moveTarget
        if (s.follow) {
          if (!world.ball.active) { toIdle(); break }
          s.moveTarget.copy(target)
          clampToBounds(s.moveTarget, 0.05)
        }
        const dx = s.moveTarget.x - bun.pos.x
        const dz = s.moveTarget.z - bun.pos.z
        const dist = Math.hypot(dx, dz)
        if (dist < s.arrive) {
          const cb = s.onArrive
          toIdle()
          cb?.()
          break
        }
        const desired = Math.atan2(dx, dz)
        bun.yaw = lerpAngle(bun.yaw, desired, 1 - Math.exp(-8 * dt))
        const off = Math.abs(angleDiff(bun.yaw, desired))
        if (off < 1.1) {
          const v = s.speed * (1 - off / 1.6)
          bun.pos.x += Math.sin(bun.yaw) * v * dt
          bun.pos.z += Math.cos(bun.yaw) * v * dt
          clampToBounds(bun.pos, 0.1)
        }
        if (now - s.stateStart > 7) toIdle()
        break
      }
      case 'eat': {
        s.munch = 1
        if (now > s.nextMunch) {
          s.nextMunch = now + 0.32
          const mouth = mouthPos(_v)
          if (s.eat.kind === 'water') { sfx.drink(); fx.burst('drop', mouth, 2) }
          else { sfx.munch(); fx.burst('crumb', mouth, 3) }
        }
        if (now > s.eatUntil) finishEat()
        break
      }
      case 'react': {
        if (s.clipDone || now - s.stateStart > 3) {
          const after = s.afterReact
          s.afterReact = null
          toIdle()
          after?.()
        }
        break
      }
      case 'hold': {
        if (now > s.holdUntil) toIdle()
        break
      }
      case 'twirl': {
        if (now > s.twirlUntil) {
          sfx.happy()
          fx.burst('heart', bun.head, 5)
          react('Yes')
        }
        break
      }
      default:
        toIdle()
    }
  }

  return { play, toast, setState, toIdle, goTo, react, hold, startEat, binky, upset, runTrick, update }
}
