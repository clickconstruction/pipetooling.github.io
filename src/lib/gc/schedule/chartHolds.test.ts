/**
 * GC mode, the real build, the schedule's PR 7a: the chart's holds' test. Moved word for word from
 * the GC mode prototype (branch spike/gc-mode, `gcChartHolds.test.ts`); the plan is
 * to-dos/gc-mode/mockups/schedule-pr7.md on that branch.
 */
import { describe, expect, it } from 'vitest'
import { initialGcState } from './testState'
import { scheduleMeasures } from './schedule'
import { ganttBars, ganttCounts } from './gantt'
import { chartHolds } from './chartHolds'
import { withChangeOrderHolds } from '../changeOrderHolds'
import type { ChangeOrder, GcState } from '../types'

describe('the chart’s holds, in one place (moved unchanged out of the Schedule tab for G-118)', () => {
  it('are what the Schedule tab drew on Fair Oaks D before the move', () => {
    const state = initialGcState()
    const project = state.projects.find((p) => p.id === 'fairoaksd')!
    const holds = chartHolds(state, project)
    // Every hold, line by line: the RFIs, the submittals, and G-77's papers over Pecan Valley's two bars not started.
    expect([...holds].sort(([a], [b]) => a.localeCompare(b))).toEqual([
      ['felec-4', { kind: 'paperwork', words: 'current insurance and submittal 28 31 11-01', late: false }],
      ['felec-5', { kind: 'paperwork', words: 'current insurance, theirs ran out Sep 15', late: false }],
      ['fhvac-1', { kind: 'rfi', words: 'RFI-003, with the architect', late: false }],
      ['fhvac-3', { kind: 'submittal', words: 'submittal 23 09 23-01', late: false }],
      ['froof-3', { kind: 'submittal', words: 'submittal 07 62 00-01', late: false }],
      ['froof-4', { kind: 'rfi', words: 'RFI-004, waiting on us', late: false }],
    ])
    // The chart's Held filter read 6 since G-77, with these words on Site lighting and Fire alarm.
    const m = scheduleMeasures(state, project)
    expect(ganttCounts(ganttBars(m.items, m.float, holds, state.today, true)).held).toBe(6)
    expect(holds.get('felec-5')?.words).toBe('current insurance, theirs ran out Sep 15')
    expect(holds.get('felec-4')?.words).toBe('current insurance and submittal 28 31 11-01')
  })
})

describe('a change order not signed holds the work it changes (punch list #507)', () => {
  const order = (number: number, status: ChangeOrder['status']): ChangeOrder => ({
    id: `co-${number}`, number, description: 'Two added hose bibs', reason: 'owner', schedule: 'none', packageId: 'fplumb', cost: 0, price: 0, status,
    sentOn: status === 'draft' ? null : '2026-09-28', answeredOn: status === 'signed' ? '2026-09-30' : null, pctDone: 0,
  })
  /** Fair Oaks D with these change orders, each holding the lines given. */
  function held(orders: ChangeOrder[], lines: Record<string, string[]>, lifted: string[] = []): GcState {
    const s = initialGcState()
    return withChangeOrderHolds(
      { ...s, projects: s.projects.map((p) => (p.id === 'fairoaksd' ? { ...p, changeOrders: orders } : p)) },
      {
        holds: Object.entries(lines).flatMap(([change_order_id, ids]) => ids.map((scope_item_id) => ({ change_order_id, scope_item_id }))),
        lifts: lifted.map((change_order_id) => ({ change_order_id, lifted_on: '2026-10-01', lifted_by_name: 'The office', reason: 'Said yes by phone.' })),
      },
    )
  }
  const holdsOf = (s: GcState) => chartHolds(s, s.projects.find((p) => p.id === 'fairoaksd')!)

  it('hatches the bar of each line it ticks, in words that say whose move it is', () => {
    const s = held([order(1, 'sent'), order(2, 'draft')], { 'co-1': ['fplumb-4'], 'co-2': ['fhvac-4'] })
    const holds = holdsOf(s)
    expect(holds.get('fplumb-4')).toEqual({ kind: 'change_order', words: "change order 1, not signed yet, the customer's move", late: false })
    expect(holds.get('fhvac-4')).toEqual({ kind: 'change_order', words: 'change order 2, not sent yet, our move', late: false })
    // Two more bars are held than the six before, and each is drawn held.
    const project = s.projects.find((p) => p.id === 'fairoaksd')!
    const m = scheduleMeasures(s, project)
    const bars = ganttBars(m.items, m.float, holds, s.today, true)
    expect(ganttCounts(bars).held).toBe(8)
    expect(bars.find((b) => b.id === 'fplumb-4')?.hold?.kind).toBe('change_order')
  })

  it('fills only a line nothing else holds: an RFI, a submittal and a trade’s papers keep theirs', () => {
    const s = held([order(1, 'sent')], { 'co-1': ['fhvac-1', 'froof-3', 'felec-5', 'fplumb-4'] })
    const holds = holdsOf(s)
    expect(holds.get('fhvac-1')).toEqual({ kind: 'rfi', words: 'RFI-003, with the architect', late: false })
    expect(holds.get('froof-3')).toEqual({ kind: 'submittal', words: 'submittal 07 62 00-01', late: false })
    expect(holds.get('felec-5')?.kind).toBe('paperwork')
    expect(holds.get('fplumb-4')?.kind).toBe('change_order')
  })

  it('holds nothing once it is signed, and nothing once the office let it start', () => {
    const before = [...holdsOf(initialGcState()).keys()].sort()
    expect([...holdsOf(held([order(1, 'signed')], { 'co-1': ['fplumb-4'] })).keys()].sort()).toEqual(before)
    expect([...holdsOf(held([order(1, 'sent')], { 'co-1': ['fplumb-4'] }, ['co-1'])).keys()].sort()).toEqual(before)
  })
})
