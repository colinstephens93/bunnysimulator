import { describe, it, expect } from 'vitest'
import { chooseWeightedIdle } from './behaviour'

describe('autonomous idle weighting', () => {
  it('penalizes repeating the previous idle habit', () => {
    const candidates = [
      { id: 'sniff', weight: 2 },
      { id: 'groom', weight: 2 }
    ]
    // With lastKind='sniff', sniff gets 0.3 vs groom 2.0 -> rand=0.5 picks groom
    expect(chooseWeightedIdle(candidates, 'sniff', () => 0.5)).toBe('groom')
    // With lastKind='groom', groom gets 0.3 vs sniff 2.0 -> rand=0.5 picks sniff
    expect(chooseWeightedIdle(candidates, 'groom', () => 0.5)).toBe('sniff')
  })

  it('always returns a valid candidate across boundary random values', () => {
    const candidates = [
      { id: 'curiousLook', weight: 1.5 },
      { id: 'loaf', weight: 3.0 },
      { id: 'wander', weight: 1.0 }
    ]
    expect(chooseWeightedIdle(candidates, null, () => 0)).toBe('curiousLook')
    expect(chooseWeightedIdle(candidates, null, () => 0.9999)).toBe('wander')
  })
})
