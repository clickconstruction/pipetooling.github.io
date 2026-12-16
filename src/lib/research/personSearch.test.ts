import { describe, expect, it } from 'vitest'
import { DOOR_GROUP_LABELS, plainViewer, searchDoors, type Door } from '../search/doors'
import type { ContactLine } from './builderPeople'
import { builderDoors } from './builderSearch'
import { personDoors, personSearchRows, personWhereWords } from './personSearch'

// Every person and company here is made up.
const line = (over: Partial<ContactLine> & Pick<ContactLine, 'key' | 'contact'>): ContactLine => ({ permits: 1, open: 0, last_permit_on: '2026-11-01', declared: null, declared_permits: 0, cities: ['Austin'], ...over })
const ROWS = personSearchRows([
  line({ key: 'sablecreekconstruction', contact: 'Dana Whitlock, Sable Creek Construction', permits: 6 }),
  line({ key: 'haldencommercialgroup', contact: 'DANA WHITLOCK, Halden Commercial Group', permits: 3 }),
  line({ key: 'haldencommercialgroup', contact: 'Halden Commercial Group, Omar Reyes', permits: 1234 }),
  line({ key: 'tallpinedevelopment', contact: 'Tall Pine Development', permits: 9 }),
  line({ key: 'richardkenly', contact: 'Richard Kenly', permits: 2 }),
])
const page: Door = { id: 'page:/prospects?tab=permits', kind: 'page', label: 'Permits', where: 'Prospects · Permits', words: ['permits', 'people'], to: '/prospects?tab=permits', gate: () => true }

describe('people in the search (punch list #465, way in 4)', () => {
  it('keeps the People side\'s own people, each with the companies on their lines', () => {
    expect(ROWS).toEqual([
      { key: 'omarreyes', name: 'Omar Reyes', permits: 1234, companies: ['Halden Commercial Group'], companyKeys: ['haldencommercialgroup'] },
      { key: 'danawhitlock', name: 'Dana Whitlock', permits: 9, companies: ['Sable Creek Construction', 'Halden Commercial Group'], companyKeys: ['sablecreekconstruction', 'haldencommercialgroup'] },
    ])
  })

  it('says where a person is: their count and who they file for', () => {
    expect(personWhereWords(ROWS[0]!)).toBe('Permits · People · 1,234 permits, files for Halden Commercial Group')
    expect(personWhereWords(ROWS[1]!)).toBe('Permits · People · 9 permits, files for 2 companies')
    expect(personWhereWords({ permits: 1, companies: [] })).toBe('Permits · People · 1 permit')
  })

  it('makes one door a person, the most permits first, each opening the person\'s own page', () => {
    const doors = personDoors([...ROWS].reverse())
    expect(doors.map((d) => d.id)).toEqual(['person:omarreyes', 'person:danawhitlock'])
    expect(doors[1]).toMatchObject({ kind: 'builder', label: 'Dana Whitlock', to: '/prospects?tab=permits&view=builders&who=people&person=danawhitlock' })
  })

  it('is found by the name alone, beside the companies, and by nothing every person shares', () => {
    const companies = builderDoors([{ key: 'whitlockhomes', name: 'Whitlock Homes', permits: 40, cities: ['Austin'] }])
    const doors = [page, ...companies, ...personDoors(ROWS)]
    const groups = searchDoors('whitlock', doors)
    expect(groups.map((g) => g.label)).toEqual([DOOR_GROUP_LABELS.builder])
    expect(groups[0]!.doors.map((d) => d.id).sort()).toEqual(['builder:whitlockhomes', 'person:danawhitlock'])
    expect(searchDoors('omar', doors)[0]!.doors.map((d) => d.label)).toEqual(['Omar Reyes'])
    // A name typed with no space still lands, by the key.
    expect(searchDoors('danawhit', doors)[0]!.doors.map((d) => d.label)).toEqual(['Dana Whitlock'])
    // The where line is not matched: a company's name, *permits* and *people* find no person.
    for (const typed of ['halden', 'sable creek', 'permits', 'people']) {
      expect(searchDoors(typed, doors).flatMap((g) => g.doors).some((d) => d.id.startsWith('person:'))).toBe(false)
    }
  })

  it('opens for the office and an estimator, as Permits does, and for no field role', () => {
    const door = personDoors(ROWS)[0]!
    for (const role of ['dev', 'master_technician', 'assistant', 'controller', 'estimator'] as const) expect(door.gate(plainViewer(role))).toBe(true)
    for (const role of ['helpers', 'subcontractor', 'primary', 'superintendent'] as const) expect(door.gate(plainViewer(role))).toBe(false)
  })
})
