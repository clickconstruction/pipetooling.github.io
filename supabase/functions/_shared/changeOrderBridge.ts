import { costLinesToEstimateLines, notYetPricedText, pricedCostLines, toBePricedCostLines, unfinishedCostLines, type ChangeOrderCostLine } from './changeOrderLines.ts'
import { contractSummaryRows, withThisChange, type ChangeOrderContractSummary } from './changeOrderContract.ts'
import { scheduleSectionText } from './changeOrderSchedule.ts'
import { changeOrderHeading, changeOrderTermsText } from './changeOrderTerms.ts'

/**
 * Lives under `_shared` so the dev seat's `plan_change_order` reads the same rules by path (v2.9502); the app reads
 * it through `src/lib/bidDocuments/changeOrderBridge.ts`, which exports it again, and it is no part of the generated
 * kernel copy. Pure: it reads the four kernels beside it (`changeOrderLines`, `changeOrderContract`,
 * `changeOrderSchedule`, `changeOrderTerms`) and nothing else, no env, no network. Tests:
 * `src/lib/bidDocuments/changeOrderBridge.test.ts`.
 *
 * Bids → Estimates change-order bridge (CO train v2.1835), made to write after
 * confirm (journey-map J16-2, decision 17, 2026-09-05). "Send for signature →"
 * used to insert a $0 draft on one click with the typed cost impact stashed in
 * `internal_notes` — the one number that matters rode the least visible
 * channel. Now a confirm sheet shows the parsed fields and asks for the **net
 * change to the contract** as a number (prefilled from the free text when it
 * parses), and the draft is created with a real total and a real line.
 */

const MONEY_RE = /(-|−|\()?\s*\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?\s*(\))?/g
const NEGATIVE_WORDS = /\b(credit|deduct|deduction|decrease|reduce|reduction|remove|removed|less|savings?)\b/i

function tokenToCents(match: RegExpExecArray, lineNegative: boolean): number | null {
  const [, sign, whole, frac, close] = match
  const dollars = Number(`${whole!.replace(/,/g, '')}${frac ?? ''}`)
  if (!Number.isFinite(dollars)) return null
  const cents = Math.round(dollars * 100)
  const negative = sign === '-' || sign === '−' || (sign === '(' && close === ')') || lineNegative
  return negative ? -cents : cents
}

/**
 * Best-effort read of the "Impact on Cost" free text as a net change in
 * cents, or null when it can't be read with confidence:
 *
 * - a line mentioning "net" (or "total") with an amount → that amount;
 * - otherwise exactly one amount anywhere → that amount;
 * - otherwise (no amounts, or several with no "net" line) → null — the sheet
 *   asks the user instead of guessing.
 *
 * Sign: a leading "-"/"−", parentheses, or a credit-ish word on the same line
 * makes the amount negative. Bare small integers that look like counts
 * ("2 days", "3 fixtures") are not money unless prefixed with "$".
 */
export function parseCostImpact(text: string): number | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const found: { cents: number; net: boolean }[] = []
  for (const line of lines) {
    const lineNegative = NEGATIVE_WORDS.test(line)
    const net = /\b(net|total)\b/i.test(line)
    MONEY_RE.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = MONEY_RE.exec(line)) !== null) {
      const raw = m[0]
      const hasDollar = raw.includes('$')
      const hasCentsOrGroup = Boolean(m[3]) || (m[2]?.includes(',') ?? false)
      if (!hasDollar && !hasCentsOrGroup) continue
      const cents = tokenToCents(m, lineNegative)
      if (cents === null) continue
      found.push({ cents, net })
    }
  }
  if (found.length === 0) return null
  const netHits = found.filter((f) => f.net)
  if (netHits.length === 1) return netHits[0]!.cents
  if (netHits.length > 1) return netHits[netHits.length - 1]!.cents
  if (found.length === 1) return found[0]!.cents
  return null
}

/**
 * The live readout under the Bids form's "Impact on Cost" field (v2.2911,
 * J16-F2): what the typed text will become when the user sends for signature.
 * Empty text → null (render nothing); one clear figure → the sentence naming
 * it; otherwise the sheet will ask.
 */
export function describeCostImpactReadout(text: string): { cents: number | null; sentence: string } | null {
  if (text.trim() === '') return null
  const cents = parseCostImpact(text)
  if (cents === null) {
    return { cents: null, sentence: 'No single dollar figure found — you\'ll type the net change on the confirm sheet when you send for signature.' }
  }
  if (cents === 0) return { cents, sentence: 'Reads as $0.00 net change — a schedule-only change order; the draft is created with no cost lines.' }
  return {
    cents,
    sentence: `Reads as a net change of ${formatSignedDollars(cents)} — this becomes the draft's total and its one cost line when you send for signature.`,
  }
}

/**
 * The readout under the form's cost lines: the net the lines add up to and what happens to them.
 * Null while no line carries a readable amount, so the form falls back to the readout of the typed text.
 */
export function describeCostLinesReadout(lines: ReadonlyArray<ChangeOrderCostLine>): { cents: number; sentence: string } | null {
  const priced = pricedCostLines(lines)
  if (priced.length === 0) return null
  const cents = priced.reduce((sum, l) => sum + l.amountCents, 0)
  const count = priced.length === 1 ? '1 line' : `${priced.length} lines`
  const open = toBePricedCostLines(lines).length
  const unread = unfinishedCostLines(lines).length - open
  const held =
    (open === 0 ? '' : open === 1 ? ' 1 line is still to be priced and stays out of the net.' : ` ${open} lines are still to be priced and stay out of the net.`) +
    (unread <= 0 ? '' : unread === 1 ? ' 1 line cannot be read and is left out.' : ` ${unread} lines cannot be read and are left out.`)
  return {
    cents,
    sentence: `Net change from ${count}. Each becomes its own cost line on the draft when you send for signature.${held}`,
  }
}

/**
 * The net change the form holds right now, before any confirm sheet: the sum of the priced lines,
 * else the one figure the typed text reads as, else null. The contract summary reads it.
 */
export function formNetChangeCents(form: { impactOnCost: string; costLines?: ChangeOrderCostLine[] }): number | null {
  const priced = pricedCostLines(form.costLines ?? [])
  if (priced.length > 0) return priced.reduce((sum, l) => sum + l.amountCents, 0)
  return parseCostImpact(form.impactOnCost)
}

export const BRIDGED_CONTRACT_NOTE_PREFIX = 'Contract when drafted: '

/** The contract summary as one line of the draft's internal note, or '' when the bid holds no price. */
export function contractSummaryNote(summary: ChangeOrderContractSummary | null | undefined): string {
  if (!summary || summary.originalCents === null) return ''
  const parts = contractSummaryRows(summary).map((r) => `${r.label.toLowerCase()} ${r.cents === null ? '—' : formatSignedDollars(r.cents)}`)
  return `${BRIDGED_CONTRACT_NOTE_PREFIX}${parts.join('; ')}.`
}

export const BRIDGED_COST_NOTE_PREFIX = 'Cost impact (from the Bids form): '

/**
 * The typed cost text a bridged draft carries, for the CO editor to show above
 * "Impact on cost" (v2.2911, J16-F2 / P2) instead of leaving it buried in the
 * internal note. Read from the bridged net-change line's description first
 * (non-zero drafts); a $0 draft has no line, so fall back to the note the
 * bridge wrote. Null for drafts that did not come from Bids or carry no text.
 */
export function bridgedCostImpactText(input: {
  lines: ReadonlyArray<{ line_item: string; description: string }>
  internalNotes: string
}): string | null {
  const line = input.lines.find((l) => l.line_item.trim() === BRIDGED_NET_CHANGE_LINE_LABEL)
  const fromLine = line?.description.trim() ?? ''
  if (fromLine) return fromLine
  const noteLine = input.internalNotes.split(/\r?\n/).find((l) => l.startsWith(BRIDGED_COST_NOTE_PREFIX))
  const fromNote = noteLine ? noteLine.slice(BRIDGED_COST_NOTE_PREFIX.length).trim() : ''
  return fromNote || null
}

/** Keep only digits, one decimal point, and a leading minus while the user types a signed money amount. */
export function sanitizeSignedMoneyTyping(raw: string): string {
  const noComma = raw.replace(/,/g, '').replace(/−/g, '-').replace(/\$/g, '')
  let out = ''
  let dotSeen = false
  for (let i = 0; i < noComma.length; i++) {
    const c = noComma[i]!
    if (c >= '0' && c <= '9') out += c
    else if (c === '.' && !dotSeen) {
      dotSeen = true
      out += '.'
    } else if (c === '-' && out === '') out = '-'
  }
  return out
}

/** Typed amount → cents; blank is 0 (schedule-only change orders are real); unreadable → null. */
export function signedMoneyToCents(raw: string): number | null {
  const t = sanitizeSignedMoneyTyping(raw)
  if (t === '' || t === '-' || t === '.' || t === '-.') return 0
  const n = Number(t)
  if (!Number.isFinite(n)) return null
  return Math.round(n * 100)
}

export function formatSignedDollars(cents: number): string {
  const abs = (Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return cents < 0 ? `−$${abs}` : `$${abs}`
}

/** The draft's title: its number on the bid when known, then the project. */
export function bridgedChangeOrderTitle(number: number | null | undefined, projectName: string | null | undefined): string {
  const heading = changeOrderHeading(number).replace('Change Order', 'Change order')
  const project = (projectName ?? '').trim()
  return project ? `${heading} — ${project}` : heading
}

export const BRIDGED_NET_CHANGE_LINE_LABEL = 'Net change to contract (from Bids change-order form)'

/**
 * The fields of the Bids form (`ChangeOrderFormData`, src/lib/bidDocuments/changeOrder.ts) a bridged draft carries.
 * The cost lines, the days and the revised date are the form's own since v2.9503; a caller that holds none leaves them out.
 */
export type BridgedChangeOrderForm = {
  detailedDescriptionOfChange: string
  reasonForChange: string
  impactOnSchedule: string
  impactOnCost: string
  responseRequestDate: string
  submittedTo: string
  costLines?: ChangeOrderCostLine[]
  scheduleDays?: string
  revisedCompletionDate?: string
}

export type BridgedChangeOrderDraft = {
  total_cents: number
  line_items_snapshot: Array<{ line_item: string; description: string; quantity: number; unit_price_cents: number; amount_cents: number }>
  internal_notes: string
  /** The standard change-order terms, numbered: the draft's terms, still editable in Estimates. */
  terms_snapshot: string
  /** "Change order No. 2 — Project", or without the number while it is not known. */
  title: string
  change_order_fields: {
    description_of_change: string
    reason_for_change: string
    impact_on_schedule: string
    response_requested_by: string
  }
}

/**
 * The columns the bridge writes once the user confirms. A non-zero net change
 * becomes one real line (credits negative) so the money lives where the CO
 * editor reads it; the free-text breakdown still rides along as the line's
 * description and in the internal note, but it is no longer the only home.
 */
export function buildBridgedChangeOrderDraft(input: {
  form: BridgedChangeOrderForm
  netChangeCents: number
  /** The bid's contract summary; the draft's own net is set into it before it is noted. */
  contract?: ChangeOrderContractSummary | null
  /** The bid's project name, for the draft's title. */
  projectName?: string | null
}): BridgedChangeOrderDraft {
  const { form } = input
  // Priced lines on the form are the draft's lines, one for one, and its total is their sum;
  // the typed net is read only when the form carries no priced line.
  const itemized = costLinesToEstimateLines(form.costLines ?? [])
  const netChangeCents = itemized.length > 0 ? itemized.reduce((sum, l) => sum + l.amount_cents, 0) : input.netChangeCents
  const costText = form.impactOnCost.trim()
  // Items named with no price ride in the description the customer reads, under their own heading:
  // the draft's lines hold only money, and an item left off the paper is an item nobody agreed to price.
  const open = notYetPricedText(form.costLines ?? [])
  const notes = [
    'Created from Bids → Change Order.',
    costText ? `${BRIDGED_COST_NOTE_PREFIX}${costText}` : '',
    form.submittedTo.trim() ? `Bid submitted to: ${form.submittedTo.trim()}` : '',
    open ? `Still to be priced when drafted: ${toBePricedCostLines(form.costLines ?? []).map((l) => l.item.trim()).join('; ')}` : '',
    input.contract ? contractSummaryNote(withThisChange(input.contract, netChangeCents)) : '',
  ]
    .filter(Boolean)
    .join('\n')
  return {
    total_cents: netChangeCents,
    line_items_snapshot:
      itemized.length > 0
        ? itemized
        : netChangeCents === 0
        ? []
        : [
            {
              line_item: BRIDGED_NET_CHANGE_LINE_LABEL,
              description: costText,
              quantity: 1,
              unit_price_cents: netChangeCents,
              amount_cents: netChangeCents,
            },
          ],
    internal_notes: notes,
    terms_snapshot: changeOrderTermsText(),
    title: bridgedChangeOrderTitle(input.contract?.number, input.projectName),
    change_order_fields: {
      description_of_change: [form.detailedDescriptionOfChange.trim(), open].filter(Boolean).join('\n\n'),
      reason_for_change: form.reasonForChange.trim(),
      // The days and the revised date ride as the first lines of the schedule text the customer reads.
      impact_on_schedule: scheduleSectionText(form),
      response_requested_by: form.responseRequestDate.trim(),
    },
  }
}

/** What the bridge reads off the bid a change order modifies. */
export type BridgedChangeOrderBid = { id: string; address: string | null; customer_id: string | null }

/** The `estimates` row "Create draft →" inserts. */
export type BridgedChangeOrderRow = {
  master_user_id: string
  created_by: string
  doc_kind: 'change_order'
  bid_id: string
  customer_id: string | null
  title: string
  for_address: string | null
  line_items_snapshot: BridgedChangeOrderDraft['line_items_snapshot']
  terms_snapshot: string
  total_cents: number
  internal_notes: string
  change_order_fields: BridgedChangeOrderDraft['change_order_fields']
}

/**
 * The row the confirm sheet's "Create draft →" inserts into `estimates`, and the dev seat's `apply_change_order`
 * after it: a change order (`doc_kind`), linked to the bid and addressed as the bid is, with the draft's own title
 * and terms. `customer_id` is the bid's customer as the caller read it (null when the bid has none).
 */
export function bridgedChangeOrderRow(input: { bid: BridgedChangeOrderBid; masterUserId: string; createdBy: string; draft: BridgedChangeOrderDraft }): BridgedChangeOrderRow {
  const { bid, masterUserId, createdBy, draft } = input
  return {
    master_user_id: masterUserId,
    created_by: createdBy,
    doc_kind: 'change_order',
    bid_id: bid.id,
    customer_id: bid.customer_id,
    title: draft.title,
    for_address: (bid.address ?? '').trim() || null,
    line_items_snapshot: draft.line_items_snapshot,
    terms_snapshot: draft.terms_snapshot,
    total_cents: draft.total_cents,
    internal_notes: draft.internal_notes,
    change_order_fields: draft.change_order_fields,
  }
}
