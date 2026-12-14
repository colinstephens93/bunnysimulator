import { describe, it, expect } from 'vitest'
import { setMorph, updateBlink } from './expression'

describe('morph target adapter', () => {
  it('sets and clamps valid morph targets cleanly', () => {
    const mesh = {
      morphTargetDictionary: { Blink_L: 0, Nose_Twitch: 1 },
      morphTargetInfluences: [0, 0]
    }
    expect(setMorph(mesh, 'Blink_L', 0.75)).toBe(true)
    expect(mesh.morphTargetInfluences[0]).toBeCloseTo(0.75)
    expect(setMorph(mesh, 'Nose_Twitch', 1.8)).toBe(true)
    expect(mesh.morphTargetInfluences[1]).toBe(1)
    expect(setMorph(mesh, 'Blink_L', -0.4)).toBe(true)
    expect(mesh.morphTargetInfluences[0]).toBe(0)
    expect(setMorph(mesh, 'DoesNotExist', 0.5)).toBe(false)
    expect(setMorph(null, 'Blink_L', 0.5)).toBe(false)
  })
})

describe('natural blink controller', () => {
  it('stays open before nextBlink, peaks near 1 during blink, and closes back to 0', () => {
    const s = { blinkPhase: 0, blinkDur: 0.2, blinkDoubleLeft: 0, nextBlink: 1.0 }
    expect(updateBlink(s, 0.5, 0.016, false, false)).toBe(0)
    // Trigger blink at t=1.0 and step across duration
    let peak = 0
    for (let i = 0; i < 16; i++) {
      const v = updateBlink(s, 1.0 + i * 0.02, 0.02, false, false)
      peak = Math.max(peak, v)
    }
    expect(peak).toBeGreaterThan(0.9)
    expect(s.blinkPhase).toBe(0)
    expect(s.nextBlink).toBeGreaterThan(1.0)
  })
})
