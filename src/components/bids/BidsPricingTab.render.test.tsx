// @vitest-environment jsdom
/**
 * Render smoke for BidsPricingTab, the Pricing Workbench: the safety net for its sub-decomposition
 * (docs/BIDS_PRICING_LABOR_TABS_ARCHITECTURE.md, decomposition queue row 1). No test mounted the tab
 * before this one. The tab is a props component (its selection and its engine live in Bids.tsx), so
 * this is a makeProps exercise over the 70-prop seam with supabase stubbed for the tab's own reads.
 *
 * The bid on screen is small and priced: three counted fixtures, two with a price and a takeoff
 * cost, one with neither. The grid's rows come from the same kernel the page uses
 * (`scenarioPricingRows`), so the figures the strip shows are the app's own arithmetic on this
 * fixture. The cases pin that each block of the Workbench draws and that the doors between them
 * open: the picker, the loading and retry panel, the strip's figures, the rows with their kind
 * chips and splits, the tools, the cards, the frozen-price chip on a sent bid, and the two windows
 * the tab draws itself. A cut that moves one of these out must leave every case green.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'

/** The rows a case hands the tab's own reads, by table, and every write the tab sends, in order. */
const db = vi.hoisted(() => ({
  tables: {} as Record<string, Array<Record<string, unknown>>>,
  writes: [] as Array<{ table: string; op: string; payload: unknown }>,
  /** Which rows each write was aimed at: the `in` and `eq` it carried, in order. Kept apart, so `writes` reads as it did. */
  aimed: [] as Array<{ table: string; op: string; by: string; args: unknown[] }>,
  /** Which rows each read asked for: the `in` and `eq` it carried, in order. */
  asked: [] as Array<{ table: string; by: string; args: unknown[] }>,
  /** Every rpc the tab sends, in order, once it is awaited. */
  rpcs: [] as Array<{ fn: string; args: unknown }>,
  /** What a case has an rpc answer, by its name: the id of the row it made. One left out answers as the shared stub does. */
  rpcAnswers: {} as Record<string, unknown>,
  /** What a case has the database refuse, a table's writes or an rpc by its name, with the words it answers. */
  refuse: {} as Record<string, string>,
}))
// The shared stub, with `from` answering a table's rows and recording a write once it is awaited.
// A table with no rows answers as the shared stub does: an empty list, or null for a single row.
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  const WRITES = ['insert', 'update', 'upsert', 'delete']
  return {
    supabase: {
      ...makeSupabaseStub(),
      from: (table: string) => {
        let op: string | null = null
        let payload: unknown
        let single = false
        let logged = false
        const answer = () => {
          if (op && !logged) {
            logged = true
            db.writes.push({ table, op, payload })
          }
          if (op && db.refuse[table]) return { data: null, error: { message: db.refuse[table] }, count: 0 }
          const rows = op ? [] : (db.tables[table] ?? [])
          return { data: single ? (rows[0] ?? null) : rows, error: null, count: rows.length }
        }
        const builder: unknown = new Proxy(
          {},
          {
            get(_target, prop) {
              if (prop === 'then') return (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => Promise.resolve(answer()).then(resolve, reject)
              return (...args: unknown[]) => {
                if (!op && WRITES.includes(String(prop))) {
                  op = String(prop)
                  payload = args[0]
                }
                if (prop === 'single' || prop === 'maybeSingle') single = true
                if (op && (prop === 'in' || prop === 'eq')) db.aimed.push({ table, op, by: String(prop), args })
                if (!op && (prop === 'in' || prop === 'eq')) db.asked.push({ table, by: String(prop), args })
                return builder
              }
            },
          },
        )
        return builder
      },
      // An rpc is kept with what it was handed, and answers the id a case set for it.
      rpc: (fn: string, args: unknown) => {
        let logged = false
        const answer = () => {
          if (!logged) {
            logged = true
            db.rpcs.push({ fn, args })
          }
          if (db.refuse[fn]) return { data: null, error: { message: db.refuse[fn] }, count: 0 }
          return { data: fn in db.rpcAnswers ? db.rpcAnswers[fn] : [], error: null, count: 0 }
        }
        const builder: unknown = new Proxy(
          {},
          {
            get(_target, prop) {
              if (prop === 'then') return (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => Promise.resolve(answer()).then(resolve, reject)
              return () => builder
            },
          },
        )
        return builder
      },
    },
  }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

/** What a case hands the tab's two outside reads: the header chip, and the robot's pulled rows. */
const smoke = vi.hoisted(() => ({
  rfqChip: null as null | { kind: 'quotes'; tone: 'blue' | 'green'; label: string } | { kind: 'desk'; tone: 'amber' | 'red' | 'green'; label: string },
  robotRows: [] as Array<Record<string, unknown>>,
  robotPrice: [] as Array<[string, string]>,
}))
// The real quote desk, with the chip a case can set (the desk's own read is its hook's test).
vi.mock('../../hooks/usePricingQuoteDesk', async (importActual) => {
  const actual = await importActual<typeof import('../../hooks/usePricingQuoteDesk')>()
  return {
    ...actual,
    usePricingQuoteDesk: (args: Parameters<typeof actual.usePricingQuoteDesk>[0]) => {
      const desk = actual.usePricingQuoteDesk(args)
      return smoke.rfqChip ? { ...desk, rfqChip: smoke.rfqChip } : desk
    },
  }
})
vi.mock('../../hooks/useRobotFixtures', () => ({
  useRobotFixtures: () => ({
    state: smoke.robotRows.length > 0 ? { kind: 'ready', pull: { id: 'pull-1' }, rows: smoke.robotRows } : { kind: 'none' },
    reload: () => {},
    take: async () => ({ added: 0, updated: 0 }),
    untake: async () => ({ removed: 0, restored: 0, kept: 0 }),
    untakeRows: async () => ({ removed: 0, restored: 0, kept: 0 }),
    setAside: async () => ({ set_aside: 0 }),
    putBack: async () => ({ put_back: 0, landed: 0 }),
    price: async (bidId: string, pricingId: string) => {
      smoke.robotPrice.push([bidId, pricingId])
      return { priced_by_book: 0, priced_by_robot: 1 }
    },
  }),
}))

import { BidsPricingTab } from './BidsPricingTab'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { scenarioPricingRows } from '../../lib/bids/scenarioPricingRows'
import { getPricingTapeSink, setPricingTapeOpen } from '../../lib/bids/pricingTapeBridge'
import { TAPE_DRAG_TYPE, parseTapeLine } from '../../lib/bids/tapeDrag'
import { moneyText } from '../../test/moneyText'

type Props = Parameters<typeof BidsPricingTab>[0]
type Bid = NonNullable<Props['selectedBidForPricing']>

const PRICING_ID = 'price-base'

function makeBid(p: Record<string, unknown> = {}): Bid {
  return {
    id: 'bid-1',
    bid_number: '101',
    project_name: 'ZZ Test Clinic',
    builder_name: 'ZZ Test Builder',
    service_type_id: 'st-1',
    customer_id: null,
    bid_date_sent: null,
    bid_value: null,
    distance_from_office: null,
    alternate_group_tags: [],
    sov_material_factor: null,
    created_at: '2026-07-01T00:00:00Z',
    ...p,
  } as unknown as Bid
}

/** Three counted fixtures. The marks ride on the rows, as the engine's `select('*')` hands them over. */
const COUNT_ROWS = [
  { id: 'cr-wc', bid_id: 'bid-1', bid_version_id: null, fixture: 'Water closet', count: 6, group_tag: null, sequence_order: 0, kind: 'fixture', tags: ['restrooms'], split_material_cents: null, split_markup_pct: null, split_taxable: null },
  { id: 'cr-lav', bid_id: 'bid-1', bid_version_id: null, fixture: 'Lavatory', count: 4, group_tag: null, sequence_order: 1, kind: null, tags: null, split_material_cents: null, split_markup_pct: null, split_taxable: null },
  { id: 'cr-fd', bid_id: 'bid-1', bid_version_id: null, fixture: 'Floor drain', count: 3, group_tag: null, sequence_order: 2, kind: null, tags: null, split_material_cents: null, split_markup_pct: null, split_taxable: null },
] as unknown as Props['pricingCountRows']

/** Six water closets at $800 and four lavatories at $500: $6,800. The floor drain has no price. */
const CUSTOM_PRICES = [
  { id: 'cp-wc', bid_id: 'bid-1', count_row_id: 'cr-wc', price_book_version_id: PRICING_ID, unit_price: 800 },
  { id: 'cp-lav', bid_id: 'bid-1', count_row_id: 'cr-lav', price_book_version_id: PRICING_ID, unit_price: 500 },
] as unknown as Props['bidCountRowCustomPrices']

const LABOR_ROWS = [
  { id: 'lr-wc', cost_estimate_id: 'ce-1', fixture: 'Water closet', count: 6, rough_in_hrs_per_unit: 1, top_out_hrs_per_unit: 0.5, trim_set_hrs_per_unit: 0.5, is_fixed: false, sequence_order: 0 },
  { id: 'lr-lav', cost_estimate_id: 'ce-1', fixture: 'Lavatory', count: 4, rough_in_hrs_per_unit: 1, top_out_hrs_per_unit: 0.5, trim_set_hrs_per_unit: 0.5, is_fixed: false, sequence_order: 1 },
] as unknown as Props['pricingLaborRows']

const COST_ESTIMATE = { id: 'ce-1', bid_id: 'bid-1', labor_rate: 50, driving_cost_rate: 0.7, hours_per_trip: 2 } as unknown as NonNullable<Props['pricingCostEstimate']>
const MATERIALS_BY_ROW: Record<string, number> = { 'cr-wc': 1200, 'cr-lav': 400 }
const PRICINGS = [{ id: PRICING_ID, name: 'Base price', bid_id: 'bid-1', bid_version_id: null, sort_order: 0, source_template_id: null, is_offered: false }] as unknown as Props['priceBookVersions']

function gridRows(over: { scenarioId?: string; countRows?: Props['pricingCountRows']; customPrices?: Props['bidCountRowCustomPrices'] } = {}) {
  return scenarioPricingRows({
    scenarioId: over.scenarioId ?? PRICING_ID,
    countRows: over.countRows ?? COUNT_ROWS,
    entries: [],
    assignments: [],
    customPrices: over.customPrices ?? CUSTOM_PRICES,
    hides: [],
    costs: { laborRows: LABOR_ROWS, totalMaterials: 1600, laborRate: 50, taxPercent: 8.25, materialsFromTakeoffByCountRowId: MATERIALS_BY_ROW, materialsOverrideUnitByCountRowId: new Map<string, number>() },
  } as unknown as Parameters<typeof scenarioPricingRows>[0])
}

function makeProps(overrides: Partial<Props> = {}): Props {
  return {
    bids: [],
    selectedBidForPricing: null,
    narrowViewport640: false,
    bidPreview: null as unknown as Props['bidPreview'],
    error: null,
    setError: vi.fn(),
    selectedServiceTypeId: 'st-1',
    fixtureTypes: [],
    getOrCreateFixtureTypeId: vi.fn(async () => ({ id: 'ft-1' })),
    loadBids: vi.fn(async () => []),
    costEstimatePOModalTaxPercent: '8.25',
    setCostEstimatePOModalTaxPercent: vi.fn(),
    onCommitTaxPercent: vi.fn(),
    onPatchBid: vi.fn(),
    canPackageAndSendBidPricing: true,
    estimatorUsers: [],
    ledgerPrefixMap: {},
    profileName: 'ZZ Test Estimator',
    priceBookVersions: [],
    priceBookEntries: [],
    setPriceBookEntries: vi.fn(),
    bidPricingAssignments: [],
    bidCountRowCustomPrices: [],
    bidCountRowSubmissionHides: [],
    selectedBidVersionId: null,
    bidVersions: [],
    onSwitchBidVersion: vi.fn(),
    reloadBidVersions: vi.fn(async () => {}),
    selectedPricingVersionId: null,
    setSelectedPricingVersionId: vi.fn(),
    pricingPricesReady: true,
    pricingCountRows: [],
    bidCountRowCustomCosts: [],
    reloadBidCustomCosts: vi.fn(async () => {}),
    pricingCostEstimate: null,
    pricingLaborRows: [],
    pricingEquipmentRows: [],
    pricingPermitRows: [],
    pricingSubcontractorRows: [],
    pricingWasteRows: [],
    pricingOtherRows: [],
    pricingMaterialTotalRoughIn: null,
    pricingMaterialTotalTopOut: null,
    pricingMaterialTotalTrimSet: null,
    pricingLaborRate: null,
    pricingLaborRateSource: 'none',
    pricingFixtureMaterialsFromTakeoff: {},
    teamLaborDataForBids: [],
    templatePriceBookVersions: [],
    defaultPriceBookTemplateId: null,
    loadTemplatePriceBookVersions: vi.fn(async () => {}),
    rememberLastPriceBookTemplate: vi.fn(),
    loadBidPricings: vi.fn(async () => []),
    loadPriceBookEntries: vi.fn(async () => {}),
    loadBidPricingAssignments: vi.fn(async () => {}),
    reloadPricingForBid: vi.fn(async () => {}),
    resolvePanel: 'content',
    onRetryResolve: vi.fn(),
    saveBidSelectedPriceBookVersion: vi.fn(async () => true),
    pricingRowsForGrid: null,
    pricingPackageSource: null,
    onSelectBid: vi.fn(),
    onClose: vi.fn(),
    onEditBid: vi.fn(),
    onNavigateBidToTab: vi.fn(),
    onNavigateBidToTabRow: vi.fn(),
    onlyMyBids: false,
    setOnlyMyBids: vi.fn(),
    isMyBid: vi.fn(() => false),
    ...overrides,
  } as unknown as Props
}

/** The priced bid on the Workbench. */
function pricedProps(overrides: Partial<Props> = {}, bid: Bid = makeBid()): Props {
  return makeProps({
    bids: [bid],
    selectedBidForPricing: bid,
    priceBookVersions: PRICINGS,
    selectedPricingVersionId: PRICING_ID,
    pricingCountRows: COUNT_ROWS,
    bidCountRowCustomPrices: CUSTOM_PRICES,
    pricingCostEstimate: COST_ESTIMATE,
    pricingLaborRows: LABOR_ROWS,
    pricingMaterialTotalRoughIn: 1600,
    pricingMaterialTotalTopOut: 0,
    pricingMaterialTotalTrimSet: 0,
    pricingLaborRate: 50,
    pricingLaborRateSource: 'override',
    pricingFixtureMaterialsFromTakeoff: MATERIALS_BY_ROW,
    pricingRowsForGrid: gridRows(),
    ...overrides,
  })
}

const grid = () => document.querySelector('[data-tour="workbench-rows"]') as HTMLElement
const strip = () => document.querySelector('[data-tour="workbench-summary"]') as HTMLElement
const gridRowCount = () => grid().querySelectorAll('tbody tr').length
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const TWO_PRICES = [...PRICINGS, { id: 'price-alt', name: 'Alternate 1', bid_id: 'bid-1', bid_version_id: null, sort_order: 1, source_template_id: null, is_offered: true }] as unknown as Props['priceBookVersions']

beforeEach(() => {
  smoke.rfqChip = null
  smoke.robotRows = []
  smoke.robotPrice = []
  db.tables = {}
  db.writes = []
  db.aimed = []
  db.asked = []
  db.rpcs = []
  db.rpcAnswers = {}
  db.refuse = {}
  window.localStorage.clear()
  window.sessionStorage.clear()
})

describe('BidsPricingTab render smoke', () => {
  it('with no bid picked it draws the picker and no Workbench', async () => {
    renderWithProviders(<BidsPricingTab {...makeProps()} />)
    await settle()
    expect(screen.getByPlaceholderText('Search bids (bid #, project name, or GC/Builder)...')).toBeTruthy()
    expect(strip()).toBeNull()
    expect(grid()).toBeNull()
  })

  it("while the bid's prices resolve it says so, and draws no rows", async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps({ resolvePanel: 'skeleton' })} />)
    await settle()
    expect(screen.getByRole('status', { name: "Loading this bid's packets and prices" })).toBeTruthy()
    expect(grid()).toBeNull()
    expect(strip()).toBeNull()
  })

  it('a resolve that failed offers Retry, and Retry reports', async () => {
    const onRetryResolve = vi.fn()
    renderWithProviders(<BidsPricingTab {...pricedProps({ resolvePanel: 'error', onRetryResolve })} />)
    await settle()
    expect(screen.getByText(/Couldn't load this bid's packets and prices/)).toBeTruthy()
    fireEvent.click(button('Retry'))
    expect(onRetryResolve).toHaveBeenCalledTimes(1)
    expect(grid()).toBeNull()
  })

  it('a bid with nothing counted draws the start panel, never the strip', async () => {
    const bid = makeBid()
    renderWithProviders(<BidsPricingTab {...makeProps({ bids: [bid], selectedBidForPricing: bid })} />)
    await settle()
    expect(screen.getByText(/ZZ Test Clinic/)).toBeTruthy()
    expect(strip()).toBeNull()
    expect(grid()).toBeNull()
  })

  it("the strip shows the bid's revenue, profit, margin and multiple", async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    // 6 x $800 + 4 x $500 = $6,800. Cost: $1,600 material + $132 tax + 20 h x $50 = $2,732.
    const text = strip().textContent ?? ''
    expect(text).toContain('Revenue$6,800.00')
    expect(text).toContain('Profit$4,068.00')
    expect(text).toContain('Margin60%')
    expect(text).toContain('Multiple2.5×')
    expect(within(strip()).getByTitle('All 2 costed rows have a sale price')).toBeTruthy()
  })

  it('the strip carries its tools: the brush, Markup, Tax and the solver', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    for (const name of [/Margin ›/, /Markup ›/, /Tax ›/, /Solver ›/]) expect(within(strip()).getByRole('button', { name })).toBeTruthy()
  })

  it('a price being typed moves the bar before it is saved', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    // $1,000 on six water closets, with the lavatories still at $500: $8,000, less the same $2,732.
    fireEvent.change(screen.getByLabelText('Sale price per unit for Water closet'), { target: { value: '$1,000' } })
    const text = strip().textContent ?? ''
    expect(text).toContain('Revenue$8,000.00')
    expect(text).toContain('Profit$5,268.00')
  })

  it("a stashed solve comes back as proposals: the bar follows it, and a clicked-off row holds its saved price", async () => {
    // $900 on the water closets and $250 on the floor drains count; the lavatories' $650 was clicked off, so their $500 stands.
    window.localStorage.setItem('bids_wb_preview_v2:price-base', JSON.stringify({ prices: { 'cr-wc': 900, 'cr-lav': 650, 'cr-fd': 250 }, at: 1790000000000, vetoed: ['cr-lav'] }))
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    const text = strip().textContent ?? ''
    expect(text).toContain('Revenue$8,150.00')
    expect(text).toContain('Profit$5,418.00')
    // The rows' own cells keep the saved prices until Apply.
    expect((screen.getByLabelText('Sale price per unit for Water closet') as HTMLInputElement).value).toBe('$800.00')
  })

  it('the grid draws a row per counted fixture with its cost, its price cell and its kind', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    expect(gridRowCount()).toBe(3)
    const rows = [...grid().querySelectorAll('tbody tr')].map((tr) => tr.textContent ?? '')
    expect(rows[0]).toContain('Water closet')
    expect(rows[0]).toContain('$316.50')
    expect(rows[1]).toContain('Lavatory')
    expect(rows[1]).toContain('$208.25')
    expect(rows[2]).toContain('Floor drain')
    expect(rows[2]).toContain('no cost')
    expect((screen.getByLabelText('Sale price per unit for Water closet') as HTMLInputElement).value).toBe('$800.00')
    expect((screen.getByLabelText('Sale price per unit for Lavatory') as HTMLInputElement).value).toBe('$500.00')
    expect((screen.getByLabelText('Sale price per unit for Floor drain') as HTMLInputElement).value).toBe('')
    // A saved kind on the first row, the app's guess on the other two: all three read Fixture.
    expect(within(grid()).getAllByRole('group', { name: /^Kind of / }).map((el) => (el.textContent ?? '').replace('▾', ''))).toEqual(['Fixture', 'Fixture', 'Fixture'])
    expect(within(grid()).getByRole('button', { name: /restrooms/ })).toBeTruthy()
    expect(screen.getByLabelText('Add a tag to Lavatory')).toBeTruthy()
  })

  it("a row's tags and kind are set under its name: + opens the box, Enter adds a tag, a press takes one off, the chip sets the kind", async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    fireEvent.click(screen.getByLabelText('Add a tag to Lavatory'))
    const box = screen.getByPlaceholderText('a tag, then Enter') as HTMLInputElement
    expect(box.getAttribute('aria-label')).toBe('Add a tag to Lavatory')
    fireEvent.change(box, { target: { value: 'Level 2' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    await settle()
    expect(within(grid()).getByRole('button', { name: /level 2/ })).toBeTruthy()

    fireEvent.click(within(grid()).getByRole('button', { name: /restrooms/ }))
    await settle()
    expect(within(grid()).queryByRole('button', { name: /restrooms/ })).toBeNull()

    const kindOfDrain = () => within(grid()).getByRole('group', { name: 'Kind of Floor drain' })
    expect(kindOfDrain().textContent).toContain('Fixture')
    fireEvent.click(within(kindOfDrain()).getByRole('combobox'))
    fireEvent.click(await screen.findByRole('option', { name: /Pipe/ }))
    await settle()
    expect(kindOfDrain().textContent).toContain('Pipe')
  })

  it("a row's chevron opens its split, and the header opens and closes every row's", async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    fireEvent.click(screen.getByLabelText('Open the split of Water closet: material, tax, labor'))
    expect(gridRowCount()).toBe(6)
    const child = [...grid().querySelectorAll('tbody tr')].slice(1, 4).map((tr) => tr.textContent ?? '')
    expect(child[0]).toContain('Material')
    expect(child[1]).toContain('Sales tax')
    expect(child[2]).toContain('Labor')
    // $1,200 of takeoff material at the company's 50%: $1,800 for the row.
    expect(child[0]).toContain('$1,800.00')
    expect((screen.getByLabelText('The material markup, percent, on Water closet') as HTMLInputElement).value).toBe('50')
    expect(window.localStorage.getItem('pt.pricing.split.open.bid-1')).toBe('["cr-wc"]')
    // Two rows open to Material, Sales tax and Labor; the row with no price opens to one line.
    fireEvent.click(button(/Expand all/))
    expect(gridRowCount()).toBe(10)
    expect(JSON.parse(window.localStorage.getItem('pt.pricing.split.open.bid-1') ?? '[]')).toEqual(['cr-wc', 'cr-lav', 'cr-fd'])
    fireEvent.click(button(/Collapse all/))
    expect(gridRowCount()).toBe(3)
  })

  // The split's child rows (punch list #46 row 1, the second medium cut). Pinned on the tab as it stood, before
  // the rows moved to `PricingSplitRows`: every cell of every line, in each shape the split takes.
  const splitLines = () =>
    [...grid().querySelectorAll('tbody tr')]
      .filter((tr) => !tr.id.startsWith('wb-row-'))
      .map((tr) => (tr.id ? `#${tr.id} ` : '') + [...tr.querySelectorAll('td')].map((td) => (td.textContent ?? '').trim() + [...td.querySelectorAll('input')].map((x) => `[${(x as HTMLInputElement).value}]`).join('')).join(' ¦ '))

  it('the split’s lines carry their own dollars: cost, price, revenue, profit and margin a part', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    fireEvent.click(button(/Expand all/))
    await settle()
    expect(splitLines()).toEqual([
      // Six water closets at $800. Material is the takeoff's $200 a unit plus 50%, tax is 8.25% of that, labor is what is left.
      '#wb-split-cr-wc  ¦ ├Materialthe takeoff +%[50] ¦ 6 ¦ $200.00 ¦  ¦ [300.00] ¦ $1,800.00 ¦ $600.00 ¦ 33% ¦ ',
      ' ¦ ├Sales tax8.25% on material ¦ 6 ¦ $16.50 ¦  ¦ $24.75 ¦ $148.50 ¦ $49.50 ¦ 33% ¦ ',
      ' ¦ └Laborwhat is left ¦ 6 ¦ $100.00 ¦  ¦ $475.25 ¦ $2,851.50 ¦ $2,251.50 ¦ 79% ¦ ',
      '#wb-split-cr-lav  ¦ ├Materialthe takeoff +%[50] ¦ 4 ¦ $100.00 ¦  ¦ [150.00] ¦ $600.00 ¦ $200.00 ¦ 33% ¦ ',
      ' ¦ ├Sales tax8.25% on material ¦ 4 ¦ $8.25 ¦  ¦ $12.38 ¦ $49.50 ¦ $16.50 ¦ 33% ¦ ',
      // Labor is what is left to the cent (finding 346, v2.8759): $500.00 less $150.00 and $12.38, where it read $337.63 and the three added to $500.01.
      ' ¦ └Laborwhat is left ¦ 4 ¦ $100.00 ¦  ¦ $337.62 ¦ $1,350.50 ¦ $950.50 ¦ 70% ¦ ',
      '#wb-split-cr-fd  ¦ └No price on this row yet, so nothing to split.',
    ])
    const material = screen.getByLabelText('Material per unit in the price of Water closet') as HTMLInputElement
    expect(material.title).toBe('The rule: the takeoff +50%. Type over it for this row.')
    expect((screen.getByLabelText('The material markup, percent, on Water closet') as HTMLInputElement).title).toBe("The bid's markup. Type one for this row alone.")
    const taxed = screen.getAllByTitle('Taxed — press to make this row tax-free')
    expect(taxed.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['8.25% on material', 'true'], ['8.25% on material', 'true']])
    // A part's margin wears the grid's own colours: 33% is amber, labor's 79% is green.
    const marginColour = (tr: Element) => ([...tr.querySelectorAll('td')][8] as HTMLElement).style.color
    const wc = [...grid().querySelectorAll('tbody tr')].slice(1, 4)
    expect(wc.map(marginColour)).toEqual(['var(--text-amber-700)', 'var(--text-amber-700)', 'var(--text-green-600)'])
    // The material box is the grid's quiet cell at the price column's width, dashed while the rule prices it.
    expect([material.style.width, material.style.textAlign, material.style.borderBottomStyle]).toEqual(['6rem', 'right', 'dashed'])
  })

  it('the Sales tax line’s press makes a row tax-free, writes it on the row, and labor takes what is left', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    fireEvent.click(screen.getByLabelText('Open the split of Water closet: material, tax, labor'))
    fireEvent.click(screen.getByTitle('Taxed — press to make this row tax-free'))
    await settle()
    expect(db.writes).toEqual([{ table: 'bids_count_rows', op: 'update', payload: { kind: 'fixture', tags: ['restrooms'], split_material_cents: null, split_markup_pct: null, split_taxable: false } }])
    expect(splitLines()).toEqual([
      '#wb-split-cr-wc  ¦ ├Materialthe takeoff +%[50] ¦ 6 ¦ $200.00 ¦  ¦ [300.00] ¦ $1,800.00 ¦ $600.00 ¦ 33% ¦ ',
      // The tax we still pay on the material shows as a loss on its own line: no tax is charged, $99 is owed.
      ' ¦ ├Sales taxtax-free ¦ 6 ¦ $16.50 ¦  ¦ $0.00 ¦ $0.00 ¦ −$99.00 ¦  ¦ ',
      ' ¦ └Laborwhat is left ¦ 6 ¦ $100.00 ¦  ¦ $500.00 ¦ $3,000.00 ¦ $2,400.00 ¦ 80% ¦ ',
    ])
    const free = screen.getByTitle('Tax-free — press to tax its material')
    expect(free.getAttribute('aria-pressed')).toBe('false')
    // The struck-through price says the tax is off, where a taxed line's is plain.
    const taxLine = [...grid().querySelectorAll('tbody tr')][2] as HTMLElement
    expect([...taxLine.querySelectorAll('span')].some((x) => x.style.textDecoration === 'line-through')).toBe(true)
  })

  it('a material price typed on a split line is kept on the row, and clearing it with Enter goes back to the rule', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    fireEvent.click(screen.getByLabelText('Open the split of Water closet: material, tax, labor'))
    const box = () => screen.getByLabelText('Material per unit in the price of Water closet') as HTMLInputElement
    fireEvent.change(box(), { target: { value: '250' } })
    fireEvent.blur(box())
    await settle()
    // $250 a unit for six: $1,500, kept in cents.
    expect(db.writes).toEqual([{ table: 'bids_count_rows', op: 'update', payload: { kind: 'fixture', tags: ['restrooms'], split_material_cents: 150000, split_markup_pct: null, split_taxable: null } }])
    expect(splitLines()).toEqual([
      '#wb-split-cr-wc  ¦ ├Materialtyped ¦ 6 ¦ $200.00 ¦  ¦ [250.00] ¦ $1,500.00 ¦ $300.00 ¦ 20% ¦ ',
      ' ¦ ├Sales tax8.25% on material ¦ 6 ¦ $16.50 ¦  ¦ $20.63 ¦ $123.75 ¦ $24.75 ¦ 20% ¦ ',
      // $800.00 less $250.00 and $20.63: $529.37 to the cent, where it read $529.38 (finding 346).
      ' ¦ └Laborwhat is left ¦ 6 ¦ $100.00 ¦  ¦ $529.37 ¦ $3,176.25 ¦ $2,576.25 ¦ 81% ¦ ',
    ])
    expect(box().title).toBe('Typed for this row — clear it to go back to the rule')
    // A typed price is underlined solid, in the cell's own width.
    expect([box().style.width, box().style.borderBottomStyle]).toEqual(['6rem', 'solid'])
    // A typed material has no markup box: the rule is not what prices it.
    expect(screen.queryByLabelText('The material markup, percent, on Water closet')).toBeNull()
    db.writes = []
    box().focus()
    fireEvent.change(box(), { target: { value: '' } })
    fireEvent.keyDown(box(), { key: 'Enter' })
    await settle()
    expect(db.writes).toEqual([{ table: 'bids_count_rows', op: 'update', payload: { kind: 'fixture', tags: ['restrooms'], split_material_cents: null, split_markup_pct: null, split_taxable: null } }])
    expect(splitLines()[0]).toBe('#wb-split-cr-wc  ¦ ├Materialthe takeoff +%[50] ¦ 6 ¦ $200.00 ¦  ¦ [300.00] ¦ $1,800.00 ¦ $600.00 ¦ 33% ¦ ')
  })

  it('a markup typed on a split line moves the line as it is typed, and is kept on the row when the box is left', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    fireEvent.click(screen.getByLabelText('Open the split of Water closet: material, tax, labor'))
    const box = () => screen.getByLabelText('The material markup, percent, on Water closet') as HTMLInputElement
    fireEvent.focus(box())
    // The box shows what is being typed, as typed, and not the number it works out to.
    fireEvent.change(box(), { target: { value: '040' } })
    expect(box().value).toBe('040')
    fireEvent.change(box(), { target: { value: '40' } })
    expect(box().value).toBe('40')
    const at40 = [
      '#wb-split-cr-wc  ¦ ├Materialthe takeoff +%[40] ¦ 6 ¦ $200.00 ¦  ¦ [280.00] ¦ $1,680.00 ¦ $480.00 ¦ 29% ¦ ',
      ' ¦ ├Sales tax8.25% on material ¦ 6 ¦ $16.50 ¦  ¦ $23.10 ¦ $138.60 ¦ $39.60 ¦ 29% ¦ ',
      ' ¦ └Laborwhat is left ¦ 6 ¦ $100.00 ¦  ¦ $496.90 ¦ $2,981.40 ¦ $2,381.40 ¦ 80% ¦ ',
    ]
    // Before anything is saved: the three lines already read at 40%.
    expect(splitLines()).toEqual(at40)
    expect(db.writes).toEqual([])
    fireEvent.blur(box())
    await settle()
    expect(db.writes).toEqual([{ table: 'bids_count_rows', op: 'update', payload: { kind: 'fixture', tags: ['restrooms'], split_material_cents: null, split_markup_pct: 40, split_taxable: null } }])
    expect(splitLines()).toEqual(at40)
    expect(box().title).toBe("This row's own markup; the bid's is 50%. Clear it to go back.")
    expect((screen.getByLabelText('Material per unit in the price of Water closet') as HTMLInputElement).title).toBe('The rule: the takeoff +40%. Type over it for this row.')
  })

  it('an equipment row splits to one line with no cost, and a labor line that goes under reads red with no margin', async () => {
    // The water closet's material is typed at $5,000, over its $4,800 price. The lavatory is an Equipment row.
    const base = COUNT_ROWS as unknown as Array<Record<string, unknown>>
    const rows = [{ ...base[0], split_material_cents: 500000 }, { ...base[1], kind: 'equipment' }, base[2]] as unknown as Props['pricingCountRows']
    renderWithProviders(<BidsPricingTab {...pricedProps({ pricingCountRows: rows, pricingRowsForGrid: gridRows({ countRows: rows }) })} />)
    await settle()
    fireEvent.click(button(/Expand all/))
    await settle()
    expect(splitLines()).toEqual([
      '#wb-split-cr-wc  ¦ ├Materialtyped ¦ 6 ¦ $200.00 ¦  ¦ [833.33] ¦ $5,000.00 ¦ $3,800.00 ¦ 76% ¦ ',
      ' ¦ ├Sales tax8.25% on material ¦ 6 ¦ $16.50 ¦  ¦ $68.75 ¦ $412.50 ¦ $313.50 ¦ 76% ¦ ',
      ' ¦ └Laborwhat is left ¦ 6 ¦ $100.00 ¦  ¦ −$102.08 ¦ −$612.50 ¦ −$1,212.50 ¦  ¦ ',
      "#wb-split-cr-lav  ¦ └Equipmentan item of its own; its cost is on the Labor tab's rentals ¦ 4 ¦ — ¦  ¦ $500.00 ¦ $2,000.00 ¦ — ¦  ¦ ",
      '#wb-split-cr-fd  ¦ └No price on this row yet, so nothing to split.',
    ])
    const labor = [...grid().querySelectorAll('tbody tr')][3] as HTMLElement
    expect([...labor.querySelectorAll('span')].filter((x) => x.style.color === 'var(--text-red-700)').length).toBeGreaterThanOrEqual(2)
    // An equipment line has no box to type in and no tax press.
    const equipment = document.getElementById('wb-split-cr-lav') as HTMLElement
    expect(equipment.querySelector('input')).toBeNull()
    expect(equipment.querySelector('button')).toBeNull()
  })

  it('the Markup and Tax tools open with their scopes and close', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    fireEvent.click(button(/Markup ›/))
    expect(strip().textContent).toContain('Material markup')
    // Two rows have takeoff material, both on the bid's 50%.
    expect(strip().textContent).toContain("the bid's number is +50% · the rows are at +50%")
    expect(strip().textContent).toContain('Every row with material2')
    expect(button(/Markup ›/).getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(button(/Markup ›/))
    expect(button(/Markup ›/).getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(button(/Tax ›/))
    expect(strip().textContent).toContain('0 of 2 rows are tax-free now')
    fireEvent.click(button(/Tax ›/))
    expect(button(/Tax ›/).getAttribute('aria-expanded')).toBe('false')
  })

  it('the book-match bar names the open price and opens the price book', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    expect(button(/0 unassigned rows match the book/)).toBeTruthy()
    fireEvent.click(button(/Base price · 0 entries/))
    await settle()
    expect(screen.getAllByText(/Price book/).length).toBeGreaterThan(1)
  })

  it("Copy prices on an empty price writes the other price's prices to their rows, and says what it copied", async () => {
    // The open price is the empty Alternate 1. The base price holds $800 on the water closets and $500 on the lavatories.
    db.tables = { bid_count_row_custom_prices: CUSTOM_PRICES as unknown as Array<Record<string, unknown>> }
    const loadBidPricingAssignments = vi.fn(async () => {})
    renderWithProviders(
      <BidsPricingTab
        {...pricedProps({ priceBookVersions: TWO_PRICES, selectedPricingVersionId: 'price-alt', bidCountRowCustomPrices: [], pricingRowsForGrid: gridRows({ scenarioId: 'price-alt', customPrices: [] }), loadBidPricingAssignments })}
      />,
    )
    await settle()
    fireEvent.click(await screen.findByRole('button', { name: 'copy prices from Base price' }))
    await waitFor(() => expect(loadBidPricingAssignments).toHaveBeenCalledWith('bid-1', 'price-alt'))
    expect(db.writes.filter((w) => w.table === 'bid_count_row_custom_prices')).toEqual([
      { table: 'bid_count_row_custom_prices', op: 'insert', payload: { bid_id: 'bid-1', count_row_id: 'cr-wc', price_book_version_id: 'price-alt', unit_price: 800 } },
      { table: 'bid_count_row_custom_prices', op: 'insert', payload: { bid_id: 'bid-1', count_row_id: 'cr-lav', price_book_version_id: 'price-alt', unit_price: 500 } },
    ])
    expect(await screen.findByText('Copied 2 prices from "Base price".')).toBeTruthy()
  })

  it("the three cards and the profit bar draw the bid's own totals", async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    const body = document.body.textContent ?? ''
    expect(body).toContain('Traditional breakdown')
    expect(body).toContain('The bid$2,732.00$6,800.00$4,068.0059.8%')
    expect(body).toContain('Kind breakdown')
    expect(body).toContain('Fixtures3 rows')
    expect(body).toContain('Tag breakdown')
    expect(body).toContain('restrooms1 row')
    expect(body).toContain('Where the profit lives')
    expect((screen.getByLabelText("This bid's material markup, percent") as HTMLInputElement).value).toBe('50')
    // The Traditional card is handed the rate the bid is costed at, and no row here is equipment.
    expect(body).toContain('20 h × $50.00 typed rate')
    expect(body).toContain("the Labor tab's rentals · 0 equipment rows")
  })

  it("the Traditional card reads a row's saved kind before its name", async () => {
    // The lavatories are marked equipment; their name alone would say fixture.
    const countRows = (COUNT_ROWS as unknown as Array<Record<string, unknown>>).map((r) => (r.id === 'cr-lav' ? { ...r, kind: 'equipment' } : r)) as unknown as Props['pricingCountRows']
    renderWithProviders(<BidsPricingTab {...pricedProps({ pricingCountRows: countRows, pricingRowsForGrid: gridRows({ countRows }) })} />)
    await settle()
    const body = document.body.textContent ?? ''
    expect(body).toContain("the Labor tab's rentals · 1 equipment row")
    expect(body).toContain('Equipment1 row')
  })

  it("a row's ⓘ opens its margin breakdown", async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    fireEvent.click(screen.getByLabelText('Margin breakdown for Water closet'))
    await settle()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByRole('dialog').textContent).toContain('Water closet')
    // The window's dollars are the row the Workbench derived (`lib/bids/derivePricingWorkbench.ts`, punch list #46
    // row 1). Six at $800. Cost: $1,200 material + $99 tax at 8.25% + 12 h x $50. Pinned before the move, on the tab as it stood.
    const said = screen.getByRole('dialog').textContent ?? ''
    expect(said).toContain('Sale Price$800.00$4,800.00')
    expect(said).toContain('Materials (from Takeoffs)$200.00$1,200.00')
    expect(said).toContain('Tax (8.25%)$16.50$99.00')
    expect(said).toContain('Labor$100.00$600.00')
    expect(said).toContain('Our cost$316.50$1,899.00')
    expect(said).toContain('Profit$483.50$2,901.00')
    expect(said).toContain('60.4%')
  })

  it('an unsent bid has no frozen-price chip', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    expect(screen.queryByTestId('pricing-lock-chip')).toBeNull()
    expect(screen.queryByTestId('pricing-sent-vs-today')).toBeNull()
  })

  it('a sent bid wears the lock chip and the Sent line, and Revise unlocks it for this session', async () => {
    const sent = makeBid({ bid_date_sent: '2026-06-02', bid_value: 6500 })
    renderWithProviders(<BidsPricingTab {...pricedProps({}, sent)} />)
    await settle()
    const chip = screen.getByTestId('pricing-lock-chip')
    expect(chip.textContent).toContain('🔒')
    expect(screen.getByTestId('pricing-sent-vs-today').textContent).toContain('$6,500')
    // Sent at $6,500 and $6,800 today: the line reads amber.
    expect(screen.getByTestId('pricing-sent-vs-today').style.color).toBe('var(--text-amber-700)')
    fireEvent.click(within(chip).getByRole('button', { name: 'Revise…' }))
    await settle()
    expect(screen.getByTestId('pricing-lock-chip').textContent).toContain('✎')
    expect(within(screen.getByTestId('pricing-lock-chip')).getByRole('button', { name: 'Lock again' })).toBeTruthy()
    expect(window.sessionStorage.length).toBe(1)
  })

  it('a price typed on a sent bid is refused, and the field reads the saved price again at once (punch list #445)', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps({}, makeBid({ bid_date_sent: '2026-06-02', bid_value: 6500 }))} />)
    await settle()
    db.writes = []
    const box = () => screen.getByLabelText('Sale price per unit for Water closet') as HTMLInputElement
    fireEvent.focus(box())
    fireEvent.change(box(), { target: { value: '950' } })
    expect(box().value).toBe('950')
    fireEvent.blur(box())
    // The lock refuses the write and says so; the typed number does not stay in the field as if it had saved.
    await waitFor(() => expect(box().value).toBe('$800.00'))
    expect(screen.getByText('This bid was sent Jun 2 — press Revise on the Pricing header to change its prices.')).toBeTruthy()
    expect(db.writes.filter((w) => w.table === 'bid_count_row_custom_prices')).toEqual([])
    // The bar follows the field back: $800 on six water closets and $500 on four lavatories.
    expect(strip().textContent ?? '').toContain('Revenue$6,800.00')
  })

  it('the header chip shows what the quote desk says', async () => {
    smoke.rfqChip = { kind: 'quotes', tone: 'blue', label: 'Quotes (2)' }
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    expect(button('Quotes (2)').id).toBe('pricing-price-requests')
  })

  it('a press on the chip opens the window its state belongs to: the compare for quotes, the desk for requests', async () => {
    smoke.rfqChip = { kind: 'quotes', tone: 'blue', label: 'Quotes (2)' }
    const view = renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    fireEvent.click(button('Quotes (2)'))
    await settle()
    expect(screen.getByRole('dialog', { name: 'Supply house quotes' })).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Price requests' })).toBeNull()
    view.unmount()

    smoke.rfqChip = { kind: 'desk', tone: 'amber', label: '2 requests out' }
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    fireEvent.click(button('2 requests out'))
    await settle()
    expect(screen.getByRole('dialog', { name: 'Price requests' })).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Supply house quotes' })).toBeNull()
  })

  it('without the quote desk saying anything there is no header chip', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps()} />)
    await settle()
    expect(document.getElementById('pricing-price-requests')).toBeNull()
  })

  it('robot rows that landed before a book was picked get their door, and the door prices them', async () => {
    smoke.robotRows = [{ id: 'rr-1', taken_at: '2026-06-01T00:00:00Z', count_row_id: 'cr-fd', taken_as: 'added', priced_as: 'unpriced', robot_unit_price: 412 }]
    const reloadPricingForBid = vi.fn(async () => {})
    renderWithProviders(<BidsPricingTab {...pricedProps({ reloadPricingForBid })} />)
    await settle()
    fireEvent.click(button(/Price 1 robot row at the robot's prices/))
    await settle()
    expect(smoke.robotPrice).toEqual([['bid-1', PRICING_ID]])
    expect(reloadPricingForBid).toHaveBeenCalledWith('bid-1')
  })

  it("the ✎ on a price card opens the Price window; Cancel closes it and nothing is renamed", async () => {
    const loadBidPricings = vi.fn(async () => [])
    renderWithProviders(<BidsPricingTab {...pricedProps({ priceBookVersions: TWO_PRICES, loadBidPricings })} />)
    await settle()
    fireEvent.click(screen.getByLabelText('Edit Alternate 1'))
    const win = screen.getByRole('dialog', { name: 'Price' })
    expect((within(win).getByLabelText('Name') as HTMLInputElement).value).toBe('Alternate 1')
    // The base price cannot be deleted from here; another price can.
    expect((within(win).getByRole('button', { name: 'Delete' }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(within(win).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog', { name: 'Price' })).toBeNull()
    expect(loadBidPricings).not.toHaveBeenCalled()
  })

  it('＋ Add price opens its door, and Another price opens the name window', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps({ priceBookVersions: TWO_PRICES })} />)
    await settle()
    fireEvent.click(button(/Add\s*price/))
    fireEvent.click(button(/Another price for/))
    const win = screen.getByRole('dialog', { name: /Another price for/ })
    expect(within(win).getByText('Name this price option')).toBeTruthy()
    expect(within(win).getAllByRole('option').map((o) => o.textContent)).toEqual(['Base price · ★ base', 'Alternate 1'])
    fireEvent.click(within(win).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog', { name: /Another price for/ })).toBeNull()
  })

  it('a rename typed in the Price window and saved closes the window and reads the prices again', async () => {
    const loadBidPricings = vi.fn(async () => [])
    renderWithProviders(<BidsPricingTab {...pricedProps({ priceBookVersions: TWO_PRICES, loadBidPricings })} />)
    await settle()
    fireEvent.click(screen.getByLabelText('Edit Alternate 1'))
    const win = screen.getByRole('dialog', { name: 'Price' })
    fireEvent.change(within(win).getByLabelText('Name'), { target: { value: 'Value option' } })
    expect((within(win).getByLabelText('Name') as HTMLInputElement).value).toBe('Value option')
    fireEvent.click(within(win).getByRole('button', { name: 'Save' }))
    await settle()
    expect(screen.queryByRole('dialog', { name: 'Price' })).toBeNull()
    expect(loadBidPricings).toHaveBeenCalledWith('bid-1')
  })

  it('the Another price window shows what is typed, starts from the open price and offers it at once', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps({ priceBookVersions: TWO_PRICES })} />)
    await settle()
    fireEvent.click(button(/Add\s*price/))
    fireEvent.click(button(/Another price for/))
    const win = screen.getByRole('dialog', { name: /Another price for/ })
    const box = within(win).getByPlaceholderText('Alternate 2') as HTMLInputElement
    fireEvent.change(box, { target: { value: 'Value option' } })
    expect(box.value).toBe('Value option')
    expect((within(win).getByRole('combobox') as HTMLSelectElement).value).toBe(PRICING_ID)
    expect((within(win).getByRole('checkbox') as HTMLInputElement).checked).toBe(true)
  })

  // The Percent row: a row priced as a percent of other rows. Two fixtures sell for $6,800.00; the floor drains are the row.
  const KIND_ROWS = COUNT_ROWS.map((r) => ({ ...r, kind: r.id === 'cr-fd' ? 'fitting' : 'fixture' })) as unknown as Props['pricingCountRows']
  const RULE_ROWS = KIND_ROWS.map((r) => (r.id === 'cr-fd' ? { ...r, percent_rule: { pct: 10, basis: 'revenue', source: { kind: 'fixture' } } } : r)) as unknown as Props['pricingCountRows']
  const priceWrites = () => db.writes.filter((w) => w.table === 'bid_count_row_custom_prices')

  it('a row with a percent rule wears its chip, and the Workbench writes the price its rule comes to', async () => {
    const loadBidPricingAssignments = vi.fn(async () => {})
    renderWithProviders(<BidsPricingTab {...pricedProps({ pricingCountRows: RULE_ROWS, loadBidPricingAssignments })} />)
    await settle()
    expect(within(grid()).getByText(moneyText('10% of Fixtures revenue · $6,800.00'))).toBeTruthy()
    // 10% of $6,800.00 is $680.00, over three floor drains.
    await waitFor(() => expect(priceWrites()).toEqual([{ table: 'bid_count_row_custom_prices', op: 'insert', payload: { bid_id: 'bid-1', count_row_id: 'cr-fd', price_book_version_id: PRICING_ID, unit_price: 226.67 } }]))
    await waitFor(() => expect(loadBidPricingAssignments).toHaveBeenCalledWith('bid-1', PRICING_ID))
  })

  it('on a sent bid a rule row keeps the price it went out with: the chip says so and nothing is written', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps({ pricingCountRows: RULE_ROWS }, makeBid({ bid_date_sent: '2026-07-01', bid_value: 6800 }))} />)
    await settle()
    expect(within(grid()).getByText('10% of Fixtures revenue · kept as sent')).toBeTruthy()
    expect(priceWrites()).toEqual([])
  })

  it('a price typed over a rule row drops its rule first, then saves the typed price', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps({ pricingCountRows: RULE_ROWS })} />)
    await settle()
    await waitFor(() => expect(priceWrites()).toHaveLength(1))
    db.writes = []
    const box = screen.getByLabelText('Sale price per unit for Floor drain')
    fireEvent.focus(box)
    fireEvent.change(box, { target: { value: '300' } })
    fireEvent.blur(box)
    await waitFor(() => expect(priceWrites()).toHaveLength(1))
    expect(db.writes.slice(0, 2)).toEqual([
      { table: 'bids_count_rows', op: 'update', payload: { percent_rule: null } },
      { table: 'bid_count_row_custom_prices', op: 'insert', payload: { bid_id: 'bid-1', count_row_id: 'cr-fd', price_book_version_id: PRICING_ID, unit_price: 300 } },
    ])
    await waitFor(() => expect(within(grid()).queryByText(/10% of Fixtures revenue/)).toBeNull())
  })

  it('＋ Percent row opens the window with the new row drawn live, and its press adds the row to the counts', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps({ pricingCountRows: KIND_ROWS })} />)
    await settle()
    fireEvent.click(button('＋ Percent row'))
    const win = screen.getByRole('dialog', { name: 'Percent row' })
    // The first time the app suggests no percent of its own.
    expect((within(win).getByRole('button', { name: 'Add Connections' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(within(win).getByLabelText('Percent'), { target: { value: '10' } })
    fireEvent.change(within(win).getByLabelText('Rows'), { target: { value: 'kind:fixture' } })
    expect(within(win).getByText(moneyText('10% of Fixtures revenue · $6,800.00'))).toBeTruthy()
    fireEvent.click(within(win).getByRole('button', { name: 'Add Connections at $680.00' }))
    await waitFor(() =>
      expect(db.writes.find((w) => w.table === 'bids_count_rows')).toEqual({
        table: 'bids_count_rows',
        op: 'insert',
        payload: { bid_id: 'bid-1', bid_version_id: null, fixture: 'Connections', count: 1, unit: 'ea', sequence_order: 1, kind: 'fitting', percent_rule: { pct: 10, basis: 'revenue', source: { kind: 'fixture' } } },
      }),
    )
  })

  it('while the calculator is unfolded every grid row wears a grip that carries its numbers, and the Kind lines theirs', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps({ pricingCountRows: KIND_ROWS })} />)
    await settle()
    expect(document.querySelectorAll('[data-tape-grip]')).toHaveLength(0)
    act(() => setPricingTapeOpen(true))
    const grips = [...grid().querySelectorAll('[data-tape-grip]')]
    expect(grips.map((g) => g.getAttribute('data-tape-grip'))).toEqual(['Water closet', 'Lavatory', 'Floor drain'])
    const carried: Record<string, string> = {}
    fireEvent.dragStart(grips[0]!, { dataTransfer: { setData: (type: string, text: string) => void (carried[type] = text), effectAllowed: 'none' } })
    const line = parseTapeLine(carried[TAPE_DRAG_TYPE])
    expect(line).toMatchObject({ label: 'Water closet', sub: 'a row', sourceKey: null })
    expect(line?.numbers.find((n) => n.key === 'revenue')).toMatchObject({ value: 4800, display: '$4,800.00' })
    // The Kind breakdown's lines carry the group a rule can follow.
    const kinds = [...document.querySelectorAll('[data-tape-grip]')].map((g) => g.getAttribute('data-tape-grip')).filter((n) => n === 'Fixtures' || n === 'Fittings')
    expect(kinds).toEqual(['Fixtures', 'Fittings'])
    act(() => setPricingTapeOpen(false))
    expect(document.querySelectorAll('[data-tape-grip]')).toHaveLength(0)
  })

  it('the calculator’s answer opens the window: Make a new row… on a name box, Put on a row… on the list of rows', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps({ pricingCountRows: KIND_ROWS })} />)
    await settle()
    const sink = getPricingTapeSink()
    expect(sink).not.toBeNull()
    act(() => sink!.send({ value: 680, words: 'Fixtures revenue × 0.1 = 680', rule: { pct: 10, basis: 'revenue', sourceKey: 'kind:fixture' } }, 'new-row'))
    let win = screen.getByRole('dialog', { name: 'Percent row' })
    expect(within(win).getByTestId('percent-row-from-tape').textContent).toBe('From the tape: Fixtures revenue × 0.1 = 680')
    expect(within(win).getByText(moneyText('10% of Fixtures revenue · $6,800.00'))).toBeTruthy()
    expect(within(win).getByRole('button', { name: 'Add Connections at $680.00' })).toBeTruthy()
    fireEvent.click(within(win).getByRole('button', { name: 'Cancel' }))
    act(() => sink!.send({ value: 900, words: '900', rule: null }, 'row'))
    win = screen.getByRole('dialog', { name: 'Percent row' })
    expect(within(win).queryByLabelText('Name')).toBeNull()
    fireEvent.change(within(win).getByLabelText('Row'), { target: { value: 'cr-fd' } })
    expect(within(win).getByRole('button', { name: 'Set Floor drain to $900.00' })).toBeTruthy()
  })

  // The three price-book forms (punch list #46 row 1, the third medium cut): the version form, the delete window and
  // the entry form. Pinned on the tab as it stood, before their state and their open and close handlers moved to
  // `usePriceBookForms`. Every name here is made up.
  const BOOKS = [
    { id: 'tpl-1', name: 'ZZ Standard book', bid_id: null, bid_version_id: null, sort_order: 0, source_template_id: null, is_offered: false },
    { id: 'tpl-2', name: 'ZZ Second book', bid_id: null, bid_version_id: null, sort_order: 1, source_template_id: null, is_offered: false },
  ] as unknown as Props['templatePriceBookVersions']
  const BOOK_ENTRIES = [{ id: 'e-wc', version_id: 'tpl-1', fixture_type_id: 'ft-wc', rough_in_price: 100, top_out_price: 50, trim_set_price: 25, total_price: 175, sequence_order: 0, fixture_types: { name: 'Water closet' } }]
  /** Each form on screen: its title, what its boxes hold, and its presses with the dead ones marked. */
  const formsOpen = () =>
    [...document.querySelectorAll('[role="dialog"]')]
      .filter((d) => d.getAttribute('aria-label') !== 'Price book' && d.querySelector('h3'))
      .map((d) => `${d.querySelector('h3')?.textContent ?? ''} ${[...d.querySelectorAll('input')].map((x) => `[${(x as HTMLInputElement).value}]`).join('')} ${[...d.querySelectorAll('button')].map((b) => (b.textContent ?? '') + ((b as HTMLButtonElement).disabled ? '(dead)' : '')).join('|')}`)
  const bookDrawer = () => screen.getByRole('dialog', { name: 'Price book' })
  const formNamed = (title: string) => [...document.querySelectorAll('[role="dialog"]')].find((d) => d.querySelector('h3')?.textContent === title) as HTMLElement
  const stageBoxes = () => [...document.querySelectorAll('[role="dialog"] input[type="number"]')] as HTMLInputElement[]
  async function openBook(over: Partial<Props> = {}) {
    db.tables = { price_book_entries: BOOK_ENTRIES as unknown as Array<Record<string, unknown>> }
    const view = renderWithProviders(<BidsPricingTab {...pricedProps({ templatePriceBookVersions: BOOKS, defaultPriceBookTemplateId: 'tpl-1', ...over })} />)
    await settle()
    fireEvent.click(button(/Base price · 0 entries/))
    await settle()
    db.writes = []
    return view
  }

  it('Add book opens the version form empty, Cancel clears what was typed, and Save writes a new book', async () => {
    await openBook()
    fireEvent.click(within(bookDrawer()).getByTitle('Show all price books'))
    fireEvent.click(within(bookDrawer()).getByText('Add book'))
    expect(formsOpen()).toEqual(['New template [] Cancel|Save'])
    fireEvent.change(screen.getByPlaceholderText('e.g. 2025 Standard'), { target: { value: 'ZZ New book' } })
    expect(formsOpen()).toEqual(['New template [ZZ New book] Cancel|Save'])
    fireEvent.click(screen.getByText('Cancel'))
    expect(formsOpen()).toEqual([])
    // Opened again it is empty: the name typed before is gone.
    fireEvent.click(within(bookDrawer()).getByText('Add book'))
    expect(formsOpen()).toEqual(['New template [] Cancel|Save'])
    fireEvent.change(screen.getByPlaceholderText('e.g. 2025 Standard'), { target: { value: 'ZZ New book' } })
    fireEvent.click(screen.getByText('Save'))
    await settle()
    expect(db.writes).toEqual([{ table: 'price_book_versions', op: 'insert', payload: { name: 'ZZ New book', service_type_id: 'st-1', bid_id: null } }])
    expect(formsOpen()).toEqual([])
  })

  it('the pencil on a book opens the version form on its name, and Save renames it', async () => {
    await openBook()
    fireEvent.click(within(bookDrawer()).getByTitle('Show all price books'))
    fireEvent.click(within(bookDrawer()).getByTitle('Rename this book'))
    expect(formsOpen()).toEqual(['Edit template name [ZZ Standard book] Delete version|Cancel|Save'])
    fireEvent.change(screen.getByPlaceholderText('e.g. 2025 Standard'), { target: { value: 'ZZ Renamed' } })
    fireEvent.click(screen.getByText('Save'))
    await settle()
    expect(db.writes).toEqual([{ table: 'price_book_versions', op: 'update', payload: { name: 'ZZ Renamed' } }])
    expect(formsOpen()).toEqual([])
    // Opened again it starts from the book's name, not from what was typed.
    fireEvent.click(within(bookDrawer()).getByTitle('Rename this book'))
    expect(formsOpen()).toEqual(['Edit template name [ZZ Standard book] Delete version|Cancel|Save'])
  })

  it('Delete version asks for the name: a wrong one is refused in words, Cancel forgets it, and the right one deletes', async () => {
    await openBook()
    fireEvent.click(within(bookDrawer()).getByTitle('Show all price books'))
    fireEvent.click(within(bookDrawer()).getByTitle('Rename this book'))
    fireEvent.click(screen.getByText('Delete version'))
    expect(formsOpen()).toEqual(['Edit template name [ZZ Standard book] Delete version|Cancel|Save', 'Delete price option [] Cancel|Delete(dead)'])
    fireEvent.change(screen.getByPlaceholderText('ZZ Standard book'), { target: { value: 'wrong' } })
    fireEvent.click(within(formNamed('Delete price option')).getByText('Delete'))
    await settle()
    expect(db.writes).toEqual([])
    expect(formNamed('Delete price option').textContent).toContain('Name does not match. Type the scenario name exactly to confirm.')
    // Typing again takes the refusal away.
    fireEvent.change(screen.getByPlaceholderText('ZZ Standard book'), { target: { value: 'wrongx' } })
    expect(formNamed('Delete price option').textContent).not.toContain('Name does not match.')
    fireEvent.click(within(formNamed('Delete price option')).getByText('Cancel'))
    expect(formsOpen()).toEqual(['Edit template name [ZZ Standard book] Delete version|Cancel|Save'])
    // Opened again the box is empty and the press is dead.
    fireEvent.click(screen.getByText('Delete version'))
    expect(formsOpen()[1]).toBe('Delete price option [] Cancel|Delete(dead)')
    fireEvent.change(screen.getByPlaceholderText('ZZ Standard book'), { target: { value: 'ZZ Standard book' } })
    fireEvent.click(within(formNamed('Delete price option')).getByText('Delete'))
    await settle()
    expect(db.writes).toEqual([{ table: 'price_book_versions', op: 'delete' }])
    expect(formNamed('Delete price option')).toBeUndefined()
  })

  it('Add entry in Stage price adds the three stages up as they are typed, and Save writes them to the book being browsed', async () => {
    await openBook()
    fireEvent.click(within(bookDrawer()).getByText('Stage price'))
    fireEvent.click(within(bookDrawer()).getByText('Add entry'))
    expect(formsOpen()).toEqual(['New entry [][][][][] Cancel|Save'])
    fireEvent.change(stageBoxes()[0]!, { target: { value: '100' } })
    fireEvent.change(stageBoxes()[1]!, { target: { value: '40.5' } })
    fireEvent.change(stageBoxes()[2]!, { target: { value: '10' } })
    await settle()
    expect(formsOpen()).toEqual(['New entry [][100][40.5][10][150.50] Cancel|Save'])
    fireEvent.change(screen.getByPlaceholderText('Type or select fixture type...'), { target: { value: 'ZZ Test sink' } })
    fireEvent.click(screen.getByText('Save'))
    await settle()
    expect(db.writes).toEqual([{ table: 'price_book_entries', op: 'insert', payload: { version_id: 'tpl-1', fixture_type_id: 'ft-1', rough_in_price: 100, top_out_price: 40.5, trim_set_price: 10, total_price: 150.5, sequence_order: 1 } }])
    expect(formsOpen()).toEqual([])
    // Opened again every box is empty.
    fireEvent.click(within(bookDrawer()).getByText('Add entry'))
    expect(formsOpen()).toEqual(['New entry [][][][][] Cancel|Save'])
    fireEvent.click(screen.getByText('Cancel'))
    // The pencil on an entry opens the form on each stage's own price.
    fireEvent.click(within(bookDrawer()).getByTitle('Edit'))
    expect(formsOpen()).toEqual(['Edit entry [Water closet][100][50][25][175] Delete|Cancel|Save'])
  })

  it('every door that opens a form clears the tab’s error line, and so does closing the entry form', async () => {
    const setError = vi.fn()
    await openBook({ setError })
    const cleared = () => {
      const n = setError.mock.calls.filter((c) => c[0] === null).length
      setError.mockClear()
      return n
    }
    cleared()
    fireEvent.click(within(bookDrawer()).getByTitle('Show all price books'))
    fireEvent.click(within(bookDrawer()).getByText('Add book'))
    expect(cleared()).toBe(1)
    fireEvent.click(screen.getByText('Cancel'))
    // Closing the version form leaves the line alone, and so does the pencil on a book.
    expect(cleared()).toBe(0)
    fireEvent.click(within(bookDrawer()).getByTitle('Rename this book'))
    expect(cleared()).toBe(0)
    fireEvent.click(screen.getByText('Cancel'))
    fireEvent.click(within(bookDrawer()).getByText('Add entry'))
    expect(cleared()).toBe(1)
    fireEvent.click(screen.getByText('Cancel'))
    expect(cleared()).toBe(1)
    fireEvent.click(within(bookDrawer()).getByTitle('Edit'))
    expect(cleared()).toBe(1)
    fireEvent.click(screen.getByText('Cancel'))
    expect(cleared()).toBe(1)
  })

  it('in Combined price a new entry lands in Rough In, and an edited one moves Rough In by the difference', async () => {
    await openBook()
    fireEvent.click(within(bookDrawer()).getByText('Add entry'))
    expect(formsOpen()).toEqual(['New entry [][] Cancel|Save'])
    fireEvent.change(screen.getByPlaceholderText('Type or select fixture type...'), { target: { value: 'ZZ Test sink' } })
    fireEvent.change(stageBoxes()[0]!, { target: { value: '21' } })
    expect(formsOpen()).toEqual(['New entry [ZZ Test sink][21] Cancel|Save'])
    fireEvent.click(screen.getByText('Save'))
    await settle()
    expect(db.writes).toEqual([{ table: 'price_book_entries', op: 'insert', payload: { version_id: 'tpl-1', fixture_type_id: 'ft-1', rough_in_price: 21, top_out_price: 0, trim_set_price: 0, total_price: 21, sequence_order: 1 } }])
    // The pencil on an entry opens the form on that entry's name and price, with Delete.
    fireEvent.click(within(bookDrawer()).getByTitle('Edit'))
    expect(formsOpen()).toEqual(['Edit entry [Water closet][175] Delete|Cancel|Save'])
    // $175 was 100 + 50 + 25. At $200 the other two stages keep theirs and Rough In takes the rest.
    fireEvent.change(stageBoxes()[0]!, { target: { value: '200' } })
    db.writes = []
    fireEvent.click(screen.getByText('Save'))
    await settle()
    expect(db.writes).toEqual([{ table: 'price_book_entries', op: 'update', payload: { fixture_type_id: 'ft-1', rough_in_price: 125, top_out_price: 50, trim_set_price: 25, total_price: 200 } }])
    expect(formsOpen()).toEqual([])
    // Cancel on an edit forgets it: the next Add entry is empty.
    fireEvent.click(within(bookDrawer()).getByTitle('Edit'))
    fireEvent.click(screen.getByText('Cancel'))
    expect(formsOpen()).toEqual([])
    fireEvent.click(within(bookDrawer()).getByText('Add entry'))
    expect(formsOpen()).toEqual(['New entry [][] Cancel|Save'])
  })

  it('the assign search’s Add opens the entry form on the term, closes the search, and saves to the bid’s own price', async () => {
    await openBook()
    fireEvent.click(screen.getAllByTitle("Assign a price-book entry — the book's price fills the row")[0]!)
    await settle()
    fireEvent.change(screen.getByPlaceholderText('Search the book…'), { target: { value: ' ZZ urinal ' } })
    await settle()
    fireEvent.click(screen.getByText(/Add "ZZ urinal" to the book/))
    await settle()
    expect(formsOpen()).toEqual(['New entry [ZZ urinal][] Cancel|Save'])
    expect(screen.queryByPlaceholderText('Search the book…')).toBeNull()
    fireEvent.change(stageBoxes()[0]!, { target: { value: '90' } })
    fireEvent.click(screen.getByText('Save'))
    await settle()
    // The bid's own price, not the book being browsed: this is the set the assign search reads.
    expect(db.writes).toEqual([{ table: 'price_book_entries', op: 'insert', payload: { version_id: 'price-base', fixture_type_id: 'ft-1', rough_in_price: 90, top_out_price: 0, trim_set_price: 0, total_price: 90, sequence_order: 1 } }])
    // The next Add entry from the drawer goes to the book again.
    fireEvent.click(within(bookDrawer()).getByText('Add entry'))
    fireEvent.change(screen.getByPlaceholderText('Type or select fixture type...'), { target: { value: 'ZZ Test sink' } })
    fireEvent.change(stageBoxes()[0]!, { target: { value: '5' } })
    db.writes = []
    fireEvent.click(screen.getByText('Save'))
    await settle()
    expect((db.writes[0]!.payload as { version_id: string }).version_id).toBe('tpl-1')
  })

  it('a change of service type closes all three forms and forgets what they held', async () => {
    const view = await openBook()
    fireEvent.click(within(bookDrawer()).getByTitle('Show all price books'))
    fireEvent.click(within(bookDrawer()).getByTitle('Rename this book'))
    fireEvent.click(screen.getByText('Delete version'))
    fireEvent.change(screen.getByPlaceholderText('ZZ Standard book'), { target: { value: 'ZZ' } })
    fireEvent.click(within(bookDrawer()).getByText('Add entry'))
    fireEvent.change(screen.getByPlaceholderText('Type or select fixture type...'), { target: { value: 'ZZ Test sink' } })
    expect(formsOpen()).toHaveLength(3)
    view.rerender(<BidsPricingTab {...pricedProps({ templatePriceBookVersions: BOOKS, defaultPriceBookTemplateId: 'tpl-1', selectedServiceTypeId: 'st-2' })} />)
    await settle()
    expect(formsOpen()).toEqual([])
  })

  // The book-edit offer (punch list #46 row 1, the fourth medium cut, not yet moved): after a book entry is saved,
  // the drawer offers to carry the edit into the bid's own copy. Pinned on the tab as it stands, before any move.
  const offerSays = () => {
    const m = /(This bid still prices[^.]*\.|[^.✕]*isn’t in this bid’s copy[^.]*\.)/.exec(bookDrawer().textContent ?? '')
    return m ? m[1]! : null
  }
  async function saveBookEdit(total: string) {
    fireEvent.click(within(bookDrawer()).getByTitle('Edit'))
    fireEvent.change(stageBoxes()[0]!, { target: { value: total } })
    fireEvent.click(screen.getByText('Save'))
    await settle()
    db.writes = []
  }

  it('a book entry the bid’s copy lacks is offered to it: Add it to this bid too writes it to the bid’s own price', async () => {
    await openBook()
    expect(offerSays()).toBeNull()
    await saveBookEdit('200')
    expect(offerSays()).toBe('Water closet isn’t in this bid’s copy of the book, so it won’t come up when you assign a row.')
    fireEvent.click(within(bookDrawer()).getByText('Add it to this bid too'))
    await settle()
    expect(db.writes).toEqual([{ table: 'price_book_entries', op: 'insert', payload: { version_id: 'price-base', fixture_type_id: 'ft-1', rough_in_price: 125, top_out_price: 50, trim_set_price: 25, total_price: 200, sequence_order: 1 } }])
    expect(offerSays()).toBeNull()
    expect(await screen.findByText(/^Water closet added to this bid.s book — it will come up when you assign\.$/)).toBeTruthy()
  })

  it('Leave this bid alone puts the offer away and writes nothing, and closing the drawer retires an offer', async () => {
    await openBook()
    await saveBookEdit('200')
    fireEvent.click(within(bookDrawer()).getByText('Leave this bid alone'))
    expect(offerSays()).toBeNull()
    expect(db.writes).toEqual([])
    await saveBookEdit('210')
    expect(offerSays()).not.toBeNull()
    fireEvent.click(within(bookDrawer()).getByLabelText('Close the price book'))
    await settle()
    fireEvent.click(button(/Base price · 0 entries/))
    await settle()
    expect(offerSays()).toBeNull()
  })

  // The offer to update a price the bid already holds. The bid's own copy has the water closet at $165.00, and the
  // book's entry is saved at $200.00. The fixture type every save resolves to in this smoke is `ft-1`.
  const BID_COPY = [{ id: 'be-wc', version_id: PRICING_ID, fixture_type_id: 'ft-1', rough_in_price: 90, top_out_price: 50, trim_set_price: 25, total_price: 165, sequence_order: 0, fixture_types: { name: 'Water closet' } }] as unknown as Props['priceBookEntries']
  /** The same fixture in the bid's other price, at the bid copy's own $165.00: a price nobody re-priced on purpose. */
  const SIBLING = { id: 'se-wc', version_id: 'price-alt', fixture_type_id: 'ft-1', rough_in_price: 90, top_out_price: 50, trim_set_price: 25, total_price: 165, sequence_order: 0, fixture_types: { name: 'Water closet' } }
  const offerBox = () => bookDrawer().querySelector('[role="status"]')
  const offerText = () => (offerBox()?.textContent ?? '').replace(/\s+/g, ' ').trim() || null
  async function openBookOver(over: Partial<Props>, rows: Array<Record<string, unknown>> = BOOK_ENTRIES as unknown as Array<Record<string, unknown>>) {
    db.tables = { price_book_entries: rows }
    const view = renderWithProviders(<BidsPricingTab {...pricedProps({ templatePriceBookVersions: BOOKS, defaultPriceBookTemplateId: 'tpl-1', ...over })} />)
    await settle()
    fireEvent.click(button(/Base price · \d+ entr/))
    await settle()
    db.writes = []
    return view
  }
  async function saveFirstBookEdit(total: string) {
    fireEvent.click(within(bookDrawer()).getAllByTitle('Edit')[0]!)
    fireEvent.change(stageBoxes()[0]!, { target: { value: total } })
    fireEvent.click(screen.getByText('Save'))
    await settle()
    db.writes = []
  }

  it('a price the bid’s copy already holds is offered the book’s new one, and Use it on this bid updates the copy', async () => {
    const loadPriceBookEntries = vi.fn(async () => {})
    await openBookOver({ priceBookEntries: BID_COPY, loadPriceBookEntries })
    expect(offerBox()).toBeNull()
    await saveFirstBookEdit('200')
    expect(offerText()).toBe('This bid still prices Water closet at $165.00 — it holds its own copy of the book, taken when it was first priced.Use $200.00 on this bidLeave this bid alone')
    loadPriceBookEntries.mockClear()
    fireEvent.click(within(offerBox() as HTMLElement).getByText(moneyText('Use $200.00 on this bid')))
    await settle()
    // The copy's own entry takes the book's four prices. $200.00 was $100 + $50 + $25, so Rough In took the rest.
    expect(db.writes).toEqual([{ table: 'price_book_entries', op: 'update', payload: { rough_in_price: 125, top_out_price: 50, trim_set_price: 25, total_price: 200 } }])
    expect(loadPriceBookEntries).toHaveBeenCalledWith(PRICING_ID)
    expect(offerBox()).toBeNull()
    expect(await screen.findByText(moneyText('This bid now prices Water closet at $200.00.'))).toBeTruthy()
  })

  it('the update carries to the bid’s other price when it holds the same old price, and says how many', async () => {
    // The read of the other prices' entries hands back every row of the table in this smoke: the book's own entry
    // at $175.00, which is not the copy's $165.00 and is left alone, and the other price's at $165.00, which follows.
    await openBookOver({ priceBookEntries: BID_COPY, priceBookVersions: TWO_PRICES }, [...(BOOK_ENTRIES as unknown as Array<Record<string, unknown>>), SIBLING])
    await saveFirstBookEdit('200')
    expect(offerText()).toBe('This bid still prices Water closet at $165.00 — it holds its own copy of the book, taken when it was first priced. 1 more price option on this bid holds the same $165.00 and will update with it.Use $200.00 on this bidLeave this bid alone')
    fireEvent.click(within(offerBox() as HTMLElement).getByText(moneyText('Use $200.00 on this bid')))
    await settle()
    expect(db.writes).toEqual([{ table: 'price_book_entries', op: 'update', payload: { rough_in_price: 125, top_out_price: 50, trim_set_price: 25, total_price: 200 } }])
    expect(await screen.findByText(moneyText('This bid now prices Water closet at $200.00 — across 2 price options.'))).toBeTruthy()
  })

  it('a copy that already agrees with the book is offered nothing, and neither is an entry saved from a row’s assign search', async () => {
    const agrees = [{ ...(BID_COPY as unknown as Array<Record<string, unknown>>)[0], rough_in_price: 125, total_price: 200 }] as unknown as Props['priceBookEntries']
    await openBookOver({ priceBookEntries: agrees })
    await saveFirstBookEdit('200')
    expect(offerBox()).toBeNull()
    cleanup()
    // Saved from the assign search, the entry lands in the bid's own copy, so there is nothing to carry.
    await openBookOver({})
    fireEvent.click(screen.getAllByTitle("Assign a price-book entry — the book's price fills the row")[0]!)
    await settle()
    fireEvent.change(screen.getByPlaceholderText('Search the book…'), { target: { value: 'ZZ urinal' } })
    await settle()
    fireEvent.click(screen.getByText(/Add "ZZ urinal" to the book/))
    await settle()
    fireEvent.change(stageBoxes()[0]!, { target: { value: '90' } })
    fireEvent.click(screen.getByText('Save'))
    await settle()
    expect(offerBox()).toBeNull()
  })

  it('the update is aimed at the copy’s own entry and at the other price’s entry that follows it', async () => {
    await openBookOver({ priceBookEntries: BID_COPY, priceBookVersions: TWO_PRICES }, [...(BOOK_ENTRIES as unknown as Array<Record<string, unknown>>), SIBLING])
    await saveFirstBookEdit('200')
    db.aimed = []
    fireEvent.click(within(offerBox() as HTMLElement).getByText(moneyText('Use $200.00 on this bid')))
    await settle()
    expect(db.aimed).toEqual([{ table: 'price_book_entries', op: 'update', by: 'in', args: ['id', ['be-wc', 'se-wc']] }])
  })

  it('a bid with one price asks about no other price, whatever the table holds', async () => {
    // The same rows as the case above, on a bid whose only price is the open one: there is no other price to carry to.
    await openBookOver({ priceBookEntries: BID_COPY }, [...(BOOK_ENTRIES as unknown as Array<Record<string, unknown>>), SIBLING])
    await saveFirstBookEdit('200')
    expect(offerText()).toBe('This bid still prices Water closet at $165.00 — it holds its own copy of the book, taken when it was first priced.Use $200.00 on this bidLeave this bid alone')
    db.aimed = []
    fireEvent.click(within(offerBox() as HTMLElement).getByText(moneyText('Use $200.00 on this bid')))
    await settle()
    expect(db.aimed).toEqual([{ table: 'price_book_entries', op: 'update', by: 'in', args: ['id', ['be-wc']] }])
  })

  it('a book edit that brings the book back to the copy’s price takes the standing offer away', async () => {
    await openBookOver({ priceBookEntries: BID_COPY })
    await saveFirstBookEdit('200')
    expect(offerBox()).not.toBeNull()
    // $165.00 with the other two stages as they are is the copy's own $90, $50 and $25: nothing is left to carry.
    await saveFirstBookEdit('165')
    expect(offerBox()).toBeNull()
  })

  it('on a sent bid the offer is drawn and its press is refused: nothing is written and the offer stays', async () => {
    db.tables = { price_book_entries: BOOK_ENTRIES as unknown as Array<Record<string, unknown>> }
    renderWithProviders(<BidsPricingTab {...pricedProps({ templatePriceBookVersions: BOOKS, defaultPriceBookTemplateId: 'tpl-1', priceBookEntries: BID_COPY }, makeBid({ bid_date_sent: '2026-06-02', bid_value: 6500 }))} />)
    await settle()
    fireEvent.click(button(/Base price · \d+ entr/))
    await settle()
    await saveFirstBookEdit('200')
    expect(offerBox()).not.toBeNull()
    fireEvent.click(within(offerBox() as HTMLElement).getByText(moneyText('Use $200.00 on this bid')))
    await settle()
    expect(db.writes).toEqual([])
    expect(offerBox()).not.toBeNull()
  })

  it('an offer goes away when the open price changes', async () => {
    const view = await openBookOver({ priceBookEntries: BID_COPY, priceBookVersions: TWO_PRICES })
    await saveFirstBookEdit('200')
    expect(offerBox()).not.toBeNull()
    view.rerender(<BidsPricingTab {...pricedProps({ templatePriceBookVersions: BOOKS, defaultPriceBookTemplateId: 'tpl-1', priceBookEntries: BID_COPY, priceBookVersions: TWO_PRICES, selectedPricingVersionId: 'price-alt', bidCountRowCustomPrices: [], pricingRowsForGrid: gridRows({ scenarioId: 'price-alt', customPrices: [] }) })} />)
    await settle()
    expect(offerBox()).toBeNull()
  })

  it('a sent bid refuses ＋ Percent row with the lock\'s words', async () => {
    renderWithProviders(<BidsPricingTab {...pricedProps({ pricingCountRows: KIND_ROWS }, makeBid({ bid_date_sent: '2026-07-01', bid_value: 6800 }))} />)
    await settle()
    fireEvent.click(button('＋ Percent row'))
    expect(screen.queryByRole('dialog', { name: 'Percent row' })).toBeNull()
  })

  // The cards-row actions (punch list #46 row 1): what each press on a price card, behind ＋ Add price and on the
  // start panel does. Alternate 1 holds its own $900.00 on the water closets, so its card reads $5,400.00 and
  // wears its two presses. The bid goes to ZZ Test GC, so every sentence that names the GC can be read.
  const ALT_PRICED = [...(CUSTOM_PRICES as unknown as Array<Record<string, unknown>>), { id: 'cp-alt-wc', bid_id: 'bid-1', count_row_id: 'cr-wc', price_book_version_id: 'price-alt', unit_price: 900 }]
  const gcBid = (p: Record<string, unknown> = {}) => makeBid({ customers: { name: 'ZZ Test GC' }, ...p })
  const VIEW_TITLE = 'View this price (doesn’t change what the GC sees)'
  const otherCard = (name: string) => screen.getAllByTitle(VIEW_TITLE).find((c) => (c.textContent ?? '').includes(name)) as HTMLElement
  const rpcsOf = (fn: string) => db.rpcs.filter((r) => r.fn === fn)
  /** The doors a card press goes through, as spies, and the tab on the two prices with Alternate 1 priced. */
  function cardDoors() {
    return {
      setSelectedPricingVersionId: vi.fn(),
      loadPriceBookEntries: vi.fn(async () => {}),
      loadBidPricings: vi.fn(async () => []),
      saveBidSelectedPriceBookVersion: vi.fn(async () => true),
      setError: vi.fn(),
    }
  }
  async function mountCards(over: Partial<Props> = {}, bid: Bid = gcBid()) {
    db.tables = { bid_count_row_custom_prices: ALT_PRICED, ...db.tables }
    const doors = cardDoors()
    const view = renderWithProviders(<BidsPricingTab {...pricedProps({ priceBookVersions: TWO_PRICES, ...doors, ...over }, bid)} />)
    await settle()
    await settle()
    return { ...doors, view }
  }

  it('a press on another price’s card views it: the open price changes, its entries are read, and nothing is saved', async () => {
    const doors = await mountCards()
    fireEvent.click(otherCard('Alternate 1'))
    await settle()
    expect(doors.setSelectedPricingVersionId.mock.calls).toEqual([['price-alt']])
    expect(doors.loadPriceBookEntries.mock.calls).toEqual([['price-alt']])
    expect(doors.saveBidSelectedPriceBookVersion).not.toHaveBeenCalled()
    expect(db.writes).toEqual([])
    expect(screen.queryByText(/Preview set aside/)).toBeNull()
    // The open price's own card is no door.
    fireEvent.click(screen.getByTitle('The price open on this Workbench'))
    expect(doors.setSelectedPricingVersionId).toHaveBeenCalledTimes(1)
  })

  it('viewing another price with a solve on screen says the preview is set aside, and the solve’s landing chip goes', async () => {
    await mountCards()
    fireEvent.click(screen.getByTitle('Open the solver — margin, target total, Solve'))
    fireEvent.keyDown(screen.getByLabelText('Margin percent for the costed rows'), { key: 'Enter' })
    await settle()
    expect(strip().textContent ?? '').toMatch(/\d+% on 2 costed rows/)
    fireEvent.click(otherCard('Alternate 1'))
    await settle()
    expect(await screen.findByText('Preview set aside — it’ll be here when you view this price again.')).toBeTruthy()
    expect(strip().textContent ?? '').not.toMatch(/% on 2 costed rows/)
  })

  it('☆ make base asks first, in the GC’s name and the card’s dollars, and Cancel changes nothing', async () => {
    const doors = await mountCards()
    fireEvent.click(screen.getByText('☆ make base'))
    await settle()
    expect(screen.getByRole('heading', { name: 'Make "Alternate 1" the base price for ZZ Test GC?' })).toBeTruthy()
    expect(screen.getByText('The Cover Letter, Share, Print, and the bid value will show $5,400.00.')).toBeTruthy()
    expect(button('Make base')).toBeTruthy()
    fireEvent.click(button('Cancel'))
    await settle()
    expect(doors.setSelectedPricingVersionId).not.toHaveBeenCalled()
    expect(doors.saveBidSelectedPriceBookVersion).not.toHaveBeenCalled()
    expect(doors.loadBidPricings).not.toHaveBeenCalled()
    expect(db.writes).toEqual([])
  })

  it('Make base views the price, saves it as the bid’s, takes it off the offered list, reads the prices again and stamps the margin', async () => {
    const doors = await mountCards()
    fireEvent.click(screen.getByText('☆ make base'))
    await settle()
    fireEvent.click(button('Make base'))
    await settle()
    await settle()
    expect(doors.setSelectedPricingVersionId.mock.calls).toEqual([['price-alt']])
    expect(doors.loadPriceBookEntries.mock.calls).toEqual([['price-alt']])
    expect(doors.saveBidSelectedPriceBookVersion.mock.calls).toEqual([['bid-1', 'price-alt']])
    expect(db.writes).toEqual([{ table: 'price_book_versions', op: 'update', payload: { include_in_submission: false } }])
    expect(db.aimed).toEqual([{ table: 'price_book_versions', op: 'update', by: 'eq', args: ['id', 'price-alt'] }])
    expect(doors.loadBidPricings.mock.calls).toEqual([['bid-1']])
    expect(await screen.findByText('"Alternate 1" is now ZZ Test GC\'s base price.')).toBeTruthy()
    // The press is a price write: the priced-margin stamp reads the strip once it has sat still.
    expect(rpcsOf('stamp_bid_priced_margin')).toEqual([])
    await waitFor(() => expect(rpcsOf('stamp_bid_priced_margin').length).toBe(1), { timeout: 2500 })
  })

  it('Make base on the price already open views nothing, and one the bid will not save stops there', async () => {
    // The open price is Alternate 1, priced on screen. The base price is still the ★.
    const altOnScreen = [{ id: 'cp-alt-wc', bid_id: 'bid-1', count_row_id: 'cr-wc', price_book_version_id: 'price-alt', unit_price: 900 }] as unknown as Props['bidCountRowCustomPrices']
    const doors = await mountCards({ selectedPricingVersionId: 'price-alt', bidCountRowCustomPrices: altOnScreen, pricingRowsForGrid: gridRows({ scenarioId: 'price-alt', customPrices: altOnScreen }), saveBidSelectedPriceBookVersion: vi.fn(async () => false) })
    fireEvent.click(screen.getByText('☆ make base'))
    await settle()
    fireEvent.click(button('Make base'))
    await settle()
    await settle()
    expect(doors.setSelectedPricingVersionId).not.toHaveBeenCalled()
    expect(db.writes).toEqual([])
    expect(doors.loadBidPricings).not.toHaveBeenCalled()
    expect(screen.queryByText(/is now ZZ Test GC's base price/)).toBeNull()
    await new Promise((r) => setTimeout(r, 800))
    expect(rpcsOf('stamp_bid_priced_margin')).toEqual([])
  })

  it('offer as alternate puts the price on the letter and says so, stop offering takes it off, and a refusal says why', async () => {
    const doors = await mountCards()
    fireEvent.click(screen.getByText('offer as alternate'))
    await settle()
    expect(db.writes).toEqual([{ table: 'price_book_versions', op: 'update', payload: { include_in_submission: true } }])
    expect(db.aimed).toEqual([{ table: 'price_book_versions', op: 'update', by: 'eq', args: ['id', 'price-alt'] }])
    expect(doors.loadBidPricings.mock.calls).toEqual([['bid-1']])
    expect(await screen.findByText('"Alternate 1" offered to ZZ Test GC as an alternate.')).toBeTruthy()
    cleanup()

    db.writes = []
    const offered = (TWO_PRICES as unknown as Array<Record<string, unknown>>).map((p) => (p.id === 'price-alt' ? { ...p, include_in_submission: true } : p)) as unknown as Props['priceBookVersions']
    const again = await mountCards({ priceBookVersions: offered })
    fireEvent.click(screen.getByText('stop offering'))
    await settle()
    expect(db.writes).toEqual([{ table: 'price_book_versions', op: 'update', payload: { include_in_submission: false } }])
    expect(await screen.findByText('"Alternate 1" no longer offered to ZZ Test GC.')).toBeTruthy()
    cleanup()

    db.refuse = { price_book_versions: 'ZZ refused' }
    const refused = await mountCards()
    fireEvent.click(screen.getByText('offer as alternate'))
    await settle()
    expect(await screen.findByText('Could not update: ZZ refused')).toBeTruthy()
    expect(refused.loadBidPricings).not.toHaveBeenCalled()
    expect(again.loadBidPricings).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(/offered to ZZ Test GC/)).toBeNull()
  })

  /** ＋ Add price, then the door's own-takeoff choice, with a name typed in its window. */
  async function openOwnTakeoff(name: string) {
    fireEvent.click(button(/Add\s*price/))
    fireEvent.click(button(/Alternate with its own takeoff/))
    const win = screen.getByRole('dialog', { name: 'Alternate with its own takeoff' })
    fireEvent.change(within(win).getByPlaceholderText('e.g. PEX in lieu of copper'), { target: { value: name } })
    return win
  }
  const OWN_TAKEOFF_SAID = '"PEX in lieu" created with its own takeoff — a copy of this bid\'s counts, takeoff and prices. Swap materials in Takeoffs; the margin follows.'

  it('an own-takeoff alternate on a bid with one version splits it: the rpc, the mark on the new version, the switch and the words', async () => {
    db.rpcAnswers = { split_bid_into_versions: 'bv-new' }
    const reloadBidVersions = vi.fn(async () => {})
    const onSwitchBidVersion = vi.fn()
    const pickerReload = vi.fn()
    window.addEventListener('bid-version-picker-reload', pickerReload)
    await mountCards({ reloadBidVersions, onSwitchBidVersion })
    const win = await openOwnTakeoff('  PEX in lieu ')
    expect(within(win).getByText(/Starts as a copy of this bid's counts, takeoff and prices for ZZ Test GC\./)).toBeTruthy()
    fireEvent.click(within(win).getByRole('button', { name: 'Create the alternate' }))
    // While it is being made the press says so and cannot be pressed again.
    expect((within(win).getByRole('button', { name: 'Creating…' }) as HTMLButtonElement).disabled).toBe(true)
    await settle()
    await settle()
    window.removeEventListener('bid-version-picker-reload', pickerReload)
    expect(db.rpcs.filter((r) => r.fn !== 'bid_pricing_history')).toEqual([
      { fn: 'split_bid_into_versions', args: { p_bid_id: 'bid-1', p_current_name: 'ZZ Test GC', p_new_name: 'PEX in lieu', p_clone_pricing: true, p_pricing_source_version_id: 'price-base' } },
    ])
    expect(db.writes).toEqual([{ table: 'bid_versions', op: 'update', payload: { is_alternate: true, include_in_submission: true, customer_id: null } }])
    expect(db.aimed).toEqual([{ table: 'bid_versions', op: 'update', by: 'eq', args: ['id', 'bv-new'] }])
    expect(reloadBidVersions).toHaveBeenCalledTimes(1)
    expect(pickerReload).toHaveBeenCalledTimes(1)
    expect(onSwitchBidVersion.mock.calls).toEqual([['bv-new']])
    expect(screen.queryByRole('dialog', { name: 'Alternate with its own takeoff' })).toBeNull()
    expect(await screen.findByText(OWN_TAKEOFF_SAID)).toBeTruthy()
    expect(button(/Add\s*price/)).toBeTruthy()
  })

  // A bid already split in two versions. The open one, Copper, goes to its own GC and stars a price of its own.
  const SPLIT_VERSIONS = [
    { id: 'bv-1', bid_id: 'bid-1', name: 'Copper', customer_id: 'cust-9', starred_price_book_version_id: 'price-alt', is_alternate: false, include_in_submission: true, sort_order: 0 },
  ] as unknown as Props['bidVersions']
  const SPLIT_PRICES = (TWO_PRICES as unknown as Array<Record<string, unknown>>).map((p) => ({ ...p, bid_version_id: 'bv-1' })) as unknown as Props['priceBookVersions']

  it('on a bid already in versions the alternate is made from the open version, from its ★ price, and keeps its GC', async () => {
    db.tables = { customers: [{ id: 'cust-9', name: 'ZZ Test Second GC' }] }
    db.rpcAnswers = { create_bid_version: 'bv-new' }
    const onSwitchBidVersion = vi.fn()
    await mountCards({ bidVersions: SPLIT_VERSIONS, selectedBidVersionId: 'bv-1', priceBookVersions: SPLIT_PRICES, onSwitchBidVersion })
    const win = await openOwnTakeoff('PEX in lieu')
    expect(within(win).getByText(/for ZZ Test Second GC\./)).toBeTruthy()
    fireEvent.click(within(win).getByRole('button', { name: 'Create the alternate' }))
    await settle()
    await settle()
    expect(db.rpcs.filter((r) => r.fn !== 'bid_pricing_history')).toEqual([
      { fn: 'create_bid_version', args: { p_bid_id: 'bid-1', p_name: 'PEX in lieu', p_source_bid_version_id: 'bv-1', p_clone_pricing: true, p_pricing_source_version_id: 'price-alt' } },
    ])
    expect(db.writes).toEqual([{ table: 'bid_versions', op: 'update', payload: { is_alternate: true, include_in_submission: true, customer_id: 'cust-9' } }])
    expect(onSwitchBidVersion.mock.calls).toEqual([['bv-new']])
  })

  it('an alternate the database refuses says why and stays in its window, one with no name is not sent, and a mark that fails still opens it', async () => {
    db.refuse = { split_bid_into_versions: 'ZZ refused' }
    const onSwitchBidVersion = vi.fn()
    const reloadBidVersions = vi.fn(async () => {})
    await mountCards({ onSwitchBidVersion, reloadBidVersions })
    let win = await openOwnTakeoff('   ')
    fireEvent.keyDown(within(win).getByPlaceholderText('e.g. PEX in lieu of copper'), { key: 'Enter' })
    await settle()
    expect(rpcsOf('split_bid_into_versions')).toEqual([])
    fireEvent.change(within(win).getByPlaceholderText('e.g. PEX in lieu of copper'), { target: { value: 'PEX in lieu' } })
    fireEvent.click(within(win).getByRole('button', { name: 'Create the alternate' }))
    await settle()
    await settle()
    expect(await screen.findByText('Could not create the alternate: ZZ refused')).toBeTruthy()
    expect(screen.getByRole('dialog', { name: 'Alternate with its own takeoff' })).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Create the alternate' }) as HTMLButtonElement).disabled).toBe(false)
    expect(db.writes).toEqual([])
    expect(reloadBidVersions).not.toHaveBeenCalled()
    expect(onSwitchBidVersion).not.toHaveBeenCalled()

    // The rpc answers no id: nothing is marked and the window stays.
    db.refuse = {}
    db.rpcAnswers = { split_bid_into_versions: null }
    fireEvent.click(screen.getByRole('button', { name: 'Create the alternate' }))
    await settle()
    await settle()
    expect(rpcsOf('split_bid_into_versions').length).toBe(2)
    expect(db.writes).toEqual([])
    expect(onSwitchBidVersion).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Alternate with its own takeoff' })).toBeTruthy()

    // The version is made and its mark is refused: it says so, and the new version still opens.
    db.rpcAnswers = { split_bid_into_versions: 'bv-new' }
    db.refuse = { bid_versions: 'ZZ no mark' }
    win = screen.getByRole('dialog', { name: 'Alternate with its own takeoff' })
    fireEvent.click(within(win).getByRole('button', { name: 'Create the alternate' }))
    await settle()
    await settle()
    expect(await screen.findByText("Created, but couldn't mark it as an alternate: ZZ no mark")).toBeTruthy()
    expect(onSwitchBidVersion.mock.calls).toEqual([['bv-new']])
    expect(screen.queryByRole('dialog', { name: 'Alternate with its own takeoff' })).toBeNull()
  })

  /** ＋ Add price, then Another price, with a name typed in its window. */
  function openAnotherPrice(name: string) {
    fireEvent.click(button(/Add\s*price/))
    fireEvent.click(button(/Another price for/))
    const win = screen.getByRole('dialog', { name: /Another price for/ })
    fireEvent.change(within(win).getByPlaceholderText('Alternate 2'), { target: { value: name } })
    return win
  }

  it('Another price copies the open price under its new name, offers it, reads the prices again, views it and says so', async () => {
    db.rpcAnswers = { clone_price_book_version_to_bid: 'price-new' }
    const doors = await mountCards()
    const win = openAnotherPrice('Value option')
    fireEvent.click(within(win).getByRole('button', { name: 'Create' }))
    // While the copy is made the window's press and the row's ＋ Add price both wait.
    expect((within(win).getByRole('button', { name: 'Creating…' }) as HTMLButtonElement).disabled).toBe(true)
    expect(button('Duplicating…')).toBeTruthy()
    await settle()
    await settle()
    expect(rpcsOf('clone_price_book_version_to_bid')).toEqual([{ fn: 'clone_price_book_version_to_bid', args: { p_source_version_id: 'price-base', p_bid_id: 'bid-1', p_name: 'Value option' } }])
    expect(db.writes).toEqual([{ table: 'price_book_versions', op: 'update', payload: { include_in_submission: true } }])
    expect(db.aimed).toEqual([{ table: 'price_book_versions', op: 'update', by: 'eq', args: ['id', 'price-new'] }])
    expect(doors.loadBidPricings.mock.calls).toEqual([['bid-1']])
    expect(doors.setSelectedPricingVersionId.mock.calls).toEqual([['price-new']])
    expect(doors.loadPriceBookEntries.mock.calls).toEqual([['price-new']])
    expect(await screen.findByText('"Value option" created from Base price — offered to ZZ Test GC as an alternate.')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: /Another price for/ })).toBeNull()
    expect(button(/Add\s*price/)).toBeTruthy()
    expect(doors.saveBidSelectedPriceBookVersion).not.toHaveBeenCalled()
  })

  it('Another price started from the other price and not offered copies that one, and on a bid in versions it lands on the open version', async () => {
    db.tables = { customers: [{ id: 'cust-9', name: 'ZZ Test Second GC' }] }
    db.rpcAnswers = { clone_price_book_version_to_bid: 'price-new' }
    await mountCards({ bidVersions: SPLIT_VERSIONS, selectedBidVersionId: 'bv-1', priceBookVersions: SPLIT_PRICES })
    const win = openAnotherPrice('Value option')
    // The window opens on the open price, the base. The copy is started from the version's ★ instead.
    expect((within(win).getByRole('combobox') as HTMLSelectElement).value).toBe(PRICING_ID)
    fireEvent.change(within(win).getByRole('combobox'), { target: { value: 'price-alt' } })
    fireEvent.click(within(win).getByRole('checkbox'))
    fireEvent.click(within(win).getByRole('button', { name: 'Create' }))
    await settle()
    await settle()
    expect(rpcsOf('clone_price_book_version_to_bid')).toEqual([{ fn: 'clone_price_book_version_to_bid', args: { p_source_version_id: 'price-alt', p_bid_id: 'bid-1', p_name: 'Value option' } }])
    expect(db.writes).toEqual([{ table: 'price_book_versions', op: 'update', payload: { include_in_submission: false, bid_version_id: 'bv-1' } }])
    expect(await screen.findByText('"Value option" created from Alternate 1.')).toBeTruthy()
  })

  it('on a bid in versions every sentence names the open version’s GC: the confirm, the offer and a price offered at once', async () => {
    // Copper goes to ZZ Test Second GC and stars the base price. Alternate 1 is its other price, priced.
    db.tables = { customers: [{ id: 'cust-9', name: 'ZZ Test Second GC' }] }
    db.rpcAnswers = { clone_price_book_version_to_bid: 'price-new' }
    const copper = [{ ...(SPLIT_VERSIONS as unknown as Array<Record<string, unknown>>)[0], starred_price_book_version_id: PRICING_ID }] as unknown as Props['bidVersions']
    await mountCards({ bidVersions: copper, selectedBidVersionId: 'bv-1', priceBookVersions: SPLIT_PRICES })
    fireEvent.click(screen.getByText('☆ make base'))
    await settle()
    expect(screen.getByRole('heading', { name: 'Make "Alternate 1" the base price for ZZ Test Second GC?' })).toBeTruthy()
    fireEvent.click(button('Make base'))
    await settle()
    await settle()
    expect(await screen.findByText('"Alternate 1" is now ZZ Test Second GC\'s base price.')).toBeTruthy()
    fireEvent.click(screen.getByText('offer as alternate'))
    await settle()
    expect(await screen.findByText('"Alternate 1" offered to ZZ Test Second GC as an alternate.')).toBeTruthy()
    const win = openAnotherPrice('Value option')
    fireEvent.click(within(win).getByRole('button', { name: 'Create' }))
    await settle()
    await settle()
    expect(await screen.findByText('"Value option" created from Base price — offered to ZZ Test Second GC as an alternate.')).toBeTruthy()
  })

  it('a copy the database refuses puts its reason on the tab’s error line and keeps the window, and one that answers no id views nothing', async () => {
    db.refuse = { clone_price_book_version_to_bid: 'ZZ refused' }
    const doors = await mountCards()
    const win = openAnotherPrice('Value option')
    fireEvent.click(within(win).getByRole('button', { name: 'Create' }))
    await settle()
    await settle()
    expect(doors.setError.mock.calls).toEqual([['ZZ refused']])
    expect(doors.loadBidPricings).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: /Another price for/ })).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.queryByText(/created from/)).toBeNull()

    db.refuse = {}
    db.rpcAnswers = { clone_price_book_version_to_bid: null }
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await settle()
    await settle()
    expect(db.writes).toEqual([])
    expect(doors.setSelectedPricingVersionId).not.toHaveBeenCalled()
    expect(doors.loadBidPricings.mock.calls).toEqual([['bid-1']])
    expect(screen.queryByRole('dialog', { name: /Another price for/ })).toBeNull()
  })

  // The start panel's copy: a second version with no price of its own, beside one whose ★ is the base price.
  const versionsFor = (gcOfSecond: string | null) =>
    [
      { id: 'bv-1', bid_id: 'bid-1', name: 'Copper', customer_id: null, starred_price_book_version_id: PRICING_ID, is_alternate: false, sort_order: 0 },
      { id: 'bv-2', bid_id: 'bid-1', name: 'PEX', customer_id: gcOfSecond, starred_price_book_version_id: null, is_alternate: false, sort_order: 1 },
    ] as unknown as Props['bidVersions']
  const COPPER_PRICE = [{ ...(PRICINGS as unknown as Array<Record<string, unknown>>)[0], bid_version_id: 'bv-1' }] as unknown as Props['priceBookVersions']
  function startDoors() {
    return {
      ...cardDoors(),
      loadBidPricingAssignments: vi.fn(async () => {}),
      reloadPricingForBid: vi.fn(async () => {}),
    }
  }
  async function mountStart(gcOfSecond: string | null, over: Partial<Props> = {}) {
    const doors = startDoors()
    renderWithProviders(
      <BidsPricingTab {...pricedProps({ bidVersions: versionsFor(gcOfSecond), selectedBidVersionId: 'bv-2', priceBookVersions: COPPER_PRICE, selectedPricingVersionId: null, pricingRowsForGrid: null, ...doors, ...over }, gcBid())} />,
    )
    await settle()
    await settle()
    return doors
  }

  it('Copy prices from a sibling version clones its ★ onto this one, re-keys it to this version’s rows and says what matched', async () => {
    // The copy holds a price on the water closets and one on a row this version does not have.
    db.tables = {
      bids_count_rows: [{ id: 'cr-wc', fixture: 'Water closet', group_tag: null }],
      bid_count_row_custom_prices: [{ count_row_id: 'cr-wc' }, { count_row_id: 'cr-gone' }],
    }
    db.rpcAnswers = { clone_price_book_version_to_bid: 'price-new' }
    const doors = await mountStart(null)
    expect(screen.getByText('No prices yet on PEX.')).toBeTruthy()
    fireEvent.click(button('Copy prices from Copper'))
    expect((button('Copying…') as HTMLButtonElement).disabled).toBe(true)
    await settle()
    await settle()
    await settle()
    expect(rpcsOf('clone_price_book_version_to_bid')).toEqual([{ fn: 'clone_price_book_version_to_bid', args: { p_source_version_id: 'price-base', p_bid_id: 'bid-1', p_name: 'Base price' } }])
    // The copy lands on this version, then its prices move to this version's rows: one kept, one dropped.
    expect(db.writes).toEqual([
      { table: 'price_book_versions', op: 'update', payload: { bid_version_id: 'bv-2' } },
      { table: 'bid_count_row_custom_prices', op: 'update', payload: { count_row_id: 'cr-wc' } },
      { table: 'bid_count_row_custom_prices', op: 'delete', payload: undefined },
    ])
    expect(db.aimed).toEqual([
      { table: 'price_book_versions', op: 'update', by: 'eq', args: ['id', 'price-new'] },
      { table: 'bid_count_row_custom_prices', op: 'update', by: 'eq', args: ['price_book_version_id', 'price-new'] },
      { table: 'bid_count_row_custom_prices', op: 'update', by: 'eq', args: ['count_row_id', 'cr-wc'] },
      { table: 'bid_count_row_custom_prices', op: 'delete', by: 'eq', args: ['price_book_version_id', 'price-new'] },
      { table: 'bid_count_row_custom_prices', op: 'delete', by: 'eq', args: ['count_row_id', 'cr-gone'] },
    ])
    // The re-key reads the source version's rows first, then this version's.
    expect(db.asked.filter((a) => a.table === 'bids_count_rows' && a.args[0] === 'bid_version_id').map((a) => a.args[1])).toEqual(['bv-1', 'bv-2'])
    expect(db.asked.filter((a) => a.table === 'bids_count_rows' && a.by === 'eq' && a.args[0] === 'bid_id').map((a) => a.args[1])).toEqual(['bid-1', 'bid-1'])
    expect(doors.setSelectedPricingVersionId.mock.calls).toEqual([['price-new']])
    expect(doors.saveBidSelectedPriceBookVersion.mock.calls).toEqual([['bid-1', 'price-new', undefined]])
    expect(doors.loadBidPricingAssignments.mock.calls).toEqual([['bid-1', 'price-new']])
    expect(doors.reloadPricingForBid.mock.calls).toEqual([['bid-1']])
    expect(await screen.findByText("Copied the prices from Copper into PEX — 1 price matched this packet's counts; 1 had no matching row here.")).toBeTruthy()
    expect(button('Copy prices from Copper')).toBeTruthy()
  })

  it('a copy with every price matched says it is now the base, and across two GCs it names the GCs', async () => {
    db.tables = { bids_count_rows: [{ id: 'cr-wc', fixture: 'Water closet', group_tag: null }], bid_count_row_custom_prices: [{ count_row_id: 'cr-wc' }] }
    db.rpcAnswers = { clone_price_book_version_to_bid: 'price-new' }
    await mountStart(null)
    fireEvent.click(button('Copy prices from Copper'))
    await settle()
    await settle()
    await settle()
    expect(await screen.findByText('Copied the prices from Copper into PEX — now its base.')).toBeTruthy()
    cleanup()

    db.tables = { ...db.tables, customers: [{ id: 'cust-9', name: 'ZZ Test Second GC' }] }
    await mountStart('cust-9')
    fireEvent.click(button("Copy ZZ Test GC's base price"))
    await settle()
    await settle()
    await settle()
    expect(await screen.findByText("Copied ZZ Test GC's base price into ZZ Test Second GC — now its base.")).toBeTruthy()
  })

  it('a copy the database refuses re-keys nothing, and a re-key that cannot read the rows puts its reason on the error line', async () => {
    db.refuse = { clone_price_book_version_to_bid: 'ZZ refused' }
    const doors = await mountStart(null)
    fireEvent.click(button('Copy prices from Copper'))
    await settle()
    await settle()
    expect(doors.setError.mock.calls).toEqual([['ZZ refused']])
    expect(db.asked.filter((a) => a.table === 'bids_count_rows' && a.args[0] === 'bid_version_id')).toEqual([])
    expect(doors.loadBidPricingAssignments).not.toHaveBeenCalled()
    expect(screen.queryByText(/Copied/)).toBeNull()
    expect((button('Copy prices from Copper') as HTMLButtonElement).disabled).toBe(false)
    cleanup()

    // The copy is made and its first price cannot be moved to this version's row.
    db.refuse = { bid_count_row_custom_prices: 'ZZ no re-key' }
    db.rpcAnswers = { clone_price_book_version_to_bid: 'price-new' }
    db.tables = { bids_count_rows: [{ id: 'cr-wc', fixture: 'Water closet', group_tag: null }], bid_count_row_custom_prices: [{ count_row_id: 'cr-wc' }] }
    const again = await mountStart(null)
    fireEvent.click(button('Copy prices from Copper'))
    await settle()
    await settle()
    await settle()
    expect(again.setError.mock.calls).toEqual([['ZZ no re-key']])
    expect(again.loadBidPricingAssignments.mock.calls).toEqual([['bid-1', 'price-new']])
    expect(await screen.findByText('Copied the prices from Copper into PEX — now its base.')).toBeTruthy()
  })

  it('the re-key keeps a fixture counted in the base and in an alternate apart, by the bid’s alternate tags', async () => {
    // Water closets are counted twice on purpose: once in the base, once under the alternate Alt A.
    db.tables = {
      bids_count_rows: [{ id: 'cr-wc', fixture: 'Water closet', group_tag: null }, { id: 'cr-wc-alt', fixture: 'Water closet', group_tag: 'Alt A' }],
      bid_count_row_custom_prices: [{ count_row_id: 'cr-wc-alt' }],
    }
    db.rpcAnswers = { clone_price_book_version_to_bid: 'price-new' }
    const doors = startDoors()
    renderWithProviders(
      <BidsPricingTab {...pricedProps({ bidVersions: versionsFor(null), selectedBidVersionId: 'bv-2', priceBookVersions: COPPER_PRICE, selectedPricingVersionId: null, pricingRowsForGrid: null, ...doors }, gcBid({ alternate_group_tags: ['Alt A'] }))} />,
    )
    await settle()
    await settle()
    fireEvent.click(button('Copy prices from Copper'))
    await settle()
    await settle()
    await settle()
    expect(db.writes.filter((w) => w.table === 'bid_count_row_custom_prices')).toEqual([{ table: 'bid_count_row_custom_prices', op: 'update', payload: { count_row_id: 'cr-wc-alt' } }])
    expect(await screen.findByText('Copied the prices from Copper into PEX — now its base.')).toBeTruthy()
  })

  it('Copy prices says it is copying while it writes, and on a sent bid it is refused before a read', async () => {
    db.tables = { bid_count_row_custom_prices: CUSTOM_PRICES as unknown as Array<Record<string, unknown>> }
    const emptyAlt = { priceBookVersions: TWO_PRICES, selectedPricingVersionId: 'price-alt', bidCountRowCustomPrices: [] as unknown as Props['bidCountRowCustomPrices'], pricingRowsForGrid: gridRows({ scenarioId: 'price-alt', customPrices: [] }) }
    renderWithProviders(<BidsPricingTab {...pricedProps(emptyAlt)} />)
    await settle()
    db.asked = []
    fireEvent.click(await screen.findByRole('button', { name: 'copy prices from Base price' }))
    expect((button('copying…') as HTMLButtonElement).disabled).toBe(true)
    // The source's own entries, assignments and prices are read by the source price's id.
    await waitFor(() => expect(screen.queryByText('Copied 2 prices from "Base price".')).not.toBeNull())
    expect(db.asked.filter((a) => a.args[1] === 'price-base' && a.by === 'eq').map((a) => [a.table, a.args[0]])).toEqual([
      ['price_book_entries', 'version_id'],
      ['bid_pricing_assignments', 'price_book_version_id'],
      ['bid_count_row_custom_prices', 'price_book_version_id'],
    ])
    expect(button('copy prices from Base price')).toBeTruthy()
    cleanup()

    db.writes = []
    db.asked = []
    renderWithProviders(<BidsPricingTab {...pricedProps(emptyAlt, makeBid({ bid_date_sent: '2026-07-01', bid_value: 6800 }))} />)
    await settle()
    db.asked = []
    fireEvent.click(await screen.findByRole('button', { name: 'copy prices from Base price' }))
    await settle()
    await settle()
    expect(db.writes).toEqual([])
    expect(db.asked.filter((a) => a.by === 'eq' && a.args[1] === 'price-base')).toEqual([])
    expect(screen.queryByText(/Copied/)).toBeNull()
    expect(button('copy prices from Base price')).toBeTruthy()
  })

  it('Copy prices from another version’s price reads that version’s rows and lands each price on the row of the same fixture here', async () => {
    // The open version, PEX, has no price of its own, so the row shows Copper's two. Its base is priced on Copper's rows.
    const versions = [
      { id: 'bv-1', bid_id: 'bid-1', name: 'Copper', customer_id: null, starred_price_book_version_id: PRICING_ID, is_alternate: false, sort_order: 0 },
      { id: 'bv-2', bid_id: 'bid-1', name: 'PEX', customer_id: null, starred_price_book_version_id: null, is_alternate: false, sort_order: 1 },
    ] as unknown as Props['bidVersions']
    const here = [...(COUNT_ROWS as unknown as Array<Record<string, unknown>>), { ...(COUNT_ROWS as unknown as Array<Record<string, unknown>>)[0], id: 'cr-wc-alt', group_tag: 'Alt A', count: 2, sequence_order: 3 }] as unknown as Props['pricingCountRows']
    db.tables = {
      bids_count_rows: [
        { id: 's-wc', fixture: 'Water closet', count: 6, group_tag: null, bid_version_id: 'bv-1' },
        { id: 's-wc-alt', fixture: 'Water closet', count: 2, group_tag: 'Alt A', bid_version_id: 'bv-1' },
        { id: 's-ur', fixture: 'Urinal', count: 1, group_tag: null, bid_version_id: 'bv-1' },
      ],
      bid_count_row_custom_prices: [
        { id: 'sp-1', bid_id: 'bid-1', count_row_id: 's-wc', price_book_version_id: PRICING_ID, unit_price: 800 },
        { id: 'sp-2', bid_id: 'bid-1', count_row_id: 's-wc-alt', price_book_version_id: PRICING_ID, unit_price: 950 },
        { id: 'sp-3', bid_id: 'bid-1', count_row_id: 's-ur', price_book_version_id: PRICING_ID, unit_price: 300 },
      ],
    }
    renderWithProviders(
      <BidsPricingTab
        {...pricedProps({ bidVersions: versions, selectedBidVersionId: 'bv-2', priceBookVersions: SPLIT_PRICES, selectedPricingVersionId: 'price-alt', pricingCountRows: here, bidCountRowCustomPrices: [], pricingRowsForGrid: gridRows({ scenarioId: 'price-alt', countRows: here, customPrices: [] }) }, gcBid({ alternate_group_tags: ['Alt A'] }))}
      />,
    )
    await settle()
    await settle()
    db.asked = []
    fireEvent.click(await screen.findByRole('button', { name: 'copy prices from Base price' }))
    // The urinal is counted on Copper alone, so its price has no row here.
    expect(await screen.findByText('Copied 2 prices from "Base price" — 1 had no matching row in this packet\'s counts.')).toBeTruthy()
    expect(db.asked.filter((a) => a.table === 'bids_count_rows' && a.by === 'eq')).toEqual([
      { table: 'bids_count_rows', by: 'eq', args: ['bid_id', 'bid-1'] },
      { table: 'bids_count_rows', by: 'eq', args: ['bid_version_id', 'bv-1'] },
    ])
    expect(db.writes.filter((w) => w.table === 'bid_count_row_custom_prices')).toEqual([
      { table: 'bid_count_row_custom_prices', op: 'insert', payload: { bid_id: 'bid-1', count_row_id: 'cr-wc', price_book_version_id: 'price-alt', unit_price: 800 } },
      { table: 'bid_count_row_custom_prices', op: 'insert', payload: { bid_id: 'bid-1', count_row_id: 'cr-wc-alt', price_book_version_id: 'price-alt', unit_price: 950 } },
    ])
  })

  it('a copied price the database refuses puts its reason on the error line and says nothing was copied', async () => {
    db.tables = { bid_count_row_custom_prices: CUSTOM_PRICES as unknown as Array<Record<string, unknown>> }
    db.refuse = { bid_count_row_custom_prices: 'ZZ refused' }
    const setError = vi.fn()
    const loadBidPricingAssignments = vi.fn(async () => {})
    renderWithProviders(
      <BidsPricingTab {...pricedProps({ priceBookVersions: TWO_PRICES, selectedPricingVersionId: 'price-alt', bidCountRowCustomPrices: [], pricingRowsForGrid: gridRows({ scenarioId: 'price-alt', customPrices: [] }), setError, loadBidPricingAssignments })} />,
    )
    await settle()
    fireEvent.click(await screen.findByRole('button', { name: 'copy prices from Base price' }))
    await settle()
    await settle()
    expect(setError.mock.calls).toEqual([['ZZ refused']])
    expect(db.writes.filter((w) => w.table === 'bid_count_row_custom_prices').length).toBe(1)
    expect(loadBidPricingAssignments).not.toHaveBeenCalled()
    expect(screen.queryByText(/Copied/)).toBeNull()
    expect(button('copy prices from Base price')).toBeTruthy()
  })

  it('prices copied onto the ★ price are a price write: the margin is stamped once the strip has sat still', async () => {
    // The open price is the base, the ★, with nothing on it yet. Alternate 1 holds $900.00 on the water closets.
    db.tables = { bid_count_row_custom_prices: [{ id: 'cp-alt-wc', bid_id: 'bid-1', count_row_id: 'cr-wc', price_book_version_id: 'price-alt', unit_price: 900 }] }
    const view = renderWithProviders(<BidsPricingTab {...pricedProps({ priceBookVersions: TWO_PRICES, bidCountRowCustomPrices: [], pricingRowsForGrid: gridRows({ customPrices: [] }) })} />)
    await settle()
    fireEvent.click(await screen.findByRole('button', { name: 'copy prices from Alternate 1' }))
    expect(await screen.findByText('Copied 1 price from "Alternate 1".')).toBeTruthy()
    expect(db.writes.filter((w) => w.table === 'bid_count_row_custom_prices')).toEqual([{ table: 'bid_count_row_custom_prices', op: 'insert', payload: { bid_id: 'bid-1', count_row_id: 'cr-wc', price_book_version_id: 'price-base', unit_price: 900 } }])
    // The page reads its prices again, as the engine does after a write, and the strip has a revenue to stamp.
    view.rerender(<BidsPricingTab {...pricedProps({ priceBookVersions: TWO_PRICES })} />)
    expect(rpcsOf('stamp_bid_priced_margin')).toEqual([])
    await waitFor(() => expect(rpcsOf('stamp_bid_priced_margin').length).toBe(1), { timeout: 2500 })
  })

  it('a rename is written to the price by its id and the pickers are told, an unchanged name writes nothing, and a refusal says why', async () => {
    const pickerReload = vi.fn()
    window.addEventListener('bid-version-picker-reload', pickerReload)
    const doors = await mountCards()
    const rename = async (to: string) => {
      fireEvent.click(screen.getByLabelText('Edit Alternate 1'))
      const win = screen.getByRole('dialog', { name: 'Price' })
      fireEvent.change(within(win).getByLabelText('Name'), { target: { value: to } })
      fireEvent.click(within(win).getByRole('button', { name: 'Save' }))
      await settle()
      await settle()
    }
    await rename('  Value option ')
    expect(db.writes).toEqual([{ table: 'price_book_versions', op: 'update', payload: { name: 'Value option' } }])
    expect(db.aimed).toEqual([{ table: 'price_book_versions', op: 'update', by: 'eq', args: ['id', 'price-alt'] }])
    expect(doors.loadBidPricings.mock.calls).toEqual([['bid-1']])
    expect(pickerReload).toHaveBeenCalledTimes(1)

    await rename('Alternate 1')
    await rename('   ')
    expect(db.writes.length).toBe(1)
    expect(doors.loadBidPricings).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog', { name: 'Price' })).toBeNull()

    db.refuse = { price_book_versions: 'ZZ refused' }
    await rename('Other name')
    expect(await screen.findByText('Could not rename: ZZ refused')).toBeTruthy()
    expect(doors.loadBidPricings).toHaveBeenCalledTimes(1)
    expect(pickerReload).toHaveBeenCalledTimes(1)
    window.removeEventListener('bid-version-picker-reload', pickerReload)
  })
})
