import { Fragment, useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { supabase } from '../../lib/supabase'
import { formatCurrency } from '../../lib/format'
import { laborRowHours } from '../../lib/bids/laborRowHours'
import { laborHoursByAlternate, sumByAlternate } from '../../lib/bids/alternateScope'
import { laborCellAriaLabel } from '../../lib/bids/laborCellSaveState'
import {
  entryAlreadyKnows,
  laborBookEntriesForMatch,
  laborRowIsSub,
  laborRowPatchFromMatch,
  laborRowSource,
  laborRowsNeedingHours,
  matchLaborRows,
  normalizeFixtureKey,
  LABOR_ROW_KIND_WORDS,
  LABOR_UNIT_WORDS,
  type LaborBookMatch,
  type LaborRowKind,
  type LaborRowSource,
  type LaborUnit,
} from '../../lib/bids/laborBookMatch'
import { isFootageRow, laborEstimateCompleteness, revenuePerFieldHourWords, summarizeBidLabor, type LaborMaterialsSource } from '../../lib/bids/bidLaborSummary'
import { directCostKindWords, sumDirectCosts, type CostEstimateDirectCostRow, type DirectCostKind } from '../../lib/bids/costEstimateDirectCosts'
import { computeBidCostBreakdown, directCostRowsFromTables, type StageAmountRow } from '../../lib/bids/bidTotalCostBreakdown'
import { crewRateWords, effectiveLaborRate, fleetTruckRateWords, type CrewRate, type FleetTruckRateRead } from '../../lib/bids/crewRate'
import { bookMultiplier, bookMultiplierWords, calibratedEntryHours, entryEvidence, type CalibrationJob } from '../../lib/bids/laborBookCalibration'
import { bookSummaryWords, calibrationNote, calibrationProposalWords, calibrationSetPlan, laborBookRights, type CalibrationProposal } from '../../lib/bids/laborEntryProvenance'
import type { CostEstimate, CostEstimateLaborRow, LaborBookEntryWithFixture } from '../../lib/bids/bidPricingEngineTypes'
import { BidCellPast } from './BidCellPast'
import { laborCellKeys } from '../../lib/bids/bidCellHistory'
import { Money, MoneyText } from '../Money'

/**
 * The New Labor view (the Labor refresh PR 1 — "Hours that learn"; PR 2 made
 * the row's kind, unit and source real columns).
 *
 * Three parts, top to bottom: the head (is this estimate usable as a job
 * budget, and does the whole bid make sense), the queue (the rows the book
 * could not answer — answer once and the book learns the alias and the
 * hours), and the grid (every row with a chip saying where its hours came
 * from). Cell edits go through the tab's `setRowHours` + `markCell`, so the
 * tab's autosave persists them exactly as in Old; a queue save also writes
 * the row straight away so it is durable whatever the autosave thinks of the
 * other inputs. Reads the bid's APPLIED book (`appliedBookVersionId`), not the
 * one being browsed in the Labor book panel.
 *
 * A queue row names its kind: a Fixture (hours × count, or per 100 ft), a
 * Task (fixed hours), or a Sub (a subcontractor's line — no field hours of
 * ours; the money sits under direct costs). Every write stamps `source`
 * (book · alias · typed) and a `source_note` saying which entry and book, or
 * what was learned on which bid.
 */

const STAGE_KEYS = ['rough_in_hrs_per_unit', 'top_out_hrs_per_unit', 'trim_set_hrs_per_unit'] as const
type StageKey = (typeof STAGE_KEYS)[number]
const STAGE_SHORT: Record<StageKey, string> = { rough_in_hrs_per_unit: 'RI', top_out_hrs_per_unit: 'TO', trim_set_hrs_per_unit: 'TS' }
const STAGE_LONG: Record<StageKey, string> = { rough_in_hrs_per_unit: 'Rough In', top_out_hrs_per_unit: 'Top Out', trim_set_hrs_per_unit: 'Trim Set' }

const SOURCE_WORDS: Record<LaborRowSource, string> = { book: 'book', edited: 'edited', typed: 'typed', robot: 'robot', none: 'needs hours' }
const VIA_WORDS = { exact: 'by name', alias: 'by alias', prefix: 'by code' } as const
const KIND_ORDER: LaborRowKind[] = ['fixture', 'task', 'sub']

export type BidsLaborNewViewProps = {
  bidId: string
  bidValue: number | null
  rows: CostEstimateLaborRow[]
  ratePerHour: number | null
  materialsSource: LaborMaterialsSource
  /** The bid's labor book — its trade's one book since v2.3597 — the book the queue learns into. */
  appliedBookVersionId: string | null
  /** Its name, for the row's source note ("Toilet · Robot Default"). */
  appliedBookName?: string | null
  /** The trade's name beside the book ("🤖 Robot Default · Plumbing"). */
  tradeName?: string | null
  /** Who is looking (v2.3597): the role decides Set vs propose, the id signs a proposal. */
  viewer?: { userId: string | null; role: string | null }
  /** An estimator's standing calibration proposal on the book, for the Book vs jobs tile. */
  bookProposal?: CalibrationProposal | null
  /** After a book-level write (Set, propose, clear) — the tab reloads the versions and the panel's entries. */
  onBookChanged?: () => void
  /** The cost estimate whose direct costs the head reads; null before it is minted. */
  costEstimateId?: string | null
  /** The bid's number or name, for "learned on B375". */
  bidLabel?: string | null
  /** The company crew rate (v2.3294): 90-day recorded field wage × burden, with lens-A overhead per field hour. Null while loading or when nothing is recorded. */
  crewRate?: CrewRate | null
  crewRateLoading?: boolean
  /** Wheels PR 3 (v2.5039): what the company's trucks cost per field hour. Shown beside the rate, never added — the burden and the driving line carry the truck. */
  fleetTruckRate?: FleetTruckRateRead | null
  /** The labor book's per-$1k reading from kept job baselines (v2.3367): the words for the Jobs baseline tile. */
  baselineWords?: string | null
  /** Writes the company rate onto the bid's rate box (the tab's autosave persists it). */
  onUseCompanyRate?: (rate: number) => void
  /** Clears the bid's own rate so the company rate applies. */
  onClearRate?: () => void
  /** Hours clocked on this bid (People → Bids) — a fact, already in the overhead pool. */
  /** `note` says what part was split from office days; `showDollars: false` draws the hours alone (punch list #475). */
  teamLabor?: { hours: number; cost: number; people: string[]; note?: string; showDollars?: boolean } | null
  /** For the bottom line: the takeoff / PO material totals, the cost_estimates row (driving, travel), the distance, the count rows, the five direct-cost tables. */
  materials?: { rough: number | null; top: number | null; trim: number | null }
  costEstimate?: CostEstimate | null
  distanceFromOffice?: string | null
  countRowsLength?: number
  /** v2.4191: the bid's count rows and alternate groups — the hours split into the base and what each alternate adds. */
  countRows?: ReadonlyArray<{ id?: string; fixture: string | null; count: number | string | null; group_tag: string | null }>
  alternateTags?: readonly string[]
  /** v2.4202: each count row's takeoff materials — the alternate card gains a Materials row and a Direct cost line. */
  materialsByCountRowId?: Record<string, number>
  directCostTables?: Partial<Record<DirectCostKind, ReadonlyArray<StageAmountRow>>>
  /** Calibration (v2.3307): the jobs linked to bids that priced with the applied book; undefined = not loaded (roles without job hours). */
  calibrationJobs?: CalibrationJob[]
  calibrationLoaded?: boolean
  /** Optimistic row patch; the tab's autosave persists it (same as Old's cells). */
  setRowHours: (rowId: string, updates: Partial<Pick<CostEstimateLaborRow, StageKey | 'is_fixed'>>) => void
  /** Cell save-state plumbing shared with Old (underline while unsaved). */
  markCell: (key: string) => void
  cellA11y: (key: string, label: string) => Record<string, unknown>
  cellSaveStyle: (key: string) => CSSProperties
  /** Replaces the tab's rows after a direct write (queue saves, fill-from-book). */
  replaceRows: (rows: CostEstimateLaborRow[]) => void
  getOrCreateFixtureTypeId: (name: string) => Promise<{ id: string } | { id: null; error?: string }>
  onFocusRate: () => void
  setError: (message: string | null) => void
  /** Row-jump flash (Pricing → Labor), same id scheme as Old. */
  rowDomId: (fixture: string | null) => string
  rowJumpFlashDomId: string | null
  /**
   * A phone's width (v2.9613). The queue's row is a stack, each part the card's full width, and the
   * grid has five columns in place of seven: the count sits beside the name and where the hours came
   * from is the row's second line, so the three stage boxes and the row's hours fit with no sideways scroll.
   */
  narrow?: boolean
}

type QueueDraft = { kind: LaborRowKind; entryId: string | 'new' | ''; newName: string; unit: LaborUnit; hrs: [string, string, string]; saving: boolean }

const tile: CSSProperties = { border: '1px solid var(--border)', borderRadius: 8, padding: '0.55rem 0.7rem', background: 'var(--surface)', minWidth: 0 }
const tileK: CSSProperties = { fontSize: '0.66rem', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600 }
const tileV: CSSProperties = { fontSize: '1.2rem', fontWeight: 600, marginTop: 2, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.01em' }
const tileS: CSSProperties = { fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 1 }
const pill = (tone: 'ok' | 'warn' | 'muted' | 'blue' | 'purple'): CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  padding: '1px 8px',
  borderRadius: 999,
  fontSize: '0.72rem',
  fontWeight: 600,
  whiteSpace: 'nowrap',
  border: `1px solid ${tone === 'ok' ? '#16a34a' : tone === 'warn' ? '#f59e0b' : tone === 'blue' ? '#2563eb' : tone === 'purple' ? '#7c5cff' : 'var(--border)'}`,
  color: tone === 'ok' ? 'var(--text-green-700)' : tone === 'warn' ? 'var(--text-amber-700)' : tone === 'blue' ? 'var(--text-blue-700)' : tone === 'purple' ? 'var(--text-strong)' : 'var(--text-muted)',
  background: tone === 'blue' ? 'var(--bg-blue-tint)' : 'transparent',
})
const cellInput: CSSProperties = { width: '4.25rem', padding: '0.25rem', border: '1px solid var(--border-strong)', borderRadius: 4, textAlign: 'center', background: 'var(--surface)', color: 'inherit' }
const smallSelect: CSSProperties = { padding: '0.3rem 0.4rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'inherit', fontSize: '0.8125rem' }
const btn = (primary = false): CSSProperties => ({
  padding: '0.35rem 0.75rem',
  fontSize: '0.8125rem',
  fontWeight: 600,
  border: `1px solid ${primary ? '#2563eb' : 'var(--border-strong)'}`,
  borderRadius: 6,
  background: primary ? '#2563eb' : 'var(--surface)',
  color: primary ? 'white' : 'inherit',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
})
const linkBtn = (color: string): CSSProperties => ({ background: 'none', border: 'none', padding: 0, color, cursor: 'pointer', font: 'inherit', fontWeight: 600 })
const segBtn = (on: boolean): CSSProperties => ({
  padding: '0.2rem 0.55rem',
  fontSize: '0.75rem',
  fontWeight: 600,
  border: 'none',
  background: on ? 'var(--surface)' : 'transparent',
  color: on ? 'var(--text-strong)' : 'var(--text-muted)',
  borderRadius: 5,
  cursor: 'pointer',
  boxShadow: on ? '0 1px 2px rgba(0,0,0,0.12)' : undefined,
})

/** The grid's columns at a desk, and the five a phone's width holds (v2.9613). */
const DESK_COLUMNS = ['Row on the count sheet', 'Count', 'RI', 'TO', 'TS', 'Hours', 'Where the hours came from'] as const
const PHONE_COLUMNS = ['Row on the count sheet', 'RI', 'TO', 'TS', 'Hours'] as const
/** A phone's press: tall enough for a thumb. */
const PHONE_PRESS: CSSProperties = { minHeight: 40, boxSizing: 'border-box' }
const PHONE_SEG: CSSProperties = { flex: '1 1 0', minHeight: 36, padding: '0.2rem 0.3rem' }
const PHONE_STAGE_CAPTION: CSSProperties = { fontSize: '0.66rem', letterSpacing: '0.06em', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'center' }
/** A stage box in the phone's grid: three of them, the row's name and its hours share 357 px at a 375 px screen. */
const PHONE_CELL: CSSProperties = { width: '3.25rem', minHeight: 36, padding: '0.25rem 0.1rem', boxSizing: 'border-box' }

const fmtHours = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: n % 1 === 0 ? 0 : 1, maximumFractionDigits: 1 })
const stageHoursOf = (row: CostEstimateLaborRow, key: StageKey) => laborRowHours({ ...row, [STAGE_KEYS[0]]: 0, [STAGE_KEYS[1]]: 0, [STAGE_KEYS[2]]: 0, [key]: row[key] })

export function BidsLaborNewView(p: BidsLaborNewViewProps) {
  const [bookEntries, setBookEntries] = useState<LaborBookEntryWithFixture[]>([])
  const [bookLoaded, setBookLoaded] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, QueueDraft>>({})
  const [filling, setFilling] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [showFilled, setShowFilled] = useState(true)
  const [directCostRows, setDirectCostRows] = useState<CostEstimateDirectCostRow[]>([])
  const [evidenceOpenFor, setEvidenceOpenFor] = useState<string | null>(null)
  const [settingEntry, setSettingEntry] = useState(false)
  const [settingBook, setSettingBook] = useState(false)
  const rights = laborBookRights(p.viewer?.role)

  const loadBook = useCallback(async () => {
    if (!p.appliedBookVersionId) {
      setBookEntries([])
      setBookLoaded(true)
      return
    }
    const { data, error } = await supabase
      .from('labor_book_entries')
      .select('*, fixture_types(name)')
      .eq('version_id', p.appliedBookVersionId)
      .order('sequence_order', { ascending: true })
    if (error) {
      p.setError(`Failed to load the labor book: ${error.message}`)
      setBookEntries([])
    } else setBookEntries((data as LaborBookEntryWithFixture[]) ?? [])
    setBookLoaded(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.appliedBookVersionId])
  useEffect(() => {
    setBookLoaded(false)
    void loadBook()
  }, [loadBook])

  // The other direct costs, off the view (one shape for the five amber tables).
  const costEstimateId = p.costEstimateId ?? p.rows[0]?.cost_estimate_id ?? null
  useEffect(() => {
    let cancelled = false
    if (!costEstimateId) {
      setDirectCostRows([])
      return
    }
    void supabase
      .from('cost_estimate_direct_costs')
      .select('*')
      .eq('cost_estimate_id', costEstimateId)
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) setDirectCostRows([])
        else setDirectCostRows((data as CostEstimateDirectCostRow[]) ?? [])
      })
    return () => {
      cancelled = true
    }
  }, [costEstimateId])
  // The tab's live tables when it hands them over (they change as the amber sections are edited); the view rows otherwise.
  const directRows = useMemo(() => (p.directCostTables ? directCostRowsFromTables(p.directCostTables) : directCostRows), [p.directCostTables, directCostRows])
  const directCosts = useMemo(() => sumDirectCosts(directRows), [directRows])
  // The rate this bid is costed at: its own box when set, else the company rate (v2.3294).
  const eff = useMemo(() => effectiveLaborRate({ override: p.ratePerHour, companyRate: p.crewRate?.companyRate }), [p.ratePerHour, p.crewRate?.companyRate])

  const matchEntries = useMemo(() => laborBookEntriesForMatch(bookEntries), [bookEntries])
  // Calibration (v2.3307): the book against the linked jobs — the multiplier for the strip, the evidence per entry for the grid.
  const calibration = useMemo(() => bookMultiplier(p.calibrationJobs ?? []), [p.calibrationJobs])
  const evidence = useMemo(() => entryEvidence(matchEntries, calibration.used), [matchEntries, calibration.used])
  // Book vs jobs → Set (v2.3597): the robot entries the linked jobs touched take the robot's numbers × the multiplier.
  const bookSetPlan = useMemo(() => {
    if (calibration.multiplier == null) return []
    const touched = new Set([...evidence.values()].filter((ev) => ev.rows.length > 0).map((ev) => ev.entryId))
    return calibrationSetPlan(bookEntries, calibration.multiplier, touched, calibration.used.length)
  }, [bookEntries, calibration, evidence])
  const bookSummary = useMemo(() => bookSummaryWords(bookEntries), [bookEntries])
  const matches = useMemo(() => matchLaborRows(p.rows, matchEntries), [p.rows, matchEntries])
  const queue = useMemo(() => laborRowsNeedingHours(p.rows), [p.rows])
  const filled = useMemo(() => p.rows.filter((r) => !queue.includes(r)), [p.rows, queue])
  const summary = useMemo(() => summarizeBidLabor({ rows: p.rows, ratePerHour: eff.rate, bidValue: p.bidValue }), [p.rows, eff.rate, p.bidValue])
  const completeness = useMemo(() => laborEstimateCompleteness({ rows: p.rows, rateSet: eff.rate != null, materialsSource: p.materialsSource }), [p.rows, eff.rate, p.materialsSource])
  // The bottom line: the same kernel Pricing, the prints and the PDF read, at the effective rate.
  const bottom = useMemo(
    () =>
      computeBidCostBreakdown({
        materialTotalRoughIn: p.materials?.rough ?? null,
        materialTotalTopOut: p.materials?.top ?? null,
        materialTotalTrimSet: p.materials?.trim ?? null,
        laborRate: eff.rate,
        laborRows: p.rows,
        distanceFromOffice: p.distanceFromOffice ?? null,
        costEstimate: p.costEstimate ?? null,
        countRowsLength: p.countRowsLength ?? p.rows.length,
        directCostRows: directRows,
      }),
    [p.materials?.rough, p.materials?.top, p.materials?.trim, eff.rate, p.rows, p.distanceFromOffice, p.costEstimate, p.countRowsLength, directRows],
  )
  const marginPct = p.bidValue != null && p.bidValue > 0 ? (p.bidValue - bottom.totalCost) / p.bidValue : null
  // v2.4191: hours by alternate (labor rows share a fixture name across the base and an alternate; the split follows the counts).
  const altHours = useMemo(
    () => (p.countRows && p.alternateTags && p.alternateTags.length > 0 ? laborHoursByAlternate({ laborRows: p.rows, countRows: p.countRows, alternateTags: p.alternateTags }) : null),
    [p.rows, p.countRows, p.alternateTags],
  )
  // v2.4202: materials by alternate from the same per-fixture coverage Takeoffs shows; null until the takeoff has lines.
  const altMaterials = useMemo(() => {
    const m = p.materialsByCountRowId
    if (!altHours || !m || Object.keys(m).length === 0 || !p.countRows || !p.alternateTags) return null
    const rows = p.countRows.filter((r): r is typeof r & { id: string } => typeof r.id === 'string')
    return sumByAlternate(rows, p.alternateTags, (r) => m[r.id] ?? 0)
  }, [altHours, p.materialsByCountRowId, p.countRows, p.alternateTags])
  const matchedZero = useMemo(() => queue.filter((r) => matches.get(r.id)), [queue, matches])

  const draftFor = (row: CostEstimateLaborRow): QueueDraft => {
    const d = drafts[row.id]
    if (d) return d
    const m = matches.get(row.id)
    return {
      kind: m?.entry.kind === 'task' ? 'task' : 'fixture',
      entryId: m ? m.entry.id : '',
      newName: '',
      unit: m ? m.entry.unit : isFootageRow(row.fixture) ? 'per_100ft' : 'each',
      hrs: m ? [String(m.entry.rough), String(m.entry.top), String(m.entry.trim)] : ['', '', ''],
      saving: false,
    }
  }
  const patchDraft = (rowId: string, row: CostEstimateLaborRow, patch: Partial<QueueDraft>) => setDrafts((prev) => ({ ...prev, [rowId]: { ...draftFor(row), ...(prev[rowId] ?? {}), ...patch } }))

  const pickEntry = (row: CostEstimateLaborRow, entryId: string) => {
    const e = matchEntries.find((x) => x.id === entryId)
    const d = draftFor(row)
    patchDraft(row.id, row, {
      entryId: entryId as QueueDraft['entryId'],
      unit: e ? e.unit : d.unit,
      kind: e?.kind === 'task' ? 'task' : 'fixture',
      hrs: e ? [String(e.rough), String(e.top), String(e.trim)] : d.hrs,
    })
  }

  const flash = (msg: string) => {
    setNotice(msg)
    window.setTimeout(() => setNotice(null), 3500)
  }

  const refetchRows = async (): Promise<CostEstimateLaborRow[] | null> => {
    const ceId = p.rows[0]?.cost_estimate_id
    if (!ceId) return null
    const { data, error } = await supabase.from('cost_estimate_labor_rows').select('*').eq('cost_estimate_id', ceId).order('sequence_order', { ascending: true })
    if (error) {
      p.setError(`Failed to refresh labor rows: ${error.message}`)
      return null
    }
    return (data as CostEstimateLaborRow[]) ?? []
  }

  const bookSuffix = p.appliedBookName ? ` · ${p.appliedBookName}` : ''
  const bidWords = p.bidLabel ? ` on ${p.bidLabel}` : ''

  /** Book vs jobs → Set: write the plan, clear any proposal, reload. */
  const setBookMultiplier = async () => {
    if (!p.appliedBookVersionId || calibration.multiplier == null || bookSetPlan.length === 0) return
    setSettingBook(true)
    p.setError(null)
    let failed: string | null = null
    for (const w of bookSetPlan) {
      const { id, ...patch } = w
      const { error } = await supabase.from('labor_book_entries').update(patch).eq('id', id)
      if (error) {
        failed = error.message
        break
      }
    }
    if (failed) p.setError(`Failed to set the book: ${failed}`)
    else {
      await supabase.from('labor_book_versions').update({ proposed_multiplier: null, proposed_by: null, proposed_at: null, proposed_note: null }).eq('id', p.appliedBookVersionId)
      await loadBook()
      p.onBookChanged?.()
      flash(`Set ×${calibration.multiplier.toFixed(2)} on ${bookSetPlan.length} entr${bookSetPlan.length === 1 ? 'y' : 'ies'} from ${calibration.used.length} job${calibration.used.length === 1 ? '' : 's'}.`)
    }
    setSettingBook(false)
  }
  /** An estimator's Set is a proposal: the multiplier and their name on the book until a leader confirms or clears it. */
  const proposeBookMultiplier = async () => {
    if (!p.appliedBookVersionId || calibration.multiplier == null) return
    setSettingBook(true)
    p.setError(null)
    const { error } = await supabase
      .from('labor_book_versions')
      .update({ proposed_multiplier: Math.round(calibration.multiplier * 1000) / 1000, proposed_by: p.viewer?.userId ?? null, proposed_at: new Date().toISOString(), proposed_note: bookMultiplierWords(calibration) })
      .eq('id', p.appliedBookVersionId)
    if (error) p.setError(`Failed to propose: ${error.message}`)
    else {
      p.onBookChanged?.()
      flash(`Proposed ×${calibration.multiplier.toFixed(2)} — a leader confirms it on the book.`)
    }
    setSettingBook(false)
  }
  const clearBookProposal = async () => {
    if (!p.appliedBookVersionId) return
    setSettingBook(true)
    const { error } = await supabase.from('labor_book_versions').update({ proposed_multiplier: null, proposed_by: null, proposed_at: null, proposed_note: null }).eq('id', p.appliedBookVersionId)
    if (error) p.setError(`Failed to clear the proposal: ${error.message}`)
    else {
      p.onBookChanged?.()
      flash('Proposal cleared.')
    }
    setSettingBook(false)
  }

  /** The queue's save: write the row now (hours, kind, unit, source); learn the alias / the new entry into the applied book. */
  const saveQueueRow = async (row: CostEstimateLaborRow) => {
    const d = draftFor(row)
    const hrs = d.hrs.map((h) => Math.max(0, parseFloat(h) || 0)) as [number, number, number]
    if (d.kind !== 'sub' && hrs.every((h) => h === 0)) {
      p.setError('Give the row at least one stage hour before saving.')
      return
    }
    patchDraft(row.id, row, { saving: true })
    p.setError(null)

    const entry = d.kind === 'fixture' && d.entryId && d.entryId !== 'new' ? matchEntries.find((e) => e.id === d.entryId) : undefined
    const willLearnAlias = !!entry && !entryAlreadyKnows(entry, row.fixture)
    const newName = d.kind === 'fixture' && d.entryId === 'new' ? d.newName.trim() || (row.fixture ?? '').trim() : ''
    const m = matches.get(row.id)

    const patch: Partial<CostEstimateLaborRow> =
      d.kind === 'sub'
        ? { rough_in_hrs_per_unit: 0, top_out_hrs_per_unit: 0, trim_set_hrs_per_unit: 0, kind: 'sub', is_fixed: false, unit: 'each', source: 'typed', source_note: 'sub line — priced under direct costs' }
        : d.kind === 'task'
          ? { rough_in_hrs_per_unit: hrs[0], top_out_hrs_per_unit: hrs[1], trim_set_hrs_per_unit: hrs[2], kind: 'task', is_fixed: true, unit: 'each', source: 'typed', source_note: `fixed hours${bidWords}` }
          : entry
            ? {
                rough_in_hrs_per_unit: hrs[0],
                top_out_hrs_per_unit: hrs[1],
                trim_set_hrs_per_unit: hrs[2],
                kind: entry.kind === 'task' ? 'task' : 'fixture',
                is_fixed: entry.kind === 'task',
                unit: entry.kind === 'task' ? 'each' : entry.unit,
                source: willLearnAlias || (m && m.entry.id === entry.id && m.via !== 'exact') ? 'alias' : 'book',
                source_note: willLearnAlias ? `learned${bidWords}: "${(row.fixture ?? '').trim()}" reads as ${entry.name}${bookSuffix}` : `${entry.name}${bookSuffix}`,
              }
            : { rough_in_hrs_per_unit: hrs[0], top_out_hrs_per_unit: hrs[1], trim_set_hrs_per_unit: hrs[2], kind: 'fixture', is_fixed: false, unit: d.unit, source: newName ? 'book' : 'typed', source_note: newName ? `${newName}${bookSuffix} (new entry${bidWords})` : `typed${bidWords}` }

    const { error: rowErr } = await supabase.from('cost_estimate_labor_rows').update(patch).eq('id', row.id)
    if (rowErr) {
      p.setError(`Failed to save hours: ${rowErr.message}`)
      patchDraft(row.id, row, { saving: false })
      return
    }
    let learned: string | null = null
    if (p.appliedBookVersionId && d.kind === 'fixture' && rights.edit) {
      if (newName) {
        const created = await p.getOrCreateFixtureTypeId(newName)
        if (created.id) {
          const { data: last } = await supabase.from('labor_book_entries').select('sequence_order').eq('version_id', p.appliedBookVersionId).order('sequence_order', { ascending: false }).limit(1)
          const alias = normalizeFixtureKey(newName) === normalizeFixtureKey(row.fixture) ? [] : [(row.fixture ?? '').trim()]
          const { error: insErr } = await supabase.from('labor_book_entries').insert({
            version_id: p.appliedBookVersionId,
            fixture_type_id: created.id,
            alias_names: alias,
            rough_in_hrs: hrs[0],
            top_out_hrs: hrs[1],
            trim_set_hrs: hrs[2],
            unit: d.unit,
            kind: 'fixture',
            sequence_order: (last?.[0]?.sequence_order ?? 0) + 1,
            set_note: `learned from ${p.bidLabel ?? 'a bid'}`,
          })
          if (insErr) p.setError(`Saved the hours, but the book entry failed: ${insErr.message}`)
          else learned = `added "${newName}"${d.unit === 'per_100ft' ? ' (per 100 ft)' : ''} to the book${alias.length ? ` with the alias "${alias[0]}"` : ''}`
        } else p.setError(('error' in created ? created.error : null) ?? `Saved the hours, but could not create the fixture "${newName}"`)
      } else if (entry && willLearnAlias) {
        const alias = (row.fixture ?? '').trim()
        const { error: aliasErr } = await supabase
          .from('labor_book_entries')
          .update({ alias_names: [...entry.aliases, alias] })
          .eq('id', entry.id)
        if (aliasErr) p.setError(`Saved the hours, but the alias failed: ${aliasErr.message}`)
        else learned = `"${alias}" now reads as ${entry.name} on every bid`
      }
    }
    const fresh = await refetchRows()
    if (fresh) p.replaceRows(fresh)
    if (learned) await loadBook()
    setDrafts((prev) => {
      const next = { ...prev }
      delete next[row.id]
      return next
    })
    flash(learned ? `Saved · ${learned}.` : d.kind === 'sub' ? 'Saved as a sub line.' : 'Saved.')
  }

  /** Every matched zero row takes its entry's hours, unit and kind in one go; typed rows are never touched. */
  const fillMatchedFromBook = async () => {
    if (matchedZero.length === 0) return
    setFilling(true)
    p.setError(null)
    for (const row of matchedZero) {
      const m = matches.get(row.id)!
      const { error } = await supabase.from('cost_estimate_labor_rows').update(laborRowPatchFromMatch(m, p.appliedBookName)).eq('id', row.id)
      if (error) {
        p.setError(`Failed to fill ${row.fixture ?? 'a row'}: ${error.message}`)
        break
      }
    }
    const fresh = await refetchRows()
    if (fresh) p.replaceRows(fresh)
    setFilling(false)
    flash(`Filled ${matchedZero.length} row${matchedZero.length === 1 ? '' : 's'} from the book.`)
  }

  const sourceChip = (row: CostEstimateLaborRow, m: LaborBookMatch | null | undefined) => {
    if (laborRowIsSub(row)) return <span style={pill('muted')} title="A subcontractor's line — none of our field hours; the money sits under Direct costs">sub · priced under direct costs</span>
    const src = laborRowSource(row, m)
    const per100 = row.unit === 'per_100ft' ? ' · per 100 ft' : ''
    if (src === 'robot') return <span style={pill('purple')} title={row.source_note ?? 'The robot estimator set these hours'}>🤖 robot{per100}</span>
    if (src === 'book' && m) return <span style={pill('blue')} title={row.source_note ?? `${m.entry.name} · matched ${VIA_WORDS[m.via]}`}>book · {VIA_WORDS[m.via]}{per100}</span>
    if (src === 'edited' && m) return <span style={pill('purple')} title={`Book says ${m.entry.rough} / ${m.entry.top} / ${m.entry.trim} for ${m.entry.name}`}>✎ edited · book {m.entry.rough}/{m.entry.top}/{m.entry.trim}{per100}</span>
    if (src === 'typed') return <span style={pill('purple')} title={row.source_note ?? 'No book entry matches this row; the hours were typed here'}>✎ typed{per100}</span>
    return <span style={pill('warn')}>{SOURCE_WORDS[src]}</span>
  }

  /** Under the row's name in the grid: how the row reads, when that is not the plain count × hours. */
  const readingWords = (row: CostEstimateLaborRow): string | null => {
    if (laborRowIsSub(row)) return null
    if (row.is_fixed || row.kind === 'task') return 'fixed hours · not × count'
    if (row.unit === 'per_100ft') return `hours ${LABOR_UNIT_WORDS.per_100ft} · ${Number(row.count).toLocaleString('en-US', { maximumFractionDigits: 1 })} ft`
    return null
  }

  const saveLabel = (d: QueueDraft, row: CostEstimateLaborRow) => {
    if (d.kind !== 'fixture' || !d.entryId) return 'Save'
    if (d.entryId === 'new') return 'Save & learn'
    const e = matchEntries.find((x) => x.id === d.entryId)
    return e && !entryAlreadyKnows(e, row.fixture) ? 'Save & learn' : 'Save'
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', marginBottom: '1.5rem' }} data-testid="labor-new-view">
      {/* Head: completeness + the strip */}
      <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '0.8rem 0.9rem', background: 'var(--bg-subtle)', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem 0.6rem', flexWrap: 'wrap' }}>
          <b style={{ fontSize: '0.875rem' }}>{completeness.usable ? 'Usable as a job budget' : 'Not yet usable as a job budget'}</b>
          <span aria-hidden style={{ flex: '1 1 160px', height: 7, borderRadius: 4, background: 'var(--bg-200)', overflow: 'hidden', display: 'flex' }}>
            <i style={{ width: `${Math.round(completeness.hoursShare * 100)}%`, background: completeness.usable ? '#16a34a' : '#f59e0b', display: 'block' }} />
          </span>
          {completeness.pills.map((c) => (
            <span key={c.text} style={pill(c.tone)}>
              {c.text}
            </span>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.5rem' }}>
          <div style={tile}>
            <div style={tileK}>Field hours</div>
            <div style={tileV}>{fmtHours(summary.total)}</div>
            <div style={tileS}>RI {fmtHours(summary.rough)} · TO {fmtHours(summary.top)} · TS {fmtHours(summary.trim)}</div>
          </div>
          <div style={tile}>
            <div style={tileK}>Crew-days</div>
            <div style={tileV}>{summary.crewDays.toLocaleString('en-US', { maximumFractionDigits: 1 })}</div>
            <div style={tileS}>2 techs × 8 h</div>
          </div>
          <div style={tile}>
            <div style={tileK}>Labor $</div>
            <div style={tileV}>{summary.laborUsd != null ? <Money amount={summary.laborUsd} /> : '—'}</div>
            <div style={tileS}>
              {eff.source === 'override' && eff.rate != null ? (
                <>at <Money amount={eff.rate} />/h · this bid · <button type="button" onClick={p.onFocusRate} style={linkBtn('var(--text-blue-700)')}>edit</button></>
              ) : eff.source === 'company' && eff.rate != null ? (
                <>at <Money amount={eff.rate} />/h · company rate</>
              ) : p.crewRateLoading ? (
                <>reading the company rate…</>
              ) : (
                <button type="button" onClick={p.onFocusRate} style={linkBtn('var(--text-amber-700)')}>set a labor rate ↓</button>
              )}
            </div>
          </div>
          <div style={tile}>
            <div style={tileK}>Footage share</div>
            <div style={tileV}>{Math.round(summary.footageHoursShare * 100)}%</div>
            <div style={tileS}>of the hours sit on pipe rows</div>
          </div>
          <div style={tile}>
            <div style={tileK}>Revenue per field hour</div>
            <div style={tileV}>{summary.revenuePerFieldHour != null ? `$${Math.round(summary.revenuePerFieldHour).toLocaleString('en-US')}` : '—'}</div>
            <div style={tileS}>{revenuePerFieldHourWords(summary)}</div>
          </div>
          <div style={tile} data-testid="labor-overhead-per-hour">
            <div style={tileK}>Overhead / field hour</div>
            <div style={tileV}>{p.crewRate?.overheadPerFieldHour != null ? <Money amount={p.crewRate.overheadPerFieldHour} /> : '—'}</div>
            <div style={tileS}>lens A · 90 d · shown, not added to the direct cost</div>
          </div>
          <div style={tile} data-testid="labor-book-vs-jobs">
            <div style={tileK}>Book vs jobs</div>
            <div style={tileV}>{calibration.multiplier != null ? `×${calibration.multiplier.toFixed(2)}` : '—'}</div>
            <div style={tileS}>{p.appliedBookVersionId ? (p.calibrationLoaded || (p.calibrationJobs && p.calibrationJobs.length > 0) ? bookMultiplierWords(calibration) : p.calibrationJobs === undefined ? 'jobs’ hours are not yours to read' : 'reading linked jobs…') : 'no book for this trade yet'}</div>
            {p.bookProposal ? (
              <div style={{ ...tileS, color: 'var(--text-amber-700)', fontWeight: 600 }} data-testid="labor-book-proposal">
                {calibrationProposalWords(p.bookProposal)}
                {rights.calibrate === 'set' ? (
                  <>
                    {' '}
                    <button type="button" onClick={() => void clearBookProposal()} disabled={settingBook} style={linkBtn('var(--text-muted)')}>clear</button>
                  </>
                ) : null}
              </div>
            ) : null}
            {calibration.multiplier != null && Math.abs(calibration.multiplier - 1) >= 0.03 && p.appliedBookVersionId && rights.calibrate !== 'none' ? (
              <div style={{ ...tileS, marginTop: 4, display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {rights.calibrate === 'set' ? (
                  <button type="button" onClick={() => void setBookMultiplier()} disabled={settingBook || bookSetPlan.length === 0} title={bookSetPlan.length === 0 ? 'No robot entry the linked jobs touched is free to move — every one is a person’s override' : `Write ×${calibration.multiplier.toFixed(2)} onto ${bookSetPlan.length} robot entr${bookSetPlan.length === 1 ? 'y' : 'ies'} the jobs touched; a person’s override stays; Reset to robot undoes it one entry at a time`} style={linkBtn('var(--text-blue-700)')} data-testid="labor-book-set">
                    {settingBook ? 'Setting…' : `Set ×${calibration.multiplier.toFixed(2)} on ${bookSetPlan.length} entr${bookSetPlan.length === 1 ? 'y' : 'ies'}`}
                  </button>
                ) : p.bookProposal && Math.abs(p.bookProposal.multiplier - calibration.multiplier) < 0.005 ? null : (
                  <button type="button" onClick={() => void proposeBookMultiplier()} disabled={settingBook} title="A leader confirms it on the book" style={linkBtn('var(--text-blue-700)')} data-testid="labor-book-propose">
                    {settingBook ? 'Proposing…' : `Propose ×${calibration.multiplier.toFixed(2)}`}
                  </button>
                )}
              </div>
            ) : null}
          </div>
          <div style={tile} data-testid="labor-jobs-baseline">
            <div style={tileK}>Jobs baseline</div>
            <div style={tileV}>{p.baselineWords && /^\d/.test(p.baselineWords) ? p.baselineWords.split(' · ')[0] : '—'}</div>
            <div style={tileS}>{p.baselineWords ? (/^\d/.test(p.baselineWords) ? p.baselineWords.split(' · ').slice(1).join(' · ') : p.baselineWords) : 'reading billed jobs…'}</div>
          </div>
          <div style={tile} data-testid="labor-other-direct">
            <div style={tileK}>Other direct</div>
            <div style={tileV}>{directCosts.total > 0 ? <Money amount={directCosts.total} /> : '—'}</div>
            <div style={tileS}>{directCosts.total > 0 ? directCostKindWords(directCosts, (n) => `$${formatCurrency(n)}`) : 'equipment · permits · subs · waste · other, below'}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem 0.75rem', flexWrap: 'wrap', fontSize: '0.8125rem', padding: '0.5rem 0.7rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)' }} data-testid="labor-crew-rate">
          <b>Crew rate</b>
          {p.crewRate?.companyRate != null ? (
            <span>
              company <b><Money amount={p.crewRate.companyRate} />/h</b> <span style={{ color: 'var(--text-muted)' }}>= <MoneyText text={crewRateWords(p.crewRate, formatCurrency)} /></span>
            </span>
          ) : (
            <span style={{ color: 'var(--text-muted)' }}>{p.crewRateLoading ? 'reading People…' : p.crewRate ? <MoneyText text={crewRateWords(p.crewRate, formatCurrency)} /> : 'company rate unavailable'}</span>
          )}
          {p.fleetTruckRate?.rate != null ? (
            <span data-testid="labor-fleet-truck-rate" title="The burden factor and the driving line already carry the trucks, so this is not added to the bid">
              <span style={{ color: 'var(--text-muted)' }}>·</span> trucks <b><Money amount={p.fleetTruckRate.rate} />/field h</b>{' '}
              <span style={{ color: 'var(--text-muted)' }}>= {fleetTruckRateWords(p.fleetTruckRate, formatCurrency)} · shown, not added</span>
            </span>
          ) : null}
          <span style={{ color: 'var(--text-muted)' }}>·</span>
          {eff.source === 'override' && eff.rate != null ? (
            <span>
              this bid <span style={pill('blue')}><Money amount={eff.rate} />/h override</span>
              {p.crewRate?.companyRate != null && p.onClearRate ? (
                <>
                  {' '}
                  <button type="button" onClick={p.onClearRate} style={linkBtn('var(--text-blue-700)')}>use company rate</button>
                </>
              ) : null}
            </span>
          ) : eff.source === 'company' && eff.rate != null ? (
            <span>
              this bid <span style={pill('ok')}>company rate</span>{' '}
              {p.onUseCompanyRate ? (
                <button type="button" onClick={() => p.onUseCompanyRate!(eff.rate!)} title="Write the company rate onto this bid so Pricing and the printed documents read the same number" style={linkBtn('var(--text-blue-700)')}>
                  save it on the bid
                </button>
              ) : null}{' '}
              <button type="button" onClick={p.onFocusRate} style={linkBtn('var(--text-muted)')}>override…</button>
            </span>
          ) : (
            <span>
              this bid <span style={pill('warn')}>no rate</span> <button type="button" onClick={p.onFocusRate} style={linkBtn('var(--text-amber-700)')}>set one ↓</button>
            </span>
          )}
          <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }} data-testid="labor-bid-labor-recorded">
            bid labor recorded{' '}
            {p.teamLabor && p.teamLabor.hours > 0 ? (
              <>
                <b>{p.teamLabor.hours.toLocaleString('en-US', { maximumFractionDigits: 1 })} h{p.teamLabor.showDollars === false ? null : <> · <Money amount={p.teamLabor.cost} /></>}</b>{p.teamLabor.note ? ` · ${p.teamLabor.note}` : ''} · in the overhead pool, not in this bid's cost
              </>
            ) : (
              <>none yet · sits in the overhead pool, not in this bid's cost</>
            )}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.8125rem' }} data-testid="labor-book-line">
          <span style={{ color: 'var(--text-muted)' }}>Labor hours for reference</span>
          {p.appliedBookVersionId ? (
            <span>
              <b>{p.appliedBookName ?? 'the trade’s book'}</b>
              {p.tradeName ? <span style={{ color: 'var(--text-muted)' }}> · {p.tradeName}</span> : null}
              {bookLoaded ? <span style={{ color: 'var(--text-muted)' }}> · {bookSummary}</span> : null}
              {!rights.edit ? <span style={{ color: 'var(--text-muted)' }}> · read-only for your role</span> : null}
            </span>
          ) : (
            <span style={{ color: 'var(--text-muted)' }}>This trade has no labor book yet — the robot seeds one; the queue cannot learn until it does.</span>
          )}
          {notice ? <span role="status" style={{ color: 'var(--text-green-700)', fontWeight: 600 }}>{notice}</span> : null}
        </div>
      </div>

      {/* The queue */}
      {queue.length > 0 ? (
        <div style={{ border: '1px solid #f59e0b', borderRadius: 10, padding: '0.7rem 0.9rem', background: 'var(--bg-amber-100)', display: 'flex', flexDirection: 'column', gap: '0.4rem' }} data-testid="labor-queue">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', flexWrap: 'wrap' }}>
            <b style={{ fontSize: '0.875rem' }}>
              {queue.length} row{queue.length === 1 ? '' : 's'} need{queue.length === 1 ? 's' : ''} hours
            </b>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Answer once and the book learns — an alias you save applies to every future bid.</span>
            {matchedZero.length > 0 ? (
              <button type="button" onClick={() => void fillMatchedFromBook()} disabled={filling} style={{ ...btn(true), marginLeft: 'auto' }}>
                {filling ? 'Filling…' : `Fill ${matchedZero.length} from the book`}
              </button>
            ) : null}
          </div>
          {!bookLoaded && p.appliedBookVersionId ? <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Reading the book…</span> : null}
          {queue.map((row) => {
            const m = matches.get(row.id)
            const d = draftFor(row)
            const entryUnitLocked = d.kind === 'fixture' && d.entryId !== '' && d.entryId !== 'new'
            const nameWords = (
              <>
                <b>{row.fixture ?? ''}</b> <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>×{Number(row.count).toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
                <div style={{ fontSize: '0.72rem', color: m ? 'var(--text-blue-700)' : 'var(--text-muted)' }}>
                  {m ? `reads as ${m.entry.name} (${VIA_WORDS[m.via]}${m.entry.unit === 'per_100ft' ? ', per 100 ft' : ''}) — hours from the book` : 'no match in the book'}
                </div>
              </>
            )
            const kindSwitch = (
              <div role="group" aria-label={`${row.fixture ?? 'row'} is a`} style={{ display: p.narrow ? 'flex' : 'inline-flex', gap: 2, marginTop: p.narrow ? 0 : 4, padding: 2, borderRadius: 6, background: 'var(--bg-200)' }}>
                {KIND_ORDER.map((k) => (
                  <button key={k} type="button" aria-pressed={d.kind === k} onClick={() => patchDraft(row.id, row, { kind: k, ...(k !== 'fixture' ? { entryId: '' } : {}) })} style={p.narrow ? { ...segBtn(d.kind === k), ...PHONE_SEG } : segBtn(d.kind === k)}>
                    {LABOR_ROW_KIND_WORDS[k]}
                  </button>
                ))}
              </div>
            )
            const readAs = d.kind === 'fixture' ? (
              <>
                <select value={d.entryId} onChange={(e) => pickEntry(row, e.target.value)} aria-label={`Read ${row.fixture ?? 'row'} as`} style={p.narrow ? { ...smallSelect, ...PHONE_PRESS, flex: '1 1 9rem', minWidth: 0 } : { ...smallSelect, maxWidth: '14rem' }}>
                  <option value="">Read as…</option>
                  {matchEntries.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                      {e.unit === 'per_100ft' ? ' · per 100 ft' : ''}
                      {e.kind === 'task' ? ' · task' : ''}
                    </option>
                  ))}
                  <option value="new">New book entry…</option>
                </select>
                {d.entryId === 'new' ? (
                  <input type="text" value={d.newName} placeholder={row.fixture ?? 'name'} onChange={(e) => patchDraft(row.id, row, { newName: e.target.value })} aria-label="New book entry name" style={p.narrow ? { ...smallSelect, ...PHONE_PRESS, flex: '1 1 100%', minWidth: 0 } : { ...smallSelect, width: '11rem' }} />
                ) : null}
                <select value={d.unit} disabled={entryUnitLocked} onChange={(e) => patchDraft(row.id, row, { unit: e.target.value === 'per_100ft' ? 'per_100ft' : 'each' })} aria-label={`Hours on ${row.fixture ?? 'row'} are per`} title={entryUnitLocked ? 'The entry decides the unit' : 'Per piece, or per 100 ft of a footage row'} style={p.narrow ? { ...smallSelect, ...PHONE_PRESS } : smallSelect}>
                  <option value="each">{LABOR_UNIT_WORDS.each}</option>
                  <option value="per_100ft">{LABOR_UNIT_WORDS.per_100ft}</option>
                </select>
              </>
            ) : null
            const stageBoxes = d.kind === 'sub' ? (
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>A subcontractor's line — no field hours of ours. Price it under Direct costs → Subcontractors below.</span>
            ) : (
              STAGE_KEYS.map((k, i) => (
                <span key={k} style={p.narrow ? { display: 'flex', flexDirection: 'column', flex: '1 1 0', minWidth: 0 } : { display: 'inline-flex', flexDirection: 'column' }}>
                  {/* On a phone each box is a third of the line, so it says which stage it is above the box as well as inside it. */}
                  {p.narrow ? <span aria-hidden style={PHONE_STAGE_CAPTION}>{STAGE_SHORT[k]}</span> : null}
                  <input
                    type="number"
                    min={0}
                    step={0.25}
                    value={d.hrs[i]}
                    placeholder={STAGE_SHORT[k]}
                    onChange={(e) => {
                      const hrs = [...d.hrs] as [string, string, string]
                      hrs[i] = e.target.value
                      patchDraft(row.id, row, { hrs })
                    }}
                    onWheel={(e) => e.currentTarget.blur()}
                    aria-label={laborCellAriaLabel(`${STAGE_LONG[k]} hours ${d.kind === 'task' ? 'for the line' : d.unit === 'per_100ft' ? 'per 100 ft' : 'per unit'}`, row.fixture)}
                    style={p.narrow ? { ...cellInput, ...PHONE_PRESS, width: '100%' } : cellInput}
                  />
                  {/* A row whose hours were wiped still shows what they were (the owner's call of 2026-10-09). */}
                  <BidCellPast keys={laborCellKeys(row.id, k, row.fixture)} label={row.fixture} />
                </span>
              ))
            )
            const saveButton = (
              <button type="button" onClick={() => void saveQueueRow(row)} disabled={d.saving || !bookLoaded} style={p.narrow ? { ...btn(true), ...PHONE_PRESS, width: '100%' } : btn(true)}>
                {d.saving ? 'Saving…' : saveLabel(d, row)}
              </button>
            )
            // A phone (v2.9613): the row is a stack, each part the card's full width. The desk's three
            // columns left the name about 75 px there, and the kind switch ran under the stage boxes.
            return p.narrow ? (
              <div key={row.id} id={p.rowDomId(row.fixture)} data-layout="stack" style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', padding: '0.55rem 0', borderTop: '1px solid var(--border-amber-soft)' }}>
                <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{nameWords}</div>
                {kindSwitch}
                {readAs ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>{readAs}</div> : null}
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'flex-end' }}>{stageBoxes}</div>
                {saveButton}
              </div>
            ) : (
              <div key={row.id} id={p.rowDomId(row.fixture)} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 2fr) auto', gap: '0.4rem 0.8rem', alignItems: 'center', padding: '0.45rem 0', borderTop: '1px solid var(--border-amber-soft)' }}>
                <div style={{ minWidth: 0 }}>
                  {nameWords}
                  {kindSwitch}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                  {readAs}
                  {stageBoxes}
                </div>
                {saveButton}
              </div>
            )
          })}
        </div>
      ) : p.rows.length > 0 ? (
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-green-700)', fontWeight: 600 }}>Every row has hours.</div>
      ) : null}

      {/* The grid */}
      {filled.length > 0 ? (
        <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.15rem 0.75rem', padding: '0.5rem 0.75rem', background: 'var(--bg-subtle)', borderBottom: showFilled ? '1px solid var(--border)' : undefined }}>
            <button type="button" onClick={() => setShowFilled((v) => !v)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit', fontWeight: 600, fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }} aria-expanded={showFilled}>
              <span aria-hidden style={{ fontSize: '0.7rem' }}>{showFilled ? '▼' : '▶'}</span>
              {filled.length} row{filled.length === 1 ? '' : 's'} with hours
            </button>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>hours per unit · edits save on their own</span>
          </div>
          {showFilled ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                <thead style={{ background: 'var(--bg-subtle)' }}>
                  <tr>
                    {(p.narrow ? PHONE_COLUMNS : DESK_COLUMNS).map((h, i) => (
                      <th key={h} style={{ padding: p.narrow ? (i === 0 ? '0.45rem 0.3rem 0.45rem 0.6rem' : i === PHONE_COLUMNS.length - 1 ? '0.45rem 0.6rem 0.45rem 0.3rem' : '0.45rem 0.15rem') : '0.5rem 0.75rem', textAlign: i === 0 || i === 6 ? 'left' : 'center', borderBottom: '1px solid var(--border)', fontSize: '0.7rem', letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)', whiteSpace: p.narrow && i === 0 ? 'normal' : 'nowrap' }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filled.map((row) => {
                    const m = matches.get(row.id)
                    const sub = laborRowIsSub(row)
                    const reading = readingWords(row)
                    const flash = p.rowJumpFlashDomId != null && p.rowJumpFlashDomId === p.rowDomId(row.fixture) ? 'var(--bg-blue-tint)' : undefined
                    const count = Number(row.count).toLocaleString('en-US', { maximumFractionDigits: 2 })
                    const underName = (
                      <>
                        {m && !sub && normalizeFixtureKey(m.entry.name) !== normalizeFixtureKey(row.fixture) ? <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{m.entry.name}</div> : null}
                        {reading ? <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{reading}</div> : null}
                      </>
                    )
                    const whereFrom = (
                      <>
                        {sourceChip(row, m)}
                        {m && !sub ? (() => {
                          const ev = evidence.get(m.entry.id)
                          if (!ev) return null
                          const tone = ev.spread === 'agree' ? 'ok' : ev.spread === 'wide' ? 'warn' : 'muted'
                          return (
                            <button type="button" onClick={() => setEvidenceOpenFor((cur) => (cur === m.entry.id ? null : m.entry.id))} disabled={ev.rows.length === 0} title={ev.rows.length === 0 ? 'No linked finished job used this entry yet — link jobs to their bids on the job’s Costs tab' : 'What finished jobs say about this entry — open the evidence'} style={{ ...pill(tone), marginLeft: p.narrow ? 0 : 6, cursor: ev.rows.length === 0 ? 'default' : 'pointer', background: 'transparent' }} aria-expanded={evidenceOpenFor === m.entry.id} data-testid="labor-evidence-chip">
                              {ev.words}
                            </button>
                          )
                        })() : null}
                      </>
                    )
                    return (
                      <Fragment key={row.id}>
                      <tr id={p.rowDomId(row.fixture)} style={{ borderBottom: p.narrow ? undefined : '1px solid var(--border)', background: flash, transition: 'background 400ms ease' }}>
                        <td style={p.narrow ? { padding: '0.45rem 0.3rem 0.2rem 0.6rem', overflowWrap: 'anywhere' } : { padding: '0.5rem 0.75rem' }}>
                          <div style={{ fontWeight: 500 }}>
                            {row.fixture ?? ''}
                            {/* A phone has no Count column: the count sits beside the name. */}
                            {p.narrow ? <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.8rem', whiteSpace: 'nowrap' }}> ×{count}</span> : null}
                          </div>
                          {p.narrow ? null : underName}
                        </td>
                        {p.narrow ? null : <td style={{ padding: '0.5rem 0.75rem', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{count}</td>}
                        {STAGE_KEYS.map((k) => (
                          <td key={k} style={{ padding: p.narrow ? '0.3rem 0.15rem' : '0.4rem 0.5rem', textAlign: 'center' }}>
                            {sub ? (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            ) : (
                              <>
                              <input
                                type="number"
                                min={0}
                                step={0.25}
                                value={row[k]}
                                onChange={(e) => {
                                  p.markCell(`labor:${row.id}:${k.replace('_hrs_per_unit', '')}`)
                                  p.setRowHours(row.id, { [k]: parseFloat(e.target.value) || 0 } as Partial<Pick<CostEstimateLaborRow, StageKey>>)
                                }}
                                onWheel={(e) => e.currentTarget.blur()}
                                {...p.cellA11y(`labor:${row.id}:${k.replace('_hrs_per_unit', '')}`, laborCellAriaLabel(`${STAGE_LONG[k]} hours ${row.unit === 'per_100ft' ? 'per 100 ft' : 'per unit'}`, row.fixture))}
                                style={{ ...cellInput, ...(p.narrow ? PHONE_CELL : {}), ...p.cellSaveStyle(`labor:${row.id}:${k.replace('_hrs_per_unit', '')}`) }}
                                title={`${STAGE_LONG[k]} · ${fmtHours(stageHoursOf(row, k))} h on this row`}
                              />
                              {/* Bid history (punch list #73, PR 3): the stage's earlier hours while Past values is on. */}
                              <BidCellPast keys={laborCellKeys(row.id, k, row.fixture)} label={row.fixture} />
                              </>
                            )}
                          </td>
                        ))}
                        <td style={{ padding: p.narrow ? '0.45rem 0.6rem 0.2rem 0.3rem' : '0.5rem 0.75rem', textAlign: 'center', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{sub ? '—' : fmtHours(laborRowHours(row))}</td>
                        {p.narrow ? null : <td style={{ padding: '0.5rem 0.75rem' }}>{whereFrom}</td>}
                      </tr>
                      {/* A phone: where the hours came from is the row's second line, the card's full width. */}
                      {p.narrow ? (
                        <tr data-testid="labor-row-where-from" style={{ borderBottom: '1px solid var(--border)', background: flash, transition: 'background 400ms ease' }}>
                          <td colSpan={PHONE_COLUMNS.length} style={{ padding: '0 0.6rem 0.45rem' }}>
                            {underName}
                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.25rem 0.4rem', marginTop: 2 }}>{whereFrom}</div>
                          </td>
                        </tr>
                      ) : null}
                      </Fragment>
                    )
                  })}
                  {evidenceOpenFor ? (() => {
                    const entry = matchEntries.find((e) => e.id === evidenceOpenFor)
                    const ev = entry ? evidence.get(entry.id) : undefined
                    if (!entry || !ev) return null
                    const proposed = ev.medianRatio != null ? calibratedEntryHours(entry, ev.medianRatio) : null
                    return (
                      <tr data-testid="labor-evidence-drawer">
                        <td colSpan={p.narrow ? PHONE_COLUMNS.length : DESK_COLUMNS.length} style={{ padding: '0.6rem 0.75rem', background: 'var(--bg-subtle)', borderTop: '1px solid var(--border)' }}>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
                            <b>{entry.name}</b>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>book {entry.rough} / {entry.top} / {entry.trim} h · what {ev.rows.length} linked job{ev.rows.length === 1 ? '' : 's'} ran, the job’s hours shared out by the book’s own weights</span>
                          </div>
                          <table style={{ borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                            <thead>
                              <tr style={{ color: 'var(--text-muted)' }}>
                                <th style={{ textAlign: 'left', padding: '0.2rem 0.6rem 0.2rem 0' }}>Job</th>
                                <th style={{ textAlign: 'right', padding: '0.2rem 0.6rem' }}>Done</th>
                                <th style={{ textAlign: 'right', padding: '0.2rem 0.6rem' }}>Book said</th>
                                <th style={{ textAlign: 'right', padding: '0.2rem 0.6rem' }}>Crew ran</th>
                                <th style={{ textAlign: 'right', padding: '0.2rem 0.6rem' }}>Ratio</th>
                              </tr>
                            </thead>
                            <tbody>
                              {ev.rows.map((r) => (
                                <tr key={r.jobId}>
                                  <td style={{ padding: '0.15rem 0.6rem 0.15rem 0' }}>{r.jobLabel}</td>
                                  <td style={{ textAlign: 'right', padding: '0.15rem 0.6rem', fontVariantNumeric: 'tabular-nums' }}>{r.pctDone != null ? `${Math.round(r.pctDone)}%` : '—'}</td>
                                  <td style={{ textAlign: 'right', padding: '0.15rem 0.6rem', fontVariantNumeric: 'tabular-nums' }}>{fmtHours(r.predictedHours)} h</td>
                                  <td style={{ textAlign: 'right', padding: '0.15rem 0.6rem', fontVariantNumeric: 'tabular-nums' }}>{fmtHours(r.actualShareHours)} h</td>
                                  <td style={{ textAlign: 'right', padding: '0.15rem 0.6rem', fontVariantNumeric: 'tabular-nums', color: r.ratio > 1.1 ? 'var(--text-amber-700)' : r.ratio < 0.9 ? 'var(--text-green-700)' : undefined }}>×{r.ratio.toFixed(2)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.5rem', fontSize: '0.8rem' }}>
                            {proposed && ev.medianRatio != null && rights.edit ? (
                              <>
                                <span>
                                  Median ×{ev.medianRatio.toFixed(2)} → set the entry to <b>{proposed.rough} / {proposed.top} / {proposed.trim} h</b>
                                  {ev.spread === 'wide' ? <span style={{ color: 'var(--text-amber-700)' }}> · the jobs disagree — read them before you set</span> : null}
                                </span>
                                <button
                                  type="button"
                                  disabled={settingEntry}
                                  onClick={() => {
                                    void (async () => {
                                      setSettingEntry(true)
                                      p.setError(null)
                                      const { error } = await supabase.from('labor_book_entries').update({ rough_in_hrs: proposed.rough, top_out_hrs: proposed.top, trim_set_hrs: proposed.trim, set_note: calibrationNote(ev.medianRatio!, ev.rows.length) }).eq('id', entry.id)
                                      if (error) p.setError(`Failed to set ${entry.name}: ${error.message}`)
                                      else {
                                        await loadBook()
                                        p.onBookChanged?.()
                                        flash(`${entry.name} set to ${proposed.rough} / ${proposed.top} / ${proposed.trim} h from ${ev.rows.length} job${ev.rows.length === 1 ? '' : 's'}.`)
                                        setEvidenceOpenFor(null)
                                      }
                                      setSettingEntry(false)
                                    })()
                                  }}
                                  style={btn(true)}
                                >
                                  {settingEntry ? 'Setting…' : 'Set'}
                                </button>
                              </>
                            ) : null}
                            <button type="button" onClick={() => setEvidenceOpenFor(null)} style={btn()}>
                              Keep
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })() : null}
                  {(() => {
                    const sources =
                      (['book', 'edited', 'typed', 'robot'] as const)
                        .map((s) => [s, filled.filter((r) => !laborRowIsSub(r) && laborRowSource(r, matches.get(r.id)) === s).length] as const)
                        .filter(([, n]) => n > 0)
                        .map(([s, n]) => `${n} ${SOURCE_WORDS[s]}`)
                        .concat(completeness.subRows > 0 ? [`${completeness.subRows} sub`] : [])
                        .join(' · ') + (queue.length > 0 ? ` · ${queue.length} pending above` : '')
                    const stagePad = p.narrow ? '0.5rem 0.15rem' : '0.5rem'
                    return (
                      <>
                        <tr style={{ background: 'var(--bg-subtle)', fontWeight: 600 }}>
                          <td style={{ padding: p.narrow ? '0.5rem 0.3rem 0.5rem 0.6rem' : '0.5rem 0.75rem' }}>Totals</td>
                          {p.narrow ? null : <td />}
                          <td style={{ padding: stagePad, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{fmtHours(summary.rough)}</td>
                          <td style={{ padding: stagePad, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{fmtHours(summary.top)}</td>
                          <td style={{ padding: stagePad, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{fmtHours(summary.trim)}</td>
                          <td style={{ padding: p.narrow ? '0.5rem 0.6rem 0.5rem 0.3rem' : '0.5rem 0.75rem', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{fmtHours(summary.total)}</td>
                          {p.narrow ? null : <td style={{ padding: '0.5rem 0.75rem', fontWeight: 400, fontSize: '0.75rem', color: 'var(--text-muted)' }}>{sources}</td>}
                        </tr>
                        {p.narrow && sources ? (
                          <tr style={{ background: 'var(--bg-subtle)' }}>
                            <td colSpan={PHONE_COLUMNS.length} style={{ padding: '0 0.6rem 0.5rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{sources}</td>
                          </tr>
                        ) : null}
                      </>
                    )
                  })()}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}

      {altHours && p.rows.length > 0 ? (() => {
        const share = (h: number) => (altHours.total > 0 ? h / altHours.total : 0)
        const cols = [{ label: 'Base', hours: altHours.base }, ...altHours.alternates.map((a) => ({ label: `+ ${a.label}`, hours: a.value })), { label: altHours.alternates.length === 1 ? 'With the alternate' : 'With every alternate', hours: altHours.total }]
        const money = (h: number) => (eff.rate != null ? `$${formatCurrency(h * eff.rate)}` : '—')
        const cell: React.CSSProperties = { padding: '0.3rem 0.6rem', textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
        return (
          <div data-testid="labor-alt-split" style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '0.6rem 0.9rem', background: 'var(--bg-amber-tint)', overflowX: 'auto' }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-amber-700)', marginBottom: '0.3rem' }}>With and without the alternate{altHours.alternates.length === 1 ? '' : 's'}</div>
            <table style={{ borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr>
                  <th style={{ ...cell, textAlign: 'left', fontWeight: 600, color: 'var(--text-muted)' }}></th>
                  {cols.map((c) => <th key={c.label} style={{ ...cell, fontWeight: 700, color: c.label.startsWith('+') ? 'var(--text-amber-700)' : undefined }}>{c.label}</th>)}
                </tr>
              </thead>
              <tbody>
                <tr><td style={{ ...cell, textAlign: 'left' }}>Field hours</td>{cols.map((c) => <td key={c.label} style={cell}>{fmtHours(c.hours)}</td>)}</tr>
                <tr><td style={{ ...cell, textAlign: 'left' }}>Labor at the rate</td>{cols.map((c) => <td key={c.label} style={cell}><MoneyText text={money(c.hours)} /></td>)}</tr>
                {bottom.drivingCost > 0 ? <tr><td style={{ ...cell, textAlign: 'left' }}>Driving</td>{cols.map((c) => <td key={c.label} style={cell}><Money amount={bottom.drivingCost * share(c.hours)} /></td>)}</tr> : null}
                {altMaterials ? (() => {
                  // v2.4202: materials by the Count Sheet's scope, and the direct cost each column carries —
                  // labor at the rate, its share of driving and the other direct costs, plus its materials.
                  const matOf = (label: string) => (label === 'Base' ? altMaterials.base : label.startsWith('+ ') ? (altMaterials.alternates.find((a) => `+ ${a.label}` === label)?.value ?? 0) : altMaterials.total)
                  const otherDirect = Math.max(bottom.totalCost - bottom.laborCost - bottom.drivingCost - bottom.totalMaterials, 0)
                  const direct = (c: { label: string; hours: number }) => (eff.rate != null ? c.hours * eff.rate : 0) + (bottom.drivingCost + otherDirect) * share(c.hours) + matOf(c.label)
                  return (
                    <>
                      <tr><td style={{ ...cell, textAlign: 'left' }}>Materials</td>{cols.map((c) => <td key={c.label} style={cell}><Money amount={matOf(c.label)} /></td>)}</tr>
                      <tr data-testid="labor-alt-direct"><td style={{ ...cell, textAlign: 'left', fontWeight: 700 }}>Direct cost</td>{cols.map((c) => <td key={c.label} style={{ ...cell, fontWeight: 700 }}><Money amount={direct(c)} /></td>)}</tr>
                    </>
                  )
                })() : null}
              </tbody>
            </table>
            {altMaterials ? null : <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>Materials split the same way on Takeoffs → What Pricing sees.</div>}
          </div>
        )
      })() : null}
      {/* The bottom line: the handoff number — what the job's Budget card will snapshot on the win */}
      {p.rows.length > 0 ? (
        <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '0.7rem 0.9rem', background: 'var(--bg-subtle)', display: 'flex', alignItems: 'baseline', gap: '0.4rem 0.9rem', flexWrap: 'wrap', fontSize: '0.8125rem' }} data-testid="labor-bottom-line">
          <b style={{ fontSize: '0.875rem' }}>Direct cost of this bid</b>
          <span>labor <b>{bottom.laborCost > 0 ? <Money amount={bottom.laborCost} /> : '—'}</b></span>
          <span>materials <b>{bottom.totalMaterials > 0 ? <Money amount={bottom.totalMaterials} /> : '—'}</b>{p.materialsSource === 'takeoff' ? <span style={{ color: 'var(--text-muted)' }}> (takeoff)</span> : null}</span>
          {bottom.drivingCost > 0 ? <span>driving <b><Money amount={bottom.drivingCost} /></b></span> : null}
          {bottom.travelCost > 0 ? <span>travel <b><Money amount={bottom.travelCost} /></b></span> : null}
          <span>other direct <b>{bottom.otherDirectCost > 0 ? <Money amount={bottom.otherDirectCost} /> : '—'}</b></span>
          <span style={{ marginLeft: 'auto', fontSize: '1rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}><Money amount={bottom.totalCost} /></span>
          {marginPct != null ? (
            <span style={{ color: marginPct < 0.2 ? 'var(--text-amber-700)' : 'var(--text-green-700)', fontWeight: 600 }}>{Math.round(marginPct * 100)}% margin at <Money amount={p.bidValue ?? 0} /></span>
          ) : (
            <span style={{ color: 'var(--text-muted)' }}>set a bid value for the margin</span>
          )}
          <a href={`/bids?tab=pricing&bidId=${p.bidId}`} style={{ color: 'var(--text-blue-700)', fontWeight: 600, textDecoration: 'none' }}>open Pricing →</a>
        </div>
      ) : null}
    </div>
  )
}

export default BidsLaborNewView
