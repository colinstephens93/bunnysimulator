import * as THREE from 'three'

// Accessories are modelled in the bunny's rest-pose space, then parented to a
// bone so they follow the animation.
export function buildAccessories(bones, fit) {
  const std = (color, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.6, sheen: 0.6, sheenColor: new THREE.Color('#ffffff'), ...extra })
  const out = {}
  const place = (id, group) => {
    const { bone: boneName, pos, rot } = fit[id]
    const bone = bones[boneName]
    if (!bone) return
    group.position.set(...pos)
    group.rotation.set(...rot)
    group.visible = false
    group.traverse((o) => { if (o.isMesh) o.castShadow = true })
    bone.attach(group)
    out[id] = group
  }

  // Ribbon bow by the left ear.
  const bow = new THREE.Group()
  const pink = std('#ff6f9f')
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), pink)
    loop.scale.set(0.034, 0.022, 0.012)
    loop.position.set(side * 0.03, 0, 0)
    loop.rotation.z = side * 0.35
    bow.add(loop)
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.035, 0.006), pink)
    tail.position.set(side * 0.012, -0.022, 0)
    tail.rotation.z = side * 0.4
    bow.add(tail)
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 10), std('#ff4f86'))
  bow.add(knot)
  place('bow', bow)

  // Flower crown.
  const crown = new THREE.Group()
  const vine = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.009, 8, 40), std('#6fae5a'))
  vine.rotation.x = Math.PI / 2
  crown.add(vine)
  const petals = ['#ffb3c9', '#fff3a0', '#ffffff', '#c9b3ff', '#ffc48a']
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2
    const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.019, 1), std(petals[i % petals.length]))
    f.position.set(Math.cos(a) * 0.1, 0.008, Math.sin(a) * 0.1)
    f.scale.set(1, 0.7, 1)
    crown.add(f)
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), std('#ffcf4a'))
    c.position.set(Math.cos(a) * 0.1, 0.022, Math.sin(a) * 0.1)
    crown.add(c)
  }
  place('crown', crown)

  // Party hat.
  const hat = new THREE.Group()
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.13, 24), std('#7bdff2'))
  hat.add(cone)
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.006, 8, 24), std('#ff7eb3'))
  stripe.rotation.x = Math.PI / 2
  stripe.position.y = -0.02
  hat.add(stripe)
  const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.018, 2), std('#ffd166'))
  pom.position.y = 0.07
  hat.add(pom)
  place('hat', hat)

  // Knitted scarf.
  const scarf = new THREE.Group()
  const red = std('#e8615a', { roughness: 0.95 })
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.032, 10, 32), red)
  ring.rotation.x = Math.PI / 2
  ring.scale.set(1, 1.05, 1)
  scarf.add(ring)
  const end = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.07, 4, 8), red)
  end.position.set(0.06, -0.05, 0.11)
  end.rotation.set(0.3, 0, 0.25)
  scarf.add(end)
  const fringe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.02, 10), std('#fff1e0'))
  fringe.position.set(0.075, -0.1, 0.125)
  fringe.rotation.set(0.3, 0, 0.25)
  scarf.add(fringe)
  place('scarf', scarf)

  return out
}
