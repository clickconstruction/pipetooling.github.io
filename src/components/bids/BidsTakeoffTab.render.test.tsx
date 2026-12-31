// @vitest-environment jsdom
/**
 * Render-smoke tests for BidsTakeoffTab — the safety net for its
 * sub-decomposition (see docs/BIDS_TAKEOFF_TAB_ARCHITECTURE.md). Pins
 * crash-on-mount for the main regions BEFORE extractions move code: the
 * no-bid picker and the two Combined views (Old retired v2.3588), which a bid
 * still flagged By Stage opens on too (By Stage retired v2.4389). The assembly picker also checks both destinations.
 *
 * The tab is a props component (its selection + engine live in Bids.tsx), so
 * this is a makeProps exercise over the ~53-prop seam; supabase is stubbed
 * for the tab's own mount-time loads.
 */
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'

// A test that saves rows sets `inserted.answer`: the row an insert into a table reads back. Unset, every insert
// answers as the plain stub does. The answer comes a beat later and with no event current, as a network's does in
// a browser: React's dev build leaves jsdom's `window.event` on the click for good, which makes every later state
// set render at once, and a line that one render writes and its effect clears is never seen to go.
const inserted = vi.hoisted(() => ({ answer: null as null | ((table: string, row: Record<string, unknown>) => unknown) }))
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  const stub = makeSupabaseStub()
  return {
    supabase: {
      ...stub,
      from: (table: string) => {
        const builder = stub.from()
        const plainInsert = builder.insert as (row: unknown) => unknown
        builder.insert = (row: Record<string, unknown>) => {
          const made = inserted.answer?.(table, row)
          if (made === undefined) return plainInsert(row)
          const answer = () =>
            new Promise((resolve) =>
              setTimeout(() => {
                ;(window as unknown as { event?: Event }).event = undefined
                resolve({ data: made, error: null })
              }, 0),
            )
          return { select: () => ({ single: answer }) }
        }
        return builder
      },
    },
  }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const loadStageSplits = vi.fn(async (_supabase: unknown, _bidId: string) => [])
vi.mock('../../lib/bids/materialsByStageIo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/bids/materialsByStageIo')>()),
  loadStageSplitsForBid: (supabase: unknown, bidId: string) => loadStageSplits(supabase, bidId),
}))

import * as catalog from '../../lib/materials/partsCatalog'
import * as lines from '../../hooks/useTakeoffRoughLines'
import { BidsTakeoffTab } from './BidsTakeoffTab'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'

type Props = Parameters<typeof BidsTakeoffTab>[0]

function makeBid(p: Record<string, unknown> = {}) {
  return {
    id: 'bid-1',
    bid_number: '101',
    project_name: 'Smoke Project',
    builder_name: 'Smoke Builder',
    materials_model: 'rough',
    service_type_id: 'st-1',
    created_at: '2026-07-01T00:00:00Z',
    ...p,
  } as unknown as NonNullable<Props['selectedBidForTakeoff']>
}

function makeProps(overrides: Partial<Props> = {}): Props {
  return {
    bids: [],
    selectedBidForTakeoff: null,
    selectedBidVersionId: null,
    selectedBidForCostEstimate: null,
    narrowViewport640: false,
    bidPreview: null as unknown as Props['bidPreview'],
    error: null,
    setError: vi.fn(),
    selectedServiceTypeId: 'st-1',
    serviceTypes: [],
    loadBids: vi.fn(async () => []),
    activeTab: 'takeoffs',
    costEstimatePOModalTaxPercent: '8.25',
    setCostEstimatePOModalTaxPercent: vi.fn(),
    takeoffCountRows: [],
    takeoffRoughPartLines: [],
    setTakeoffRoughPartLines: vi.fn(),
    takeoffRoughCatalogLowestByPartId: {},
    setTakeoffRoughCatalogLowestByPartId: vi.fn(),
    materialTemplates: [],
    takeoffBookVersions: [],
    takeoffBookEntries: [],
    setTakeoffBookEntries: vi.fn(),
    selectedTakeoffBookVersionId: null,
    setSelectedTakeoffBookVersionId: vi.fn(),
    takeoffBookEntriesVersionId: null,
    setTakeoffBookEntriesVersionId: vi.fn(),
    costEstimateCountRows: [],
    costEstimateMaterialTotalRoughIn: 0,
    loadTakeoffBookVersions: vi.fn(async () => {}),
    loadTakeoffBookEntries: vi.fn(async () => {}),
    saveBidSelectedTakeoffBookVersion: vi.fn(async () => {}),
    loadMaterialTemplates: vi.fn(async () => {}),
    onSelectBid: vi.fn(),
    onClose: vi.fn(),
    onEditBid: vi.fn(),
    ledgerPrefixMap: {},
    onlyMyBids: false,
    setOnlyMyBids: vi.fn(),
    isMyBid: vi.fn(() => false),
    ...overrides,
  } as unknown as Props
}

const PICKER_ANCHOR = 'Search bids (bid #, project name, or GC/Builder)...'

describe('BidsTakeoffTab render smoke', () => {
  it('mounts the bid picker when no bid is selected', async () => {
    renderWithProviders(<BidsTakeoffTab {...makeProps()} />)
    await settle()
    expect(screen.getByPlaceholderText(PICKER_ANCHOR)).toBeTruthy()
  })

  it('opens a bid still flagged By Stage on One item at a time like any other bid, with no Materials pills (v2.4389)', async () => {
    window.localStorage.removeItem('bids_takeoff_view_v1')
    renderWithProviders(
      <BidsTakeoffTab {...makeProps({ selectedBidForTakeoff: makeBid({ materials_model: 'exact' }) })} />,
    )
    expect(await screen.findByTestId('takeoff-focus-view')).toBeTruthy()
    expect(screen.getByTestId('takeoff-view-chooser')).toBeTruthy()
    expect(screen.queryByPlaceholderText(PICKER_ANCHOR)).toBeNull()
    expect(screen.queryByRole('button', { name: 'By Stage' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Combined' })).toBeNull()
    expect(screen.queryByText('Create purchase orders for Stages')).toBeNull()
  })

  it('mounts a Combined bid on One item at a time by default, with the chooser up on a fresh device (v2.3588)', async () => {
    window.localStorage.removeItem('bids_takeoff_view_v1')
    renderWithProviders(
      <BidsTakeoffTab {...makeProps({ selectedBidForTakeoff: makeBid({ materials_model: 'rough' }) })} />,
    )
    expect(await screen.findByTestId('takeoff-focus-view')).toBeTruthy()
    expect(screen.getByTestId('takeoff-view-chooser')).toBeTruthy()
    expect(screen.getByRole('tablist', { name: 'Takeoffs view' })).toBeTruthy()
  })

  it('puts the view pills at the right end of the title row, in the group that holds Print (v2.4416)', async () => {
    renderWithProviders(
      <BidsTakeoffTab {...makeProps({ selectedBidForTakeoff: makeBid({ materials_model: 'rough' }) })} />,
    )
    await screen.findByTestId('takeoff-focus-view')
    const pills = screen.getByRole('tablist', { name: 'Takeoffs view' })
    const print = screen.getByRole('button', { name: 'Print' })
    expect(pills.textContent).toContain('Switch view')
    expect(pills.parentElement).toBe(print.parentElement)
    expect(pills.compareDocumentPosition(print) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const header = document.getElementById('takeoff-header') as HTMLElement
    expect(header.lastElementChild).toBe(pills.parentElement)
  })

  // The two Combined views (v2.2778 / v2.2781) — pinned through Old's retirement (v2.3588).
  it('mounts One item at a time (new1) on a Combined bid', async () => {
    window.localStorage.setItem('bids_takeoff_view_v1', 'new1')
    try {
      renderWithProviders(
        <BidsTakeoffTab
          {...makeProps({
            selectedBidForTakeoff: makeBid({ materials_model: 'rough' }),
            takeoffCountRows: [{ id: 'row-1', bid_id: 'bid-1', fixture: 'WC-1', count: 2, sequence_order: 1 } as unknown as Props['takeoffCountRows'][number]],
          })}
        />,
      )
      expect(await screen.findByTestId('takeoff-focus-view')).toBeTruthy()
      expect(screen.getByTestId('takeoff-coverage-strip')).toBeTruthy()
      expect(screen.queryByText('Apply Matching Fixture Assemblies')).toBeNull()
    } finally {
      window.localStorage.removeItem('bids_takeoff_view_v1')
    }
  })

  it('hops One item at a time → Sheet view and remembers the pick (v2.2998)', async () => {
    window.localStorage.setItem('bids_takeoff_view_v1', 'new1')
    try {
      renderWithProviders(
        <BidsTakeoffTab
          {...makeProps({
            selectedBidForTakeoff: makeBid({ materials_model: 'rough' }),
            takeoffCountRows: [{ id: 'row-1', bid_id: 'bid-1', fixture: 'WC-1', count: 2, sequence_order: 1 } as unknown as Props['takeoffCountRows'][number]],
          })}
        />,
      )
      expect(await screen.findByTestId('takeoff-focus-view')).toBeTruthy()
      fireEvent.click(screen.getByText('Sheet view'))
      expect(await screen.findByTestId('takeoff-cost-rail-view')).toBeTruthy()
      expect(screen.queryByTestId('takeoff-focus-view')).toBeNull()
      expect(window.localStorage.getItem('bids_takeoff_view_v1')).toBe('new2')
    } finally {
      window.localStorage.removeItem('bids_takeoff_view_v1')
    }
  })

  it('asks which view to use the first time a Combined bid opens on a device, and a pick opens it (v2.3082)', async () => {
    window.localStorage.removeItem('bids_takeoff_view_v1')
    try {
      renderWithProviders(
        <BidsTakeoffTab
          {...makeProps({
            selectedBidForTakeoff: makeBid({ materials_model: 'rough' }),
            takeoffCountRows: [{ id: 'row-1', bid_id: 'bid-1', fixture: 'WC-1', count: 2, sequence_order: 1 } as unknown as Props['takeoffCountRows'][number]],
          })}
        />,
      )
      const chooser = await screen.findByTestId('takeoff-view-chooser')
      expect(chooser.textContent).toContain('How do you want to cost this takeoff?')
      expect(chooser.textContent).toContain("You can switch views at any time without losing your work. We'll remember your preference.")
      expect(chooser.textContent).toContain('BP101 Smoke Project')
      fireEvent.click(screen.getByRole('button', { name: /^Sheet$/ }))
      expect(await screen.findByTestId('takeoff-cost-rail-view')).toBeTruthy()
      expect(screen.queryByTestId('takeoff-view-chooser')).toBeNull()
      expect(window.localStorage.getItem('bids_takeoff_view_v1')).toBe('new2')
      fireEvent.click(screen.getByRole('tab', { name: 'One item at a time' }))
      expect(await screen.findByTestId('takeoff-focus-view')).toBeTruthy()
      expect(window.localStorage.getItem('bids_takeoff_view_v1')).toBe('new1')
      fireEvent.keyDown(screen.getByRole('tab', { name: 'One item at a time', selected: true }), { key: 'ArrowRight' })
      expect(await screen.findByTestId('takeoff-cost-rail-view')).toBeTruthy()
      expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Sheet', selected: true }))
      expect(window.localStorage.getItem('bids_takeoff_view_v1')).toBe('new2')
    } finally {
      window.localStorage.removeItem('bids_takeoff_view_v1')
    }
  })

  it('does not ask again once the device remembers a view — a remembered pick of the retired Old lands on One item at a time (v2.3165, v2.3588)', async () => {
    window.localStorage.setItem('bids_takeoff_view_v1', 'old')
    try {
      renderWithProviders(
        <BidsTakeoffTab
          {...makeProps({
            selectedBidForTakeoff: makeBid({ materials_model: 'rough' }),
            takeoffCountRows: [{ id: 'row-1', bid_id: 'bid-1', fixture: 'WC-1', count: 2, sequence_order: 1 } as unknown as Props['takeoffCountRows'][number]],
          })}
        />,
      )
      expect(await screen.findByTestId('takeoff-focus-view')).toBeTruthy()
      expect(screen.queryByTestId('takeoff-view-chooser')).toBeNull()
      expect(screen.queryByTestId('takeoff-cost-rail-view')).toBeNull()
      expect(screen.queryByText('Apply Matching Fixture Assemblies')).toBeNull()
    } finally {
      window.localStorage.removeItem('bids_takeoff_view_v1')
    }
  })

  it('adds parts or one bundle only from the chosen action on a matching assembly', async () => {
    window.localStorage.setItem('bids_takeoff_view_v1', 'new2')
    const parts = vi.fn(async () => {})
    const bundle = vi.fn(async () => {})
    const useLines = lines.useTakeoffRoughLines
    const hook = vi.spyOn(lines, 'useTakeoffRoughLines').mockImplementation(function useLocalLines(args) {
      return { ...useLines(args), applyRoughAddAssemblyTemplate: parts, applyRoughAddAssemblyBundle: bundle }
    })
    try {
      renderWithProviders(
        <BidsTakeoffTab {...makeProps({
          selectedBidForTakeoff: makeBid(),
          takeoffCountRows: [{ id: 'row-1', bid_id: 'bid-1', fixture: 'LAV-1', count: 2, sequence_order: 1 } as unknown as Props['takeoffCountRows'][number]],
          materialTemplates: [{ id: 'a', name: 'Lavatory kit' }, { id: 'b', name: 'Vanity kit' }] as unknown as Props['materialTemplates'],
        })} />,
      )
      fireEvent.click(await screen.findByRole('button', { name: 'Add assembly' }))
      fireEvent.click(screen.getByText('Lavatory kit'))
      expect(parts).not.toHaveBeenCalled()
      expect(bundle).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('button', { name: 'Add individual parts for Lavatory kit' }))
      expect(parts).toHaveBeenCalledWith('row-1', 'a')
      expect(bundle).not.toHaveBeenCalled()
      fireEvent.change(screen.getByPlaceholderText(/Search assemblies by name/), { target: { value: 'vanity' } })
      expect(screen.queryByText('Lavatory kit')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Add as one bundle for Vanity kit' }))
      expect(bundle).toHaveBeenCalledWith('row-1', 'b')
      expect(parts).toHaveBeenCalledTimes(1)
    } finally {
      hook.mockRestore()
      window.localStorage.removeItem('bids_takeoff_view_v1')
    }
  })

  it('mounts Sheet (new2, the cost rail) on a Combined bid', async () => {
    window.localStorage.setItem('bids_takeoff_view_v1', 'new2')
    try {
      renderWithProviders(
        <BidsTakeoffTab
          {...makeProps({
            selectedBidForTakeoff: makeBid({ materials_model: 'rough' }),
            takeoffCountRows: [{ id: 'row-1', bid_id: 'bid-1', fixture: 'WC-1', count: 2, sequence_order: 1 } as unknown as Props['takeoffCountRows'][number]],
          })}
        />,
      )
      expect(await screen.findByTestId('takeoff-cost-rail-view')).toBeTruthy()
      expect(screen.getByText('What Pricing sees')).toBeTruthy()
      expect(screen.queryByTestId('takeoff-view-chooser')).toBeNull()
    } finally {
      window.localStorage.removeItem('bids_takeoff_view_v1')
    }
  })

  it('shows a loose pipe size conflict and puts 2IN ahead of 1/2IN in search', async () => {
    window.localStorage.setItem('bids_takeoff_view_v1', 'new2')
    const read = vi.spyOn(catalog, 'loadPartsCatalog').mockResolvedValue([
      { id: 'small', name: '1/2IN FEET OF COPPER' }, { id: 'large', name: '2IN COPPER' },
    ])
    try {
      renderWithProviders(<BidsTakeoffTab {...makeProps({
        selectedBidForTakeoff: makeBid(),
        takeoffCountRows: [{ id: 'row-1', bid_id: 'bid-1', fixture: 'ft of 2" CW', count: 24, sequence_order: 1 } as Props['takeoffCountRows'][number]],
        takeoffRoughPartLines: [
          { id: 'line-1', countRowId: 'row-1', partId: 'small', quantity: 1, unitPrice: 5.85, sourceMaterialPartPriceId: null, sourceTemplateId: null, sequenceOrder: 1, isSaved: true },
          { id: 'line-2', countRowId: 'row-1', partId: 'small', quantity: 1, unitPrice: 5.85, sourceMaterialPartPriceId: null, sourceTemplateId: 'assembly', sequenceOrder: 2, isSaved: true },
        ],
      })} />)
      expect(await screen.findByText('Check size · 2″ run, 1/2″ part')).toBeTruthy()
      expect(screen.getAllByText('before tax')).toHaveLength(2)
      const search = screen.getAllByPlaceholderText('Search parts…')[0]!
      fireEvent.focus(search)
      fireEvent.change(search, { target: { value: '2IN' } })
      expect(screen.getByText('2IN COPPER').closest('li')?.nextElementSibling?.textContent).toContain('1/2IN FEET OF COPPER')
    } finally {
      read.mockRestore()
      window.localStorage.removeItem('bids_takeoff_view_v1')
    }
  })

  it('draws a part line’s small line so it cannot widen the table: no width of its own, the whole text on its hover (v2.8483)', async () => {
    window.localStorage.setItem('bids_takeoff_view_v1', 'new2')
    try {
      const asm = 'ZZ wall hung lavatory with concealed arm carrier, a made-up assembly with a long name'
      renderWithProviders(
        <BidsTakeoffTab
          {...makeProps({
            selectedBidForTakeoff: makeBid({ materials_model: 'rough' }),
            takeoffCountRows: [{ id: 'row-1', bid_id: 'bid-1', fixture: 'LAV-1', count: 2, sequence_order: 1 } as unknown as Props['takeoffCountRows'][number]],
            takeoffRoughPartLines: [
              { id: 'line-1', countRowId: 'row-1', partId: 'part-1', quantity: 1, unitPrice: 12.5, sourceMaterialPartPriceId: null, sourceTemplateId: 'asm-1', sequenceOrder: 1, isSaved: true },
              { id: 'line-2', countRowId: 'row-1', partId: 'part-2', quantity: 1, unitPrice: 3, sourceMaterialPartPriceId: null, sourceTemplateId: null, sequenceOrder: 2, isSaved: true },
            ] as unknown as Props['takeoffRoughPartLines'],
            materialTemplates: [{ id: 'asm-1', name: asm }] as unknown as Props['materialTemplates'],
          })}
        />,
      )
      await screen.findByTestId('takeoff-cost-rail-view')
      const [fromAssembly, loose] = screen.getAllByTestId('takeoff-line-sub')
      // A table column is as wide as its widest unbroken line. This one is unbroken, so it must ask for nothing.
      expect(fromAssembly!.style.whiteSpace).toBe('nowrap')
      expect(fromAssembly!.style.width).toBe('0px')
      expect(fromAssembly!.style.flex).toContain('1')
      expect(fromAssembly!.textContent).toBe(`Part · — · ${asm}`)
      expect(fromAssembly!.getAttribute('title')).toBe(`Part · — · ${asm}`)
      expect(loose!.textContent).toBe('Part · —')
    } finally {
      window.localStorage.removeItem('bids_takeoff_view_v1')
    }
  })

  it('a bid still flagged By Stage follows the view the device remembers (v2.4389)', async () => {
    window.localStorage.setItem('bids_takeoff_view_v1', 'new2')
    try {
      renderWithProviders(
        <BidsTakeoffTab
          {...makeProps({
            selectedBidForTakeoff: makeBid({ materials_model: 'exact' }),
            takeoffCountRows: [{ id: 'row-1', bid_id: 'bid-1', fixture: 'WC-1', count: 2, sequence_order: 1 } as unknown as Props['takeoffCountRows'][number]],
          })}
        />,
      )
      expect(await screen.findByTestId('takeoff-cost-rail-view')).toBeTruthy()
      expect(screen.getByRole('tablist', { name: 'Takeoffs view' })).toBeTruthy()
      expect(screen.queryByText('Create purchase orders for Stages')).toBeNull()
    } finally {
      window.localStorage.removeItem('bids_takeoff_view_v1')
    }
  })

  it('mounts a bid with no materials_model as Combined', async () => {
    renderWithProviders(
      <BidsTakeoffTab {...makeProps({ selectedBidForTakeoff: makeBid({ materials_model: null }) })} />,
    )
    expect(await screen.findByTestId('takeoff-focus-view')).toBeTruthy()
  })

  it('reads the stage boxes again when the version changes, so a version made a moment ago shows the boxes it brought (v2.4393)', async () => {
    window.localStorage.setItem('bids_takeoff_view_v1', 'new2')
    try {
      loadStageSplits.mockClear()
      const bid = makeBid({ materials_model: 'rough' })
      const { rerender } = renderWithProviders(<BidsTakeoffTab {...makeProps({ selectedBidForTakeoff: bid, selectedBidVersionId: 'v-1' })} />)
      await settle()
      expect(loadStageSplits).toHaveBeenCalledTimes(1)
      rerender(<BidsTakeoffTab {...makeProps({ selectedBidForTakeoff: bid, selectedBidVersionId: 'v-2' })} />)
      await settle()
      expect(loadStageSplits).toHaveBeenCalledTimes(2)
      expect(loadStageSplits.mock.calls.map((c) => c[1])).toEqual(['bid-1', 'bid-1'])
    } finally {
      window.localStorage.removeItem('bids_takeoff_view_v1')
    }
  })

  // An estimator's ask: Save & add another only reloaded the catalog, so every part but the last had to be found again.
  it('Save & add another puts each part on the takeoff and opens the next line under the same fixture', async () => {
    window.localStorage.setItem('bids_takeoff_view_v1', 'new2')
    const book: Array<{ id: string; name: string }> = [{ id: 'on-file', name: 'ZZ COUPLING ON FILE' }]
    const read = vi.spyOn(catalog, 'loadPartsCatalog').mockImplementation(async () => [...book])
    let madeLines = 0
    inserted.answer = (table, row) => {
      if (table === 'material_parts') {
        const part = { id: `part-${book.length}`, name: String(row.name), manufacturer: null, service_type_id: 'st-1' }
        book.push(part)
        return part
      }
      if (table === 'bids_takeoff_rough_part_lines') return { id: `saved-line-${++madeLines}` }
      return undefined
    }
    type Lines = Props['takeoffRoughPartLines']
    let linesNow: Lines = []
    function Host() {
      const [lines, setLines] = useState<Lines>([
        { id: 'line-1', countRowId: 'row-1', partId: '', quantity: 1, unitPrice: 0, sourceMaterialPartPriceId: null, sourceTemplateId: null, sequenceOrder: 1, isSaved: false },
      ])
      linesNow = lines
      return (
        <BidsTakeoffTab
          {...makeProps({
            selectedBidForTakeoff: makeBid(),
            takeoffCountRows: [{ id: 'row-1', bid_id: 'bid-1', fixture: 'LAV-1', count: 1, sequence_order: 1 } as unknown as Props['takeoffCountRows'][number]],
            takeoffRoughPartLines: lines,
            setTakeoffRoughPartLines: setLines,
          })}
        />
      )
    }
    const partsOn = () => linesNow.filter((l) => l.countRowId === 'row-1').sort((a, b) => a.sequenceOrder - b.sequenceOrder).map((l) => l.partId)
    const form = () => screen.getAllByRole('dialog').find((d) => within(d).queryByRole('heading', { name: 'Add Part' }))!
    const typeName = (value: string) => fireEvent.change(within(form()).getAllByRole('textbox')[0]!, { target: { value } })
    try {
      renderWithProviders(<Host />)
      // She types a part the book does not hold, so the line offers Add Part.
      const search = await screen.findByPlaceholderText('Search parts…')
      fireEvent.focus(search)
      fireEvent.change(search, { target: { value: 'ZZ PULL DOWN FAUCET' } })
      fireEvent.click(await screen.findByRole('button', { name: 'Add Part' }))
      expect((within(form()).getAllByRole('textbox')[0] as HTMLInputElement).value).toBe('ZZ PULL DOWN FAUCET')

      // First press: the faucet is on the line that opened the form, and a second, empty line waits under LAV-1.
      fireEvent.click(within(form()).getByRole('button', { name: 'Save & add another' }))
      expect((await screen.findByTestId('part-form-saved-note')).textContent).toBe(
        'Saved “ZZ PULL DOWN FAUCET” on the takeoff under LAV-1. A new line is ready for the next part.',
      )
      await waitFor(() => expect(partsOn()).toEqual(['part-1', '']))
      expect((within(form()).getAllByRole('textbox')[0] as HTMLInputElement).value).toBe('')
      // The Saved line stays once the page is still. The form opened with her typed name, and clearing that name
      // for the next part used to clear the line with it.
      await settle()
      expect(screen.getByTestId('part-form-saved-note').textContent).toContain('on the takeoff under LAV-1')

      // Second press: the next part fills the line the first press opened, and a third line waits.
      typeName('ZZ GRID DRAIN')
      fireEvent.click(within(form()).getByRole('button', { name: 'Save & add another' }))
      await waitFor(() => expect(screen.getByTestId('part-form-saved-note').textContent).toContain('Saved “ZZ GRID DRAIN” on the takeoff under LAV-1.'))
      await waitFor(() => expect(partsOn()).toEqual(['part-1', 'part-2', '']))

      // The plain save that ends the run fills the last line and opens no other.
      typeName('ZZ SUPPLY STOP')
      fireEvent.click(within(form()).getByRole('button', { name: 'Save & add' }))
      await waitFor(() => expect(partsOn()).toEqual(['part-1', 'part-2', 'part-3']))
      await waitFor(() => expect(screen.queryByRole('heading', { name: 'Add Part' })).toBeNull())
      // Each filled line was saved to the bid; the lines show the parts by name.
      await waitFor(() => expect(linesNow.map((l) => l.isSaved)).toEqual([true, true, true]))
      expect(screen.getByDisplayValue('ZZ PULL DOWN FAUCET')).toBeTruthy()
      expect(screen.getByDisplayValue('ZZ GRID DRAIN')).toBeTruthy()
      expect(screen.getByDisplayValue('ZZ SUPPLY STOP')).toBeTruthy()
    } finally {
      inserted.answer = null
      read.mockRestore()
      window.localStorage.removeItem('bids_takeoff_view_v1')
    }
  })
})
