import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { ourNameKeys } from '../research/ourNames'
import { nextUpWords, ourPlaceWords, placeByCity, scoreboard } from './scoreboard'
import {
  belowPressWords,
  SCORE_TOP_WITHOUT_US,
  cityChipWords,
  countedWords,
  countsAsPlumbing,
  leftOutOf,
  leftOutWords,
  listShown,
  ourNamesWords,
  parseScoreboardDoc,
  permitsForMeasure,
  reachLineWords,
  scorePermitsOf,
  unnamedCitiesWords,
  withMostForFrom,
} from './scoreboardRead'

// Every company, count and place here is made up.
const TODAY = '2026-12-01'
const ours = ourNameKeys({ names: ['Alder Creek Plumbing'], companyName: null })

// The read's own shape: [city, contact, permit_type, filed_on, applicant, n] and [city, plumber, filed_on, builder_name, contact].
const RAW = {
  permits: [
    ['San Antonio', 'Marlow Mechanical', 'Plumbing General Permit', '2026-11-10', false, 3],
    ['San Antonio', 'Alder Creek Plumbing', 'Plumbing General Permit', '2026-11-12', false, 2],
    ['San Antonio', 'Green Arc Irrigation', 'Plumbing Irrigation Permit', '2026-11-12', false, 9],
    ['San Antonio', 'Marlow Mechanical', 'Plumbing Gas Permit', '2026-11-13', false, 4],
    ['San Antonio', 'Dana Whitlock, Ridgeway Builders', 'Plumbing General Permit', '2026-11-14', true, 5],
    ['San Antonio', null, 'Plumbing General Permit', '2026-11-15', false, 1],
    ['Austin', 'Alder Creek Plumbing', 'Plumbing Permit', '2026-11-20', false, 1],
    ['Austin', 'Juniper Pipe Co', 'Plumbing Permit', '2026-01-05', false, 6],
    ['Seguin', null, 'Residential Plumbing', '2026-11-02', false, 7],
    // Not the shape: read as nothing.
    ['', 'Nobody', 'Plumbing Permit', '2026-11-02', false, 1],
    ['Austin', 'Zero Count', 'Plumbing Permit', '2026-11-02', false, 0],
    'not an entry',
  ],
  jobs: [
    ['San Antonio', 'Marlow Mechanical', '2026-11-01', 'Ridgeway Builders', 'Dana Whitlock, Ridgeway Builders'],
    ['San Antonio', 'Marlow Mechanical', '2026-11-03', null, 'Dana Whitlock, Ridgeway Builders'],
    ['Austin', 'Alder Creek Plumbing', '2026-11-04', null, 'Halden Commercial'],
    ['Austin', null, '2026-11-04', null, 'Nobody Named'],
  ],
}

describe('the Scoreboard\'s read (punch list #466, step 2)', () => {
  it('holds the read\'s two lists, and anything else as nothing', () => {
    const doc = parseScoreboardDoc(RAW)
    expect(doc.permits).toHaveLength(9)
    expect(doc.permits[0]).toEqual({ city: 'San Antonio', contact: 'Marlow Mechanical', permitType: 'Plumbing General Permit', filedOn: '2026-11-10', applicant: false, n: 3 })
    expect(doc.jobs).toHaveLength(4)
    expect(parseScoreboardDoc(null)).toEqual({ permits: [], jobs: [] })
    expect(parseScoreboardDoc('x')).toEqual({ permits: [], jobs: [] })
    expect(parseScoreboardDoc({ permits: 'x', jobs: [[1, 2]] })).toEqual({ permits: [], jobs: [] })
  })

  it('counts a building\'s own plumbing permit, the rule the database reads by', () => {
    // The list of types the bed `permit-skim` and bidSite.test.ts hold.
    const types = [
      'Plumbing General Permit', 'Plumbing Permit', 'Plumbing', 'Commercial Plumbing', 'Residential - Plumbing',
      'Plumbing Irrigation Permit', 'Plumbing Gas Permit', 'Plumbing Sewer Permit', 'Plumbing Backflow Permit',
      'LSR Plumbing Permit', 'Plumbing Completion Permit', 'Plumbing Medical Gas Permit', 'Plumbing MRFPSS Permit',
    ]
    expect(types.map(countsAsPlumbing)).toEqual([true, true, true, true, true, false, false, false, false, false, false, false, false])
    expect(countsAsPlumbing(null)).toBe(true)
    expect(countsAsPlumbing('  ')).toBe(true)
  })

  it('hands the ranking one permit a counted plumbing permit, and leaves the rest out', () => {
    const lists = scorePermitsOf(parseScoreboardDoc(RAW))
    // 3 + 2 general in San Antonio, 1 + 6 in Austin. The sprinkler, the gas, the applicant's and the unnamed are out.
    expect(lists.permits).toHaveLength(12)
    expect(lists.permits.every((p) => !p.commercial && p.builder == null)).toBe(true)
    // A job with no plumber is no job. The builder is the office's name for it, or the company on the permit.
    expect(lists.jobs.map((j) => `${j.city}:${j.plumber}:${j.builder}`)).toEqual([
      'San Antonio:Marlow Mechanical:Ridgeway Builders',
      'San Antonio:Marlow Mechanical:Ridgeway Builders',
      'Austin:Alder Creek Plumbing:Halden Commercial',
    ])
    expect(permitsForMeasure(lists, 'permits')).toBe(lists.permits)
    expect(permitsForMeasure(lists, 'jobs')).toBe(lists.jobs)
  })

  it('ranks the two measures off their own lists, and says what the next place takes in the measure\'s noun', () => {
    const lists = scorePermitsOf(parseScoreboardDoc(RAW))
    const all = scoreboard(lists.permits, { ourKeys: ours, todayYmd: TODAY, measure: 'permits' })
    expect(all.lines.map((l) => `${l.place} ${l.name} ${l.count}`)).toEqual(['1 Juniper Pipe Co 6', '2 Alder Creek Plumbing 3', '2 Marlow Mechanical 3'])
    expect(plainSentence(nextUpWords(all, 'permits'))).toBe('4 more permits passes Juniper Pipe Co, who has 6.')
    const jobs = scoreboard(lists.jobs, { ourKeys: ours, todayYmd: TODAY, measure: 'jobs' })
    expect(jobs.lines.map((l) => `${l.place} ${l.name} ${l.count}`)).toEqual(['1 Marlow Mechanical 2', '2 Alder Creek Plumbing 1'])
    expect(plainSentence(nextUpWords(jobs, 'jobs'))).toBe('2 more jobs passes Marlow Mechanical, who has 2.')
    expect(plainSentence(ourPlaceWords(jobs, 'jobs'))).toBe('of 2 plumbers. 1 job, 33.3% of all of it.')
    const nobody = scoreboard(lists.jobs, { ourKeys: ourNameKeys({ names: [], companyName: null }), todayYmd: TODAY, measure: 'jobs' })
    expect(plainSentence(ourPlaceWords(nobody, 'jobs'))).toBe('No counted job names us. 2 plumbers are on the list.')
    expect(nextUpWords(nobody, 'jobs')).toBe('A job that names us puts us on the list.')
  })

  it('takes whom a plumber works for from the commercial jobs, on the every-permit list', () => {
    const lists = scorePermitsOf(parseScoreboardDoc(RAW))
    const all = scoreboard(lists.permits, { ourKeys: ours, todayYmd: TODAY, measure: 'permits' })
    const jobs = scoreboard(lists.jobs, { ourKeys: ours, todayYmd: TODAY, measure: 'jobs' })
    const filled = withMostForFrom(all, jobs)
    expect(filled.lines.map((l) => `${l.name}:${l.mostFor}`)).toEqual(['Juniper Pipe Co:null', 'Alder Creek Plumbing:Halden Commercial', 'Marlow Mechanical:Ridgeway Builders'])
    // Our row is still our row, and nothing else moved.
    expect(filled.ours).toBe(filled.lines[1])
    expect(filled.total).toBe(all.total)
    expect(filled.nextUp).toEqual(all.nextUp)
  })

  it('counts what a window left out, by why, the first reason that applies', () => {
    const doc = parseScoreboardDoc(RAW)
    expect(leftOutOf(doc, { todayYmd: TODAY, span: 'year' })).toEqual({ kind: 13, applicant: 5, unnamed: 8 })
    expect(leftOutOf(doc, { todayYmd: TODAY, span: 'year', city: 'San Antonio' })).toEqual({ kind: 13, applicant: 5, unnamed: 1 })
    expect(leftOutOf(doc, { todayYmd: TODAY, span: 'month' })).toEqual({ kind: 0, applicant: 0, unnamed: 0 })
    expect(plainSentence(leftOutWords({ kind: 13, applicant: 5, unnamed: 1 }) ?? '')).toBe(
      'Left out: 13 irrigation, gas, sewer and other permits that are not a building\'s plumbing, 5 that carry the building permit\'s own applicant and no plumber and 1 that names nobody.',
    )
    expect(leftOutWords({ kind: 0, applicant: 0, unnamed: 0 })).toBeNull()
  })

  it('says each city\'s place on its chip, and which cities name no plumber', () => {
    const lists = scorePermitsOf(parseScoreboardDoc(RAW))
    const cities = placeByCity(lists.permits, ['San Antonio', 'Austin', 'Seguin'], { ourKeys: ours, todayYmd: TODAY })
    expect(cities.map((c) => plainSentence(cityChipWords(c)))).toEqual(['San Antonio #2 · 2', 'Austin #2 · 1', 'Seguin, no plumber named'])
    expect(plainSentence(cityChipWords({ city: 'Austin', named: true, place: null, plumbers: 4, count: 0 }))).toBe('Austin, not on it yet')
    expect(unnamedCitiesWords(cities)).toBe('Seguin names no plumber on a permit, so it adds nothing.')
    expect(unnamedCitiesWords([...cities, { city: 'San Marcos', named: false, place: null, plumbers: 0, count: 0 }])).toBe('Seguin and San Marcos name no plumber on a permit, so they add nothing.')
    expect(unnamedCitiesWords(cities.slice(0, 2))).toBeNull()
  })

  it('says what is counted, how far back it sees, and the names counted as ours', () => {
    expect(plainSentence(countedWords({ measure: 'permits', total: 4210, cities: 5 }))).toBe('Counted: 4,210 plumbing permits that name a plumber, in the five cities we read, Austin to San Antonio.')
    expect(plainSentence(countedWords({ measure: 'jobs', total: 1, cities: 5 }))).toBe('Counted: 1 commercial job that names a plumber, in the five cities we read, Austin to San Antonio.')
    expect(plainSentence(countedWords({ measure: 'permits', total: 12, cities: 5, city: 'Austin' }))).toBe('Counted: 12 plumbing permits that name a plumber, in Austin.')
    expect(
      reachLineWords(
        [
          { city: 'San Antonio', recordsStartYmd: '2025-01-01' },
          { city: 'Austin', recordsStartYmd: '2026-08-27' },
          { city: 'Seguin', recordsStartYmd: '2026-08-28' },
          { city: 'San Marcos', recordsStartYmd: null },
        ],
        TODAY,
      ),
    ).toBe('Our records do not reach twelve months everywhere yet: Austin since Aug 27 and Seguin since Aug 28.')
    expect(reachLineWords([{ city: 'San Antonio', recordsStartYmd: '2025-01-01' }], TODAY)).toBeNull()
    expect(plainSentence(ourNamesWords(['Alder Creek Plumbing', 'Sam Alder']))).toBe('Counted as ours: Alder Creek Plumbing and Sam Alder.')
    expect(ourNamesWords([])).toBe('No counted permit carries a name that is ours.')
  })

  it('draws the list from first place down to us, or its first twenty-five when no row is ours', () => {
    const lists = scorePermitsOf(parseScoreboardDoc(RAW))
    const all = scoreboard(lists.permits, { ourKeys: ours, todayYmd: TODAY, measure: 'permits' })
    // Ours sorts first on a tie, so one plumber is below us.
    expect(listShown(all, false)).toEqual({ shown: all.lines.slice(0, 2), press: 'Show the 1 plumber below us' })
    expect(listShown(all, true)).toEqual({ shown: all.lines, press: 'Hide the plumbers below us' })
    const many = scoreboard(
      Array.from({ length: 30 }, (_, i) => ({ city: 'Austin', plumber: `Plumber ${String(i).padStart(2, '0')}`, filed_on: '2026-11-10', commercial: false, builder: null })),
      { ourKeys: ours, todayYmd: TODAY },
    )
    expect(listShown(many, false).shown).toHaveLength(SCORE_TOP_WITHOUT_US)
    expect(listShown(many, false).press).toBe('Show all 30 plumbers')
    expect(listShown(many, true)).toEqual({ shown: many.lines, press: 'Show the first 25 only' })
    // A short list, or one that ends on us, needs no press.
    expect(listShown({ ...many, lines: many.lines.slice(0, 5) }, false).press).toBeNull()
    const last = scoreboard(lists.jobs, { ourKeys: ours, todayYmd: TODAY, measure: 'jobs' })
    expect(listShown(last, false)).toEqual({ shown: last.lines, press: null })
  })

  it('names the press that shows the plumbers below us', () => {
    expect(belowPressWords(198, false)).toBe('Show the 198 plumbers below us')
    expect(belowPressWords(1, false)).toBe('Show the 1 plumber below us')
    expect(belowPressWords(198, true)).toBe('Hide the plumbers below us')
  })
})
