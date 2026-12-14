import * as THREE from 'three'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { buildAccessories } from './accessories'
import { createFurMaterial } from './materials'

let softBlushTexture = null
function getSoftBlushTexture() {
  if (softBlushTexture) return softBlushTexture
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')
  if (!ctx) return null
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30)
  g.addColorStop(0, 'rgba(255, 132, 156, 0.85)')
  g.addColorStop(0.55, 'rgba(255, 132, 156, 0.35)')
  g.addColorStop(1, 'rgba(255, 132, 156, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  softBlushTexture = new THREE.CanvasTexture(c)
  softBlushTexture.colorSpace = THREE.SRGBColorSpace
  return softBlushTexture
}

// Make this bunny's own copy of the loaded model: fur materials it can tint
// when the coat gets scruffy, morph target mesh handle, soft rosy cheeks,
// legacy eye highlights (synced during blinks), and fitted accessories.
export function prepareBunny(gltf, design) {
  const model = skeletonClone(gltf.scene)
  model.rotation.y = Math.PI // the GLB faces -Z; turn it toward the camera
  const bones = {}
  const furMats = []
  const ownedMaterials = []
  const ownedGeometries = []
  const eyeHighlights = []
  let morphMesh = null

  model.traverse((o) => {
    if (o.isBone || o.name === 'Eye_L' || o.name === 'Eye_R') bones[o.name] = o
    if (o.isMesh) {
      o.castShadow = o.material?.name !== 'Whiskers' && o.material?.name !== 'Fur_Tufts'
      o.receiveShadow = o.material?.name !== 'Whiskers' && o.material?.name !== 'Fur_Tufts'
      if (o.morphTargetDictionary && o.morphTargetInfluences && !morphMesh) {
        morphMesh = o
      }
      const list = Array.isArray(o.material) ? o.material : [o.material]
      const next = list.map((m) => {
        if (m.name === 'Eye_Highlight') eyeHighlights.push(o)
        if (m.name.startsWith('Fur')) {
          const pm = createFurMaterial(m, { legacy: design.legacyFur === true })
          furMats.push(pm)
          ownedMaterials.push(pm)
          return pm
        }
        const c = m.clone()
        if (m.name === 'Pink') c.roughness = 0.55
        if (m.name === 'Whiskers') {
          c.transparent = false
          c.depthWrite = true
        }
        ownedMaterials.push(c)
        return c
      })
      o.material = Array.isArray(o.material) ? next : next[0]
    }
  })

  // Rosy cheeks that fade in when the bunny is happy / melting.
  // Lifelike design uses a subtle feathered radial glow instead of a flat disk.
  model.updateMatrixWorld(true)
  const softMap = design.softBlush ? getSoftBlushTexture() : null
  const blushMat = new THREE.MeshBasicMaterial({
    color: design.softBlush ? '#ff9db2' : '#ff7f9f',
    map: softMap,
    transparent: true,
    opacity: 0,
    depthWrite: false
  })
  ownedMaterials.push(blushMat)

  const blushGeo = new THREE.CircleGeometry(design.softBlush ? 0.026 : 0.022, 20)
  ownedGeometries.push(blushGeo)
  for (const side of ['L', 'R']) {
    const eye = bones[`Eye_${side}`]
    if (!eye || !bones.Head) continue
    const p = eye.getWorldPosition(new THREE.Vector3())
    const sx = Math.sign(p.x) || 1
    p.add(new THREE.Vector3(sx * design.blush[0], design.blush[1], design.blush[2]))
    const center = bones.Head.getWorldPosition(new THREE.Vector3())
    const out = p.clone().sub(center).setY(0).normalize()
    p.addScaledVector(out, design.softBlush ? 0.014 : 0.006)
    const m = new THREE.Mesh(blushGeo, blushMat)
    m.position.copy(p)
    m.lookAt(p.clone().add(out))
    m.renderOrder = 2
    bones.Head.attach(m)
  }

  const accessories = buildAccessories(bones, design.accessories)
  for (const id in accessories) {
    accessories[id].traverse((o) => {
      if (o.isMesh) {
        if (o.geometry) ownedGeometries.push(o.geometry)
        if (o.material) ownedMaterials.push(o.material)
      }
    })
  }

  const dispose = () => {
    for (const m of ownedMaterials) m.dispose?.()
    for (const g of ownedGeometries) g.dispose?.()
  }

  return { model, bones, furMats, blushMat, accessories, morphMesh, eyeHighlights, dispose }
}
