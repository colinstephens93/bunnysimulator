// Pure game rules: no React, no storage, no clock reads. Everything here takes
// its inputs as arguments so it can be unit tested (see rules.test.js).

export const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v))

// Bond thresholds for levels 1..5. Tricks unlock as the bond grows.
export const BOND_LEVELS = [0, 15, 35, 60, 85]
export const bondLevel = (bond) => {
  let lvl = 1
  BOND_LEVELS.forEach((t, i) => { if (bond >= t) lvl = i + 1 })
  return lvl
}

// Three daily goals are picked from this pool each day.
export const GOAL_POOL = [
  { id: 'pet', label: 'Give 30 gentle strokes', target: 30 },
  { id: 'boop', label: 'Boop the nose 3 times', target: 3 },
  { id: 'fetch', label: 'Play fetch 5 times', target: 5 },
  { id: 'treat', label: 'Share 3 carrot treats', target: 3 },
  { id: 'brush', label: 'Brush 20 strokes', target: 20 },
  { id: 'trick', label: 'Practise 3 tricks', target: 3 },
  { id: 'meal', label: 'Serve 2 meals or drinks', target: 2 }
]

export const dayKey = (d) => d.toDateString()

// The same date always gives the same three goals.
export function newDaily(date) {
  let h = 0
  for (const c of date) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const pool = [...GOAL_POOL]
  const goals = {}
  for (let i = 0; i < 3; i++) {
    h = (h * 1103515245 + 12345) >>> 0
    const [g] = pool.splice(h % pool.length, 1)
    goals[g.id] = 0
  }
  return { date, goals, allDone: false }
}

export const isNightHour = (d) => d.getHours() >= 21 || d.getHours() < 6

// Per-second need changes. All needs are "higher is better".
export const DECAY = { food: -0.1, water: -0.13, clean: -0.04, joy: -0.12 }
export const DEFAULT_NEEDS = { food: 75, water: 75, clean: 80, joy: 55, bond: 20 }

// While away, needs fall at 6% of the normal speed, counting at most 8 hours,
// and never pull a need below 30. In practice a full need reaches the floor of
// 30 after about 3 hours away (food), 2.5 hours (water and joy) or 8 hours
// (coat), so a bunny left overnight comes back hungry but never in crisis.
export const AWAY_SPEED = 0.06
export const AWAY_CAP_SEC = 8 * 3600
export const AWAY_FLOOR = 30

export function applyAwayDecay(needs, awaySec) {
  const away = Math.min(AWAY_CAP_SEC, Math.max(0, awaySec)) * AWAY_SPEED
  const out = { ...needs }
  for (const k of Object.keys(DECAY)) {
    out[k] = Math.max(Math.min(out[k], AWAY_FLOOR), out[k] + DECAY[k] * away)
  }
  return out
}

// One second (or dt seconds) of live play. Neglect doubles joy loss and slowly
// erodes the bond; night halves joy loss.
export function tickDelta(needs, dt, night) {
  const neglected = needs.food < 20 || needs.water < 20 || needs.clean < 15
  return {
    food: DECAY.food * dt,
    water: DECAY.water * dt,
    clean: DECAY.clean * dt,
    joy: DECAY.joy * dt * (neglected ? 2 : 1) * (night ? 0.5 : 1),
    bond: neglected ? -0.03 * dt : 0
  }
}

export function applyDelta(needs, delta) {
  const out = { ...needs }
  for (const k in delta) out[k] = clamp(needs[k] + delta[k])
  return out
}

// Consecutive-day visit streak.
export function nextVisit(prev, today, yesterday) {
  const p = prev || { last: null, streak: 0 }
  if (p.last === today) return { visit: p, newDay: false }
  return { visit: { last: today, streak: p.last === yesterday ? p.streak + 1 : 1 }, newDay: true }
}

// Saves from the very first version stored the opposite of today's needs
// (hunger instead of food, and so on).
export function migrateLegacySave(d, now) {
  return {
    needs: {
      food: clamp(100 - (d.hunger ?? 30)),
      water: clamp(100 - (d.thirst ?? 25)),
      clean: clamp(d.cleanliness ?? 70),
      joy: clamp(d.comfort ?? 50),
      bond: clamp(d.bond ?? 20)
    },
    name: d.name || 'Bun',
    savedAt: now
  }
}

// Advance one daily goal. Returns null when nothing changes, otherwise the new
// daily record plus whether this call completed the goal and/or the whole day.
export function advanceGoal(daily, kind, n = 1) {
  if (!(kind in daily.goals)) return null
  const goal = GOAL_POOL.find(g => g.id === kind)
  const before = daily.goals[kind]
  if (before >= goal.target) return null
  const now = Math.min(goal.target, before + n)
  let next = { ...daily, goals: { ...daily.goals, [kind]: now } }
  const completed = now >= goal.target
  const all = GOAL_POOL.filter(g => g.id in next.goals).every(g => next.goals[g.id] >= g.target)
  const allDone = completed && all && !daily.allDone
  if (allDone) next = { ...next, allDone: true }
  return { daily: next, goal, completed, allDone }
}

export function moodOf(needs) {
  if (needs.food < 25) return 'Hungry'
  if (needs.water < 25) return 'Thirsty'
  if (needs.clean < 20) return 'Scruffy'
  if (needs.joy > 85) return 'Blissful'
  if (needs.joy > 60) return 'Happy'
  if (needs.joy > 35) return 'Content'
  return 'Wants attention'
}
