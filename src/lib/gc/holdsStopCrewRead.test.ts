import { describe, expect, it } from 'vitest'

import { gcHoldsStopCrewDetail, gcHoldsStopCrewHref, gcHoldsStopCrewTitle } from '../needsYou/gcHoldsStopCrew'
import { heldLinesToRead, holdsStoppingCrew, type HoldStopCrewBar, type HoldStopCrewChangeOrder } from './holdsStopCrewRead'

const TODAY = '2026-12-10'
const co = (id: string, number: number, status = 'sent', project = 'p1'): HoldStopCrewChangeOrder => ({ id, project_id: project, number, status })
const hold = (change_order_id: string, scope_item_id: string) => ({ change_order_id, scope_item_id })
const bar = (scope_item_id: string, start: string, actual_finish: string | null = null): HoldStopCrewBar => ({ scope_item_id, start, actual_finish })
const lift = (change_order_id: string) => ({ change_order_id, lifted_on: TODAY, lifted_by_name: 'A', reason: 'r' })

describe('the unsigned change orders about to stop a crew (punch list #507, decision 7)', () => {
  it('counts one at three days or fewer, and not one four days off', () => {
    const read = holdsStoppingCrew(TODAY, [co('a', 1), co('b', 2)], { holds: [hold('a', 'l1'), hold('b', 'l2')], lifts: [] }, [bar('l1', '2026-12-13'), bar('l2', '2026-12-14')])
    expect(read.rows).toEqual([{ changeOrderId: 'a', projectId: 'p1', number: 1, daysLeft: 3 }])
  })

  it('keeps one that has already stopped a crew, the soonest first', () => {
    const read = holdsStoppingCrew(TODAY, [co('a', 1, 'draft'), co('b', 2)], { holds: [hold('a', 'l1'), hold('b', 'l2')], lifts: [] }, [bar('l1', '2026-12-10'), bar('l2', '2026-12-08')])
    expect(read.rows.map((r) => [r.number, r.daysLeft])).toEqual([[2, -2], [1, 0]])
  })

  it('leaves out a signed one, one let start, one that holds nothing and one whose line is not on the schedule', () => {
    const cos = [co('signed', 1, 'approved'), co('lifted', 2), co('empty', 3), co('off', 4)]
    const tables = { holds: [hold('signed', 'l1'), hold('lifted', 'l1'), hold('off', 'nowhere')], lifts: [lift('lifted')] }
    expect(holdsStoppingCrew(TODAY, cos, tables, [bar('l1', '2026-12-10')]).rows).toEqual([])
  })

  it('reads a held line by its soonest bar with no real finish day', () => {
    const tables = { holds: [hold('a', 'l1'), hold('a', 'l2')], lifts: [] }
    // l1's bar is finished, so l2's start counts: nine days off, and nothing is said.
    expect(holdsStoppingCrew(TODAY, [co('a', 1)], tables, [bar('l1', '2026-12-01', '2026-12-05'), bar('l2', '2026-12-19')]).rows).toEqual([])
    expect(holdsStoppingCrew(TODAY, [co('a', 1)], tables, [bar('l1', '2026-12-01'), bar('l2', '2026-12-19')]).rows[0]?.daysLeft).toBe(-9)
  })

  it('asks for the bars of the lines still held alone', () => {
    const tables = { holds: [hold('a', 'l1'), hold('a', 'l2'), hold('b', 'l2'), hold('c', 'l3')], lifts: [lift('c')] }
    expect(heldLinesToRead([co('a', 1), co('b', 2), co('c', 3)], tables)).toEqual(['l1', 'l2'])
  })

  it('says it in words, and opens the one job’s window', () => {
    expect(gcHoldsStopCrewTitle([2])).toBe('An unsigned change order is about to stop a crew')
    expect(gcHoldsStopCrewTitle([0, 1, 3])).toBe('3 unsigned change orders are about to stop a crew')
    expect(gcHoldsStopCrewDetail(2)).toBe('The work it holds starts in 2 days. Get the signature, or let it start.')
    expect(gcHoldsStopCrewDetail(1)).toBe('The work it holds starts in 1 day. Get the signature, or let it start.')
    expect(gcHoldsStopCrewDetail(0)).toBe('The work it holds starts today. Get the signature, or let it start.')
    expect(gcHoldsStopCrewDetail(-4)).toBe('The work it holds was planned to start 4 days ago. Get the signature, or let it start.')
    expect(gcHoldsStopCrewHref(['p1', 'p1'])).toBe('/gc?changes=p1')
    expect(gcHoldsStopCrewHref(['p1', 'p2'])).toBe('/gc')
  })
})
