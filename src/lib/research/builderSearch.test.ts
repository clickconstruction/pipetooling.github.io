import { describe, expect, it } from 'vitest'
import { DOOR_GROUP_LABELS, plainViewer, searchDoors, type Door } from '../search/doors'
import { builderDoors, builderSearchRows, builderWhereWords, canSearchBuilders, type BuilderSearchRow } from './builderSearch'
import { builderProfileHref } from './permitsLink'

// Every company here is made up.
const ROWS: BuilderSearchRow[] = builderSearchRows([
  { key: 'ridgewaybuilders', name: null, sample_contact: 'Dana Whitlock, Ridgeway Builders', permits: 12, cities: ['San Antonio', 'Austin'] },
  { key: 'ridgewayhomes', name: 'Ridgeway Homes', sample_contact: 'Lee Marsh, RIDGEWAY HOMES LLC', permits: 40, cities: ['Austin'] },
  { key: 'haldencommercial', name: null, sample_contact: 'Halden Commercial', permits: 1, cities: [] },
  { key: '  ', name: 'No key', sample_contact: null, permits: 3, cities: ['Seguin'] },
])

const page: Door = { id: 'page:/prospects?tab=permits', kind: 'page', label: 'Permits', where: 'Prospects · Permits', words: ['permits', 'builders'], to: '/prospects?tab=permits', gate: () => true }

describe('builders in the search (punch list #465)', () => {
  it('keeps a row by its key, named as Builders names it, and drops one with no key', () => {
    expect(ROWS).toEqual([
      { key: 'ridgewaybuilders', name: 'Ridgeway Builders', permits: 12, cities: ['Austin', 'San Antonio'] },
      { key: 'ridgewayhomes', name: 'Ridgeway Homes', permits: 40, cities: ['Austin'] },
      { key: 'haldencommercial', name: 'Halden Commercial', permits: 1, cities: [] },
    ])
  })

  it('says where a builder is: its count and its cities', () => {
    expect(builderWhereWords(ROWS[0]!)).toBe('Permits · Builders · 12 permits in Austin and San Antonio')
    expect(builderWhereWords(ROWS[1]!)).toBe('Permits · Builders · 40 permits in Austin')
    expect(builderWhereWords(ROWS[2]!)).toBe('Permits · Builders · 1 permit')
    expect(builderWhereWords({ permits: 1234, cities: ['Austin', 'San Antonio', 'Seguin'] })).toBe('Permits · Builders · 1,234 permits in Austin, San Antonio and Seguin')
  })

  it('makes one door a builder, the larger book first, each opening the profile on its own address', () => {
    const doors = builderDoors(ROWS)
    expect(doors.map((d) => d.id)).toEqual(['builder:ridgewayhomes', 'builder:ridgewaybuilders', 'builder:haldencommercial'])
    expect(doors[0]).toMatchObject({ kind: 'builder', label: 'Ridgeway Homes', to: builderProfileHref('ridgewayhomes') })
    expect(doors[0]!.to).toBe('/prospects?tab=permits&view=builders&builder=ridgewayhomes')
  })

  it('is found by its name under its own group, and by nothing every builder shares', () => {
    const doors = [page, ...builderDoors(ROWS)]
    const groups = searchDoors('ridgeway', doors)
    expect(groups.map((g) => g.label)).toEqual([DOOR_GROUP_LABELS.builder])
    // Two names tie on the word: the shorter label first, the search's own tie rule.
    expect(groups[0]!.doors.map((d) => d.label)).toEqual(['Ridgeway Homes', 'Ridgeway Builders'])
    // A second word narrows.
    expect(searchDoors('ridgeway build', doors)[0]!.doors.map((d) => d.label)).toEqual(['Ridgeway Builders'])
    // The feed's own key finds it too, so a name typed with no space still lands.
    expect(searchDoors('haldencom', doors)[0]!.doors.map((d) => d.label)).toEqual(['Halden Commercial'])
    // *permits* and a city are on every builder's line: they find the page, or nothing, and no builder.
    for (const typed of ['permits', 'austin', 'san antonio']) {
      expect(searchDoors(typed, doors).flatMap((g) => g.doors).some((d) => d.kind === 'builder')).toBe(false)
    }
    // *builders* finds the page first, and under it only a company with the word in its name.
    const typed = searchDoors('builders', doors)
    expect(typed.map((g) => g.key)).toEqual(['page', 'builder'])
    expect(typed[1]!.doors.map((d) => d.label)).toEqual(['Ridgeway Builders'])
  })

  it('opens for the office and an estimator, as Permits does, and for no field role', () => {
    const door = builderDoors(ROWS)[0]!
    for (const role of ['dev', 'master_technician', 'assistant', 'controller', 'estimator'] as const) {
      expect(canSearchBuilders(role)).toBe(true)
      expect(door.gate(plainViewer(role))).toBe(true)
    }
    for (const role of ['helpers', 'subcontractor', 'primary', 'superintendent'] as const) {
      expect(canSearchBuilders(role)).toBe(false)
      expect(door.gate(plainViewer(role))).toBe(false)
    }
    expect(canSearchBuilders(null)).toBe(false)
  })
})
