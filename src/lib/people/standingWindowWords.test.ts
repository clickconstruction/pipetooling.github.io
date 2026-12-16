/**
 * The Standing window's head and the line under its forms (findings 585 and 586). Made-up stretches.
 */
import { describe, expect, it } from 'vitest'
import { plainSentence, sentenceParts } from '../valuesInPlace'
import type { PersonEngagementRow } from './personEngagements'
import { engagementLines } from './personTimeline'
import { standingHeadFacts, stretchTimelineWords } from './standingWindowWords'

const row = (id: string, kind: string, from: string, to: string | null, over: Partial<PersonEngagementRow> = {}): PersonEngagementRow => ({ id, kind, started_on: from, ended_on: to, source: 'contract', source_ref: '', note: '', withdrawn_at: null, ...over })
const TODAY = '2026-11-19'
const head = (rows: PersonEngagementRow[], today = TODAY) => standingHeadFacts(rows, today)?.map((f) => `${f.label}: ${f.value}${f.workedOut ? ' *' : ''}`) ?? null

describe('standingHeadFacts (finding 585)', () => {
  it('says nothing with nothing on file, and a stretch taken off is not on file', () => {
    expect(head([])).toBeNull()
    expect(head([row('g1', 'employee', '2026-06-01', null, { withdrawn_at: '2026-07-01T00:00:00Z' })])).toBeNull()
  })

  it('a running stretch reads what the person is today and since when, a fact a line', () => {
    expect(head([row('g1', 'subcontractor', '2026-02-01', '2026-05-31'), row('g2', 'employee', '2026-06-01', null)])).toEqual(['Today: Employee *', 'Since: Jun 1, 2026 *'])
  })

  it('a stretch that covers today and has its last day set reads that day too', () => {
    expect(head([row('g1', 'employee', '2026-06-01', '2026-12-31')])).toEqual(['Today: Employee *', 'Since: Jun 1, 2026 *', 'Last day: Dec 31, 2026 *'])
    // Both ends count: the last day itself is still covered.
    expect(head([row('g1', 'employee', '2026-06-01', TODAY)])).toEqual(['Today: Employee *', 'Since: Jun 1, 2026 *', 'Last day: Nov 19, 2026 *'])
  })

  it('with no stretch covering today it says so, then the one that ended last, with no day inside a sentence', () => {
    expect(head([row('g1', 'subcontractor', '2026-02-01', '2026-05-31'), row('g2', 'employee', '2026-10-01', '2026-11-05')])).toEqual(['Today: No stretch covers today', 'Last stretch: Employee *', 'Its last day: Nov 5, 2026 *'])
  })

  it('a stretch dated ahead is the next one, never today’s', () => {
    expect(head([row('g1', 'employee', '2026-12-01', null)])).toEqual(['Today: No stretch covers today', 'Next stretch: Employee *', 'Its first day: Dec 1, 2026 *'])
    expect(head([row('g1', 'subcontractor', '2026-02-01', '2026-05-31'), row('g2', 'employee', '2026-12-01', null)])).toEqual([
      'Today: No stretch covers today',
      'Last stretch: Subcontractor *',
      'Its last day: May 31, 2026 *',
      'Next stretch: Employee *',
      'Its first day: Dec 1, 2026 *',
    ])
  })
})

describe('stretchTimelineWords (finding 586)', () => {
  const ON_FILE = [row('g1', 'subcontractor', '2026-02-01', '2026-05-31')]
  /** How many Timeline lines the stretch really adds and takes off, by the Timeline's own kernel. */
  const moved = (rows: PersonEngagementRow[], from: string, to: string | null) => {
    const before = new Set(engagementLines(rows, TODAY).map((l) => l.key))
    const after = new Set(engagementLines([...rows, row('new', 'employee', from, to)], TODAY).map((l) => l.key))
    return { added: [...after].filter((k) => !before.has(k)).length, off: [...before].filter((k) => !after.has(k)).length }
  }
  const words = (rows: PersonEngagementRow[], from: string, to: string) => plainSentence(stretchTimelineWords('record', 'Pat Doe', rows, { startedOn: from, endedOn: to }))

  it('before the days are set it says the rule, in two short sentences', () => {
    expect(words([], '', '')).toBe('A stretch adds a line to Pat Doe’s Timeline on its first day. Its last day adds a second.')
    // Days that cannot stand say the rule too: out of order, or over a stretch on file.
    expect(words([], '2026-08-10', '2026-08-01')).toMatch(/^A stretch adds a line/)
    expect(words(ON_FILE, '2026-03-01', '')).toMatch(/^A stretch adds a line/)
  })

  it('a stretch with no last day adds one line, and the Timeline agrees', () => {
    expect(words(ON_FILE, '2026-08-01', '')).toBe('Recording it adds one line to Pat Doe’s Timeline, on its first day.')
    expect(moved(ON_FILE, '2026-08-01', null)).toEqual({ added: 1, off: 0 })
  })

  it('a stretch with both days adds two lines, and the Timeline agrees', () => {
    expect(words(ON_FILE, '2026-10-01', '2026-11-05')).toBe('Recording it adds two lines to Pat Doe’s Timeline, on its first day and on its last day.')
    expect(moved(ON_FILE, '2026-10-01', '2026-11-05')).toEqual({ added: 2, off: 0 })
  })

  it('a stretch that starts the morning after another’s last day takes that last day’s line off', () => {
    expect(words(ON_FILE, '2026-06-01', '')).toBe('Recording it adds one line to Pat Doe’s Timeline, on its first day. The stretch before it ends the day before, so that last day’s line comes off.')
    expect(moved(ON_FILE, '2026-06-01', null)).toEqual({ added: 1, off: 1 })
  })

  it('a stretch whose last day is the eve of the next one adds its first day alone', () => {
    expect(words(ON_FILE, '2026-01-01', '2026-01-31')).toBe('Recording it adds one line to Pat Doe’s Timeline, on its first day. The next stretch starts the day after, so this last day gets no line.')
    expect(moved(ON_FILE, '2026-01-01', '2026-01-31')).toEqual({ added: 1, off: 0 })
  })

  it('a change and an end add one line each, on the day set', () => {
    expect(plainSentence(stretchTimelineWords('change', 'Pat Doe', ON_FILE, { startedOn: '2026-11-19', endedOn: '' }))).toBe('Changing it adds one line to Pat Doe’s Timeline, on the day you set.')
    expect(plainSentence(stretchTimelineWords('end', 'Pat Doe', ON_FILE, { startedOn: '', endedOn: '2026-11-19' }))).toBe('Ending it adds one line to Pat Doe’s Timeline, on its last day.')
    // The Timeline agrees: a running stretch changed from a day closes the day before and the new one follows it.
    const running = [row('g2', 'employee', '2026-06-01', null)]
    const before = engagementLines(running, TODAY).length
    expect(engagementLines([row('g2', 'employee', '2026-06-01', '2026-11-18'), row('g3', 'subcontractor', '2026-11-19', null)], TODAY).length - before).toBe(1)
    expect(engagementLines([row('g2', 'employee', '2026-06-01', '2026-11-19')], TODAY).length - before).toBe(1)
  })

  it('marks the count as a value, so the window draws it apart from the words', () => {
    const parts = sentenceParts(stretchTimelineWords('record', 'Pat Doe', [], { startedOn: '2026-10-01', endedOn: '2026-11-05' }))
    expect(parts.filter((p) => typeof p !== 'string')).toEqual([{ kind: 'count', text: 'two lines' }])
  })

  it('names the Timeline alone when the person has no name on hand', () => {
    expect(plainSentence(stretchTimelineWords('end', ' ', [], { startedOn: '', endedOn: '' }))).toBe('Ending it adds one line to the Timeline, on its last day.')
  })
})
