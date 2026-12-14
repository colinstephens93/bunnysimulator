import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { useGame } from '../store'
import { world } from '../world'
import { fx } from './Particles'
import { sfx } from '../audio'
import { bunnyModel, preloadBunnyModels } from '../bunnyModels'
import { SCALE } from './bunny/rig'
import { prepareBunny } from './bunny/model'
import { createBunnyState, createBehaviour } from './bunny/behaviour'
import { createTouch } from './bunny/touch'
import { applyExpression } from './bunny/expression'
import Bubble from './bunny/Bubble'

// Bones whose pose is adjusted procedurally on top of the animation clips.
const OVERRIDDEN = ['Chest', 'Head', 'Ear_L', 'Ear_R', 'Jaw', 'Tail', 'Eye_L', 'Eye_R']

const _v = new THREE.Vector3()
const _v2 = new THREE.Vector3()

// The player's bunny. This component wires things together; the parts live in
// ./bunny/: model.js (materials, cheeks, accessories), behaviour.js (state
// machine and actions), touch.js (petting zones and reactions) and
// expression.js (per-frame face, ears, morph eyelids and coat).
export default function Bunny() {
  const design = bunnyModel(useGame((s) => s.settings.bunnyModel))
  const gltf = useGLTF(design.url)
  const group = useRef()
  const body = useRef()

  const prepared = useMemo(() => prepareBunny(gltf, design), [gltf, design])
  const { model, bones, furMats, blushMat, accessories, morphMesh, eyeHighlights, dispose } = prepared

  // Dispose owned cloned materials & accessory geometries when switching designs or unmounting.
  useEffect(() => () => dispose(), [dispose])

  const mixer = useMemo(() => new THREE.AnimationMixer(model), [model])
  // Clean animated pose of the overridden bones, captured each frame.
  const poseBase = useMemo(() => ({}), [model]) // eslint-disable-line react-hooks/exhaustive-deps
  const actions = useMemo(() => {
    const a = {}
    gltf.animations.forEach((clip) => { a[clip.name] = mixer.clipAction(clip) })
    return a
  }, [mixer, gltf])

  const state = useRef(null)
  if (!state.current) state.current = createBunnyState()
  const s = state.current
  const brain = useMemo(() => createBehaviour(s, actions), [s, actions])
  const touch = useMemo(() => createTouch(s, brain, bones, group), [s, brain, bones])

  // Show the accessories the player chose.
  const wardrobe = useGame((st) => st.wardrobe)
  useEffect(() => {
    for (const id in accessories) accessories[id].visible = wardrobe.head === id || wardrobe.neck === id
  }, [wardrobe, accessories])
  useEffect(() => useGame.subscribe((st, prev) => {
    if (st.wardrobe !== prev.wardrobe) {
      fx.burst('sparkle', _v.copy(world.bunny.head).add(_v2.set(0, 0.12, 0)), 12)
      sfx.sparkle()
      if (s.state === 'idle' || s.state === 'hold') brain.react('Yes')
    }
  }), [s, brain])

  useEffect(() => {
    // Only run legacy eyeball-scaling blink clips on models without morph eyelids.
    if (!morphMesh) {
      actions.IdleBlink_Eye_L?.play()
      actions.IdleBlink_Eye_R?.play()
    }
    brain.play('Idle')
    const onFinished = (e) => { if (e.action === actions[s.clip]) s.clipDone = true }
    mixer.addEventListener('finished', onFinished)
    return () => {
      mixer.removeEventListener('finished', onFinished)
      mixer.stopAllAction()
    }
  }, [mixer, actions, s, brain, morphMesh])

  // Reset behaviour when the scene changes.
  useEffect(() => useGame.subscribe((st, prev) => {
    if (st.scene !== prev.scene) {
      s.state = 'idle'
      s.eat = null
      s.munch = 0
      world.handTreat.active = false
      brain.play('Idle')
    }
  }), [s, brain])

  // A stroke can end anywhere on screen, not just over the bunny.
  useEffect(() => {
    window.addEventListener('pointerup', touch.onPointerUp)
    window.addEventListener('pointercancel', touch.onPointerUp)
    return () => {
      window.removeEventListener('pointerup', touch.onPointerUp)
      window.removeEventListener('pointercancel', touch.onPointerUp)
    }
  }, [touch])

  useFrame((frame, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    s.now = frame.clock.elapsedTime
    const now = s.now
    const g = useGame.getState()
    const bun = world.bunny
    const camera = frame.camera

    brain.update(now, dt, camera)

    // Transform.
    const grp = group.current
    grp.position.copy(bun.pos)
    grp.rotation.y = bun.yaw

    // Squash & stretch spring (pets make the bunny squish down a little).
    s.squashV += (-s.squash * 140 - s.squashV * 11) * dt
    s.squash += s.squashV * dt
    const sq = THREE.MathUtils.clamp(s.squash, -0.12, 0.12)
    body.current.scale.set(1 - sq * 0.6, 1 + sq, 1 - sq * 0.6)

    // The mixer only writes a bone when its animated value changes, so undo
    // last frame's procedural offsets before updating, then snapshot the
    // clean animated pose for next frame.
    for (const name in poseBase) {
      const bone = bones[name]
      if (!bone) continue
      bone.quaternion.copy(poseBase[name].q)
      bone.scale.copy(poseBase[name].s)
    }
    mixer.update(dt)
    for (const name of OVERRIDDEN) {
      const bone = bones[name]
      if (!bone) continue
      poseBase[name] ??= { q: new THREE.Quaternion(), s: new THREE.Vector3() }
      poseBase[name].q.copy(bone.quaternion)
      poseBase[name].s.copy(bone.scale)
    }

    applyExpression({ s, g, now, dt, camera, grp, bones, blushMat, furMats, morphMesh, eyeHighlights, design })
  })

  return (
    <group ref={group} onPointerDown={touch.onPointerDown} onPointerMove={touch.onPointerMove}>
      <group ref={body} scale={SCALE}>
        <primitive object={model} />
      </group>
      <Bubble />
    </group>
  )
}

// Fetch the chosen design as soon as the app loads (App fetches the rest later).
preloadBunnyModels([useGame.getState().settings.bunnyModel])
