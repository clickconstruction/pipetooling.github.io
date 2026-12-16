import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { plumbersByJobs } from '../research/permitMarketShape'
import { ourNameKeys } from '../research/ourNames'
import { OUR_SCORE_KEY, SCORE_OPENS_ON, SHARE_TOO_SMALL_WORDS, linesDownToUs, nextUpWords, ourPlaceWords, placeByCity, placePill, scoreSince, scoreboard, shareWords, type ScorePermit } from './scoreboard'

// Every company, count and place here is made up.
const TODAY = '2026-12-01'
const ours = ourNameKeys({ names: ['Alder Creek Plumbing', 'Sam Alder'], companyName: 'Alder Creek Plumbing LLC' })

function permits(plumber: string, n: number, over: Partial<ScorePermit> = {}): ScorePermit[] {
  return Array.from({ length: n }, () => ({ city: 'San Antonio', plumber, filed_on: '2026-10-15', commercial: false, builder: null, ...over }))
}

const field: ScorePermit[] = [
  ...permits('Marlow Mechanical', 40),
  ...permits('Tanner & Sons Plumbing', 55, { builder: 'Ridgeway Builders' }),
  ...permits('Tanner & Sons Plumbing', 5, { builder: 'Sable Creek Construction' }),
  ...permits('Alder Creek Plumbing', 30),
  ...permits('Sam Alder', 8),
  ...permits('Quarry Road Plumbing', 38),
  ...permits('Juniper Pipe Co', 12),
]

describe('the Scoreboard (punch list #466, step 1)', () => {
  it('opens on every permit over twelve months, the owner\'s answer', () => {
    expect(SCORE_OPENS_ON).toEqual({ measure: 'permits', span: 'year' })
    expect(scoreSince(TODAY, 'ninety')).toBe('2026-09-02')
    expect(scoreSince(TODAY, 'month')).toBe('2026-12-01')
    expect(scoreSince(TODAY, 'year') < scoreSince(TODAY, 'ninety')).toBe(true)
  })

  it('numbers every plumber from first place down, and counts every name that is ours as one row', () => {
    const board = scoreboard(field, { ourKeys: ours, todayYmd: TODAY, ourName: 'Alder Creek Plumbing' })
    expect(board.lines.map((l) => `${l.place} ${l.name} ${l.count}`)).toEqual([
      '1 Tanner & Sons Plumbing 60',
      '2 Marlow Mechanical 40',
      '3 Alder Creek Plumbing 38',
      '3 Quarry Road Plumbing 38',
      '5 Juniper Pipe Co 12',
    ])
    expect(board.ours).toEqual(expect.objectContaining({ key: OUR_SCORE_KEY, place: 3, count: 38, ours: true }))
    // The names it counted as ours are said, so a missing one is seen.
    expect(board.ourNames).toEqual(['Alder Creek Plumbing', 'Sam Alder'])
    expect(board.total).toBe(188)
    expect(board.lines.reduce((n, l) => n + l.share, 0)).toBeCloseTo(1, 10)
    expect(board.lines[0]!.mostFor).toBe('Ridgeway Builders')
    expect(board.lines[1]!.mostFor).toBeNull()
  })

  it('says what the next place up would take, and whom it passes', () => {
    const board = scoreboard(field, { ourKeys: ours, todayYmd: TODAY })
    expect(board.nextUp).toEqual({ more: 3, name: 'Marlow Mechanical', count: 40, place: 2 })
    expect(plainSentence(nextUpWords(board))).toBe('3 more permits passes Marlow Mechanical, who has 40.')
    expect(placePill(board)).toBe('#3')
    expect(plainSentence(ourPlaceWords(board))).toBe('of 5 plumbers. 38 permits, 20.2% of all of it.')
    expect(shareWords(0.0416)).toBe('4.2%')

    const first = scoreboard(permits('Alder Creek Plumbing', 3), { ourKeys: ours, todayYmd: TODAY })
    expect(first.ours?.place).toBe(1)
    expect(first.nextUp).toBeNull()
    expect(nextUpWords(first)).toBe('Nobody is above us.')
  })

  it('says so when no counted permit names us, and still lists everyone', () => {
    const board = scoreboard(permits('Marlow Mechanical', 2), { ourKeys: ours, todayYmd: TODAY })
    expect(board.ours).toBeNull()
    expect(placePill(board)).toBeNull()
    expect(plainSentence(ourPlaceWords(board))).toBe('No counted permit names us. 1 plumber is on the list.')
    expect(linesDownToUs(board)).toEqual({ shown: board.lines, below: 0 })
    // With no name of ours on file nothing is ours, however alike a name looks.
    expect(scoreboard(field, { ourKeys: new Set(), todayYmd: TODAY }).ours).toBeNull()
  })

  it('runs from first place down to us, and counts the plumbers below', () => {
    const board = scoreboard(field, { ourKeys: ours, todayYmd: TODAY })
    const { shown, below } = linesDownToUs(board)
    expect(shown.map((l) => l.name)).toEqual(['Tanner & Sons Plumbing', 'Marlow Mechanical', 'Alder Creek Plumbing'])
    expect(below).toBe(2)
  })

  it('counts only what the measure, the span and the city take', () => {
    const mixed: ScorePermit[] = [
      ...permits('Alder Creek Plumbing', 4, { commercial: true }),
      ...permits('Alder Creek Plumbing', 6),
      ...permits('Marlow Mechanical', 5, { commercial: true }),
      ...permits('Marlow Mechanical', 9, { filed_on: '2025-06-01' }),
      ...permits('Marlow Mechanical', 2, { city: 'Austin', filed_on: '2026-12-01' }),
      ...permits('Marlow Mechanical', 3, { filed_on: '2026-12-09' }),
      ...permits('   ', 7),
      { city: 'San Antonio', plumber: null, filed_on: '2026-10-15', commercial: true },
      { city: 'San Antonio', plumber: 'Marlow Mechanical', filed_on: null, commercial: true },
    ]
    const every = scoreboard(mixed, { ourKeys: ours, todayYmd: TODAY })
    expect(every.lines.map((l) => `${l.name} ${l.count}`)).toEqual(['Alder Creek Plumbing 10', 'Marlow Mechanical 7'])
    const jobs = scoreboard(mixed, { ourKeys: ours, todayYmd: TODAY, measure: 'jobs' })
    expect(jobs.lines.map((l) => `${l.place} ${l.name} ${l.count}`)).toEqual(['1 Marlow Mechanical 5', '2 Alder Creek Plumbing 4'])
    const month = scoreboard(mixed, { ourKeys: ours, todayYmd: TODAY, span: 'month' })
    expect(month.lines.map((l) => `${l.name} ${l.count}`)).toEqual(['Marlow Mechanical 2'])
    expect(scoreboard(mixed, { ourKeys: ours, todayYmd: TODAY, city: 'Austin' }).total).toBe(2)
  })

  it("agrees with the Market's who holds the work on one city's commercial jobs", () => {
    const rows = [
      ...permits('Marlow Mechanical', 6, { commercial: true }),
      ...permits('MARLOW MECHANICAL', 2, { commercial: true }),
      ...permits('Quarry Road Plumbing', 5, { commercial: true }),
      ...permits('Juniper Pipe Co', 5, { commercial: true }),
      ...permits('Tanner & Sons Plumbing', 1, { commercial: true }),
      ...permits('Tanner & Sons Plumbing', 30),
    ]
    const market = plumbersByJobs(
      rows.filter((r) => r.commercial).map((r) => ({ filed_on: r.filed_on, plumber: r.plumber, builder_key: null, builder_name: null, contact: null })),
      TODAY,
    )
    const board = scoreboard(rows, { ourKeys: ours, todayYmd: TODAY, measure: 'jobs', city: 'San Antonio' })
    expect(board.lines.slice(0, 5).map((l) => [l.key, l.name, l.count])).toEqual(market.top.map((p) => [p.key, p.name, p.jobs]))
    expect(board.total).toBe(market.jobs)
    // Two spellings of one name are one plumber, and a tie shares a place.
    expect(board.lines.map((l) => `${l.place} ${l.name} ${l.count}`)).toEqual(['1 Marlow Mechanical 8', '2 Juniper Pipe Co 5', '2 Quarry Road Plumbing 5', '4 Tanner & Sons Plumbing 1'])
  })

  it('never says 0% beside a count that is not nothing (finding 894)', () => {
    // One plumber holds a year of permits and four hold one each: a part of 1 in 4,004 rounds to nothing at one decimal.
    const rows = [...permits('Marlow Mechanical', 4000), ...['Juniper Pipe Co', 'Quarry Road Plumbing', 'Tanner & Sons Plumbing', 'Alder Creek Plumbing'].flatMap((name) => permits(name, 1))]
    const board = scoreboard(rows, { ourKeys: ours, todayYmd: TODAY })
    const small = board.lines.filter((l) => l.count === 1)
    expect(small).toHaveLength(4)
    for (const l of small) expect(shareWords(l.share)).toBe(SHARE_TOO_SMALL_WORDS)
    expect(SHARE_TOO_SMALL_WORDS).toBe('under 0.1%')
    expect(board.lines.map((l) => shareWords(l.share))).not.toContain('0%')
    // Our own share reads the same words under our place.
    expect(plainSentence(ourPlaceWords(board))).toBe('of 5 plumbers. 1 permit, under 0.1% of all of it.')
    // The edge: one twentieth of a percent is the first part that rounds to 0.1%.
    expect(shareWords(0.0005)).toBe('0.1%')
    expect(shareWords(0.00049)).toBe(SHARE_TOO_SMALL_WORDS)
    // A share of nothing is still nothing, and a whole one is whole.
    expect(shareWords(0)).toBe('0%')
    expect(shareWords(1)).toBe('100%')
  })

  it('says our place in each city, and a city that names no plumber adds nothing', () => {
    const rows = [...permits('Alder Creek Plumbing', 3, { city: 'Seguin' }), ...permits('Marlow Mechanical', 9), ...permits('Alder Creek Plumbing', 2), ...permits('Quarry Road Plumbing', 4, { city: 'Austin' })]
    expect(placeByCity(rows, ['San Antonio', 'Austin', 'Seguin', 'San Marcos'], { ourKeys: ours, todayYmd: TODAY })).toEqual([
      { city: 'San Antonio', named: true, place: 2, plumbers: 2, count: 2 },
      { city: 'Austin', named: true, place: null, plumbers: 1, count: 0 },
      { city: 'Seguin', named: true, place: 1, plumbers: 1, count: 3 },
      { city: 'San Marcos', named: false, place: null, plumbers: 0, count: 0 },
    ])
  })
})
