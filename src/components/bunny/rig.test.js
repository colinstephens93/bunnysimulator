import { describe, it, expect } from 'vitest'
import { angleDiff, lerpAngle } from './rig'

describe('angles', () => {
  it('turns the short way round', () => {
    expect(angleDiff(0.1, -0.1)).toBeCloseTo(-0.2)
    expect(angleDiff(3, -3)).toBeCloseTo(2 * Math.PI - 6)
    expect(angleDiff(-3, 3)).toBeCloseTo(6 - 2 * Math.PI)
  })
  it('works for angles beyond a full turn', () => {
    expect(angleDiff(0, 4 * Math.PI + 0.5)).toBeCloseTo(0.5)
    expect(angleDiff(10 * Math.PI, 0.5)).toBeCloseTo(0.5)
  })
  it('lerps along the short way', () => {
    expect(lerpAngle(3, -3, 0.5)).toBeCloseTo(Math.PI)
    expect(lerpAngle(1, 2, 0)).toBe(1)
    expect(lerpAngle(1, 2, 1)).toBeCloseTo(2)
  })
})
