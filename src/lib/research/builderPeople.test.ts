import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import {
  DEFAULT_PERSON_SORT,
  PERSON_PAGE_FOOT,
  contactLinesOf,
  filesForNames,
  filesForWords,
  peopleDrawnWords,
  peopleFound,
  PERSON_KEY_MIN, peopleOf,
  peopleOfOurs,
  peopleOursCounts,
  personBidsWords,
  personFilesWords,
  personNamedWords,
  pressPersonSort,
  sortPeople,
  type ContactLine,
} from './builderPeople'
import type { BuilderRow } from './permitBuilders'

const line = (over: Partial<ContactLine> & Pick<ContactLine, 'key' | 'contact'>): ContactLine => ({ permits: 1, open: 0, last_permit_on: '2026-11-01', declared: null, declared_permits: 0, cities: ['Austin'], ...over })
const builder = (over: Partial<BuilderRow> & Pick<BuilderRow, 'key'>): BuilderRow => ({ name: null, sample_contact: null, kind: null, mark: null, mark_reason: null, mark_by_name: null, mark_at: null, permits: 1, open: 0, last_permit_on: null, plumber: null, plumber_jobs: 0, bids: 0, won: 0, last_bid_on: null, ...over })

const LINES: ContactLine[] = [
  line({ key: 'sablecreekconstruction', contact: 'Dana Whitlock, Sable Creek Construction', permits: 6, open: 4, last_permit_on: '2026-12-02', declared: 600000, declared_permits: 3 }),
  line({ key: 'haldencommercial', contact: 'DANA WHITLOCK, Halden Commercial', permits: 3, open: 1, last_permit_on: '2026-11-13', declared: 300000, declared_permits: 1, cities: ['San Antonio'] }),
  line({ key: 'juniperridgepartners', contact: 'Dana Whitlock, Juniper Ridge Partners', permits: 2, open: 2, last_permit_on: '2026-11-29' }),
  line({ key: 'haldencommercial', contact: 'Halden Commercial Group, Omar Reyes', permits: 4, open: 0, declared: 100000, declared_permits: 2, cities: ['San Antonio'] }),
  // One name alone is the builder itself, on the Companies side, and still counts in the whole.
  line({ key: 'tallpinedevelopment', contact: 'Tall Pine Development', permits: 5, open: 5, declared: 1000000, declared_permits: 5 }),
  line({ key: 'richardkenly', contact: 'Richard Kenly', permits: 2 }),
  // A line of one company split by its own commas names no person.
  line({ key: 'synergyconstruction', contact: 'Synergy Construction, LLC', permits: 3 }),
]
const BUILDERS: BuilderRow[] = [
  builder({ key: 'sablecreekconstruction', sample_contact: 'Dana Whitlock, Sable Creek Construction' }),
  builder({ key: 'haldencommercial', name: 'Halden Commercial Group', bids: 4, won: 1 }),
  builder({ key: 'juniperridgepartners', sample_contact: 'Dana Whitlock, Juniper Ridge Partners' }),
]
const SHARES = new Map([['haldencommercial', { ours: true }]])
const people = () => peopleOf(LINES, BUILDERS, SHARES)

describe('contactLinesOf', () => {
  it('reads the lines of the one value', () => {
    expect(contactLinesOf({ lines: [{ key: 'a', contact: ' Ada Brook, Brookline Build ', permits: 3, open: 2, last_permit_on: '2026-12-03', declared: 100000.5, declared_permits: 2, cities: ['Elm City', 'Fern City'] }] })).toEqual([
      { key: 'a', contact: 'Ada Brook, Brookline Build', permits: 3, open: 2, last_permit_on: '2026-12-03', declared: 100000.5, declared_permits: 2, cities: ['Elm City', 'Fern City'] },
    ])
  })
  it('drops what is not a line, and reads a blank and a zero as nothing', () => {
    expect(contactLinesOf(null)).toEqual([])
    expect(contactLinesOf({ lines: 'no' })).toEqual([])
    expect(contactLinesOf({ lines: [null, 3, { contact: 'No key' }, { key: 'b', contact: '  ', permits: '2', declared: 0, cities: null }] })).toEqual([{ key: 'b', contact: null, permits: 2, open: 0, last_permit_on: null, declared: null, declared_permits: 0, cities: [] }])
  })
})

describe('peopleOf', () => {
  it('folds a person over every company and every spelling, the most permits first', () => {
    const list = people()
    expect(list.map((p) => `${p.name}:${p.permits}/${p.open}`)).toEqual(['Dana Whitlock:11/7', 'Omar Reyes:4/0'])
    const dana = list[0]
    expect(dana?.key).toBe('danawhitlock')
    expect(dana?.lastPermitOn).toBe('2026-12-02')
    expect(dana?.declared).toBe(900000)
    expect(dana?.cities).toEqual(['Austin', 'San Antonio'])
    expect(dana?.companies.map((c) => `${c.name}:${c.permits}/${c.open}:${c.ours ? 'ours' : 'not'}:${c.bids}`)).toEqual(['Sable Creek Construction:6/4:not:0', 'Halden Commercial Group:3/1:ours:4', 'Juniper Ridge Partners:2/2:not:0'])
  })
  it('counts a name a person folded into a company under that company (punch list #465, step 6)', () => {
    const lines = [line({ key: 'sablecreek', contact: 'Dana Whitlock, Sable Creek Construction', permits: 3, open: 1 }), line({ key: 'sccbuilders', contact: 'Dana Whitlock, SCC Builders', permits: 2, open: 1 })]
    const apart = peopleOf(lines, [builder({ key: 'sablecreek', name: 'Sable Creek Construction' }), builder({ key: 'sccbuilders', name: 'SCC Builders' })], new Map())
    expect(apart[0]?.companies.map((c) => `${c.key}:${c.permits}`)).toEqual(['sablecreek:3', 'sccbuilders:2'])
    const one = peopleOf(lines, [builder({ key: 'sablecreek', name: 'Sable Creek Construction', keys: ['sablecreek', 'sccbuilders'] })], new Map([['sablecreek', { ours: true }]]))
    expect(one[0]?.companies.map((c) => `${c.key}:${c.name}:${c.permits}/${c.open}:${c.ours}`)).toEqual(['sablecreek:Sable Creek Construction:5/2:true'])
  })

  it('leaves a name that stands alone on its line to the Companies side', () => {
    expect(people().some((p) => p.name === 'Richard Kenly' || p.name === 'Tall Pine Development' || p.name.startsWith('Synergy'))).toBe(false)
  })
  it('a name of one or two letters is not a person: an initial or a suffix stays on the Companies side (finding 989)', () => {
    const lines = [
      line({ key: 'a', contact: 'J, Alder Homes', permits: 5 }),
      line({ key: 'b', contact: 'J, Birch Builders', permits: 4 }),
      line({ key: 'c', contact: 'J., Cedar Custom Homes', permits: 3 }),
      line({ key: 'd', contact: 'LP, Dune Development', permits: 2 }),
      line({ key: 'e', contact: 'Ann Lee, Elm Street Homes', permits: 1 }),
    ]
    const list = peopleOf(lines, [], new Map())
    expect(list.map((p) => p.name)).toEqual(['Ann Lee'])
    // The share still reads against every line, the ones with no person counted.
    expect(list[0]?.permitsShare).toBeCloseTo(1 / 15)
    expect(PERSON_KEY_MIN).toBe(3)
  })
  it('reads a person behind the company as the person', () => {
    expect(people()[1]).toMatchObject({ name: 'Omar Reyes', key: 'omarreyes', ours: true })
  })
  it('cuts each share out of every line read, the lone names counted', () => {
    const dana = people()[0]
    // 25 permits and 2,000,000 dollars on the lines.
    expect(dana?.permitsShare).toBeCloseTo(11 / 25)
    expect(dana?.dollarsShare).toBeCloseTo(900000 / 2000000)
  })
  it('gives a person whose permits declare nothing no dollars and no share of them', () => {
    const list = peopleOf([line({ key: 'k', contact: 'Ada Brook, Brookline Build', permits: 2 }), line({ key: 'j', contact: 'Jo Lake, Lakeside Homes', declared: 5000, declared_permits: 1 })], [], new Map())
    expect(list[0]).toMatchObject({ name: 'Ada Brook', declared: null, dollarsShare: null, ours: false })
    expect(list[0]?.companies[0]?.name).toBe('Brookline Build')
    expect(list[1]?.dollarsShare).toBe(1)
  })
  it('is ours when a company the person files for is ours', () => {
    expect(people().map((p) => p.ours)).toEqual([true, true])
    expect(peopleOf(LINES, BUILDERS, new Map()).map((p) => p.ours)).toEqual([false, false])
  })
})

describe('the chips and the search', () => {
  it('finds a person by name or by a company', () => {
    expect(peopleFound(people(), 'omar').map((p) => p.name)).toEqual(['Omar Reyes'])
    expect(peopleFound(people(), 'JUNIPER').map((p) => p.name)).toEqual(['Dana Whitlock'])
    expect(peopleFound(people(), '  ')).toHaveLength(2)
  })
  it('narrows to ours or not ours yet, and counts each', () => {
    const list = peopleOf(LINES, BUILDERS, new Map([['juniperridgepartners', { ours: true }]]))
    expect(peopleOfOurs(list, 'ours').map((p) => p.name)).toEqual(['Dana Whitlock'])
    expect(peopleOfOurs(list, 'not_ours').map((p) => p.name)).toEqual(['Omar Reyes'])
    expect(peopleOursCounts(list)).toEqual({ everyone: 2, ours: 1, not_ours: 1 })
  })
  it('says how many are drawn', () => {
    expect(plainSentence(peopleDrawnWords(10, 1347))).toBe('10 drawn here of 1,347 people')
    expect(plainSentence(peopleDrawnWords(1, 1))).toBe('1 drawn here of 1 person')
  })
})

describe('files for, and our bids', () => {
  it('names the one company, or counts them with the first two under', () => {
    const [dana, omar] = people()
    expect(filesForWords(omar!)).toBe('Halden Commercial Group')
    expect(filesForNames(omar!)).toBeNull()
    expect(filesForWords(dana!)).toBe('3 companies')
    expect(filesForNames(dana!)).toBe('Sable Creek Construction, Halden Commercial Group and 1 more')
  })
  it('says our bids with the companies', () => {
    const [dana, omar] = people()
    expect(personBidsWords(omar!)).toBe('4 priced, 1 won')
    expect(personBidsWords(dana!)).toBe('4 with Halden Commercial Group')
    expect(personBidsWords({ companies: [] })).toBe('never')
  })
})

describe('sorting', () => {
  it('opens on the dollars, and a press turns a lit heading round', () => {
    expect(DEFAULT_PERSON_SORT).toEqual({ by: 'dollars', down: true })
    expect(pressPersonSort(DEFAULT_PERSON_SORT, 'dollars')).toEqual({ by: 'dollars', down: false })
    expect(pressPersonSort(DEFAULT_PERSON_SORT, 'name')).toEqual({ by: 'name', down: false })
    expect(pressPersonSort(DEFAULT_PERSON_SORT, 'files')).toEqual({ by: 'files', down: true })
  })
  it('sorts on any column, a person with no dollars last either way', () => {
    const list = peopleOf([...LINES, line({ key: 'k', contact: 'Ada Brook, Brookline Build', permits: 20, open: 9 })], BUILDERS, SHARES)
    const names = (by: Parameters<typeof pressPersonSort>[1], down: boolean) => sortPeople(list, { by, down }).map((p) => p.name)
    expect(names('dollars', true)).toEqual(['Dana Whitlock', 'Omar Reyes', 'Ada Brook'])
    expect(names('dollars', false)).toEqual(['Omar Reyes', 'Dana Whitlock', 'Ada Brook'])
    expect(names('permits', true)).toEqual(['Ada Brook', 'Dana Whitlock', 'Omar Reyes'])
    expect(names('open', false)).toEqual(['Omar Reyes', 'Dana Whitlock', 'Ada Brook'])
    expect(names('name', false)).toEqual(['Ada Brook', 'Dana Whitlock', 'Omar Reyes'])
    expect(names('files', true)).toEqual(['Dana Whitlock', 'Ada Brook', 'Omar Reyes'])
    expect(names('bids', true)).toEqual(['Dana Whitlock', 'Omar Reyes', 'Ada Brook'])
  })
})

describe("a person's page", () => {
  it('says how many companies and how many permits', () => {
    const [dana, omar] = people()
    expect(personFilesWords(dana!)).toBe('Files permits for 3 companies')
    expect(personFilesWords(omar!)).toBe('Files permits for 1 company')
    expect(plainSentence(personNamedWords(dana!))).toBe('named on 11 commercial permits in the last year, 7 of them with no plumber yet')
    expect(plainSentence(personNamedWords({ permits: 1, open: 0 }))).toBe('named on 1 commercial permit in the last year, 0 of them with no plumber yet')
  })
  it('says the page holds only what the permits say', () => {
    expect(PERSON_PAGE_FOOT).toContain('Nothing about a private person is looked up.')
  })
})
