import { describe, expect, it } from 'vitest'
import {
  DEVELOPMENT_FILTER_MENU_GUTTER,
  DEVELOPMENT_FILTER_MENU_WIDTH,
  DEVELOPMENT_FILTER_NONE,
  DEVELOPMENT_FILTER_SEARCH_FROM,
  DEVELOPMENT_FILTER_WORDS,
  developmentFilterIsStale,
  developmentFilterMenu,
  developmentFilterMenuRows,
  developmentFilterMenuPlace,
  developmentFilterRowName,
  developmentFilterOptions,
  developmentFilterPress,
  developmentFilterStartIndex,
  developmentFilterStep,
  readDevelopmentFilterParam,
  writeDevelopmentFilterParam,
  type DevelopmentFilterRecord,
} from './developmentFilterMenu'

const inDev = (id: string, name: string | null, n = 1): DevelopmentFilterRecord[] => Array.from({ length: n }, () => ({ development: { id, name } }))
const loose = (n: number): DevelopmentFilterRecord[] => Array.from({ length: n }, (_, i) => (i % 2 ? { development: null } : {}))

/** A board like today's: one real development, one ZZ test one, and most bids in none. */
const SMALL = [...inDev('zz', 'ZZ Test development'), ...inDev('harlow', 'Harlow Ranch', 11), ...loose(187)]
/** A board with enough developments for the search box. */
const NAMES = ['Tallgrass Estates', 'Cedar Bend Lofts', 'Harlow Ranch', 'Quarry Hill', 'Old Mill Row', 'Sagemoor Phase 2', 'Ridgeway Flats', 'Larkspur Crossing']
const LONG = [...NAMES.flatMap((name, i) => inDev(`d${i}`, name, i + 1)), ...loose(5)]

describe('developmentFilterOptions', () => {
  it('lists each development once, by name, with a ZZ test development after the rest', () => {
    const records = [...inDev('zz', 'zz walk'), ...inDev('q', 'Quarry Hill', 2), ...inDev('c', 'cedar Bend'), ...inDev('h', ' Harlow Ranch '), ...loose(3)]
    expect(developmentFilterOptions(records)).toEqual([
      { id: 'c', name: 'cedar Bend' },
      { id: 'h', name: 'Harlow Ranch' },
      { id: 'q', name: 'Quarry Hill' },
      { id: 'zz', name: 'zz walk' },
    ])
  })

  it('reads a development with no name as a dash, and a board with none as an empty list', () => {
    expect(developmentFilterOptions(inDev('x', null))).toEqual([{ id: 'x', name: '—' }])
    expect(developmentFilterOptions(loose(4))).toEqual([])
  })
})

describe('developmentFilterMenu', () => {
  it('counts every row from the board: all of it, each development, and the ones with none', () => {
    const menu = developmentFilterMenu({ records: SMALL, filter: '' })
    expect(menu.all).toEqual({ kind: 'all', value: '', label: 'All developments', count: 199, picked: true, test: false })
    expect(menu.developments).toEqual([
      { kind: 'development', value: 'harlow', label: 'Harlow Ranch', count: 11, picked: false, test: false },
      { kind: 'development', value: 'zz', label: 'ZZ Test development', count: 1, picked: false, test: true },
    ])
    expect(menu.none).toEqual({ kind: 'none', value: DEVELOPMENT_FILTER_NONE, label: 'No development set', count: 187, picked: false, test: false })
    expect(menu.all.count).toBe(menu.none.count + menu.developments.reduce((sum, r) => sum + r.count, 0))
  })

  it('ticks the picked row and no other', () => {
    const one = developmentFilterMenuRows(developmentFilterMenu({ records: SMALL, filter: 'harlow' }))
    expect(one.filter((r) => r.picked).map((r) => r.label)).toEqual(['Harlow Ranch'])
    const none = developmentFilterMenuRows(developmentFilterMenu({ records: SMALL, filter: DEVELOPMENT_FILTER_NONE }))
    expect(none.filter((r) => r.picked).map((r) => r.label)).toEqual(['No development set'])
  })

  it('offers the door to the picked development, and to none when none is picked', () => {
    expect(developmentFilterMenu({ records: SMALL, filter: 'harlow' }).open).toEqual({ id: 'harlow', name: 'Harlow Ranch', label: 'Open Harlow Ranch' })
    expect(developmentFilterMenu({ records: SMALL, filter: '' }).open).toBeNull()
    expect(developmentFilterMenu({ records: SMALL, filter: DEVELOPMENT_FILTER_NONE }).open).toBeNull()
    expect(developmentFilterMenu({ records: SMALL, filter: 'gone' }).open).toBeNull()
  })

  it('offers Manage developments only to someone who may open it', () => {
    expect(developmentFilterMenu({ records: SMALL, filter: '' }).manage).toBe(false)
    expect(developmentFilterMenu({ records: SMALL, filter: '', canManage: true }).manage).toBe(true)
  })

  it('draws no search box under eight developments, and ignores a search there', () => {
    const menu = developmentFilterMenu({ records: SMALL, filter: '', query: 'quarry' })
    expect(menu.searchBox).toBe(false)
    expect(menu.developments).toHaveLength(2)
    expect(menu.noMatch).toBeNull()
  })

  it('draws the search box from eight, and the search hides developments alone', () => {
    expect(NAMES).toHaveLength(DEVELOPMENT_FILTER_SEARCH_FROM)
    const menu = developmentFilterMenu({ records: LONG, filter: '', query: ' RANCH ' })
    expect(menu.searchBox).toBe(true)
    expect(menu.developments.map((r) => r.label)).toEqual(['Harlow Ranch'])
    expect(developmentFilterMenuRows(menu).map((r) => r.kind)).toEqual(['all', 'development', 'none'])
    expect(menu.noMatch).toBeNull()
  })

  it('holds its counts still under a search, and says so when the search leaves no development', () => {
    const menu = developmentFilterMenu({ records: LONG, filter: '', query: 'zebra' })
    expect(menu.developments).toEqual([])
    expect(menu.noMatch).toEqual({ main: 'No developments match ‘zebra’.', next: 'Clear the search', tail: '' })
    expect(menu.all.count).toBe(LONG.length)
    expect(menu.none.count).toBe(5)
  })
})

describe('developmentFilterStartIndex and developmentFilterStep', () => {
  const rows = developmentFilterMenuRows(developmentFilterMenu({ records: SMALL, filter: 'zz' }))

  it('opens on the picked row, or on the first when the search hides it', () => {
    expect(developmentFilterStartIndex(rows)).toBe(2)
    const hidden = developmentFilterMenuRows(developmentFilterMenu({ records: LONG, filter: 'd0', query: 'cedar' }))
    expect(developmentFilterStartIndex(hidden)).toBe(0)
  })

  it('moves one row for an arrow and stops at each end', () => {
    expect(developmentFilterStep(0, 'ArrowDown', 4)).toBe(1)
    expect(developmentFilterStep(3, 'ArrowDown', 4)).toBe(3)
    expect(developmentFilterStep(2, 'ArrowUp', 4)).toBe(1)
    expect(developmentFilterStep(0, 'ArrowUp', 4)).toBe(0)
    expect(developmentFilterStep(-1, 'ArrowDown', 4)).toBe(0)
  })

  it('jumps to the ends for Home and End, and leaves every other key alone', () => {
    expect(developmentFilterStep(2, 'Home', 4)).toBe(0)
    expect(developmentFilterStep(1, 'End', 4)).toBe(3)
    expect(developmentFilterStep(1, 'Enter', 4)).toBeNull()
    expect(developmentFilterStep(1, 'a', 4)).toBeNull()
    expect(developmentFilterStep(0, 'ArrowDown', 0)).toBeNull()
  })
})

describe('developmentFilterPress', () => {
  const options = developmentFilterOptions(SMALL)

  it('is the grey house alone when nothing is picked', () => {
    expect(developmentFilterPress('', options)).toEqual({ on: false, hollow: false, label: '', name: 'Filter by development', clearName: null })
  })

  it('reads the development, with an × that shows every record again', () => {
    expect(developmentFilterPress('harlow', options)).toEqual({ on: true, hollow: false, label: 'Harlow Ranch', name: 'Filter by development: Harlow Ranch', clearName: 'Show all developments' })
  })

  it('draws the hollow house for the records with no development, short on a narrow line', () => {
    expect(developmentFilterPress(DEVELOPMENT_FILTER_NONE, options)).toEqual({ on: true, hollow: true, label: 'No development set', name: 'Filter by development: No development set', clearName: 'Show all developments' })
    const narrow = developmentFilterPress(DEVELOPMENT_FILTER_NONE, options, { narrow: true })
    expect(narrow.label).toBe('None set')
    expect(narrow.name).toBe('Filter by development: No development set')
  })

  it('keeps a development its whole name on a narrow line: only the no-development words shorten', () => {
    expect(developmentFilterPress('harlow', options, { narrow: true }).label).toBe('Harlow Ranch')
  })

  it('still reads as a filter when the pick is not among the options, so it can be cleared', () => {
    const press = developmentFilterPress('gone', options)
    expect(press.on).toBe(true)
    expect(press.label).toBe(DEVELOPMENT_FILTER_WORDS.unknown)
    expect(press.clearName).toBe('Show all developments')
  })
})

describe('developmentFilterIsStale', () => {
  const options = developmentFilterOptions(SMALL)

  it('is true only for a development the board does not hold', () => {
    expect(developmentFilterIsStale('gone', options)).toBe(true)
    expect(developmentFilterIsStale('harlow', options)).toBe(false)
    expect(developmentFilterIsStale('', options)).toBe(false)
    expect(developmentFilterIsStale(DEVELOPMENT_FILTER_NONE, [])).toBe(false)
  })
})

describe('developmentFilterRowName', () => {
  it('names a row with its count, one or many', () => {
    const menu = developmentFilterMenu({ records: SMALL, filter: '' })
    const noun = { one: 'bid', many: 'bids' }
    expect(developmentFilterRowName(menu.all, noun)).toBe('All developments, 199 bids')
    expect(developmentFilterRowName(menu.developments[1]!, noun)).toBe('ZZ Test development, 1 bid')
    expect(developmentFilterRowName(menu.none, { one: 'job', many: 'jobs' })).toBe('No development set, 187 jobs')
  })
})

describe('developmentFilterMenuPlace', () => {
  const W = DEVELOPMENT_FILTER_MENU_WIDTH
  const G = DEVELOPMENT_FILTER_MENU_GUTTER

  it('hangs from the press’s left edge while the menu fits on the screen', () => {
    expect(developmentFilterMenuPlace({ pressLeft: 300, pressRight: 336, viewportWidth: 1000, phone: false })).toEqual({ left: 0, width: W })
    expect(developmentFilterMenuPlace({ pressLeft: 1000 - G - W, pressRight: 1000 - G - W + 36, viewportWidth: 1000, phone: false })).toEqual({ left: 0, width: W })
  })

  it('hangs from the right edge when the left would run off the screen', () => {
    expect(developmentFilterMenuPlace({ pressLeft: 900, pressRight: 936, viewportWidth: 1000, phone: false })).toEqual({ right: 0, width: W })
  })

  it('is slid onto the screen when neither edge fits', () => {
    const place = developmentFilterMenuPlace({ pressLeft: 200, pressRight: 236, viewportWidth: 420, phone: false })
    expect(place).toEqual({ left: 420 - G - W - 200, width: W })
  })

  it('is as wide as a phone’s screen less its gutters, wherever the press sits', () => {
    expect(developmentFilterMenuPlace({ pressLeft: 16, pressRight: 52, viewportWidth: 375, phone: true })).toEqual({ left: G - 16, width: 375 - G * 2 })
    expect(developmentFilterMenuPlace({ pressLeft: 180, pressRight: 334, viewportWidth: 375, phone: true })).toEqual({ left: G - 180, width: 375 - G * 2 })
  })

  it('never draws wider than a narrow desk window', () => {
    expect(developmentFilterMenuPlace({ pressLeft: 20, pressRight: 56, viewportWidth: 280, phone: false })).toEqual({ left: G - 20, width: 280 - G * 2 })
  })
})

describe('the pick in the address', () => {
  it('reads the pick, and nothing when the address carries none', () => {
    expect(readDevelopmentFilterParam(new URLSearchParams('tab=bid-board&development=harlow'))).toBe('harlow')
    expect(readDevelopmentFilterParam(new URLSearchParams('development=no-development'))).toBe(DEVELOPMENT_FILTER_NONE)
    expect(readDevelopmentFilterParam(new URLSearchParams('tab=bid-board'))).toBe('')
    expect(readDevelopmentFilterParam(new URLSearchParams('development=%20'))).toBe('')
  })

  it('writes the pick beside what the address already holds, and takes it out when the filter is off', () => {
    const before = new URLSearchParams('tab=bid-board')
    const on = writeDevelopmentFilterParam(before, 'harlow')
    expect(on.toString()).toBe('tab=bid-board&development=harlow')
    expect(before.toString()).toBe('tab=bid-board')
    expect(writeDevelopmentFilterParam(on, DEVELOPMENT_FILTER_NONE).toString()).toBe('tab=bid-board&development=no-development')
    expect(writeDevelopmentFilterParam(on, '').toString()).toBe('tab=bid-board')
  })

  it('round-trips', () => {
    for (const filter of ['', 'harlow', DEVELOPMENT_FILTER_NONE]) {
      expect(readDevelopmentFilterParam(writeDevelopmentFilterParam(new URLSearchParams('q=1'), filter))).toBe(filter)
    }
  })
})
