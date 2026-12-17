import { describe, expect, it } from 'vitest'
import type { BidHoursRow } from './bidHours'
import {
  bidWholeSeconds,
  estimatorDayKey,
  estimatorDays,
  estimatorEntryShare,
  estimatorEntryWords,
  estimatorPeople,
  estimatorTotal,
  estimatorWeekDays,
  estimatorWeekStart,
  estimatorWindow,
  estimatorWorked,
  type EstimatorPageUser,
} from './estimatorWeek'

const user = (id: string, role: string, more: Partial<EstimatorPageUser> = {}): EstimatorPageUser => ({ id, name: `Person ${id}`, role, archived_at: null, ...more })
const hours = (userId: string | null, bidId: string, workDate: string, seconds: number): BidHoursRow => ({
  kind: 'split',
  userId,
  bidId,
  workDate,
  seconds,
  personId: null,
  personName: 'Someone',
  basis: 'timed',
})

describe('estimatorPeople', () => {
  const pick = (users: EstimatorPageUser[], worked: string[] = [], always: string[] = []) => {
    const r = estimatorPeople({ users, workedIds: new Set(worked), alwaysIds: new Set(always) })
    return { shown: r.shown.map((u) => u.id), quiet: r.quiet.map((u) => u.id), robots: r.robots }
  }

  it('shows whoever worked on a bid, whatever their role, and folds an estimator who did not', () => {
    expect(pick([user('a', 'assistant'), user('b', 'estimator'), user('c', 'estimator'), user('d', 'assistant')], ['a', 'b'])).toEqual({ shown: ['a', 'b'], quiet: ['c'], robots: 0 })
  })

  it('never shows a robot, a sample, a tester, a ZZ account or a person who left, even when they are always shown', () => {
    const users = [
      user('robot', 'estimator', { is_digital_twin: true }),
      user('sample', 'estimator', { is_sample: true }),
      user('tester', 'estimator', { is_walk_tester: true }),
      user('zz', 'estimator', { name: 'ZZ Test Learner' }),
      user('gone', 'estimator', { archived_at: '2026-12-01T00:00:00Z' }),
      user('delete', 'estimator', { name: 'Delete' }),
    ]
    const ids = users.map((u) => u.id)
    expect(pick(users, ids, ids)).toEqual({ shown: [], quiet: [], robots: 1 })
  })

  it('keeps a person the office always shows, a dev among them, and leaves out a dev nobody asked for', () => {
    expect(pick([user('a', 'assistant'), user('b', 'dev'), user('c', 'dev')], ['c'], ['a', 'b']).shown).toEqual(['a', 'b'])
  })
})

describe('the week', () => {
  it('starts on the Sunday and goes back a week a press', () => {
    expect(estimatorWeekStart('2026-12-17', 0)).toBe('2026-12-13')
    expect(estimatorWeekStart('2026-12-17', 2)).toBe('2026-11-29')
  })

  it('reads the thirty days that end today, or on an older week’s last day', () => {
    expect(estimatorWindow('2026-12-13', '2026-12-17')).toEqual({ fromYmd: '2026-11-18', toYmd: '2026-12-17' })
    expect(estimatorWindow('2026-12-06', '2026-12-17')).toEqual({ fromYmd: '2026-11-13', toYmd: '2026-12-12' })
  })

  it('draws Monday to today, and a weekend day only when somebody worked', () => {
    expect(estimatorWeekDays('2026-12-13', '2026-12-17', new Set())).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'])
    expect(estimatorWeekDays('2026-12-06', '2026-12-17', new Set(['2026-12-12']))).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'])
  })

  it('draws today on a Sunday', () => {
    expect(estimatorWeekDays('2026-12-13', '2026-12-13', new Set())).toEqual(['2026-12-13'])
  })
})

describe('estimatorDays', () => {
  const range = { fromYmd: '2026-12-01', toYmd: '2026-12-17' }
  const kept = (bid_id: string, seen_seconds: number | null, work_date = '2026-12-16') => ({ user_id: 'a', work_date, bid_id, seen_seconds })
  const day = estimatorDayKey('a', '2026-12-16')

  it('says the hours where the clock is approved, the time seen where it is not, and neither for a bid only listed', () => {
    const days = estimatorDays({ ...range, kept: [kept('listed', null), kept('seen', 2100), kept('done', 600)], clocked: [], hours: [hours('a', 'done', '2026-12-16', 11_400)] })
    expect(days.get(day)?.map((e) => [e.bidId, estimatorEntryWords(e)])).toEqual([
      ['done', '3 h 10 min'],
      ['seen', 'seen 35 min'],
      ['listed', 'on the list'],
    ])
    expect(estimatorTotal(days, 'a', ['2026-12-16'])).toEqual({ hours: 11_400, seen: 2100 })
  })

  it('counts time clocked onto a bid once, by the approved figure when there is one', () => {
    const clocked = [{ user_id: 'a', work_date: '2026-12-16', bid_id: 'x', hours: '2.5' }]
    expect(estimatorDays({ ...range, kept: [], clocked, hours: [] }).get(day)).toEqual([{ bidId: 'x', kind: 'hours', seconds: 9000 }])
    expect(estimatorDays({ ...range, kept: [], clocked, hours: [hours('a', 'x', '2026-12-16', 7200)] }).get(day)).toEqual([{ bidId: 'x', kind: 'hours', seconds: 7200 }])
  })

  it('leaves out hours from before the days read and hours of nobody with a login', () => {
    const days = estimatorDays({ ...range, kept: [], clocked: [], hours: [hours('a', 'x', '2026-11-01', 60), hours(null, 'x', '2026-12-16', 60)] })
    expect(days.size).toBe(0)
  })

  it('says who worked and on which days', () => {
    const worked = estimatorWorked(estimatorDays({ ...range, kept: [kept('x', 60)], clocked: [], hours: [] }))
    expect([[...worked.userIds], [...worked.ymds]]).toEqual([['a'], ['2026-12-16']])
  })
})

describe('estimatorEntryShare', () => {
  const whole = bidWholeSeconds([hours('a', 'x', '2026-12-16', 3600), hours('b', 'x', '2026-11-01', 10_800)])

  it('is the day’s part of the bid’s whole time, everyone’s and every day’s', () => {
    expect(estimatorEntryShare({ bidId: 'x', kind: 'hours', seconds: 3600 }, whole)).toBe(25)
  })

  it('never passes the whole, and is nothing for time only seen', () => {
    expect(estimatorEntryShare({ bidId: 'new', kind: 'hours', seconds: 3600 }, whole)).toBe(100)
    expect(estimatorEntryShare({ bidId: 'x', kind: 'seen', seconds: 3600 }, whole)).toBeNull()
  })
})
