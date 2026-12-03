/**
 * The bids of a day on the Schedule (punch list #469, step 6). Made-up people and bids.
 */
import { describe, expect, it } from 'vitest'
import { buildScheduleBidDays, scheduleBidDayKey, scheduleBidDayLead, scheduleBlockBidDay, type ScheduleBidDayRow } from './scheduleBidDays'

const row = (over: Partial<ScheduleBidDayRow>): ScheduleBidDayRow => ({
  user_id: 'u-dana', work_date: '2026-12-01', bid_id: 'b-412', bid_number: '412', project_name: 'Ridgeway Clinic', service_type_id: 'st-p',
  source: 'app', changed: true, tab: 'pricing', ...over,
})
const numberOf = (_st: string | null, n: string | null) => `BP${n ?? ''}`

describe('buildScheduleBidDays', () => {
  it('counts a day and orders its labels: changed, opened, added', () => {
    const days = buildScheduleBidDays(
      [
        row({ bid_id: 'b-420', bid_number: '420', project_name: 'Mill Street', source: 'person', changed: false, tab: null }),
        row({ bid_id: 'b-398', bid_number: '398', project_name: 'Orchard School', changed: false, tab: null }),
        row({}),
      ],
      numberOf,
    )
    const day = days.get(scheduleBidDayKey('u-dana', '2026-12-01'))
    expect(day?.title).toBe('Bids · 3')
    expect(day?.labels.map((l) => `${l.number} ${l.name} ${l.kind} ${l.did}`)).toEqual([
      'BP412 Ridgeway Clinic changed priced',
      'BP398 Orchard School opened opened',
      'BP420 Mill Street added added',
    ])
    expect(new Set(day?.labels.map((l) => l.color)).size).toBe(3)
  })

  it('keeps people and days apart, and one label a bid', () => {
    const days = buildScheduleBidDays([row({}), row({}), row({ user_id: 'u-ben' }), row({ work_date: '2026-12-02' })], numberOf)
    expect(days.size).toBe(3)
    expect(days.get(scheduleBidDayKey('u-dana', '2026-12-01'))?.title).toBe('Bids · 1')
  })

  it('a bid with no name reads a dash', () => {
    const days = buildScheduleBidDays([row({ project_name: ' ' })], numberOf)
    expect(days.get(scheduleBidDayKey('u-dana', '2026-12-01'))?.labels[0]?.name).toBe('—')
  })
})

describe('scheduleBlockBidDay', () => {
  const days = buildScheduleBidDays([row({})], numberOf)
  const block = { userId: 'u-dana', workDate: '2026-12-01', jobId: 'job-office' }

  it('an office block on a kept day reads as bids', () => {
    expect(scheduleBlockBidDay(days, block, 'job-office')?.title).toBe('Bids · 1')
  })

  it('a day with no kept list, a job in the field, a bid block and an unknown office job read as they did', () => {
    expect(scheduleBlockBidDay(days, { ...block, workDate: '2026-12-02' }, 'job-office')).toBeNull()
    expect(scheduleBlockBidDay(days, { ...block, jobId: 'job-field' }, 'job-office')).toBeNull()
    expect(scheduleBlockBidDay(days, { ...block, jobId: null }, 'job-office')).toBeNull()
    expect(scheduleBlockBidDay(days, block, null)).toBeNull()
  })
})

describe('scheduleBidDayLead', () => {
  it('names the person and the day', () => {
    expect(scheduleBidDayLead('Dana Whitlock', 'Tue, Dec 1')).toBe('Dana Whitlock kept these bids at clock out on Tue, Dec 1.')
    expect(scheduleBidDayLead(' ', 'Tue, Dec 1')).toBe('This person kept these bids at clock out on Tue, Dec 1.')
  })
})
