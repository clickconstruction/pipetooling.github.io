// @vitest-environment jsdom
/**
 * Wiring smoke for the New Labor view (the Labor refresh PR 1): the head reads
 * completeness and the strip, the queue lists the zero rows with the book's
 * guess, the grid shows a source chip per filled row. Supabase is stubbed; the
 * applied book comes back empty, so every zero row is "no match".
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { JSXElementConstructor, ReactNode } from 'react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

import { BidsLaborNewView } from './BidsLaborNewView'
import type { CostEstimateLaborRow } from '../../lib/bids/bidPricingEngineTypes'
import { settle } from '../../test/renderSmokeMocks'
import { BidCellHistoryProvider } from '../../hooks/useBidHistoryCells'
import type { BidCellHistoryRpcRow } from '../../lib/bids/bidCellHistory'
import { moneyText } from '../../test/moneyText'

const row = (id: string, fixture: string, count: number, hrs: [number, number, number], extra: Partial<CostEstimateLaborRow> = {}): CostEstimateLaborRow =>
  ({ id, cost_estimate_id: 'ce-1', fixture, count, rough_in_hrs_per_unit: hrs[0], top_out_hrs_per_unit: hrs[1], trim_set_hrs_per_unit: hrs[2], is_fixed: false, kind: 'fixture', unit: 'each', source: null, source_note: null, sequence_order: 0, created_at: null, ...extra }) as CostEstimateLaborRow

const rows = [row('r1', 'Toilets', 4, [1, 1, 1]), row('r2', 'Gas drops', 5, [3, 1, 0]), row('r3', 'WHA-500', 1, [0, 0, 0]), row('r4', 'SAWCUTTING', 1, [0, 0, 0])]

function renderView(over: Partial<Parameters<typeof BidsLaborNewView>[0]> = {}, wrapper?: JSXElementConstructor<{ children: ReactNode }>) {
  return render(
    <BidsLaborNewView
      bidId="bid-1"
      bidValue={41_550}
      rows={rows}
      ratePerHour={35.76}
      materialsSource="none"
      appliedBookVersionId={null}
      setRowHours={vi.fn()}
      markCell={vi.fn()}
      cellA11y={() => ({})}
      cellSaveStyle={() => ({})}
      replaceRows={vi.fn()}
      getOrCreateFixtureTypeId={vi.fn(async () => ({ id: 'ft-1' }))}
      onFocusRate={vi.fn()}
      setError={vi.fn()}
      rowDomId={(f) => `labor-row-${f ?? ''}`}
      rowJumpFlashDomId={null}
      {...over}
    />,
    { wrapper },
  )
}

describe('BidsLaborNewView', () => {
  it('reads completeness and the strip off the rows', async () => {
    renderView()
    await settle()
    expect(screen.getByText('Not yet usable as a job budget')).toBeTruthy()
    expect(screen.getByText('hours on 2 of 4 rows')).toBeTruthy()
    expect(screen.getByText('2 rows need hours ↓')).toBeTruthy()
    expect(screen.getByText('rate set')).toBeTruthy()
    // 4 toilets × 3 h + 5 gas drops × 4 h = 32 h → 2 crew-days → $1,144.32
    expect(screen.getAllByText('32').length).toBeGreaterThanOrEqual(1) // the Field hours tile (and the totals row)
    expect(screen.getAllByText(moneyText('$1,144.32')).length).toBeGreaterThanOrEqual(1) // the Labor $ tile and the bottom line
    expect(screen.getByText('$1,298')).toBeTruthy() // 41,550 ÷ 32
  })

  it('queues the zero rows with a Read as picker and a Save button; filled rows carry a source chip', async () => {
    renderView()
    await settle()
    const queue = screen.getByTestId('labor-queue')
    expect(within(queue).getByText('2 rows need hours')).toBeTruthy()
    expect(within(queue).getByText('WHA-500')).toBeTruthy()
    expect(within(queue).getByText('SAWCUTTING')).toBeTruthy()
    expect(within(queue).getAllByLabelText(/^Read .* as$/)).toHaveLength(2)
    expect(within(queue).getAllByRole('button', { name: /^Save/ })).toHaveLength(2)
    // Each queue row names its kind (v2.3291): Fixture · Task · Sub, Fixture pressed by default.
    expect(within(queue).getAllByRole('group', { name: /is a$/ })).toHaveLength(2)
    expect(within(queue).getAllByRole('button', { name: 'Fixture', pressed: true })).toHaveLength(2)
    expect(within(queue).getAllByRole('button', { name: 'Sub', pressed: false })).toHaveLength(2)
    expect(screen.getByText('2 rows with hours')).toBeTruthy()
    // No book → every filled row reads as typed.
    expect(screen.getAllByText('✎ typed')).toHaveLength(2)
    expect(screen.getByText('2 typed · 2 pending above')).toBeTruthy()
  })

  it('says every row has hours when the queue is empty and offers the rate when none is set', async () => {
    renderView({ rows: rows.slice(0, 2), ratePerHour: null })
    await settle()
    expect(screen.getByText('Every row has hours.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'set a labor rate ↓' })).toBeTruthy()
    expect(screen.getByText('no labor rate')).toBeTruthy()
  })
})

describe('BidsLaborNewView · kinds and units (v2.3291)', () => {
  it('a sub line is answered without hours, a per-100-ft row says so, and a robot row wears its chip', async () => {
    renderView({
      rows: [
        row('r1', 'Toilets', 4, [1, 1, 1]),
        row('r2', 'ft of 2IN WASTE', 729.5, [4, 0, 0], { unit: 'per_100ft', source: 'typed' }),
        row('r3', 'Ramirez excavation', 1, [0, 0, 0], { kind: 'sub', source: 'typed', source_note: 'sub line — priced under direct costs' }),
        row('r4', 'HB-3', 2, [1, 0.5, 1], { source: 'robot' }),
      ],
    })
    await settle()
    // 12 + 29.18 + 0 + 5 = 46.2 h; the sub line is not a row that needs hours.
    expect(screen.getByText('Every row has hours.')).toBeTruthy()
    expect(screen.getByText('hours on 3 of 3 rows')).toBeTruthy()
    expect(screen.getByText('1 sub line')).toBeTruthy()
    expect(screen.getByText('sub · priced under direct costs')).toBeTruthy()
    expect(screen.getByText('hours per 100 ft · 729.5 ft')).toBeTruthy()
    expect(screen.getByText('✎ typed · per 100 ft')).toBeTruthy()
    expect(screen.getByText('🤖 robot')).toBeTruthy()
    expect(screen.getAllByText('46.2').length).toBeGreaterThanOrEqual(1) // the Field hours tile and the totals row
    expect(screen.getByText('2 typed · 1 robot · 1 sub')).toBeTruthy() // Toilets has no book to match, so it reads typed too
  })
  it('the Other direct tile is on the head, empty until the view returns rows', async () => {
    renderView()
    await settle()
    const t = screen.getByTestId('labor-other-direct')
    expect(within(t).getByText('Other direct')).toBeTruthy()
    expect(within(t).getByText('equipment · permits · subs · waste · other, below')).toBeTruthy()
  })
})

describe('BidsLaborNewView · the crew rate and the bottom line (v2.3294)', () => {
  const crewRate = { avgFieldWage: 29.8, fieldHours: 3_120, burden: 1.2, companyRate: 35.76, overheadPerFieldHour: 11.5, fromYmd: '2026-06-13', toYmd: '2026-09-11' }
  it('a reader of no wage reads the bid labor recorded as hours alone, with the part split from office days (punch list #475)', async () => {
    renderView({ teamLabor: { hours: 5.5, cost: 0, people: ['Dana'], note: '2.5 h of it split from office days', showDollars: false } })
    await settle()
    const line = screen.getByTestId('labor-bid-labor-recorded')
    expect(line.textContent).toContain('5.5 h · 2.5 h of it split from office days · in the overhead pool')
    expect(line.textContent).not.toContain('$')
  })

  it('with no rate on the bid, costs at the company rate and offers to save it; the overhead tile and bid labor are facts', async () => {
    const onUseCompanyRate = vi.fn()
    renderView({ ratePerHour: null, crewRate, onUseCompanyRate, teamLabor: { hours: 12.5, cost: 446, people: ['Wendi'] }, materials: { rough: 40_000, top: 15_000, trim: 6_300 }, costEstimate: { driving_cost_rate: 0.7, hours_per_trip: 8 } as never, distanceFromOffice: '41', countRowsLength: 4, directCostTables: { sub: [{ rough_in: 6_500 }], permit: [{ rough_in: 1_240 }] } })
    await settle()
    const card = screen.getByTestId('labor-crew-rate')
    expect(within(card).getByText(moneyText('$35.76/h'))).toBeTruthy()
    expect(within(card).getByText(moneyText('= $29.80 avg recorded field wage (90 d, 3,120 h) × 1.20 burden'))).toBeTruthy()
    expect(within(card).getByText('company rate')).toBeTruthy()
    within(card).getByRole('button', { name: 'save it on the bid' }).click()
    expect(onUseCompanyRate).toHaveBeenCalledWith(35.76)
    expect(within(screen.getByTestId('labor-bid-labor-recorded')).getByText(moneyText('12.5 h · $446.00'))).toBeTruthy()
    expect(screen.getByText('rate set')).toBeTruthy() // completeness reads the effective rate
    expect(within(screen.getByTestId('labor-overhead-per-hour')).getByText(moneyText('$11.50'))).toBeTruthy()
    // 32 h × $35.76 = $1,144.32 labor; driving 32/8 × 0.7 × 41 = $114.80; other direct $7,740; materials $61,300 → $70,299.12; margin at $41,550 is negative
    const line = screen.getByTestId('labor-bottom-line')
    expect(within(line).getByText(moneyText('$1,144.32'))).toBeTruthy()
    expect(within(line).getByText(moneyText('$114.80'))).toBeTruthy()
    expect(within(line).getByText(moneyText('$7,740.00'))).toBeTruthy()
    expect(within(line).getByText(moneyText('$70,299.12'))).toBeTruthy()
    expect(within(line).getByText(moneyText('-69% margin at $41,550.00'))).toBeTruthy()
  })
  it('with a rate on the bid, the override wins and can be cleared back to the company rate', async () => {
    const onClearRate = vi.fn()
    renderView({ ratePerHour: 35, crewRate, onClearRate })
    await settle()
    const card = screen.getByTestId('labor-crew-rate')
    expect(within(card).getByText(moneyText('$35.00/h override'))).toBeTruthy()
    within(card).getByRole('button', { name: 'use company rate' }).click()
    expect(onClearRate).toHaveBeenCalled()
  })
  it('with neither, asks for a rate', async () => {
    renderView({ ratePerHour: null, crewRate: null })
    await settle()
    expect(within(screen.getByTestId('labor-crew-rate')).getByText('no rate')).toBeTruthy()
    expect(screen.getByText('no labor rate')).toBeTruthy()
  })
  it('shows what the trucks cost per field hour beside the rate, and adds none of it (Wheels PR 3, v2.5039)', async () => {
    renderView({ ratePerHour: null, crewRate, fleetTruckRate: { rate: 2.5, fixedUsd: 2996.28, fieldHours: 1199.6, trucks: 13, days: 90 }, countRowsLength: 4 })
    await settle()
    const trucks = within(screen.getByTestId('labor-crew-rate')).getByTestId('labor-fleet-truck-rate')
    expect(within(trucks).getByText(moneyText('$2.50/field h'))).toBeTruthy()
    expect(within(trucks).getByText(moneyText('= $2,996.28 insurance, registration, service and wear on 13 trucks ÷ 1,200 field h (90 d) · shown, not added'))).toBeTruthy()
    // 32 h at the company rate, as without the trucks: $1,144.32, never 32 h × $38.26 = $1,224.32
    const line = screen.getByTestId('labor-bottom-line')
    expect(within(line).getAllByText(moneyText('$1,144.32')).length).toBeGreaterThan(0)
    expect(within(line).queryByText(moneyText('$1,224.32'))).toBeNull()
  })
  it('no truck line when the read failed or the crew logged no field hours', async () => {
    const { unmount } = renderView({ crewRate, fleetTruckRate: null })
    await settle()
    expect(screen.queryByTestId('labor-fleet-truck-rate')).toBeNull()
    unmount()
    renderView({ crewRate, fleetTruckRate: { rate: null, fixedUsd: 109.29, fieldHours: 0, trucks: 4, days: 90 } })
    await settle()
    expect(screen.queryByTestId('labor-fleet-truck-rate')).toBeNull()
  })
})

describe('BidsLaborNewView · calibration (v2.3307)', () => {
  it('says no linked jobs yet on a book without evidence, and reads the multiplier off linked finished jobs', async () => {
    renderView({ appliedBookVersionId: 'book-1', calibrationJobs: [], calibrationLoaded: true })
    await settle()
    expect(within(screen.getByTestId('labor-book-vs-jobs')).getByText('no linked jobs yet')).toBeTruthy()
  })
  it('the tile names the multiplier from the jobs that qualify', async () => {
    const rowOf = (fixture: string, count: number, h: number) => ({ fixture, count, is_fixed: false, rough_in_hrs_per_unit: h, top_out_hrs_per_unit: 0, trim_set_hrs_per_unit: 0 })
    renderView({
      appliedBookVersionId: 'book-1',
      calibrationLoaded: true,
      calibrationJobs: [
        { jobId: 'j1', label: 'J650 AXO', bidId: 'b1', pctDone: 100, fieldDays: 22, actualHours: 118, rows: [rowOf('Toilets', 100, 1)] },
        { jobId: 'j2', label: 'J1007 SKYLAB', bidId: 'b2', pctDone: 31, fieldDays: 3, actualHours: 43, rows: [rowOf('Toilets', 10, 1)] },
      ],
    })
    await settle()
    const tile = screen.getByTestId('labor-book-vs-jobs')
    expect(within(tile).getByText('×1.18')).toBeTruthy()
    expect(within(tile).getByText('book runs ×1.18 light · 1 job')).toBeTruthy()
  })
})

describe('BidsLaborNewView · one book and who may recalibrate (v2.3597)', () => {
  const job = (id: string, actual: number) => ({ jobId: id, label: `J${id}`, bidId: 'bid-1', pctDone: 100, fieldDays: 12, actualHours: actual, rows: [{ fixture: 'Toilets', count: 4, is_fixed: false, kind: 'fixture', unit: 'each', rough_in_hrs_per_unit: 1, top_out_hrs_per_unit: 1, trim_set_hrs_per_unit: 1 }] })
  it('with no book for the trade the line says so; with one it names it — no picker either way', async () => {
    const { unmount } = renderView()
    await settle()
    expect(screen.queryByLabelText('Labor book')).toBeNull()
    expect(within(screen.getByTestId('labor-book-line')).getByText(/no labor book yet/)).toBeTruthy()
    unmount()
    renderView({ appliedBookVersionId: 'v1', appliedBookName: '🤖 Robot Default', tradeName: 'Plumbing' })
    await settle()
    const line = screen.getByTestId('labor-book-line')
    expect(within(line).getByText('🤖 Robot Default')).toBeTruthy()
    expect(within(line).getByText('· Plumbing')).toBeTruthy()
  })
  it('a leader sees Set on the Book vs jobs tile, an estimator Propose, the office neither; a standing proposal is named', async () => {
    const jobs = [job('1', 40), job('2', 38)] // 12 h predicted each → ×3.25
    const leader = renderView({ appliedBookVersionId: 'v1', calibrationJobs: jobs, calibrationLoaded: true, viewer: { userId: 'u1', role: 'dev' } })
    await settle()
    let tile = screen.getByTestId('labor-book-vs-jobs')
    expect(within(tile).getByText('×3.25')).toBeTruthy()
    expect(within(tile).getByTestId('labor-book-set')).toBeTruthy() // disabled: the stubbed book is empty, so nothing to move
    expect(within(tile).queryByTestId('labor-book-propose')).toBeNull()
    leader.unmount()
    const estimator = renderView({ appliedBookVersionId: 'v1', calibrationJobs: jobs, calibrationLoaded: true, viewer: { userId: 'u1', role: 'estimator' } })
    tile = screen.getByTestId('labor-book-vs-jobs')
    expect(within(tile).getByTestId('labor-book-propose').textContent).toBe('Propose ×3.25')
    expect(within(tile).queryByTestId('labor-book-set')).toBeNull()
    estimator.unmount()
    renderView({ appliedBookVersionId: 'v1', calibrationJobs: jobs, calibrationLoaded: true, viewer: { userId: 'u1', role: 'assistant' }, bookProposal: { multiplier: 3.25, byName: 'Wendi', at: '2026-09-18T20:00:00Z' } })
    tile = screen.getByTestId('labor-book-vs-jobs')
    expect(within(tile).queryByTestId('labor-book-set')).toBeNull()
    expect(within(tile).queryByTestId('labor-book-propose')).toBeNull()
    expect(within(tile).getByTestId('labor-book-proposal').textContent).toContain('proposed ×3.25 by Wendi · Sep 18')
  })

  it('splits the hours into the base and what the alternate adds when the bid has an alternate group (v2.4191)', async () => {
    renderView({
      countRows: [
        { fixture: 'Toilets', count: 3, group_tag: 'Restroom A' },
        { fixture: 'Toilets', count: 1, group_tag: 'Break room' },
        { fixture: 'Gas drops', count: 5, group_tag: null },
      ],
      alternateTags: ['Break room'],
    })
    await settle()
    const split = screen.getByTestId('labor-alt-split')
    // Toilets 4 × 3 h = 12 h, one of the four in the alternate → 3 h; gas drops 20 h in the base.
    expect(within(split).getByText('+ Break room')).toBeTruthy()
    expect(within(split).getByText('29')).toBeTruthy()
    expect(within(split).getByText('3')).toBeTruthy()
    expect(within(split).getByText(moneyText('$107.28'))).toBeTruthy() // 3 h × $35.76
    expect(within(split).getByText(moneyText('$1,037.04'))).toBeTruthy() // 29 h × $35.76
  })

  it('v2.4202: with each count row\'s takeoff materials the card adds Materials and Direct cost by scope', async () => {
    renderView({
      countRows: [
        { id: 'c1', fixture: 'Toilets', count: 3, group_tag: 'Restroom A' },
        { id: 'c2', fixture: 'Toilets', count: 1, group_tag: 'Break room' },
        { id: 'c3', fixture: 'Gas drops', count: 5, group_tag: null },
      ],
      alternateTags: ['Break room'],
      materialsByCountRowId: { c1: 300, c2: 100, c3: 500 },
    })
    await settle()
    const split = screen.getByTestId('labor-alt-split')
    expect(within(split).getByText('Materials')).toBeTruthy()
    expect(within(split).getByText(moneyText('$800.00'))).toBeTruthy() // base: 300 + 500
    expect(within(split).getByText(moneyText('$100.00'))).toBeTruthy() // the alternate
    expect(within(split).getByText(moneyText('$900.00'))).toBeTruthy() // with it
    expect(screen.getByTestId('labor-alt-direct')).toBeTruthy()
    expect(within(split).queryByText(/Materials split the same way/)).toBeNull()
  })

  it('without per-row materials the card keeps the Takeoffs footnote', async () => {
    renderView({ countRows: [{ fixture: 'Toilets', count: 3, group_tag: 'Restroom A' }, { fixture: 'Toilets', count: 1, group_tag: 'Break room' }], alternateTags: ['Break room'] })
    await settle()
    expect(within(screen.getByTestId('labor-alt-split')).getByText(/Materials split the same way/)).toBeTruthy()
    expect(screen.queryByTestId('labor-alt-direct')).toBeNull()
  })

  it('draws no split on a bid without alternates', async () => {
    renderView({ countRows: [{ fixture: 'Toilets', count: 4, group_tag: 'Restroom A' }], alternateTags: [] })
    await settle()
    expect(screen.queryByTestId('labor-alt-split')).toBeNull()
  })
})

describe('BidsLaborNewView · Past values on the needs-hours rows (the owner’s call of 2026-10-09)', () => {
  // ZZ Test's WH: 2.25 h of rough in, wiped to 0 h on Wed 2026-10-07, so the row sits in the queue.
  const wh = row('r-wh', 'WH', 1, [0, 0, 0])
  const pastOf = (over: Partial<BidCellHistoryRpcRow> = {}): BidCellHistoryRpcRow => ({
    cell_key: 'labor:r-wh:rough_in_hrs_per_unit', name_key: 'labor:wh:rough_in_hrs_per_unit', kind: 'changed', column_name: 'rough_in_hrs_per_unit', label: 'WH', value: 2.25,
    changed_by_name: 'Robert', changed_at: '2026-10-07T15:00:00.000Z', rank: 1, total: 1, ...over,
  })
  const withHistory = (load: (bidId: string) => Promise<BidCellHistoryRpcRow[]>) =>
    function HistoryOn({ children }: { children: ReactNode }) {
      return <BidCellHistoryProvider bidId="bid-1" load={load}>{children}</BidCellHistoryProvider>
    }

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('a wiped row shows its earlier hours under its own stage box in the queue', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-09T18:00:00.000Z'))
    localStorage.setItem('bid_history_cells_v1', 'on')
    renderView({ rows: [row('r1', 'Toilets', 4, [1, 1, 1]), wh] }, withHistory(async () => [pastOf()]))
    await settle()
    const queue = screen.getByTestId('labor-queue')
    expect(within(queue).getByText('WH')).toBeTruthy()
    const past = within(queue).getAllByTestId('bid-cell-past')
    expect(past.map((el) => el.textContent)).toEqual(['2.25 h · Robert · Wed'])
    // Under Rough In, the stage whose hours were wiped, and not under Top Out or Trim Set.
    expect(past[0]!.previousElementSibling?.getAttribute('aria-label')).toMatch(/^Rough In hours/)
  })

  it('a re-imported WH, a new row with no past of its own, borrows the removed row’s hours by name', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-09T18:00:00.000Z'))
    localStorage.setItem('bid_history_cells_v1', 'on')
    const removed = pastOf({ cell_key: 'labor:r-old:rough_in_hrs_per_unit', kind: 'removed' })
    renderView({ rows: [wh] }, withHistory(async () => [removed]))
    await settle()
    const past = within(screen.getByTestId('labor-queue')).getAllByTestId('bid-cell-past')
    expect(past.map((el) => el.textContent)).toEqual(['an earlier WH row · 2.25 h · removed Wed'])
    expect(past[0]!.style.fontStyle).toBe('italic')
  })

  it('with Past values off the queue reads nothing and draws nothing', async () => {
    const load = vi.fn(async () => [pastOf()])
    renderView({ rows: [wh] }, withHistory(load))
    await settle()
    expect(load).not.toHaveBeenCalled()
    expect(within(screen.getByTestId('labor-queue')).queryByTestId('bid-cell-past')).toBeNull()
  })
})

describe('BidsLaborNewView · a phone’s width (v2.9613)', () => {
  it('at a desk the grid keeps its seven columns and the queue row its three', async () => {
    renderView()
    await settle()
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Row on the count sheet', 'Count', 'RI', 'TO', 'TS', 'Hours', 'Where the hours came from'])
    expect(screen.queryAllByTestId('labor-row-where-from')).toHaveLength(0)
    const queueRow = document.getElementById('labor-row-WHA-500')!
    expect(queueRow.getAttribute('data-layout')).toBeNull()
    expect(queueRow.style.display).toBe('grid')
    // The kind switch sits under the name, in the row's first column.
    expect(within(queueRow.firstElementChild as HTMLElement).getByRole('group', { name: 'WHA-500 is a' })).toBeTruthy()
  })

  it('the grid has five columns: the count beside the name, every stage box, and where the hours came from on the row’s second line', async () => {
    renderView({ narrow: true })
    await settle()
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Row on the count sheet', 'RI', 'TO', 'TS', 'Hours'])
    const first = document.getElementById('labor-row-Toilets')!
    expect(first.tagName).toBe('TR')
    expect(first.children).toHaveLength(5)
    expect(first.children[0]!.textContent).toBe('Toilets ×4')
    // All three stage boxes are in the row: none is left to a sideways scroll.
    expect(within(first).getAllByRole('spinbutton')).toHaveLength(3)
    expect(first.children[4]!.textContent).toBe('12')
    const second = first.nextElementSibling as HTMLElement
    expect(second.getAttribute('data-testid')).toBe('labor-row-where-from')
    expect((second.firstElementChild as HTMLTableCellElement).colSpan).toBe(5)
    expect(within(second).getByText('✎ typed')).toBeTruthy()
    expect(screen.getAllByTestId('labor-row-where-from')).toHaveLength(2)
    // The totals keep their four figures, and what the rows are made of drops to a line of its own.
    const totals = screen.getByText('Totals').closest('tr')!
    expect([...totals.children].map((c) => c.textContent)).toEqual(['Totals', '19', '9', '4', '32'])
    expect((screen.getByText('2 typed · 2 pending above') as HTMLTableCellElement).colSpan).toBe(5)
  })

  it('a queue row is a stack: the name, the kind switch, Read as, the three boxes and Save each on a line of the card’s width', async () => {
    renderView({ narrow: true })
    await settle()
    const queueRow = document.getElementById('labor-row-WHA-500')!
    expect(queueRow.getAttribute('data-layout')).toBe('stack')
    expect(queueRow.style.display).toBe('flex')
    expect(queueRow.style.flexDirection).toBe('column')
    const parts = [...queueRow.children] as HTMLElement[]
    expect(parts).toHaveLength(5)
    expect(parts[0]!.textContent).toBe('WHA-500 ×1no match in the book')
    // The switch is a line of its own, never under the stage boxes.
    expect(parts[1]!.getAttribute('role')).toBe('group')
    expect(parts[1]!.style.display).toBe('flex')
    expect(within(parts[2]!).getByLabelText('Read WHA-500 as')).toBeTruthy()
    const boxes = within(parts[3]!).getAllByRole('spinbutton')
    expect(boxes).toHaveLength(3)
    for (const box of boxes) expect((box as HTMLElement).style.width).toBe('100%')
    expect(parts[3]!.textContent).toBe('RITOTS')
    expect(parts[4]!.tagName).toBe('BUTTON')
    expect(parts[4]!.textContent).toBe('Save')
    expect(parts[4]!.style.width).toBe('100%')
  })

  it('a sub line on a phone says its words where the boxes would be', async () => {
    renderView({ narrow: true })
    await settle()
    const queueRow = document.getElementById('labor-row-WHA-500')!
    fireEvent.click(within(queueRow).getByRole('button', { name: 'Sub' }))
    expect(within(queueRow).queryAllByRole('spinbutton')).toHaveLength(0)
    expect(within(queueRow).queryByLabelText('Read WHA-500 as')).toBeNull()
    expect(within(queueRow).getByText(/A subcontractor's line/)).toBeTruthy()
  })
})
