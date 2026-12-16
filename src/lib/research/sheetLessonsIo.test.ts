import { beforeEach, describe, expect, it, vi } from 'vitest'

// Every name, street and number here is made up.
type Call = { fn: string; args: Record<string, unknown>; filters: [string, string, unknown][] }
const db = vi.hoisted(() => ({ calls: [] as Call[], answer: (_call: Call): { data: unknown[] | null; error: { message: string; code?: string } | null } => ({ data: [], error: null }) }))
vi.mock('../supabase', () => ({
  supabase: {
    rpc: (fn: string, args: Record<string, unknown>) => {
      const call: Call = { fn, args, filters: [] }
      db.calls.push(call)
      const chain = {
        in: (column: string, values: unknown) => (call.filters.push(['in', column, values]), chain),
        gte: (column: string, value: unknown) => (call.filters.push(['gte', column, value]), chain),
        range: () => Promise.resolve(db.answer(call)),
      }
      return chain
    },
  },
}))
vi.mock('../officeAddressSettings', () => ({ resolveOfficeAnchor: vi.fn(async () => ({ lat: 29.42, lng: -98.49, source: 'office_address', label: 'The office' })) }))
const io = vi.hoisted(() => ({ loadContactHistory: vi.fn() }))
vi.mock('./permitResearchIo', () => io)

import { RESEARCH_CITIES } from './permitResearch'
import { loadSheetAnswers } from './sheetLessonsIo'

const permit = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  city: 'San Antonio',
  source: 'sa-applied',
  permit_number: `COM-${id}`,
  permit_type: 'Commercial Project Application',
  stage: 'applied',
  residential: false,
  work_type: 'New commercial',
  project_name: null,
  address: `${id} SAMPLE ST`,
  zip: '78245',
  lat: 29.5,
  lng: -98.6,
  submitted_on: '2026-11-06',
  issued_on: null,
  filed_on: '2026-11-06',
  declared_value: 2_100_000,
  area_sf: 18_400,
  contact: 'Ridgeway Builders',
  plumber: null,
  plumber_permit_on: null,
  verdict: 'not_for_us',
  verdict_reason: 'Passed on the skim: too far.',
  verdict_reason_code: 'too_far',
  verdict_at: '2026-11-20T18:00:00Z',
  builder_mark: null,
  builder_kind: null,
  ...over,
})

beforeEach(() => {
  db.calls.length = 0
  db.answer = () => ({ data: [], error: null })
  io.loadContactHistory.mockReset().mockResolvedValue(new Map())
})

describe('the answered permits, read for the lessons (punch list #464, step 5)', () => {
  it("asks the skim's own read, a city at a time, for the rows that hold an answer since the window opened", async () => {
    expect(await loadSheetAnswers('2026-12-04')).toEqual([])
    expect(db.calls.map((c) => [c.fn, c.args.p_city])).toEqual(RESEARCH_CITIES.map((city) => ['research_permits_v4', city]))
    for (const call of db.calls) {
      expect(call.args).toMatchObject({ p_since: '2000-01-01', p_residential: false })
      expect(call.filters[0]).toEqual(['in', 'verdict', ['look', 'approach', 'not_for_us']])
      // Thirty days back from the day, at the start of that day by the app's calendar.
      expect(call.filters[1]![0]).toBe('gte')
      expect(call.filters[1]![1]).toBe('verdict_at')
      expect(String(call.filters[1]![2])).toMatch(/^2026-11-04T0[56]:00:00\.000Z$/)
    }
    // No row, so no history is asked for.
    expect(io.loadContactHistory).not.toHaveBeenCalled()
  })

  it('deals each row as the skim would on the day of its answer, with its answer and its reason', async () => {
    db.answer = (call) => ({
      data: call.args.p_city === RESEARCH_CITIES[0] ? [permit('100'), permit('200', { verdict: 'look', verdict_reason_code: null, verdict_at: '2026-11-25T03:00:00Z', builder_mark: 'good' }), permit('300', { verdict: 'taken' })] : [],
      error: null,
    })
    const answers = (await loadSheetAnswers('2026-12-04'))!
    expect(answers.map((a) => [a.card.row.id, a.answer, a.reasonCode, a.ctx.todayYmd])).toEqual([
      ['100', 'pass', 'too_far', '2026-11-20'],
      // 03:00 UTC is still the evening before by the app's calendar.
      ['200', 'keep', null, '2026-11-24'],
    ])
    expect(answers[0]!.card.miles).toBeGreaterThan(0)
    expect(answers[1]!.card.mark).toBe('good')
    expect(io.loadContactHistory).toHaveBeenCalledTimes(1)
    expect(io.loadContactHistory).toHaveBeenCalledWith(['ridgewaybuilders'])
  })

  it('still reads the answers when our history with the names cannot be read', async () => {
    db.answer = (call) => ({ data: call.args.p_city === RESEARCH_CITIES[0] ? [permit('100')] : [], error: null })
    io.loadContactHistory.mockRejectedValue(new Error('no signal'))
    expect(await loadSheetAnswers('2026-12-04')).toHaveLength(1)
  })

  it('is null before the read is on the database, and says why any other failure happened', async () => {
    db.answer = () => ({ data: null, error: { message: 'Could not find the function public.research_permits_v4', code: 'PGRST202' } })
    expect(await loadSheetAnswers('2026-12-04')).toBeNull()
    db.answer = () => ({ data: null, error: { message: 'permission denied for function research_permits_v4', code: '42501' } })
    await expect(loadSheetAnswers('2026-12-04')).rejects.toThrow(/^Could not read the answered permits: \S/)
  })
})
