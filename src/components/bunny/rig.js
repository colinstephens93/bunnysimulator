import * as THREE from 'three'

// The bunny models are authored small; every bunny (main and friends) is drawn
// at this scale.
export const SCALE = 1.25

const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()

// Shortest-way interpolation between two angles (radians).
export const angleDiff = (a, b) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI
  if (d < -Math.PI) d += Math.PI * 2
  return d
}
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

export const lerpAngle = (a, b, t) => a + angleDiff(a, b) * t

// Rotate a bone by an offset expressed in the bunny's own frame (x = side,
// y = up, z = forward), layered on top of whatever the animation set.
export function rotateBoneInBunnyFrame(bone, groupQuat, euler) {
  _q.setFromEuler(euler)
  _q.premultiply(groupQuat).multiply(_q2.copy(groupQuat).invert()) // to world
  bone.parent.getWorldQuaternion(_q2)
  const parentInv = _q2.clone().invert()
  _q.premultiply(parentInv).multiply(_q2) // to parent space
  bone.quaternion.premultiply(_q)
}
