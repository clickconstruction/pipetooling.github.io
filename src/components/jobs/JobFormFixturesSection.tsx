import { Fragment, useEffect, useRef, useState, type CSSProperties, type Dispatch, type MutableRefObject, type ReactNode, type SetStateAction } from 'react'
import AutosizeTextarea from '../AutosizeTextarea'
import { PhoneSheet } from '../PhoneSheet'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { MoneyDecimalAmountInput } from '../MoneyDecimalAmountInput'
import { MoneyWithSmallCents } from './MoneySmallCents'
import { formatCurrency } from '../../lib/jobs/jobFormMoney'
import type { FixtureRow } from '../../lib/jobs/jobFormTypes'
import { normalizeFixtureDisplayName } from '../../lib/jobs/jobFormRows'
import { fixtureInvoiceLinkChip, fixtureRowIsLocked } from '../../lib/jobs/jobFormFixtureLinks'
import type { StagePlan } from '../../lib/jobs/stagePlan'
import { formFixtureKind } from '../../lib/jobs/stagePlanForm'
import { StageKindBadgePress } from './StageKindControls'
import {
  STRIPE_INVOICE_LINE_DESCRIPTION_MAX,
  stripeInvoiceFixtureLineLength,
} from '../../lib/stripeInvoiceLineDescription'
import { isDiscountRow, totalDiscountDollars, totalWorkDollars, type StandingDiscountOffer } from '../../lib/jobs/discountLine'
import { JobFormDiscountRow } from './JobFormDiscountRow'
import { LineBudgetPanel, LineBudgetQuietLine } from './LineBudgetQuietLine'
import { lineBudgetColumnsFor, lineBudgetEntryOf } from '../../lib/jobs/lineBudgets'
import { useLineBudgetSettings } from '../../hooks/useLineBudgetSettings'
import { useLineBudgets } from '../../hooks/useLineBudgets'
import { linkButtonStyle } from '../developments/developmentPageBits'
import { Money } from '../Money'

const FIXTURE_SCOPE_FIELD_LABEL_VISUALLY_HIDDEN: CSSProperties = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  padding: 0,
  margin: '-1px',
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  borderWidth: 0,
}

type JobFormFixturesSectionProps = {
  fixtures: FixtureRow[]
  fixtureScopeExpandedById: Record<string, boolean>
  setFixtureScopeExpandedById: Dispatch<SetStateAction<Record<string, boolean>>>
  fixturesSectionHighlight: boolean
  fixturesSectionHighlightRef: MutableRefObject<HTMLDivElement | null>
  updateFixtureRow: (id: string, updates: Partial<FixtureRow>) => void
  addFixtureRow: () => void
  /** Discount rows (v2.3252+): "− Add discount" beside "+ Add line item". Omit to hide the button. */
  addDiscountRow?: () => void
  /**
   * "Make the Job Total $X" (v2.3265): the footer's Job Total is an input;
   * the shell turns the typed total into a discount row of the difference.
   * Returns what happened so the footer can say it. Omit to keep it read-only.
   */
  onSetJobTotal?: (dollars: number) => 'ok' | 'cleared' | 'unreachable' | 'locked' | 'invalid'
  /**
   * Standing discount (v2.3272): the customer's rate, offered under the rows
   * until applied or waved off on this job. Never inserted by itself.
   */
  standingOffer?: StandingDiscountOffer | null
  standingOfferCustomerName?: string | null
  onApplyStandingOffer?: () => void
  onWaiveStandingOffer?: () => void
  removeFixtureRow: (id: string) => void
  /** Swap a row with its neighbor; order persists via sequence_order on save (v2.1067). */
  moveFixtureRow: (id: string, direction: 'up' | 'down') => void
  /**
   * jobs_ledger_invoices.id → status for this job; rows whose invoice_id is
   * set render locked with a lifecycle chip (v2.1069). Re-ordering stays
   * allowed — order is presentation, not money.
   */
  invoiceStatusById?: Record<string, string>
  /** Opens the Multiple Segment Generator modal (v2.1071). */
  onOpenSegmentGenerator: () => void
  /**
   * A job from a bid still on one clean line (punch list #397, PR 4): the link that offers the
   * bid's stages in its place, beside Multiple Segment Generator. Null = nothing to offer.
   */
  bringStages?: { label: string; onPress: () => void } | null
  /** Why that offer is held, with the door that still works; drawn under the title row. */
  bringStagesHeld?: string | null
  /** Opens the all-line-items Stripe preview dialog (v2.1223, title-row trigger). */
  onOpenStripeFixturePreview: () => void
  /** Live sum of the line items — shown as the running "Job Total" at the top right. */
  jobTotalDollars: number
  /** Rider `<tr>`s (hazmat fees) rendered after the fixture rows (v2.1029). */
  riderRows?: ReactNode
  /** Sum of rider fees — folds into the displayed Job Total with a breakdown. */
  riderFeesDollars?: number
  /**
   * Stage Plan (PR 2): the plan built from these rows. Draws the badge at the
   * left of each row and the Order / Any / — selector + state line under it.
   * Omit to render the plain grid.
   */
  plan?: StagePlan | null
  /**
   * Split by line (v2.3349): when the job's "Bills go to" is `split`, every work
   * row shows a Customer | GC payer toggle under its name; the Bill tab carves
   * one draft per payer. Null hides the toggle.
   */
  payerTags?: { customerName: string | null; gcName: string | null } | null
  /** The job reads as a project (#238's kind, punch list #234 PR 1a); undefined = the caller has no read, so an ordered stage stands in. */
  isProject?: boolean
  /**
   * The door back to its trip under a line that came from one (punch list #391, PR 4), by the line's id:
   * *Open Trip 14*. A line with no entry has no door.
   */
  tripDoors?: ReadonlyMap<string, { label: string; onOpen: () => void }> | null
  /** The change order a line came from (punch list #511), by line id: the line wears its number, a door to its page. */
  changeOrderDoors?: ReadonlyMap<string, { label: string; title: string; onOpen: () => void }> | null
}

/**
 * The "① Line Items" grid in the Edit/New Job
 * modal: one row per fixture (autosizing name with an in-border scope pencil,
 * count and unit price as ×/$ input groups) with add/remove controls, a
 * "Stripe preview" trigger under the Job Total (all-lines dialog, v2.1223;
 * moved beside the number it previews in v2.1689), and a
 * near-limit Stripe line-length counter in the expanded scope block. Pure
 * render; all state, the highlight ref/effects, and the Stripe-preview dialog
 * itself stay in the shell and come in as props.
 */
export function JobFormFixturesSection({
  fixtures,
  fixtureScopeExpandedById,
  setFixtureScopeExpandedById,
  fixturesSectionHighlight,
  fixturesSectionHighlightRef,
  updateFixtureRow,
  addFixtureRow,
  addDiscountRow,
  onSetJobTotal,
  standingOffer = null,
  standingOfferCustomerName = null,
  onApplyStandingOffer,
  onWaiveStandingOffer,
  removeFixtureRow,
  moveFixtureRow,
  invoiceStatusById = {},
  onOpenSegmentGenerator,
  bringStages = null,
  bringStagesHeld = null,
  onOpenStripeFixturePreview,
  jobTotalDollars,
  riderRows,
  riderFeesDollars = 0,
  plan = null,
  payerTags = null,
  isProject,
  tripDoors = null,
  changeOrderDoors = null,
}: JobFormFixturesSectionProps) {
  // Phone (v2.4312): under 640 px every line item stacks. The name takes the
  // row beside its badge and ▲▼, and the ×/$ boxes and the trash sit on a line
  // under it, so a name never squeezes to a few letters a line. It replaces
  // v2.1229's stack-only-while-focused and v2.1233's compressed ×/$ columns.
  // On touch every control in the row is 44 px (`.jobLineItems--stacked` in
  // index.css).
  const narrowViewport = useNarrowViewport640()
  // The quiet links at the right of the title row: a text link at a desk, a 40 px outlined press on a phone.
  const titleLinkStyle: CSSProperties = {
    padding: narrowViewport ? '0 0.7rem' : 0,
    minHeight: narrowViewport ? 40 : undefined,
    background: 'transparent',
    border: narrowViewport ? '1px solid var(--border-strong)' : 'none',
    borderRadius: narrowViewport ? 8 : 0,
    color: 'var(--text-link)',
    textDecoration: narrowViewport ? 'none' : 'underline',
    fontSize: narrowViewport ? '0.875rem' : '0.75rem',
    fontWeight: narrowViewport ? 600 : undefined,
    cursor: 'pointer',
    fontFamily: 'inherit',
    whiteSpace: 'nowrap',
  }
  // Punch list #355 F (v2.7284): on a phone a row's ⋯ holds Move up, Move down and Remove, so no 24 px trash sits beside the price.
  const [menuRowId, setMenuRowId] = useState<string | null>(null)
  // Line budgets (punch list #234): only a project carries them — a job priced before the
  // work, #238's kind as the form reads it (PR 1a). A caller with no read leaves a Stage Plan
  // with an ordered stage to stand in; a service call's single line shows nothing.
  const { openId: lineBudgetOpenId } = useLineBudgets()
  const { settings: settingsNow } = useLineBudgetSettings()
  const lineBudgetsOn = isProject ?? fixtures.some((r) => r.stage_kind === 'order')
  // The stacked ×/$ boxes are as wide as the longest value, the same on every
  // row so they line up down the list. commitOnType on the price input means
  // the box widens live as the user types; the caps keep a runaway number in
  // bounds.
  const maxCountChars = Math.min(
    6,
    fixtures.reduce((m, r) => Math.max(m, String(r.count ?? 1).length), 1),
  )
  const maxPriceChars = Math.min(
    13,
    fixtures.reduce(
      (m, r) => Math.max(m, r.line_unit_price ? formatCurrency(r.line_unit_price).length : 0),
      4,
    ),
  )
  // A row's second lines (Pays, the stage switch) start under the name field,
  // past the ▲▼ column: 22 px on a desktop, wider on a touch phone, where
  // index.css sets --job-line-move.
  const moveColumnIndent = fixtures.length > 1 ? ' + var(--job-line-move, 22px)' : ''
  // The badge column holds the press and its words ("In order" at 0.5rem).
  const STAGE_BADGE_COLUMN_PX = 40
  // "Make the Job Total $X" (v2.3265): tap the total, type the number you agreed.
  const [totalEditing, setTotalEditing] = useState(false)
  const [totalDraft, setTotalDraft] = useState('')
  const [totalHint, setTotalHint] = useState<string | null>(null)
  // v2.4307: the stage note opens on a tap instead of sitting under every job's line items.
  const [stagesNoteOpen, setStagesNoteOpen] = useState(false)
  const totalHintTimer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (totalHintTimer.current != null) window.clearTimeout(totalHintTimer.current)
    },
    [],
  )
  const showTotalHint = (text: string) => {
    if (totalHintTimer.current != null) window.clearTimeout(totalHintTimer.current)
    setTotalHint(text)
    totalHintTimer.current = window.setTimeout(() => setTotalHint(null), 4000)
  }
  const commitTotal = () => {
    setTotalEditing(false)
    if (!onSetJobTotal) return
    const n = parseFloat(totalDraft.replace(/[$,\s]/g, ''))
    if (!Number.isFinite(n)) return
    const outcome = onSetJobTotal(Math.round(n * 100) / 100)
    if (outcome === 'ok') showTotalHint('typed total · the discount row takes the difference')
    else if (outcome === 'cleared') showTotalHint('already at or above the work — no discount')
    else if (outcome === 'unreachable') showTotalHint("the discount's lines can't take that much off — widen it to all work lines")
    else if (outcome === 'locked') showTotalHint('the discount is on a bill — send it back to change the total')
  }
  // Discount rows (v2.3252+): the footer reads as an equation when any exist.
  const hasDiscount = fixtures.some((f) => isDiscountRow(f))
  const workDollars = hasDiscount ? totalWorkDollars(fixtures) : jobTotalDollars
  const discountDollars = hasDiscount ? totalDiscountDollars(fixtures) : 0
  return (
          <div
            ref={fixturesSectionHighlightRef}
            style={{
              // v2.1707: the air above "① Line Items" matches the Remaining-to-
              // bill → "② Invoices" rhythm (28px, measured); below, the billing
              // block hugs the Job Total.
              marginTop: '1.65rem',
              marginBottom: 0,
              borderRadius: 8,
              ...(fixturesSectionHighlight
                ? {
                    padding: '0.75rem',
                    background: 'var(--bg-blue-tint)',
                    border: '2px solid #93c5fd',
                  }
                : {}),
            }}
          >
            {/* Title left, Segment Generator right; the "What are line items?"
                helper retired (owner call, v2.1699 — the help guide covers it). */}
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.15rem' }}>
              <span style={{ fontWeight: 400, textDecoration: 'underline', fontSize: '0.9375rem', color: 'var(--text-700)' }}>① Line Items</span>
              <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'baseline', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {bringStages ? (
                  <button type="button" data-testid="bring-bid-stages" onClick={bringStages.onPress} style={titleLinkStyle}>
                    {bringStages.label}
                  </button>
                ) : null}
                <button type="button" onClick={onOpenSegmentGenerator} style={titleLinkStyle}>
                  Multiple Segment Generator
                </button>
              </span>
            </div>
            {bringStagesHeld ? (
              <p data-testid="bring-bid-stages-held" style={{ margin: '0 0 0.35rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {bringStagesHeld}
              </p>
            ) : null}
            <table
              className={narrowViewport ? 'jobLineItems jobLineItems--stacked' : 'jobLineItems'}
              style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem', tableLayout: 'fixed' }}
            >
              {/* No header band (v2.1149) — the inputs self-label: count and unit
                  price carry muted "×" / "$" prefixes inside their own borders
                  (input groups, v2.1223), so a full row of column titles isn't
                  spent labeling what is usually a single line. On a phone every
                  row spans all three columns (v2.4312). */}
              <colgroup>
                <col />
                <col style={{ width: '4.5rem' }} />
                <col style={{ width: 'calc(6.2rem + 4px + 1.75rem)' }} />
              </colgroup>
              <tbody>
                {fixtures.map((row, idx) => {
                  if (isDiscountRow(row)) {
                    return (
                      <JobFormDiscountRow
                        key={row.id}
                        row={row}
                        fixtures={fixtures}
                        idx={idx}
                        narrowViewport={narrowViewport}
                        showBadgeColumn={plan != null}
                        updateFixtureRow={updateFixtureRow}
                        removeFixtureRow={removeFixtureRow}
                        moveFixtureRow={moveFixtureRow}
                      />
                    )
                  }
                  const nameFieldId = `job-fixture-name-${row.id}`
                  const descFieldId = `job-fixture-desc-${row.id}`
                  const stripeLenDescId = `job-fixture-stripe-len-${row.id}`
                  const scopeTrim = (row.line_description ?? '').trim()
                  const scopeExpanded =
                    scopeTrim.length > 0 || fixtureScopeExpandedById[row.id] === true
                  const stripeFixtureLineLen = stripeInvoiceFixtureLineLength(
                    row.name,
                    row.line_description,
                  )
                  const stripeLineOverLimit = stripeFixtureLineLen > STRIPE_INVOICE_LINE_DESCRIPTION_MAX
                  const locked = fixtureRowIsLocked(row)
                  const linkChip = fixtureInvoiceLinkChip(row.invoice_id, invoiceStatusById)
                  // Stage Plan (PR 2): unnamed rows have no plan row yet — no badge, no second line.
                  const planRow = plan?.byFixtureId.get(row.id) ?? null
                  // Desktop keeps the fixed widths of its columns; the stacked phone
                  // boxes size to the longest value (maxCountChars / maxPriceChars),
                  // the count no narrower than a thumb.
                  const countGroup = (
                    <span
                      className="jobLineBox"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'stretch',
                        border: '1px solid var(--border-strong)',
                        borderRadius: 6,
                        overflow: 'hidden',
                        flexShrink: 0,
                      }}
                    >
                      <span
                        aria-hidden
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          padding: '0 0.3rem',
                          fontSize: '0.75rem',
                          color: 'var(--text-muted)',
                          background: 'var(--bg-subtle)',
                          borderRight: '1px solid var(--border)',
                        }}
                      >
                        ×
                      </span>
                      <input
                        type="number"
                        min={1}
                        value={row.count}
                        disabled={locked}
                        aria-label="Count"
                        onChange={(e) => updateFixtureRow(row.id, { count: Math.max(1, Number(e.target.value) || 1) })}
                        style={{
                          ...(narrowViewport
                            ? { width: `calc(${maxCountChars}ch + 0.5rem)`, minWidth: '2.2rem' }
                            : { width: '2.6rem' }),
                          maxWidth: '100%',
                          boxSizing: 'border-box',
                          padding: '0.375rem 0.25rem',
                          border: 'none',
                          borderRadius: 0,
                          fontSize: '0.875rem',
                          textAlign: 'center',
                          background: 'transparent',
                        }}
                      />
                    </span>
                  )
                  const priceGroup = (
                    <span
                      className="jobLineBox"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'stretch',
                        border: '1px solid var(--border-strong)',
                        borderRadius: 6,
                        overflow: 'hidden',
                        flexShrink: 0,
                      }}
                    >
                      <span
                        aria-hidden
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          padding: '0 0.3rem',
                          fontSize: '0.75rem',
                          color: 'var(--text-muted)',
                          background: 'var(--bg-subtle)',
                          borderRight: '1px solid var(--border)',
                        }}
                      >
                        $
                      </span>
                      <MoneyDecimalAmountInput
                        value={row.line_unit_price ?? 0}
                        onChange={(n) => updateFixtureRow(row.id, { line_unit_price: n === 0 ? null : n })}
                        readOnly={locked}
                        commitOnType
                        smallCents
                        placeholder="—"
                        aria-label="Unit price"
                        style={{
                          ...(narrowViewport
                            ? { width: `calc(${maxPriceChars}ch + 1rem)`, minWidth: '5rem' }
                            : { width: '5rem', minWidth: '4rem' }),
                          flexShrink: 0,
                          boxSizing: 'border-box',
                          padding: '0.375rem 0.5rem',
                          border: 'none',
                          borderRadius: 0,
                          fontSize: '0.875rem',
                          textAlign: 'right',
                          background: 'transparent',
                        }}
                      />
                    </span>
                  )
                  // The add-line-item action lives in the footer next to Job Total
                  // (v2.1131) — a (+) pinned to the last row made freshly generated
                  // rows read as "not added yet". Every removable row now carries
                  // the same trash icon; the sole remaining row keeps none (the
                  // grid always holds at least one row).
                  const deleteButton =
                    fixtures.length === 1 || locked ? null : (
                      <button
                        type="button"
                        className="jobLineDelete"
                        onClick={() => removeFixtureRow(row.id)}
                        title="Remove"
                        aria-label="Remove line item"
                        style={{
                          padding: '0.35rem',
                          background: 'transparent',
                          color: '#991b1c',
                          border: 'none',
                          borderRadius: 4,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          marginLeft: 'auto',
                        }}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width={16} height={16} fill="currentColor" aria-hidden>
                          <path d="M232.7 69.9L224 96L128 96C110.3 96 96 110.3 96 128C96 145.7 110.3 160 128 160L512 160C529.7 160 544 145.7 544 128C544 110.3 529.7 96 512 96L416 96L407.3 69.9C402.9 56.8 390.7 48 376.9 48L263.1 48C249.3 48 237.1 56.8 232.7 69.9zM512 208L128 208L149.1 531.1C150.7 556.4 171.7 576 197 576L443 576C468.3 576 489.3 556.4 490.9 531.1L512 208z" />
                        </svg>
                      </button>
                    )
                  return (
                    <Fragment key={row.id}>
                      <tr style={{ borderBottom: 'none' }}>
                        <td
                          colSpan={narrowViewport ? 3 : undefined}
                          style={{
                            padding: '0.45rem 0.75rem',
                            paddingBottom: '0.25rem',
                            minWidth: 0,
                            verticalAlign: 'top',
                          }}
                        >
                          <label htmlFor={nameFieldId} style={FIXTURE_SCOPE_FIELD_LABEL_VISUALLY_HIDDEN}>
                            Specific work or materials
                          </label>
                          <div style={{ display: 'flex', alignItems: 'stretch', gap: 4 }}>
                            {plan && (
                              <div data-testid="stage-badge" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'center', width: STAGE_BADGE_COLUMN_PX, flexShrink: 0 }}>
                                <StageKindBadgePress
                                  row={planRow}
                                  kind={planRow ? formFixtureKind(row) : null}
                                  disabled={locked}
                                  rowName={row.name}
                                  onChange={(kind) => updateFixtureRow(row.id, { stage_kind: kind })}
                                />
                              </div>
                            )}
                            {fixtures.length > 1 && !narrowViewport && (
                              /* On a phone this column stands beside the name and the ×/$
                                 line under it, so on touch each arrow takes half that
                                 height (v2.4312); since v2.7284 the phone's ⋯ holds the moves. */
                              <div
                                className="jobLineMove"
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  justifyContent: 'center',
                                  flexShrink: 0,
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() => moveFixtureRow(row.id, 'up')}
                                  disabled={idx === 0}
                                  title="Move up"
                                  aria-label="Move line item up"
                                  style={{
                                    padding: '0 0.15rem',
                                    fontSize: '0.625rem',
                                    lineHeight: 1.2,
                                    background: 'transparent',
                                    color: 'var(--text-muted)',
                                    border: 'none',
                                    cursor: idx === 0 ? 'default' : 'pointer',
                                    opacity: idx === 0 ? 0.3 : 1,
                                  }}
                                >
                                  ▲
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveFixtureRow(row.id, 'down')}
                                  disabled={idx === fixtures.length - 1}
                                  title="Move down"
                                  aria-label="Move line item down"
                                  style={{
                                    padding: '0 0.15rem',
                                    fontSize: '0.625rem',
                                    lineHeight: 1.2,
                                    background: 'transparent',
                                    color: 'var(--text-muted)',
                                    border: 'none',
                                    cursor: idx === fixtures.length - 1 ? 'default' : 'pointer',
                                    opacity: idx === fixtures.length - 1 ? 0.3 : 1,
                                  }}
                                >
                                  ▼
                                </button>
                              </div>
                            )}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              {/* Input group (v2.1223): the scope pencil sits INSIDE the name
                                  field's border as a suffix (top-anchored so it doesn't jump
                                  when a name wraps). The Stripe preview is job-wide and lives
                                  on the ① title row. */}
                              <div
                                className="jobLineName"
                                style={{
                                  display: 'flex',
                                  alignItems: 'stretch',
                                  border: '1px solid var(--border-strong)',
                                  borderRadius: 6,
                                  overflow: 'hidden',
                                }}
                              >
                                <AutosizeTextarea
                                  minRows={1}
                                  extraLines={0}
                                  id={nameFieldId}
                                  value={row.name}
                                  disabled={locked}
                                  onChange={(e) => updateFixtureRow(row.id, { name: e.target.value })}
                                  onBlur={() => {
                                    const next = normalizeFixtureDisplayName(row.name ?? '')
                                    if (next !== row.name) updateFixtureRow(row.id, { name: next })
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') e.preventDefault()
                                  }}
                                  // Phone (v2.1233): the numbered short form keeps an empty
                                  // row to one line even at 320 px; the descriptive text
                                  // stays in the hidden label.
                                  placeholder={narrowViewport ? `Line item ${idx + 1}` : 'Specific work or materials'}
                                  style={{
                                    flex: 1,
                                    width: '100%',
                                    minWidth: 0,
                                    padding: '0.375rem 0.625rem',
                                    border: 'none',
                                    borderRadius: 0,
                                    fontSize: '0.875rem',
                                    lineHeight: 1.4,
                                    fontFamily: 'inherit',
                                    background: 'transparent',
                                    ...(locked ? { opacity: 0.75 } : {}),
                                  }}
                                />
                                {!locked && (
                                <span className="jobLinePencilSlot" style={{ display: 'flex', alignItems: 'flex-start', flexShrink: 0, padding: '0.1rem 0.1rem 0 0' }}>
                                    <button
                                      type="button"
                                      className="jobLinePencil"
                                      aria-expanded={scopeExpanded}
                                      aria-controls={descFieldId}
                                      onClick={() => {
                                        if (!scopeExpanded) {
                                          setFixtureScopeExpandedById((prev) => ({ ...prev, [row.id]: true }))
                                        } else if (scopeTrim.length === 0) {
                                          setFixtureScopeExpandedById((prev) => ({ ...prev, [row.id]: false }))
                                        } else {
                                          document.getElementById(descFieldId)?.focus()
                                        }
                                      }}
                                      title={
                                        !scopeExpanded
                                          ? 'Add scope or notes'
                                          : scopeTrim.length === 0
                                            ? 'Hide scope or notes'
                                            : 'Edit the scope notes below'
                                      }
                                      aria-label={!scopeExpanded ? 'Add scope or notes' : 'Scope or notes'}
                                      style={{
                                        padding: narrowViewport ? '0.6rem' : '0.3rem',
                                        background: 'transparent',
                                        border: 'none',
                                        borderRadius: 4,
                                        color: scopeExpanded ? 'var(--text-blue-500)' : 'var(--text-link)',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                      }}
                                    >
                                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={15} height={15} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                        <path d="M12 20h9" />
                                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
                                      </svg>
                                    </button>
                                </span>
                                )}
                              </div>
                              {linkChip && (
                                <span
                                  title="This line item is billed by an invoice in ② Invoices. Send the invoice back or delete it to edit the line."
                                  style={{
                                    display: 'inline-block',
                                    marginTop: 3,
                                    padding: '0.05rem 0.4rem',
                                    borderRadius: 999,
                                    fontSize: '0.6875rem',
                                    fontWeight: 600,
                                    whiteSpace: 'nowrap',
                                    color: linkChip.color,
                                    background: linkChip.background,
                                  }}
                                >
                                  {linkChip.label}
                                </span>
                              )}
                              {lineBudgetsOn && !isDiscountRow(row) && <LineBudgetQuietLine fixtureId={row.id} name={row.name} priceUsd={(row.line_unit_price ?? 0) * (row.count || 1)} row={row} />}
                              {narrowViewport && (
                                <div data-testid="line-numbers" className="jobLineNumbers">
                                  {countGroup}
                                  {priceGroup}
                                  {!locked && (fixtures.length > 1 || deleteButton) ? (
                                    <button
                                      type="button"
                                      onClick={() => setMenuRowId(row.id)}
                                      aria-haspopup="dialog"
                                      aria-label={`More for ${row.name.trim() || `line item ${idx + 1}`}`}
                                      title="Move up, Move down, Remove"
                                      style={{ marginLeft: 'auto', width: 40, height: 40, borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-muted)', fontSize: '1.25rem', lineHeight: 1, cursor: 'pointer', flexShrink: 0 }}
                                    >
                                      ⋯
                                    </button>
                                  ) : null}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        {!narrowViewport && (
                          <>
                            <td
                              style={{
                                paddingTop: '0.45rem',
                                paddingBottom: '0.25rem',
                                paddingLeft: '0.25rem',
                                paddingRight: '0.25rem',
                                textAlign: 'right',
                                whiteSpace: 'nowrap',
                                verticalAlign: 'top',
                              }}
                            >
                              {/* Input group (v2.1223): the × lives INSIDE the field's
                                  border as a muted prefix — a floating glyph in the
                                  gutter read as a stray character. */}
                              {countGroup}
                            </td>
                            <td
                              style={{
                                paddingTop: '0.45rem',
                                paddingRight: '0.375rem',
                                paddingBottom: '0.25rem',
                                paddingLeft: '0.25rem',
                                verticalAlign: 'top',
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  width: '100%',
                                  alignItems: 'flex-start',
                                  justifyContent: 'flex-end',
                                  gap: 4,
                                  flexWrap: 'nowrap',
                                }}
                              >
                                {/* Same input-group treatment as the count field: the $
                                    is a muted in-border prefix, not a floating glyph. */}
                                {priceGroup}
                                {deleteButton}
                              </div>
                            </td>
                          </>
                        )}
                      </tr>
                      {lineBudgetsOn && lineBudgetOpenId === row.id && !isDiscountRow(row) && (
                        <tr style={{ borderBottom: 'none' }}>
                          <td colSpan={narrowViewport ? 3 : 3} style={{ padding: '0 0.75rem 0.25rem' }}>
                            <LineBudgetPanel
                              fixtureId={row.id}
                              name={row.name}
                              priceUsd={(row.line_unit_price ?? 0) * (row.count || 1)}
                              row={row}
                              onChange={(columns) => updateFixtureRow(row.id, columns)}
                              brush={{
                                // The brush (punch list #234 PR 1b): the job's other lines still assumed; the undo puts their nothing back.
                                others: fixtures.filter((r) => r.id !== row.id && !isDiscountRow(r) && lineBudgetEntryOf(r) === undefined).length,
                                apply: (columns) => {
                                  const ids = fixtures.filter((r) => r.id !== row.id && !isDiscountRow(r) && lineBudgetEntryOf(r) === undefined).map((r) => r.id)
                                  for (const id of ids) updateFixtureRow(id, columns)
                                  return () => {
                                    for (const id of ids) updateFixtureRow(id, lineBudgetColumnsFor(null, settingsNow))
                                  }
                                },
                              }}
                            />
                          </td>
                        </tr>
                      )}
                      <tr
                        style={{
                          borderBottom: idx < fixtures.length - 1 ? '1px solid var(--border)' : 'none',
                        }}
                      >
                        <td
                          colSpan={3}
                          style={{
                            padding: scopeExpanded || stripeLineOverLimit ? '0 0.75rem 0.45rem' : '0 0 0.2rem',
                            verticalAlign: 'top',
                            position: 'relative',
                          }}
                        >
                          {payerTags && !isDiscountRow(row) && (row.name ?? '').trim() ? (
                            <div
                              data-testid="payer-line"
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.5rem',
                                flexWrap: 'wrap',
                                padding: `0 0.75rem 0.35rem calc(0.75rem + ${plan ? STAGE_BADGE_COLUMN_PX + 4 : 0}px${moveColumnIndent})`,
                                fontSize: '0.75rem',
                              }}
                            >
                              <span style={{ color: 'var(--text-muted)' }}>Pays</span>
                              <span role="radiogroup" aria-label={`Who pays ${(row.name ?? '').trim() || 'this line'}`} style={{ display: 'inline-flex', border: '1px solid var(--border-strong)', borderRadius: 6, overflow: 'hidden' }}>
                                {(
                                  [
                                    { v: 'customer' as const, label: (payerTags.customerName ?? '').trim() || 'Customer' },
                                    { v: 'gc' as const, label: (payerTags.gcName ?? '').trim() || 'GC' },
                                  ]
                                ).map((opt, i) => {
                                  const on = (row.bill_to_party ?? 'customer') === opt.v
                                  return (
                                    <button
                                      key={opt.v}
                                      type="button"
                                      role="radio"
                                      aria-checked={on}
                                      disabled={locked}
                                      onClick={() => updateFixtureRow(row.id, { bill_to_party: opt.v })}
                                      style={{
                                        padding: '0.15rem 0.5rem',
                                        fontSize: '0.75rem',
                                        fontWeight: 600,
                                        border: 'none',
                                        borderRight: i === 0 ? '1px solid var(--border-strong)' : 'none',
                                        background: on ? (opt.v === 'gc' ? 'var(--bg-amber-100)' : 'var(--bg-blue-tint)') : 'var(--surface)',
                                        color: on ? (opt.v === 'gc' ? 'var(--text-amber-800)' : 'var(--text-blue-800)') : 'var(--text-muted)',
                                        cursor: locked ? 'default' : 'pointer',
                                        maxWidth: 180,
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      {opt.label}
                                    </button>
                                  )
                                })}
                              </span>
                            </div>
                          ) : null}
                          {scopeExpanded ? (
                            <>
                              {/* The counter earns its space only near the Stripe line limit
                                  (v2.1223) — under that the expanded block is just the textarea.
                                  The Stripe-preview affordance lives on the row's name field
                                  (v2.1223), not here. */}
                              {stripeFixtureLineLen >= STRIPE_INVOICE_LINE_DESCRIPTION_MAX - 100 && (
                                <div
                                  id={stripeLenDescId}
                                  aria-live="polite"
                                  style={{
                                    fontSize: '0.75rem',
                                    color: stripeLineOverLimit ? '#d97706' : 'var(--text-muted)',
                                    marginBottom: 4,
                                  }}
                                >
                                  ({stripeFixtureLineLen} / {STRIPE_INVOICE_LINE_DESCRIPTION_MAX})
                                </div>
                              )}
                              <label htmlFor={descFieldId} style={FIXTURE_SCOPE_FIELD_LABEL_VISUALLY_HIDDEN}>
                                Optional scope or notes for this line
                              </label>
                              <textarea
                                id={descFieldId}
                                aria-describedby={stripeLenDescId}
                                value={row.line_description}
                                disabled={locked}
                                onChange={(e) =>
                                  updateFixtureRow(row.id, { line_description: e.target.value })
                                }
                                placeholder="Optional scope or notes"
                                rows={2}
                                style={{
                                  width: '100%',
                                  boxSizing: 'border-box',
                                  padding: '0.375rem 0.625rem',
                                  border: '1px solid var(--border-strong)',
                                  borderRadius: 6,
                                  fontSize: '0.875rem',
                                  resize: 'vertical',
                                  minHeight: '2.5rem',
                                  fontFamily: 'inherit',
                                }}
                              />
                            </>
                          ) : stripeLineOverLimit ? (
                            /* Collapsed rows carry no secondary line (v2.1223) — the scope
                               and Stripe-preview affordances are icons on the input row.
                               The counter surfaces only as this over-limit warning. */
                            <div
                              id={stripeLenDescId}
                              aria-live="polite"
                              style={{ padding: '0 0.75rem', fontSize: '0.75rem', color: '#d97706' }}
                            >
                              ({stripeFixtureLineLen} / {STRIPE_INVOICE_LINE_DESCRIPTION_MAX}) — over the Stripe line limit
                            </div>
                          ) : null}
                          {/* A line that came from a trip (punch list #391): the door back to the trip, under its words. */}
                          {tripDoors?.get(row.id) ? (
                            <div style={{ padding: scopeExpanded ? '0.25rem 0 0' : '0 0.75rem', fontSize: '0.78rem' }} data-testid="line-trip-door">
                              <button type="button" onClick={tripDoors.get(row.id)?.onOpen} title="Open the trip this line came from, on its site’s page" style={linkButtonStyle(true, true)}>
                                {tripDoors.get(row.id)?.label} ›
                              </button>
                            </div>
                          ) : null}
                          {/* A line that came from a change order (punch list #511) wears its number: the door to that change order. */}
                          {changeOrderDoors?.get(row.id) ? (
                            <div style={{ padding: scopeExpanded ? '0.25rem 0 0' : '0 0.75rem', fontSize: '0.78rem' }} data-testid="line-change-order-door">
                              <button type="button" onClick={changeOrderDoors.get(row.id)?.onOpen} title={changeOrderDoors.get(row.id)?.title} style={linkButtonStyle(true, true)}>
                                {changeOrderDoors.get(row.id)?.label} ›
                              </button>
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    </Fragment>
                  )
                })}
                {riderRows}
              </tbody>
            </table>
            {standingOffer && onApplyStandingOffer ? (
              <div
                data-testid="standing-discount-offer"
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem', padding: '0.45rem 0.7rem', border: '1px dashed #a7dcc2', borderRadius: 8, background: 'var(--bg-green-100)', fontSize: '0.8125rem', color: 'var(--text-700)' }}
              >
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong>{(standingOfferCustomerName ?? '').trim() || 'This customer'} gets {standingOffer.pct}%</strong>
                  <span style={{ color: 'var(--text-muted)' }}>{standingOffer.reason ? ` (${standingOffer.reason.toLowerCase()}, set on their card)` : ' (set on their card)'}</span>
                  {standingOffer.dollars > 0 ? (
                    <>
                      {' — '}
                      <strong style={{ color: 'var(--text-green-700)' }}>−<Money amount={standingOffer.dollars} /></strong> here
                    </>
                  ) : null}
                </span>
                <button
                  type="button"
                  onClick={onApplyStandingOffer}
                  style={{ padding: '0.25rem 0.75rem', background: '#0f7a52', color: '#ffffff', border: 'none', borderRadius: 5, fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  Apply
                </button>
                {onWaiveStandingOffer ? (
                  <button type="button" onClick={onWaiveStandingOffer} style={{ padding: 0, background: 'transparent', border: 'none', color: 'var(--text-muted)', textDecoration: 'underline', fontSize: '0.75rem', cursor: 'pointer', fontFamily: 'inherit' }}>
                    not on this job
                  </button>
                ) : null}
              </div>
            ) : null}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
              <span style={{ display: 'inline-flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={addFixtureRow}
                title="Add a new line item row"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: narrowViewport ? '0 0.9rem' : '0.4rem 0.9rem',
                  minHeight: narrowViewport ? 40 : undefined,
                  background: 'transparent',
                  border: '1px dashed var(--border-strong)',
                  borderRadius: 6,
                  color: 'var(--text-link)',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                + Add line item
              </button>
              {addDiscountRow && (
                <button
                  type="button"
                  onClick={addDiscountRow}
                  title="Add a discount row — a percent or dollar amount off the work"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: narrowViewport ? '0 0.9rem' : '0.4rem 0.9rem',
                    minHeight: narrowViewport ? 40 : undefined,
                    background: 'transparent',
                    border: '1px dashed #a7dcc2',
                    borderRadius: 6,
                    color: 'var(--text-green-700)',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  − Add discount
                </button>
              )}
              </span>
              {/* Stripe preview rides with the number it previews (v2.1689),
                  sitting ABOVE the Job Total (owner call, v2.1699). */}
              <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.2rem' }}>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-controls="stripe-fixture-line-preview-dialog"
                  onClick={onOpenStripeFixturePreview}
                  title="Preview the Stripe invoice line for every line item"
                  style={{
                    padding: 0,
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-link)',
                    textDecoration: 'underline',
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    whiteSpace: 'nowrap',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                  }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={13} height={13} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  Stripe preview
                </button>
                {hasDiscount && discountDollars > 0 && (
                  <span data-testid="job-total-equation" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    $<MoneyWithSmallCents value={workDollars} /> work − $<MoneyWithSmallCents value={discountDollars} /> discount
                  </span>
                )}
                {totalEditing && onSetJobTotal ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-700)' }}>
                    Job Total:
                    <span style={{ display: 'inline-flex', alignItems: 'stretch', border: '1px solid var(--text-link)', borderRadius: 6, overflow: 'hidden', boxShadow: '0 0 0 2px var(--bg-blue-200)' }}>
                      <span aria-hidden style={{ display: 'inline-flex', alignItems: 'center', padding: '0 0.35rem', fontSize: '0.75rem', color: 'var(--text-muted)', background: 'var(--bg-subtle)', borderRight: '1px solid var(--border)' }}>$</span>
                      <input
                        autoFocus
                        type="text"
                        inputMode="decimal"
                        className="jobLineTotalInput"
                        aria-label="Job Total — type the total you agreed and the discount takes the difference"
                        value={totalDraft}
                        onChange={(e) => setTotalDraft(e.target.value.replace(/[^0-9.,]/g, ''))}
                        onBlur={commitTotal}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            commitTotal()
                          } else if (e.key === 'Escape') {
                            e.preventDefault()
                            setTotalEditing(false)
                          }
                        }}
                        style={{ width: '6.5rem', padding: '0.3rem 0.5rem', border: 'none', fontSize: '0.875rem', fontWeight: 600, textAlign: 'right', background: 'transparent', fontVariantNumeric: 'tabular-nums' }}
                      />
                    </span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!onSetJobTotal}
                    onClick={() => {
                      if (!onSetJobTotal) return
                      setTotalDraft(formatCurrency(jobTotalDollars + riderFeesDollars))
                      setTotalEditing(true)
                    }}
                    aria-live="polite"
                    title={
                      onSetJobTotal
                        ? 'Tap to type the total you agreed — the discount row takes the difference'
                        : riderFeesDollars > 0
                          ? 'Running total of the line items above, riders included.'
                          : 'Running total of the line items above.'
                    }
                    style={{
                      padding: 0,
                      background: 'transparent',
                      border: 'none',
                      fontFamily: 'inherit',
                      fontSize: '0.875rem',
                      fontWeight: 600,
                      color: 'var(--text-700)',
                      fontVariantNumeric: 'tabular-nums',
                      whiteSpace: 'nowrap',
                      cursor: onSetJobTotal ? 'text' : 'default',
                      textDecoration: onSetJobTotal ? 'underline dotted' : 'none',
                      textUnderlineOffset: 3,
                    }}
                  >
                    Job Total: $<MoneyWithSmallCents value={jobTotalDollars + riderFeesDollars} />
                    {riderFeesDollars > 0 ? (
                      <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                        {' '}($<MoneyWithSmallCents value={jobTotalDollars} /> work + $<MoneyWithSmallCents value={riderFeesDollars} /> riders)
                      </span>
                    ) : null}
                  </button>
                )}
                {totalHint && (
                  <span data-testid="job-total-hint" role="status" style={{ fontSize: '0.71875rem', color: 'var(--text-green-700)' }}>
                    {totalHint}
                  </span>
                )}
              </span>
            </div>
            {plan && plan.rows.length > 0 && (
              <div style={{ margin: '0.4rem 0 0' }}>
                <button
                  type="button"
                  className="jobFormStagesNoteToggle"
                  aria-expanded={stagesNoteOpen}
                  onClick={() => setStagesNoteOpen((v) => !v)}
                >
                  ⓘ How stages work
                </button>
                {stagesNoteOpen ? (
                  <p data-testid="stages-note" style={{ margin: '0.35rem 0 0', fontSize: '0.75rem', lineHeight: 1.5, color: 'var(--text-muted)' }}>
                    Tap the badge beside a line to flip it between In order and Any time. In order lines are numbered from the top, and each one waits for the line above it. Any time lines can
                    happen whenever. ▲▼ sets the order, and the number follows.
                    {hasDiscount ? <> A discount is never a stage. It follows the work it takes money off, onto every bill.</> : null}
                  </p>
                ) : null}
              </div>
            )}
          {menuRowId ? (() => {
            const idx = fixtures.findIndex((r) => r.id === menuRowId)
            const row = fixtures[idx]
            if (!row) return null
            const name = row.name.trim() || `Line item ${idx + 1}`
            const rowStyle: CSSProperties = { display: 'flex', alignItems: 'center', gap: '0.6rem', width: '100%', minHeight: 48, padding: '0.5rem 1rem', border: 'none', borderBottom: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-strong)', font: 'inherit', fontSize: '1rem', fontWeight: 600, textAlign: 'left', cursor: 'pointer' }
            const dead: CSSProperties = { color: 'var(--text-muted)', cursor: 'not-allowed' }
            return (
              <PhoneSheet label={`More for ${name}`} title={name} width={420} onClose={() => setMenuRowId(null)}>
                <div role="menu" aria-label={`More for ${name}`} style={{ display: 'grid', paddingBottom: '0.25rem' }}>
                  <button type="button" role="menuitem" disabled={idx === 0} style={{ ...rowStyle, ...(idx === 0 ? dead : {}) }} onClick={() => { moveFixtureRow(row.id, 'up'); setMenuRowId(null) }}>
                    ▲ Move up
                  </button>
                  <button type="button" role="menuitem" disabled={idx === fixtures.length - 1} style={{ ...rowStyle, ...(idx === fixtures.length - 1 ? dead : {}) }} onClick={() => { moveFixtureRow(row.id, 'down'); setMenuRowId(null) }}>
                    ▼ Move down
                  </button>
                  {fixtures.length > 1 ? (
                    <button type="button" role="menuitem" style={{ ...rowStyle, borderBottom: 'none', color: 'var(--text-red-700)' }} onClick={() => { removeFixtureRow(row.id); setMenuRowId(null) }}>
                      Remove this line
                    </button>
                  ) : null}
                </div>
              </PhoneSheet>
            )
          })() : null}
          </div>
  )
}
