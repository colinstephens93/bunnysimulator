import * as THREE from 'three'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { buildAccessories } from './accessories'

// Make this bunny's own copy of the loaded model: fur materials it can tint
// when the coat gets scruffy, rosy cheeks, and the accessories, each fitted
// to the chosen design.
export function prepareBunny(gltf, design) {
  const model = skeletonClone(gltf.scene)
  model.rotation.y = Math.PI // the GLB faces -Z; turn it toward the camera
  const bones = {}
  const furMats = []
  model.traverse((o) => {
    if (o.isBone || o.name === 'Eye_L' || o.name === 'Eye_R') bones[o.name] = o
    if (o.isMesh) {
      o.castShadow = true
      o.receiveShadow = true
      const list = Array.isArray(o.material) ? o.material : [o.material]
      const next = list.map((m) => {
        if (m.name.startsWith('Fur')) {
          const base = m.color.clone()
          if (m.name === 'Fur_Cream') base.lerp(new THREE.Color(0.95, 0.72, 0.45), 0.25)
          const pm = new THREE.MeshPhysicalMaterial({
            name: m.name,
            color: base.clone(),
            roughness: 0.9,
            sheen: 1,
            sheenRoughness: 0.5,
            sheenColor: new THREE.Color('#fff3df'),
            side: THREE.DoubleSide
          })
          pm.userData.base = base
          furMats.push(pm)
          return pm
        }
        const c = m.clone()
        if (m.name === 'Pink') c.roughness = 0.55
        return c
      })
      o.material = Array.isArray(o.material) ? next : next[0]
    }
  })

  // Rosy cheeks that fade in when the bunny is happy.
  model.updateMatrixWorld(true)
  const blushMat = new THREE.MeshBasicMaterial({ color: '#ff7f9f', transparent: true, opacity: 0, depthWrite: false })
  for (const side of ['L', 'R']) {
    const eye = bones[`Eye_${side}`]
    if (!eye || !bones.Head) continue
    const p = eye.getWorldPosition(new THREE.Vector3())
    const sx = Math.sign(p.x) || 1
    p.add(new THREE.Vector3(sx * design.blush[0], design.blush[1], design.blush[2]))
    const center = bones.Head.getWorldPosition(new THREE.Vector3())
    const out = p.clone().sub(center).setY(0).normalize()
    p.addScaledVector(out, 0.006)
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.022, 20), blushMat)
    m.position.copy(p)
    m.lookAt(p.clone().add(out))
    m.renderOrder = 2
    bones.Head.attach(m)
  }
  const accessories = buildAccessories(bones, design.accessories)
  return { model, bones, furMats, blushMat, accessories }
}
