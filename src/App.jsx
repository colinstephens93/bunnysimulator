import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree, addAfterEffect } from '@react-three/fiber'
import { OrbitControls, Environment, Lightformer, useProgress } from '@react-three/drei'
import { EffectComposer, Bloom, Vignette, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import Bunny from './components/Bunny'
import Bedroom from './components/Bedroom'
import Garden from './components/Garden'
import Friends from './components/Friends'
import Particles, { fx } from './components/Particles'
import { Ball, Items, throwBall, dropTreat, flingBall, kickBall } from './components/Toys'
import UI from './components/UI'
import { useGame, isNightHour } from './store'
import { world, setScene as setWorldScene, sendCommand, clampToBounds, startGesture } from './world'
import { initAudio, setMuted as setAudioMuted, setVolumes, setAudioScene, setAudioHidden, sfx } from './audio'
import { buzz } from './haptics'
import { preloadBunnyModels } from './bunnyModels'

const _v = new THREE.Vector3()

class SceneErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) {
    return { error }
  }
  render() {
    if (this.state.error) {
      return (
        <div className="start">
          <div className="start-card">
            <h1>Oops, the bunny wandered off</h1>
            <p>Something went wrong while loading the 3D scene.</p>
            <button className="start-btn" onClick={() => window.location.reload()}>Reload</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// Keeps the orbit target gently following the bunny, and freezes orbiting
// while the player is stroking it.
function CameraRig() {
  const controls = useThree((s) => s.controls)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)

  useEffect(() => {
    world.controls = controls
  }, [controls])

  useEffect(() => {
    const portrait = size.width < size.height
    camera.fov = portrait ? 58 : 40
    camera.updateProjectionMatrix()
  }, [size, camera])

  const reset = useRef(0)
  useFrame((_, dt) => {
    if (!controls || world.freezeCamera) return // freezeCamera: dev screenshots only
    controls.enabled = !world.petting && !world.holdCamera
    const bun = world.bunny.pos
    if (world.resetCamera) {
      world.resetCamera = false
      reset.current = 0.9
    }
    if (reset.current > 0) {
      reset.current -= dt
      const portrait = size.width < size.height
      _v.set(bun.x * 0.75, 0.92, bun.z * 0.75 + (portrait ? 2.3 : 1.95))
      camera.position.lerp(_v, 1 - Math.exp(-6 * dt))
    }
    _v.set(bun.x * 0.75, 0.28, bun.z * 0.75).sub(controls.target).multiplyScalar(1 - Math.exp(-2.5 * Math.min(dt, 0.05)))
    controls.target.add(_v)
    camera.position.add(_v)
  })
  return null
}

// Clean, zero-RTT soft contact shadow directly under the bunny. Replaces Drei
// <ContactShadows> which caused a dark square/ring artifact and per-frame RTT cost.
function BunnyShadow() {
  const mesh = useRef()
  const mat = useRef()
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const ctx = c.getContext('2d')
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60)
    grad.addColorStop(0, 'rgba(54, 28, 14, 0.44)')
    grad.addColorStop(0.55, 'rgba(54, 28, 14, 0.20)')
    grad.addColorStop(1, 'rgba(54, 28, 14, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 128, 128)
    const t = new THREE.CanvasTexture(c)
    t.needsUpdate = true
    return t
  }, [])

  useEffect(() => () => tex.dispose(), [tex])

  useFrame(() => {
    if (!mesh.current || !mat.current) return
    const bun = world.bunny
    const lift = THREE.MathUtils.clamp(bun.hopY || 0, 0, 0.4)
    mesh.current.position.set(bun.pos.x, 0.0025, bun.pos.z)
    mesh.current.rotation.z = -bun.yaw
    const s = 1 + lift * 0.85
    mesh.current.scale.set(0.52 * s, 0.64 * s, 1)
    mat.current.opacity = Math.max(0.18, 0.92 - lift * 1.9)
  })

  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        ref={mat}
        map={tex}
        transparent
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-1}
      />
    </mesh>
  )
}

// Invisible floor that receives taps (drop treat / toss ball) and swipes
// (fling the ball). The ball mesh starts gestures too, via world.gesture.
function PlaySurface({ scene }) {
  const b = world.bounds
  const w = b.maxX - b.minX + 0.6
  const d = b.maxZ - b.minZ + 0.6
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[(b.minX + b.maxX) / 2, 0.003, (b.minZ + b.maxZ) / 2]}
      onPointerDown={(e) => startGesture(e, false)}
      key={scene}
    >
      <planeGeometry args={[w, d]} />
      <meshBasicMaterial visible={false} />
    </mesh>
  )
}

const _right = new THREE.Vector3()
const _fwd = new THREE.Vector3()

function GestureHandler() {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const down = (e) => {
      if (useGame.getState().tool !== 'toy') return
      world.gesture = { x: e.clientX, y: e.clientY, t: performance.now(), point: null, onBall: false }
      world.holdCamera = true
      if (world.controls) world.controls.enabled = false
    }
    const up = (e) => {
      const g = world.gesture
      world.gesture = null
      world.holdCamera = false
      if (!g) return
      const dx = e.clientX - g.x
      const dy = e.clientY - g.y
      const dist = Math.hypot(dx, dy)
      const ms = Math.max(16, performance.now() - g.t)
      const tool = useGame.getState().tool
      if (dist < 10 && ms < 400) {
        if (g.onBall) kickBall(camera)
        else if (g.point && tool === 'treat') dropTreat(g.point)
        else if (g.point && tool === 'toy') throwBall(g.point)
        else if (g.point) {
          const now = performance.now()
          const last = world.lastTap
          if (last && now - last.t < 380 && last.point.distanceTo(g.point) < 0.4) {
            world.lastTap = null
            const p = clampToBounds(g.point.clone(), 0.2)
            sendCommand({ type: 'goto', x: p.x, z: p.z })
            fx.burst('sparkle', p.setY(0.05), 5, { scale: 0.7 })
            sfx.click()
            buzz(8)
          } else {
            world.lastTap = { t: now, point: g.point }
          }
        }
        return
      }
      if ((tool === 'toy' || g.onBall) && dist > 25) {
        camera.getWorldDirection(_fwd).setY(0).normalize()
        _right.crossVectors(_fwd, camera.up).normalize()
        const dir = _right.multiplyScalar(dx).addScaledVector(_fwd, -dy).normalize()
        const speed = THREE.MathUtils.clamp((dist / ms) * 2.4, 1.2, 5)
        flingBall(g.onBall ? null : g.point, dir, speed, camera)
      }
    }
    gl.domElement.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      gl.domElement.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [camera, gl])
  return null
}

// Grabs the rendered frame right after it is drawn (no preserveDrawingBuffer).
function PhotoCapture() {
  const gl = useThree((s) => s.gl)
  useEffect(() => addAfterEffect(() => {
    if (!world.photoRequest) return
    world.photoRequest = false
    try {
      const url = gl.domElement.toDataURL('image/jpeg', 0.92)
      useGame.setState({ photo: url })
    } catch (e) {
      useGame.getState().toast('Could not take a photo on this device')
    }
  }), [gl])
  return null
}

function Scene({ effectiveNight }) {
  const scene = useGame((s) => s.scene)
  const model = useGame((s) => s.settings.bunnyModel)
  const k = effectiveNight ? 0.42 : 1
  return (
    <>
      {scene === 'bedroom' ? <Bedroom night={effectiveNight} /> : <Garden />}
      {/* Warm window & key catchlight environment for realistic fur sheen & sparkling eyes */}
      <Environment resolution={128} frames={1} key={effectiveNight ? 'night' : 'day'}>
        <Lightformer form="rect" intensity={2.4 * k} color={effectiveNight ? '#a9b5ff' : '#ffd0a0'} position={[0, 2.2, -4.5]} scale={[7, 3, 1]} />
        <Lightformer form="circle" intensity={2.2 * k} color="#fff6ea" position={[2.2, 2.4, 3.8]} scale={2.4} />
        <Lightformer form="rect" intensity={1.1 * k} color="#ffdcc8" position={[-4.2, 1.4, 1.6]} rotation-y={Math.PI / 2} scale={[4, 2, 1]} />
        <Lightformer form="rect" intensity={0.6 * k} color="#fff8f0" position={[0, 5.5, 0]} rotation-x={Math.PI / 2} scale={[6, 6, 1]} />
      </Environment>
      <PhotoCapture />
      <Bunny key={`bunny-${model}`} />
      {scene === 'garden' && <Friends key={`friends-${model}`} />}
      <Items />
      <Ball />
      <Particles />
      <PlaySurface scene={scene} />
      <BunnyShadow />
      <GestureHandler />
    </>
  )
}

function StartScreen({ onStart }) {
  const { active, progress } = useProgress()
  const name = useGame((s) => s.name)
  const firstVisit = useGame((s) => s.firstVisit)
  const [draft, setDraft] = useState('')
  const ready = !active && progress >= 100
  const go = () => {
    if (!ready) return
    const n = draft.trim().slice(0, 16)
    if (firstVisit && n) useGame.getState().setName(n)
    onStart()
  }
  return (
    <div className="start">
      <div className="start-card">
        <div className="start-sun" />
        <h1>Hannah&rsquo;s Bunny Simulator</h1>
        <p>{firstVisit ? 'A cozy little bunny is waiting for a friend. What will you call them?' : `${name} missed you.`}</p>
        {firstVisit && (
          <input
            className="start-name"
            placeholder="Name your bunny"
            value={draft}
            maxLength={16}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && go()}
          />
        )}
        <button className="start-btn" disabled={!ready} onClick={go}>
          {ready ? (firstVisit ? `Meet ${draft.trim() || 'your bunny'}` : `Visit ${name}`) : `Loading ${Math.round(progress)}%`}
        </button>
        <small>Best with sound on</small>
      </div>
    </div>
  )
}

function welcome(effectiveNight) {
  const g = useGame.getState()
  const w = g.welcome
  const msgs = []
  if (w) {
    if (w.newDay && w.streak > 1) {
      g.change({ bond: Math.min(6, 1 + w.streak) })
      msgs.push([`Day ${w.streak} visit streak! ${g.name} is so happy to see you`, 'big'])
    } else if (w.newDay) {
      g.change({ bond: 1 })
    }
    if (w.awayHours > 2 && (w.hungry || w.thirsty)) {
      msgs.push([`${g.name} got a bit ${w.hungry ? 'hungry' : 'thirsty'} while you were away`])
    }
  }
  if (effectiveNight && g.scene === 'bedroom') msgs.push([`It's late. ${g.name} is feeling sleepy`])
  msgs.forEach(([text, kind], i) => setTimeout(() => useGame.getState().toast(text, kind), 900 + i * 2200))
}

export default function App() {
  const [started, setStarted] = useState(false)
  const [contextLost, setContextLost] = useState(false)
  const scene = useGame((s) => s.scene)
  const settings = useGame((s) => s.settings)
  const nightClock = useGame((s) => s.night)
  const effectiveNight = (settings.lighting === 'night' || (settings.lighting === 'auto' && nightClock)) && scene === 'bedroom'

  useEffect(() => {
    if (!started) return
    const id = setInterval(() => {
      if (!document.hidden) useGame.getState().tick(1)
    }, 1000)
    return () => clearInterval(id)
  }, [started])

  useEffect(() => {
    const onVis = () => setAudioHidden(document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    if (!started) return
    const id = setTimeout(() => preloadBunnyModels(), 4000)
    return () => clearTimeout(id)
  }, [started])

  useEffect(() => {
    const resume = () => initAudio()
    window.addEventListener('pointerdown', resume)
    return () => window.removeEventListener('pointerdown', resume)
  }, [])

  useEffect(() => setAudioMuted(settings.muted), [settings.muted])
  useEffect(() => setVolumes(settings.music, settings.sfx), [settings.music, settings.sfx])
  useEffect(() => {
    document.body.classList.toggle('reduce-motion', settings.reduceMotion)
  }, [settings.reduceMotion])

  useEffect(() => {
    const id = setInterval(() => useGame.getState().setNight(isNightHour()), 60000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    setWorldScene(scene)
    setAudioScene(scene)
  }, [scene])

  useEffect(() => useGame.subscribe((s, prev) => {
    if ((s.levelUp && s.levelUp !== prev.levelUp) || s.celebrate !== prev.celebrate) {
      sfx.levelUp()
      fx.burst('confetti', _v.copy(world.bunny.pos).setY(0.5), 70)
      fx.burst('heart', world.bunny.head, 10)
    }
  }), [])

  const start = () => {
    initAudio()
    world.started = true
    setStarted(true)
    welcome(effectiveNight)
  }

  return (
    <SceneErrorBoundary>
      <Canvas
        key={settings.lowPower ? 'low' : 'high'}
        shadows={!settings.lowPower}
        dpr={settings.lowPower ? 1 : [1, 2]}
        camera={{ position: [0, 0.92, 2.0], fov: 40, near: 0.05, far: 120 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          const el = gl.domElement
          el.addEventListener('webglcontextlost', (e) => {
            e.preventDefault()
            setContextLost(true)
          })
          el.addEventListener('webglcontextrestored', () => {
            setContextLost(false)
          })
        }}
      >
        <color attach="background" args={[scene === 'bedroom' ? (effectiveNight ? '#120c18' : '#2b1a12') : '#ffd9b0']} />
        <Suspense fallback={null}>
          <Scene effectiveNight={effectiveNight} />
        </Suspense>
        <OrbitControls
          makeDefault
          enablePan={false}
          target={[0, 0.28, 0.15]}
          minDistance={0.85}
          maxDistance={4.0}
          minPolarAngle={Math.PI / 5}
          maxPolarAngle={Math.PI / 2.15}
          enableDamping
          dampingFactor={0.08}
          rotateSpeed={0.6}
        />
        <CameraRig />
        {!settings.lowPower && (
          <EffectComposer multisampling={0}>
            <Bloom mipmapBlur intensity={effectiveNight ? 0.55 : 0.36} luminanceThreshold={0.92} luminanceSmoothing={0.28} />
            <Vignette offset={0.28} darkness={effectiveNight ? 0.62 : 0.42} />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          </EffectComposer>
        )}
      </Canvas>
      {contextLost && (
        <div className="start">
          <div className="start-card">
            <h1>Waking graphics back up&hellip;</h1>
            <p>Your browser paused the 3D view while in the background.</p>
            <button className="start-btn" onClick={() => window.location.reload()}>Resume</button>
          </div>
        </div>
      )}
      {started ? <UI /> : <StartScreen onStart={start} />}
    </SceneErrorBoundary>
  )
}
