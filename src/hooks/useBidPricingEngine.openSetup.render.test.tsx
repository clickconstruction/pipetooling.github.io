// @vitest-environment jsdom
/**
 * What a tab sets up by itself on a first open (finding 1031, punch lists #468 and #469), in `useBidPricingEngine`:
 *
 * - The Takeoffs tab's save of the Default takeoff book and the Labor load's mint of the estimate each carry the
 *   tag `open-setup`, one of the app's own, so the day list never counts an open as the person's change.
 * - A person's own pick of a book and a person's own first write stay untagged.
 * - Neither write is made on a robot's copy someone else opens. The Default book still shows, and the tab settles.
 * - The robot whose copy it is still gets both.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'

type Write = { table: string; op: string; row: unknown; tag: string | null }

const writes: Write[] = []
const tableData: Record<string, unknown[]> = {}

vi.mock('../lib/supabase', () => {
  function makeBuilder(table: string) {
    let single = false
    let op = 'select'
    let row: unknown = null
    let tag: string | null = null
    let settled = false
    const builder: Record<string, unknown> = {}
    const chain = ['select', 'insert', 'update', 'upsert', 'delete', 'eq', 'neq', 'is', 'in', 'or', 'ilike', 'order', 'limit', 'range', 'abortSignal']
    for (const m of chain) {
      builder[m] = (...args: unknown[]) => {
        if (m === 'insert' || m === 'update' || m === 'delete' || m === 'upsert') {
          op = m
          row = args[0] ?? null
        }
        return builder
      }
    }
    builder.setHeader = (name: string, value: string) => {
      if (name === 'x-bid-action') tag = value
      return builder
    }
    builder.single = () => { single = true; return builder }
    builder.maybeSingle = () => { single = true; return builder }
    const result = () => {
      if (op !== 'select' && !settled) {
        settled = true
        writes.push({ table, op, row, tag })
      }
      if (op === 'insert') {
        const inserted = { id: `${table}-new`, ...(row as object) }
        return Promise.resolve({ data: single ? inserted : [inserted], error: null })
      }
      if (op === 'update') return Promise.resolve({ data: single ? { id: 'b1' } : [{ id: 'b1' }], error: null })
      if (op !== 'select') return Promise.resolve({ data: single ? null : [], error: null })
      const rows = tableData[table] ?? []
      return Promise.resolve({ data: single ? rows[0] ?? null : rows, error: null, count: rows.length })
    }
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) => result().then(onFulfilled, onRejected)
    builder.catch = (onRejected?: (e: unknown) => unknown) => result().catch(onRejected)
    return builder
  }
  return {
    supabase: {
      from: (table: string) => makeBuilder(table),
      rpc: () => makeBuilder('rpc'),
      auth: { getSession: () => Promise.resolve({ data: { session: null }, error: null }) },
    },
  }
})

import { useBidPricingEngine } from './useBidPricingEngine'
import type { BidWithBuilder } from '../types/bidWithBuilder'

const ROBOT = 'robot-1'
const PERSON = 'person-1'
const twins: ReadonlySet<string> = new Set([ROBOT])

const hers = { id: 'b1', project_name: 'Lakeside Apartments', created_by: PERSON, estimator_id: PERSON, selected_bid_version_id: 'v1', selected_takeoff_book_version_id: null, materials_model: 'exact' } as unknown as BidWithBuilder
const copy = { id: 'b1', project_name: 'ZZ Shadow LAKESIDE', twin_source_bid_id: 'b0', created_by: ROBOT, estimator_id: ROBOT, selected_bid_version_id: 'v1', selected_takeoff_book_version_id: null, materials_model: 'exact' } as unknown as BidWithBuilder

function mount(bid: BidWithBuilder, tab: 'labor' | 'takeoffs', callerId: string) {
  return renderHook(() =>
    useBidPricingEngine({
      selectedBidForCounts: null,
      selectedBidForTakeoff: tab === 'takeoffs' ? bid : null,
      selectedBidForCostEstimate: bid,
      selectedBidForPricing: null,
      activeTab: tab,
      selectedServiceTypeId: 'st1',
      authUser: { id: callerId },
      twinUserIds: twins,
      setError: () => {},
      loadBids: async () => [],
    }),
  )
}

const into = (table: string, op: string) => writes.filter((w) => w.table === table && w.op === op)

describe('useBidPricingEngine · what a tab sets up on a first open', () => {
  beforeEach(() => {
    writes.length = 0
    for (const k of Object.keys(tableData)) delete tableData[k]
    tableData.bids_count_rows = [{ id: 'cr1', bid_id: 'b1', bid_version_id: 'v1', fixture: 'Lavatory', count: 4, sequence_order: 1 }]
    tableData.takeoff_book_versions = [{ id: 'tb1', name: 'Default', service_type_id: 'st1' }, { id: 'tb2', name: 'Multifamily', service_type_id: 'st1' }]
  })

  it('the load’s mint of the estimate is the app’s own, on a person’s bid', async () => {
    const { result } = mount(hers, 'labor', PERSON)
    act(() => result.current.setSelectedBidVersionId('b1', 'v1'))
    await act(async () => { await result.current.loadCostEstimateData('b1', null) })
    expect(into('cost_estimates', 'insert')).toEqual([{ table: 'cost_estimates', op: 'insert', row: { bid_id: 'b1' }, tag: 'open-setup' }])
    expect(result.current.costEstimateResolve).toEqual({ bidId: 'b1', status: 'ready' })
  })

  it('a person’s own first write of the estimate stays hers', async () => {
    const { result } = mount(hers, 'labor', PERSON)
    await act(async () => { await result.current.ensureCostEstimateForBid('b1') })
    expect(into('cost_estimates', 'insert')).toEqual([{ table: 'cost_estimates', op: 'insert', row: { bid_id: 'b1' }, tag: null }])
  })

  it('no estimate is minted on a robot’s copy a person opens, and the tab settles with no hours', async () => {
    const { result } = mount(copy, 'labor', PERSON)
    act(() => result.current.setSelectedBidVersionId('b1', 'v1'))
    await act(async () => { await result.current.loadCostEstimateData('b1', null) })
    expect(into('cost_estimates', 'insert')).toHaveLength(0)
    expect(into('cost_estimate_labor_rows', 'insert')).toHaveLength(0)
    expect(result.current.costEstimate).toBeNull()
    expect(result.current.costEstimateLaborRows).toEqual([])
    expect(result.current.costEstimateCountRows).toHaveLength(1)
    expect(result.current.costEstimateResolve).toEqual({ bidId: 'b1', status: 'ready' })
  })

  it('a person reads the estimate the robot left on its copy', async () => {
    tableData.cost_estimates = [{ id: 'ce1', bid_id: 'b1' }]
    const { result } = mount(copy, 'labor', PERSON)
    act(() => result.current.setSelectedBidVersionId('b1', 'v1'))
    await act(async () => { await result.current.loadCostEstimateData('b1', null) })
    expect(into('cost_estimates', 'insert')).toHaveLength(0)
    expect(result.current.costEstimate?.id).toBe('ce1')
  })

  it('the robot whose copy it is still gets its estimate, as the app’s own write', async () => {
    const { result } = mount(copy, 'labor', ROBOT)
    act(() => result.current.setSelectedBidVersionId('b1', 'v1'))
    await act(async () => { await result.current.loadCostEstimateData('b1', null) })
    expect(into('cost_estimates', 'insert')).toEqual([{ table: 'cost_estimates', op: 'insert', row: { bid_id: 'b1' }, tag: 'open-setup' }])
  })

  it('the Takeoffs tab saves the Default book as the app’s own, on a person’s bid', async () => {
    const { result } = mount(hers, 'takeoffs', PERSON)
    await act(async () => { await result.current.loadTakeoffBookVersions() })
    await waitFor(() => expect(result.current.selectedTakeoffBookVersionId).toBe('tb1'))
    await waitFor(() => expect(into('bids', 'update')).toHaveLength(1))
    expect(into('bids', 'update')[0]).toEqual({ table: 'bids', op: 'update', row: { selected_takeoff_book_version_id: 'tb1' }, tag: 'open-setup' })
  })

  it('a person’s own pick of a takeoff book stays hers', async () => {
    const { result } = mount({ ...hers, selected_takeoff_book_version_id: 'tb1' } as BidWithBuilder, 'takeoffs', PERSON)
    await act(async () => { await result.current.saveBidSelectedTakeoffBookVersion('b1', 'tb2') })
    expect(into('bids', 'update')).toEqual([{ table: 'bids', op: 'update', row: { selected_takeoff_book_version_id: 'tb2' }, tag: null }])
  })

  it('the Default book shows on a robot’s copy a person opens, and nothing is saved', async () => {
    const { result } = mount(copy, 'takeoffs', PERSON)
    await act(async () => { await result.current.loadTakeoffBookVersions() })
    await waitFor(() => expect(result.current.selectedTakeoffBookVersionId).toBe('tb1'))
    await act(async () => {})
    expect(into('bids', 'update')).toHaveLength(0)
  })

  it('the robot whose copy it is still gets the Default book saved', async () => {
    const { result } = mount(copy, 'takeoffs', ROBOT)
    await act(async () => { await result.current.loadTakeoffBookVersions() })
    await waitFor(() => expect(into('bids', 'update')).toHaveLength(1))
    expect(into('bids', 'update')[0]!.tag).toBe('open-setup')
  })
})
