import { describe, expect, it } from 'vitest'
import { weekOfficeRowBids, weekRowTypedNotes, type WeekKeptRow } from './myTimeWeekBids'

// A made-up week, Sunday 2026-11-22 to Saturday 2026-11-28. Every bid and job here is made up.
const OFFICE = 'job-office'
const WEEK = { weekStart: '2026-11-22', weekEnd: '2026-11-28' }
const nameOf = (bidId: string) => ({ number: `BP${bidId.slice(1)}`, name: `ZZ Test ${bidId}`, jobLabel: bidId === 'b398' ? 'J1007' : null })
const kept = (workDate: string, bidId: string, over: Partial<WeekKeptRow> = {}): WeekKeptRow => ({ workDate, bidId, state: 'kept', source: 'app', seenSeconds: 600, tabs: ['pricing'], changes: 2, ...over })
const office = (day: string) => ({ work_date: day, job_ledger_id: OFFICE })

describe('weekOfficeRowBids', () => {
  it('reads as bids when any day of the row kept a list, and counts the bids of those days', () => {
    const row = weekOfficeRowBids({
      officeJobId: OFFICE,
      sessions: [office('2026-11-23'), office('2026-11-24'), office('2026-11-25')],
      // Monday kept two bids, Tuesday kept one of them again. Wednesday kept nothing.
      kept: [kept('2026-11-23', 'b412'), kept('2026-11-23', 'b398'), kept('2026-11-24', 'b412')],
      ...WEEK,
      nameOf,
    })
    expect(row?.label).toBe('Bids · 2')
    expect(row?.jobId).toBe(OFFICE)
    expect(row?.labels.map((l) => l.number)).toEqual(['BP412', 'BP398'])
  })

  it('leaves the row as the office job with no kept list, with no office job set, and with no day on the office job', () => {
    expect(weekOfficeRowBids({ officeJobId: OFFICE, sessions: [office('2026-11-23')], kept: [], ...WEEK, nameOf })).toBeNull()
    expect(weekOfficeRowBids({ officeJobId: null, sessions: [office('2026-11-23')], kept: [kept('2026-11-23', 'b412')], ...WEEK, nameOf })).toBeNull()
    expect(weekOfficeRowBids({ officeJobId: OFFICE, sessions: [{ work_date: '2026-11-23', job_ledger_id: 'job-field' }], kept: [kept('2026-11-23', 'b412')], ...WEEK, nameOf })).toBeNull()
  })

  it('counts only the days the row covers: a list kept on a day in the field, or in another week, is left out', () => {
    const row = weekOfficeRowBids({
      officeJobId: OFFICE,
      sessions: [office('2026-11-23'), { work_date: '2026-11-24', job_ledger_id: 'job-field' }, office('2026-11-16')],
      kept: [kept('2026-11-23', 'b412'), kept('2026-11-24', 'b420'), kept('2026-11-16', 'b431')],
      ...WEEK,
      nameOf,
    })
    expect(row?.label).toBe('Bids · 1')
    expect(row?.labels.map((l) => l.bidId)).toEqual(['b412'])
  })

  it('leaves out a bid taken off the list', () => {
    const row = weekOfficeRowBids({ officeJobId: OFFICE, sessions: [office('2026-11-23')], kept: [kept('2026-11-23', 'b412'), kept('2026-11-23', 'b398', { state: 'off' })], ...WEEK, nameOf })
    expect(row?.label).toBe('Bids · 1')
  })

  it('says what was done on each, the changed ones first and the most work first, and carries no hours', () => {
    const row = weekOfficeRowBids({
      officeJobId: OFFICE,
      sessions: [office('2026-11-23'), office('2026-11-24')],
      kept: [
        kept('2026-11-23', 'b420', { changes: 0, seenSeconds: 900, tabs: ['submission-followup'] }),
        kept('2026-11-23', 'b412', { seenSeconds: 300, tabs: ['counts'] }),
        kept('2026-11-24', 'b412', { seenSeconds: 1200, tabs: ['pricing', 'takeoffs'] }),
        kept('2026-11-24', 'b398', { seenSeconds: 2400, tabs: ['takeoffs'] }),
        kept('2026-11-24', 'b500', { source: 'person', seenSeconds: null, tabs: [], changes: 0 }),
      ],
      ...WEEK,
      nameOf,
    })
    expect(row?.labels.map((l) => `${l.number} ${l.kind} ${l.did}`)).toEqual(['BP398 changed takeoff', 'BP412 changed priced', 'BP420 opened follow-up', 'BP500 added added'])
    expect(row?.labels[0]?.jobLabel).toBe('J1007')
    expect(row?.labels.every((l) => !('seconds' in l) && !('size' in l))).toBe(true)
    expect(new Set(row?.labels.map((l) => l.color)).size).toBe(4)
  })
})

describe('weekRowTypedNotes', () => {
  const names = ['BP412 · ZZ Test Ridgeway Clinic']

  it('leaves out the list an old clock out wrote, and adds the hours of notes that then read the same', () => {
    const out = weekRowTypedNotes(
      [
        { notes: 'BP412 · ZZ Test Ridgeway Clinic: 5 minutes, Pricing\nCalled the GC', seconds: 3600 },
        { notes: 'Called the GC', seconds: 1800 },
        { notes: 'BP412 · ZZ Test Ridgeway Clinic: 1 minute, Followup', seconds: 7200 },
        { notes: 'Unspecified', seconds: 600 },
      ],
      names,
    )
    expect(out).toEqual([
      { notes: 'Unspecified', seconds: 7800 },
      { notes: 'Called the GC', seconds: 5400 },
    ])
  })

  it('leaves a typed note as it is', () => {
    expect(weekRowTypedNotes([{ notes: 'Site walk with the super', seconds: 900 }], names)).toEqual([{ notes: 'Site walk with the super', seconds: 900 }])
  })
})
