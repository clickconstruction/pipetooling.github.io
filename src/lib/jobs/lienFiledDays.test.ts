import { describe, expect, it } from 'vitest'
import { suitDeadlineFor } from './lienDeadlines'
import { lienFiledDayRows, lienFilingDayByJob, lienDeskJobIds } from './lienFiledDays'
import { lienFlowOf } from './lienInPlace'

// Every job, day and figure here is made up.

describe('lienFiledDayRows', () => {
  it('keeps a job and its day, and cuts a time off the day', () => {
    expect(lienFiledDayRows([{ job_id: 'j1', deadline: '2026-01-15', last_month: '2025-10', month_source: 'hand' }, { job_id: 'j2', deadline: '2026-02-17T00:00:00+00:00' }])).toEqual([
      { job_id: 'j1', deadline: '2026-01-15' },
      { job_id: 'j2', deadline: '2026-02-17' },
    ])
  })

  it('drops a row short a job or a day, and answers nothing for a read that gave no rows', () => {
    expect(lienFiledDayRows([{ job_id: 'j1' }, { deadline: '2026-01-15' }, { job_id: 'j3', deadline: 'soon' }, null, 'x'])).toEqual([])
    expect(lienFiledDayRows(null)).toEqual([])
    expect(lienFiledDayRows(undefined)).toEqual([])
    expect(lienFiledDayRows({})).toEqual([])
  })
})

describe('lienFilingDayByJob', () => {
  it('fills in a filed lien’s day where the desk’s own rows have none (finding 902)', () => {
    const by = lienFilingDayByJob([{ job_id: 'near', deadline: '2026-12-15' }], [{ job_id: 'old', deadline: '2026-01-15' }])
    expect(by.get('near')).toBe('2026-12-15')
    expect(by.get('old')).toBe('2026-01-15')
    // The suit day a year on, the one the job's own window names.
    expect(suitDeadlineFor(by.get('old') ?? '')).toBe('2027-01-15')
  })

  it('never replaces the desk’s own row', () => {
    const by = lienFilingDayByJob([{ job_id: 'j1', deadline: '2026-12-15' }], [{ job_id: 'j1', deadline: '2026-11-16' }])
    expect(by.get('j1')).toBe('2026-12-15')
  })

  it('takes the filed day when the desk’s row has no day', () => {
    expect(lienFilingDayByJob([{ job_id: 'j1', deadline: null }], [{ job_id: 'j1', deadline: '2026-01-15' }]).get('j1')).toBe('2026-01-15')
  })

  it('has no day for a job neither read lists', () => {
    expect(lienFilingDayByJob([], []).get('j9')).toBeUndefined()
  })
})

describe('the suit day on the desk', () => {
  it('reads no suit day with nothing to hang it on', () => {
    expect(lienFlowOf([], { todayYmd: '2026-12-06', filingDeadline: (id) => lienFilingDayByJob([], []).get(id) }).inPlaceFoot).toBe('')
  })
})

describe('the jobs whose detail the desk reads (finding 975)', () => {
  it('adds a job with a filed lien that is on none of the lists, each job once', () => {
    expect(lienDeskJobIds([[{ job_id: 'A' }, { job_id: 'B' }], [{ job_id: 'A' }], []], [{ job_id: 'F', deadline: '2026-01-15' }, { job_id: 'B', deadline: '2026-01-15' }])).toEqual(['A', 'B', 'F'])
  })

  it('reads the lists alone when no lien is filed, as before', () => {
    expect(lienDeskJobIds([[{ job_id: 'A' }], [{ job_id: 'C' }]], [])).toEqual(['A', 'C'])
    expect(lienDeskJobIds([], [])).toEqual([])
  })
})

