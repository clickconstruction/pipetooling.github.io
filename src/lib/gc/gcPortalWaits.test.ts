/**
 * The customer's portal, a change order to sign (punch list #507, PR 3a): the work it holds until they sign, as one
 * day (`supabase/functions/_shared/gcPortalWaits.ts`). The kernel `customer-portal` lays on the jobs after its read.
 */
import { describe, expect, it } from 'vitest'
import { changeOrderWaits, layChangeOrderWaits, type ChangeOrderWaitRows } from '../../../supabase/functions/_shared/gcPortalWaits'

const rows = (over: Partial<ChangeOrderWaitRows> = {}): ChangeOrderWaitRows => ({
  holds: [
    { change_order_id: 'co-3', scope_item_id: 'l-trim' },
    { change_order_id: 'co-3', scope_item_id: 'l-top' },
    { change_order_id: 'co-2', scope_item_id: 'l-off' },
  ],
  lifts: [],
  bars: [
    { scope_item_id: 'l-trim', start: '2026-10-19', actual_finish: null },
    { scope_item_id: 'l-top', start: '2026-10-12', actual_finish: '2026-10-14' },
  ],
  ...over,
})
/** A job as `loadGcPortalJobs` answers it, with the customer's own price on each change order. */
const jobs = () => [
  {
    projectId: 'p-shell',
    changeOrders: [
      { id: 'co-2', number: 2, description: 'A floor box', price: -500, days: 2, sentOn: '2026-10-06' },
      { id: 'co-3', number: 3, description: 'A larger water heater', price: 1000, days: 0, sentOn: '2026-10-07' },
      { id: 'co-4', number: 4, description: 'Holds nothing', price: 100, days: 0, sentOn: '2026-10-08' },
    ],
  },
]

describe('a change order that holds work, on the customer’s page (punch list #507, PR 3a)', () => {
  it('says the planned day of the soonest held work still to do, and no day for work not on the schedule', () => {
    // The top out is finished, so the trim's day stands. Change order 2 holds a line with no bar.
    expect(changeOrderWaits(rows(), 'co-3', '2026-10-09')).toEqual({ plannedOn: '2026-10-19' })
    expect(changeOrderWaits(rows(), 'co-3', '2026-10-19')).toEqual({ plannedOn: '2026-10-19' })
    expect(changeOrderWaits(rows(), 'co-2', '2026-10-09')).toEqual({ plannedOn: null })
  })

  it('names no day once it has passed, and says nothing for one the office let start or one that holds nothing', () => {
    expect(changeOrderWaits(rows(), 'co-3', '2026-10-20')).toEqual({ plannedOn: null })
    expect(changeOrderWaits(rows({ lifts: [{ change_order_id: 'co-3' }] }), 'co-3', '2026-10-09')).toBeNull()
    expect(changeOrderWaits(rows(), 'co-4', '2026-10-09')).toBeNull()
    expect(changeOrderWaits({ holds: [], lifts: [], bars: [] }, 'co-3', '2026-10-09')).toBeNull()
  })

  it('lays it on the jobs’ change orders, and only on the ones that hold work', () => {
    const [job] = layChangeOrderWaits(jobs(), rows(), '2026-10-09')
    expect(job?.changeOrders.map((c) => [c.id, 'waits' in c ? c.waits : 'none'])).toEqual([
      ['co-2', { plannedOn: null }],
      ['co-3', { plannedOn: '2026-10-19' }],
      ['co-4', 'none'],
    ])
  })

  it('adds nothing of the hold but the day: no line, no trade, no bar', () => {
    const before = JSON.stringify(jobs())
    const after = JSON.stringify(layChangeOrderWaits(jobs(), rows(), '2026-10-09'))
    for (const never of ['l-trim', 'l-top', 'l-off', 'scope_item', 'actual_finish', 'change_order_id']) expect(after).not.toContain(never)
    // Everything that was on the answer is still on it, and the one word added is the hold's.
    expect(after.replace(/,"waits":\{"plannedOn":(null|"[0-9-]+")\}/g, '')).toBe(before)
  })
})
