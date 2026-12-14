import { describe, it, expect } from 'vitest'
import {
  clamp, bondLevel, BOND_LEVELS, GOAL_POOL, newDaily, isNightHour, DECAY, applyAwayDecay,
  tickDelta, applyDelta, nextVisit, migrateLegacySave, advanceGoal, moodOf
} from './rules'

const HOUR = 3600

describe('bond levels', () => {
  it('starts at level 1 and reaches level 5', () => {
    expect(bondLevel(0)).toBe(1)
    expect(bondLevel(100)).toBe(5)
  })
  it('changes level exactly at each threshold', () => {
    BOND_LEVELS.forEach((t, i) => {
      expect(bondLevel(t)).toBe(i + 1)
      if (t > 0) expect(bondLevel(t - 0.01)).toBe(i)
    })
  })
})

describe('needs', () => {
  it('clamps to 0..100', () => {
    expect(clamp(-5)).toBe(0)
    expect(clamp(150)).toBe(100)
    expect(clamp(42)).toBe(42)
  })
  it('applyDelta changes only the given needs and stays in range', () => {
    const out = applyDelta({ food: 95, joy: 3, water: 50 }, { food: 10, joy: -10 })
    expect(out).toEqual({ food: 100, joy: 0, water: 50 })
  })
  it('a normal tick lowers needs at the base rates', () => {
    const d = tickDelta({ food: 80, water: 80, clean: 80, joy: 80 }, 1, false)
    expect(d).toEqual({ ...DECAY, bond: 0 })
  })
  it('neglect doubles joy loss and erodes the bond', () => {
    const d = tickDelta({ food: 10, water: 80, clean: 80, joy: 80 }, 1, false)
    expect(d.joy).toBeCloseTo(DECAY.joy * 2)
    expect(d.bond).toBeLessThan(0)
  })
  it('night halves joy loss', () => {
    const d = tickDelta({ food: 80, water: 80, clean: 80, joy: 80 }, 1, true)
    expect(d.joy).toBeCloseTo(DECAY.joy * 0.5)
  })
})

describe('time away', () => {
  const full = { food: 100, water: 100, clean: 100, joy: 100, bond: 50 }
  it('changes nothing for no time away', () => {
    expect(applyAwayDecay(full, 0)).toEqual(full)
  })
  it('falls at 6% of the live speed', () => {
    const out = applyAwayDecay(full, HOUR)
    expect(out.food).toBeCloseTo(100 + DECAY.food * HOUR * 0.06)
  })
  it('brings food, water and joy down to the floor of 30 after a night away', () => {
    const out = applyAwayDecay(full, 8 * HOUR)
    expect([out.food, out.water, out.joy]).toEqual([30, 30, 30])
    expect(out.clean).toBeGreaterThan(30)
  })
  it('stops counting after 8 hours', () => {
    expect(applyAwayDecay(full, 30 * 24 * HOUR)).toEqual(applyAwayDecay(full, 8 * HOUR))
  })
  it('never pulls a need below 30, and never raises one that is already lower', () => {
    const out = applyAwayDecay({ food: 32, water: 20, clean: 31, joy: 30, bond: 50 }, 8 * HOUR)
    expect(out.food).toBe(30)
    expect(out.water).toBe(20)
    expect(out.clean).toBeGreaterThanOrEqual(30)
    expect(out.joy).toBe(30)
  })
  it('leaves the bond alone', () => {
    expect(applyAwayDecay(full, 8 * HOUR).bond).toBe(50)
  })
  it('ignores clocks that went backwards', () => {
    expect(applyAwayDecay(full, -HOUR)).toEqual(full)
  })
})

describe('visit streak', () => {
  it('starts a streak on the first visit', () => {
    expect(nextVisit(undefined, 'Tue', 'Mon')).toEqual({ visit: { last: 'Tue', streak: 1 }, newDay: true })
  })
  it('grows when visiting on consecutive days', () => {
    expect(nextVisit({ last: 'Mon', streak: 4 }, 'Tue', 'Mon').visit.streak).toBe(5)
  })
  it('resets after a missed day', () => {
    expect(nextVisit({ last: 'Sat', streak: 4 }, 'Tue', 'Mon').visit.streak).toBe(1)
  })
  it('does not change on a second visit the same day', () => {
    const prev = { last: 'Tue', streak: 3 }
    expect(nextVisit(prev, 'Tue', 'Mon')).toEqual({ visit: prev, newDay: false })
  })
})

describe('daily goals', () => {
  it('picks three different goals, the same ones for the same date', () => {
    const a = newDaily('Mon Dec 14 2026')
    expect(Object.keys(a.goals)).toHaveLength(3)
    expect(new Set(Object.keys(a.goals)).size).toBe(3)
    for (const id of Object.keys(a.goals)) expect(GOAL_POOL.some(g => g.id === id)).toBe(true)
    expect(newDaily('Mon Dec 14 2026')).toEqual(a)
  })
  it('varies from day to day', () => {
    const sets = new Set()
    for (let d = 1; d <= 14; d++) sets.add(Object.keys(newDaily(`Day ${d}`).goals).sort().join())
    expect(sets.size).toBeGreaterThan(1)
  })

  const daily = { date: 'x', goals: { boop: 0, fetch: 0, meal: 0 }, allDone: false }
  it('ignores goals that are not on today\'s list', () => {
    expect(advanceGoal(daily, 'pet')).toBeNull()
  })
  it('counts progress without completing early', () => {
    const r = advanceGoal(daily, 'boop')
    expect(r.daily.goals.boop).toBe(1)
    expect(r.completed).toBe(false)
    expect(daily.goals.boop).toBe(0) // input untouched
  })
  it('completes at the target and does not count past it', () => {
    const r = advanceGoal({ ...daily, goals: { ...daily.goals, boop: 2 } }, 'boop', 5)
    expect(r.daily.goals.boop).toBe(3)
    expect(r.completed).toBe(true)
    expect(r.allDone).toBe(false)
    expect(advanceGoal(r.daily, 'boop')).toBeNull()
  })
  it('marks the day done when the last goal completes, only once', () => {
    const r = advanceGoal({ ...daily, goals: { boop: 3, fetch: 5, meal: 1 } }, 'meal')
    expect(r.allDone).toBe(true)
    expect(r.daily.allDone).toBe(true)
  })
})

describe('night and mood', () => {
  it('night runs from 9pm to 6am', () => {
    const at = (h) => new Date(2026, 0, 1, h, 30)
    expect([20, 21, 23, 0, 5, 6].map(h => isNightHour(at(h)))).toEqual([false, true, true, true, true, false])
  })
  it('urgent needs come before happiness', () => {
    expect(moodOf({ food: 10, water: 10, clean: 10, joy: 100 })).toBe('Hungry')
    expect(moodOf({ food: 50, water: 10, clean: 10, joy: 100 })).toBe('Thirsty')
    expect(moodOf({ food: 50, water: 50, clean: 10, joy: 100 })).toBe('Scruffy')
    expect(moodOf({ food: 50, water: 50, clean: 50, joy: 90 })).toBe('Blissful')
    expect(moodOf({ food: 50, water: 50, clean: 50, joy: 10 })).toBe('Wants attention')
  })
})

describe('first-version saves', () => {
  it('flips hunger and thirst into food and water', () => {
    const s = migrateLegacySave({ hunger: 20, thirst: 90, cleanliness: 60, comfort: 40, bond: 33, name: 'Clover' }, 123)
    expect(s).toEqual({ needs: { food: 80, water: 10, clean: 60, joy: 40, bond: 33 }, name: 'Clover', savedAt: 123 })
  })
  it('fills in defaults for missing fields', () => {
    expect(migrateLegacySave({}, 0).name).toBe('Bun')
  })
})
