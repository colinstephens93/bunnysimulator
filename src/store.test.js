import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

// The store reads saved progress once, when it is first imported, so each
// test sets up storage and then imports a fresh copy.
function fakeStorage(entries = {}) {
  const data = new Map(Object.entries(entries))
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    data
  }
}

const SAVE_KEY = 'hannahsBunny.save'

async function loadStore(entries) {
  const storage = fakeStorage(entries)
  vi.stubGlobal('localStorage', storage)
  vi.resetModules()
  const mod = await import('./store')
  return { ...mod, storage }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const save = (extra = {}) => JSON.stringify({
  needs: { food: 60, water: 61, clean: 62, joy: 63, bond: 40 },
  name: 'Clover',
  savedAt: Date.now(),
  ...extra
})

describe('loading progress', () => {
  it('starts fresh on a first visit', async () => {
    const { useGame } = await loadStore({})
    expect(useGame.getState().firstVisit).toBe(true)
    expect(useGame.getState().name).toBe('Bun')
  })

  it('loads the current save', async () => {
    const { useGame } = await loadStore({ [SAVE_KEY]: save() })
    const st = useGame.getState()
    expect(st.firstVisit).toBe(false)
    expect(st.name).toBe('Clover')
    expect(st.needs.bond).toBe(40)
  })

  it('still loads a save made under the old name', async () => {
    const { useGame } = await loadStore({ 'goldenHourBunny.v2': save() })
    expect(useGame.getState().name).toBe('Clover')
  })

  it('still loads a save from the very first version', async () => {
    const { useGame } = await loadStore({ goldenHourBunny: JSON.stringify({ hunger: 10, name: 'Pip' }) })
    expect(useGame.getState().name).toBe('Pip')
    expect(useGame.getState().needs.food).toBe(90)
  })

  it('prefers the newest save when several exist', async () => {
    const { useGame } = await loadStore({
      [SAVE_KEY]: save({ name: 'New' }),
      'goldenHourBunny.v2': save({ name: 'Old' })
    })
    expect(useGame.getState().name).toBe('New')
  })

  it('starts fresh if the save is corrupt', async () => {
    const { useGame } = await loadStore({ [SAVE_KEY]: '{not json' })
    expect(useGame.getState().firstVisit).toBe(true)
  })
})

describe('saving progress', () => {
  it('writes to the new key and leaves old saves untouched', async () => {
    const old = save({ name: 'Old' })
    const { useGame, storage } = await loadStore({ 'goldenHourBunny.v2': old })
    useGame.getState().setName('Hazel')
    vi.advanceTimersByTime(2000)
    expect(JSON.parse(storage.getItem(SAVE_KEY)).name).toBe('Hazel')
    expect(storage.getItem('goldenHourBunny.v2')).toBe(old)
  })
})

describe('game actions', () => {
  it('announces a bond level-up with what it unlocked', async () => {
    const { useGame } = await loadStore({ [SAVE_KEY]: save({ needs: { bond: 14 } }) })
    useGame.getState().change({ bond: 2 })
    const st = useGame.getState()
    expect(st.levelUp).toBe(2)
    expect(st.toasts.at(-1).text).toMatch(/Bond level 2!.*Wave.*Ribbon bow/)
  })

  it('rewards a completed daily goal', async () => {
    const { useGame } = await loadStore({})
    const st = useGame.getState()
    const [kind] = Object.keys(st.daily.goals)
    const before = st.needs.bond
    useGame.getState().progress(kind, 1000)
    expect(useGame.getState().needs.bond).toBeGreaterThan(before)
    expect(useGame.getState().celebrate).toBe(1)
  })

  it('swaps head accessories but keeps the scarf', async () => {
    const { useGame } = await loadStore({})
    const { wear } = useGame.getState()
    wear('scarf'); wear('bow'); wear('crown')
    expect(useGame.getState().wardrobe).toEqual({ head: 'crown', neck: 'scarf' })
    wear('crown')
    expect(useGame.getState().wardrobe.head).toBeNull()
  })
})
