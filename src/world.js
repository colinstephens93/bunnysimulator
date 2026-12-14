import * as THREE from 'three'
import { useGame } from './store'

// Play-area limits for each scene (bunny + toys stay inside these).
export const BOUNDS = {
  bedroom: { minX: -1.45, maxX: 1.45, minZ: -0.75, maxZ: 1.2 },
  garden: { minX: -2.4, maxX: 2.4, minZ: -2.0, maxZ: 1.5 }
}

// Mutable, per-frame shared state. Lives outside React so the render loop can
// read/write it without triggering re-renders.
export const world = {
  scene: 'bedroom',
  bounds: BOUNDS.bedroom,
  bunny: {
    pos: new THREE.Vector3(0, 0, 0.15),
    yaw: 0,
    head: new THREE.Vector3(0, 0.45, 0.15),
    // What the main bunny is doing right now; companions react to this.
    state: 'idle', clip: 'Idle', petting: false, upset: false, spinning: false,
    hopY: 0
  },
  // Visible 3D treat held near the bunny's mouth while hand-feeding.
  handTreat: {
    active: false,
    treat: 'carrot',
    progress: 0, // 0 = full treat, 1 = fully nibbled away
    pos: new THREE.Vector3(),
    yaw: 0
  },
  ball: {
    active: false,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    y: 0,
    vy: 0,
    radius: 0.075
  },
  petting: false,
  holdCamera: false,
  resetCamera: false,
  photoRequest: false,
  lastTap: null,
  gesture: null,
  started: false,
  controls: null,
  commands: []
}

export function sendCommand(cmd) {
  world.commands.push(cmd)
}

// Solid things on the play surface (per scene), as circles on the ground.
export const OBSTACLES = {
  bedroom: [{ x: 1.0, z: -0.5, r: 0.2 }], // duck plush
  garden: []
}

export function clampToBounds(v, margin = 0) {
  const b = world.bounds
  v.x = THREE.MathUtils.clamp(v.x, b.minX + margin, b.maxX - margin)
  v.z = THREE.MathUtils.clamp(v.z, b.minZ + margin, b.maxZ - margin)
  for (const o of OBSTACLES[world.scene] || []) {
    const dx = v.x - o.x
    const dz = v.z - o.z
    const d = Math.hypot(dx, dz)
    const min = o.r + margin * 0.5
    if (d < min) {
      const k = d > 1e-4 ? min / d : 1
      v.x = o.x + (d > 1e-4 ? dx * k : min)
      v.z = o.z + (d > 1e-4 ? dz * k : 0)
    }
  }
  return v
}

export function setScene(scene) {
  world.scene = scene
  world.bounds = BOUNDS[scene]
  clampToBounds(world.bunny.pos, 0.2)
  world.ball.active = false
}

// Start a tap/swipe gesture on the play surface or the ball. The window
// pointerup handler in App decides whether it was a tap or a fling.
export function startGesture(e, onBall) {
  const tool = useGame.getState().tool
  world.gesture = { x: e.clientX, y: e.clientY, t: performance.now(), point: e.point.clone(), onBall }
  // Hold the camera still while swiping the ball around.
  if (tool === 'toy' || onBall) world.holdCamera = true
}
