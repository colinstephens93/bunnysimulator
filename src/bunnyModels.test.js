import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const REQUIRED_JOINTS = [
  'Root', 'Spine', 'Chest', 'Neck', 'Head', 'Jaw',
  'Ear_L', 'Ear_Tip_L', 'Ear_R', 'Ear_Tip_R',
  'Leg_FL_Upper', 'Leg_FL', 'Leg_FR_Upper', 'Leg_FR',
  'Leg_BL_Upper', 'Leg_BL', 'Leg_BR_Upper', 'Leg_BR', 'Tail'
]
const CORE_CLIPS = ['Idle', 'Walk', 'Run', 'Sit', 'Wave', 'Yes', 'No', 'Jump']

function parseGlb(relPath) {
  const buf = fs.readFileSync(path.resolve(process.cwd(), relPath))
  const chunkLen = buf.readUInt32LE(12)
  return JSON.parse(buf.toString('utf8', 20, 20 + chunkLen))
}

describe('bunny GLB asset contracts', () => {
  it('lifelike bunny GLB includes 19 compatible joints, UVs, PBR textures, morph targets, and core clips', () => {
    const gltf = parseGlb('public/bunny-lifelike.glb')
    const nodes = gltf.nodes || []
    const joints = (gltf.skins?.[0]?.joints || []).map((j) => nodes[j]?.name)
    for (const req of REQUIRED_JOINTS) expect(joints).toContain(req)

    const bodyPrim = gltf.meshes[0].primitives[0]
    expect(bodyPrim.attributes).toHaveProperty('TEXCOORD_0')
    expect(bodyPrim.targets?.length).toBeGreaterThanOrEqual(6)
    expect((gltf.images || []).length).toBeGreaterThanOrEqual(4)

    const clipNames = (gltf.animations || []).map((a) => a.name)
    for (const clip of CORE_CLIPS) expect(clipNames).toContain(clip)
    expect(clipNames).toContain('Sniff')
    expect(clipNames).toContain('Loaf')
  })

  it('legacy bunny models remain intact and keep their 19-joint skeleton', () => {
    for (const file of ['public/bunny.glb', 'public/bunny-classic.glb']) {
      const gltf = parseGlb(file)
      const nodes = gltf.nodes || []
      const joints = (gltf.skins?.[0]?.joints || []).map((j) => nodes[j]?.name)
      for (const req of REQUIRED_JOINTS) expect(joints).toContain(req)
    }
  })
})
