import { create } from 'zustand'
import {
  clamp, bondLevel, BOND_LEVELS, GOAL_POOL, dayKey, newDaily as dailyFor, isNightHour as nightAt,
  DEFAULT_NEEDS, applyAwayDecay, tickDelta, applyDelta, nextVisit, migrateLegacySave, advanceGoal, moodOf
} from './rules'

export { clamp, bondLevel, BOND_LEVELS, GOAL_POOL, moodOf }

// Where progress is saved in the browser. Earlier versions of the game (when
// it was called "Golden Hour Bunny") used the older keys. They are still read,
// newest first, so nobody loses their bunny, but only SAVE_KEY is written.
// The old entries are left in place, which makes rolling back to an older
// version of the game safe.
export const SAVE_KEY = 'hannahsBunny.save'
export const OLD_SAVE_KEY = 'goldenHourBunny.v2' // same format as SAVE_KEY
export const LEGACY_SAVE_KEY = 'goldenHourBunny' // first version: different format

export const TRICKS = [
  { id: 'come', label: 'Come', level: 1 },
  { id: 'sit', label: 'Sit up', level: 1 },
  { id: 'wave', label: 'Wave', level: 2 },
  { id: 'binky', label: 'Binky', level: 3 },
  { id: 'twirl', label: 'Twirl', level: 4 }
]

// Accessories unlock with bond level. Head items are exclusive; neck is its own slot.
export const ACCESSORIES = [
  { id: 'bow', label: 'Ribbon bow', slot: 'head', level: 2 },
  { id: 'scarf', label: 'Cozy scarf', slot: 'neck', level: 3 },
  { id: 'crown', label: 'Flower crown', slot: 'head', level: 4 },
  { id: 'hat', label: 'Party hat', slot: 'head', level: 5 }
]

const todayKey = () => dayKey(new Date())
const yesterdayKey = () => dayKey(new Date(Date.now() - 864e5))
const newDaily = () => dailyFor(todayKey())

export const TREATS = [
  { id: 'carrot', label: 'Carrot', food: 8, joy: 12 },
  { id: 'strawberry', label: 'Strawberry', food: 5, joy: 20, line: 'Strawberry! {n}\'s favourite' },
  { id: 'parsley', label: 'Parsley', food: 14, joy: 8, line: 'Fresh parsley, very healthy' },
  { id: 'banana', label: 'Banana', food: 6, joy: 16, line: 'A sweet little banana slice' }
]

export const isNightHour = (d = new Date()) => nightAt(d)

const SETTINGS_KEY = 'hannahsBunny.settings'
const prefersReducedMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
function loadSettings() {
  const def = { muted: false, music: 0.7, sfx: 0.8, haptics: true, reduceMotion: prefersReducedMotion, lowPower: false, bunnyModel: 'lifelike', lighting: 'auto' }
  try { return { ...def, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') } } catch (e) { return def }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem(OLD_SAVE_KEY)
    if (raw) return JSON.parse(raw)
    const old = localStorage.getItem(LEGACY_SAVE_KEY)
    if (old) return migrateLegacySave(JSON.parse(old), Date.now())
  } catch (e) { /* storage blocked or corrupt: start fresh */ }
  return null
}

function initialState() {
  const saved = loadSaved()
  if (!saved) {
    return {
      needs: { ...DEFAULT_NEEDS }, name: 'Bun', firstVisit: true, daily: newDaily(), wardrobe: { head: null, neck: null },
      visit: { last: todayKey(), streak: 1 }, welcome: null
    }
  }
  const before = { ...DEFAULT_NEEDS, ...saved.needs }
  const awaySec = Math.max(0, (Date.now() - (saved.savedAt || Date.now())) / 1000)
  const needs = applyAwayDecay(before, awaySec)
  const daily = saved.daily && saved.daily.date === todayKey() ? saved.daily : newDaily()
  const { visit, newDay } = nextVisit(saved.visit, todayKey(), yesterdayKey())
  const welcome = {
    awayHours: awaySec / 3600,
    newDay,
    streak: visit.streak,
    hungry: before.food - needs.food > 8 || needs.food < 35,
    thirsty: before.water - needs.water > 8 || needs.water < 35
  }
  return {
    needs,
    name: saved.name || 'Bun',
    firstVisit: false,
    daily,
    wardrobe: { head: null, neck: null, ...saved.wardrobe },
    visit,
    welcome
  }
}

const init = initialState()
let toastId = 0

export const useGame = create((set, get) => ({
  needs: init.needs,
  name: init.name,
  firstVisit: init.firstVisit,
  hint: init.firstVisit ? 'pet' : null,
  scene: 'bedroom',
  tool: 'pet',
  settings: loadSettings(),
  treatKind: 'carrot',
  photo: null,
  night: isNightHour(),
  visit: init.visit,
  welcome: init.welcome,
  toasts: [],
  items: [],
  bubble: null, // transient bunny state shown above its head: 'melting' | 'tired' | null
  levelUp: 0,
  celebrate: 0,
  daily: init.daily,
  wardrobe: init.wardrobe,

  change: (delta) => {
    const prev = get().needs
    const needs = applyDelta(prev, delta)
    const before = bondLevel(prev.bond)
    const after = bondLevel(needs.bond)
    set({ needs })
    if (after > before) {
      set({ levelUp: after })
      const unlocked = [...TRICKS, ...ACCESSORIES].filter(t => t.level === after).map(t => t.label)
      get().toast(`Bond level ${after}!${unlocked.length ? ` Unlocked: ${unlocked.join(', ')}` : ''}`, 'big')
    }
  },

  tick: (dt) => {
    get().change(tickDelta(get().needs, dt, get().night))
  },

  toast: (text, kind = 'info') => {
    const id = ++toastId
    set(s => ({ toasts: [...s.toasts.filter(t => t.text !== text).slice(-2), { id, text, kind }] }))
    setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), kind === 'big' ? 3600 : 2600)
  },

  addItem: (item) => {
    const id = ++toastId
    set(s => ({ items: [...s.items, { id, ...item }] }))
    return id
  },
  removeItem: (id) => set(s => ({ items: s.items.filter(i => i.id !== id) })),

  // Advance a daily goal ('pet', 'boop', 'fetch', ...).
  progress: (kind, n = 1) => {
    let daily = get().daily
    if (daily.date !== todayKey()) daily = newDaily()
    const r = advanceGoal(daily, kind, n)
    if (!r) { if (daily !== get().daily) set({ daily }); return }
    set({ daily: r.daily })
    if (r.completed) {
      get().change({ bond: 3, joy: 8 })
      set(s => ({ celebrate: s.celebrate + 1 }))
      if (r.allDone) {
        get().change({ bond: 5 })
        get().toast('All daily goals done! See you tomorrow', 'big')
      } else {
        get().toast(`Goal complete: ${r.goal.label}`, 'big')
      }
    }
  },

  wear: (id) => {
    const acc = ACCESSORIES.find(a => a.id === id)
    if (!acc) return
    const w = get().wardrobe
    set({ wardrobe: { ...w, [acc.slot]: w[acc.slot] === id ? null : id } })
  },

  setTool: (tool) => set({ tool }),
  setSetting: (key, value) => {
    const settings = { ...get().settings, [key]: value }
    set({ settings })
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)) } catch (e) { /* ignore */ }
  },
  setTreatKind: (treatKind) => set({ treatKind }),
  setNight: (night) => { if (get().night !== night) set({ night }) },
  setScene: (scene) => set({ scene, items: [] }),
  setName: (name) => set({ name }),
  setHint: (hint) => set({ hint }),
  setBubble: (bubble) => { if (get().bubble !== bubble) set({ bubble }) }
}))

// Persist (throttled) whenever needs or name change.
let saveTimer = null
useGame.subscribe(() => {
  if (saveTimer) return
  saveTimer = setTimeout(() => {
    saveTimer = null
    const { needs, name, daily, wardrobe, visit } = useGame.getState()
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ needs, name, daily, wardrobe, visit, savedAt: Date.now() }))
    } catch (e) { /* ignore quota / private mode */ }
  }, 1500)
})
