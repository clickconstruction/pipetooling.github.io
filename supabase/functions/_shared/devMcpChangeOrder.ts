// A change order draft from the dev seat (v2.9502 / 0.142.0). The owner, 2026-12-07, wanted an agent to be able to
// fill out the change order that Bids → Change order makes. plan_change_order → apply_change_order create the draft
// that the tab's "Send for signature →" confirm sheet creates on "Create draft →": one `estimates` row, a change order
// (`doc_kind`), linked to the bid, with the net change to the contract as its total and real cost lines under it. No
// RPC exists for that insert and none is owed: the tab inserts under RLS, so the seat does too, as the dev.
//
// One set of rules with the tab. The draft is the tab's own kernel's (`buildBridgedChangeOrderDraft`) and the row is
// the one the tab inserts (`bridgedChangeOrderRow`), both in _shared/changeOrderBridge.ts, which the tab reads through
// src/lib/bidDocuments/changeOrderBridge.ts. Since v2.9503 the form holds cost lines, the days and a revised completion
// date, and the draft carries its number on the bid in its title, the standard terms, and the contract price before
// and after on its internal note: the seat takes the same three fields and reads the bid's price and the change orders
// on it as the tab does (`summarizeChangeOrderContract`). Priced lines are the draft's lines and their sum is the net.
// With no priced line, a net change left out is read off the cost text by the confirm sheet's own reader
// (`parseCostImpact`); where the sheet would ask a person for the number, the plan is refused and asks for it.
// Whose account the draft is stamped with is the tab's rule: the bid's customer's, else the company owner account
// (src/lib/companyOwner.ts chooseCompanyOwnerUserId, held to it by the test).
//
// What the draft does not hold is said, never dropped in silence. The tab's form also takes the project lead's name
// and phone or email, and prints the company's name: those ride on the paper copy alone (Copy to clipboard, Open in
// Google Docs) and `estimates` has no column for them. "Submitted to" is the bid's own column on the tab; the kernel
// writes it on the internal note when it is given, and the tab never gives it, so the seat writes it only when asked.
//
// A credit is refused: the database holds an estimate's total at $0 or more (estimates_total_cents_check, the
// baseline), so the tab's own "Create draft →" is refused for a negative net change too. The plan says so before
// anything is tried. The day a migration lets a change order's total go below zero, CREDIT_REFUSED goes with it.
//
// It is a draft and stays one: nothing here sends it for signature, and no customer link exists until a person sends
// it from Estimates. The insert's triggers give the draft its number and send nothing.
//
// The plan commits to the change orders the bid already holds, so a draft that landed moves the hash and the same
// plan cannot land twice (stateGuarded in devMcpWrites.ts). Pure: no env reads, no network; the reads come in through
// the Reader (src/lib/devMcp/devMcpChangeOrder.test.ts).

import type { Reader, Row } from './devMcpComposites.ts'
import type { RowFilter } from './devMcpDoor.ts'
import { ymdAddDays } from './appTimeZone.ts'
import { bidLabel } from './devMcpBidUpdate.ts'
import { COMPANY_OWNER_USER_ID_KEY, JOB_OWNER_OVERRIDE_DEFAULT_KEY } from './devMcpJobs.ts'
import { bridgedChangeOrderRow, buildBridgedChangeOrderDraft, formatSignedDollars, parseCostImpact, type BridgedChangeOrderRow } from './changeOrderBridge.ts'
import { contractSummaryRows, summarizeChangeOrderContract } from './changeOrderContract.ts'
import { costLinesNetCents, pricedCostLines, toBePricedCostLines, toBePricedItemWords, type ChangeOrderCostLine } from './changeOrderLines.ts'

export const CHANGE_ORDER_VERBS = ['plan_change_order', 'apply_change_order'] as const
export type ChangeOrderVerb = (typeof CHANGE_ORDER_VERBS)[number]

export function isChangeOrderVerb(name: string): name is ChangeOrderVerb {
  return (CHANGE_ORDER_VERBS as readonly string[]).includes(name)
}

/** The table a change order draft is a row of. */
export const CHANGE_ORDER_TABLE = 'estimates'
/** What the apply reads back of the row it made. */
export const CHANGE_ORDER_RETURNING = 'select=id,estimate_number,status,total_cents'
/** The most characters one of the four long answers takes. */
export const CHANGE_ORDER_TEXT_MAX = 8000
/** The most characters one of the short answers takes. */
export const CHANGE_ORDER_SHORT_MAX = 300
/** The form's default for the response date: a week from today. */
export const RESPONSE_DEFAULT_DAYS = 7
/** The most cost lines one change order takes. */
export const CHANGE_ORDER_LINES_MAX = 50
/** The most days a change order adds or takes off. */
export const CHANGE_ORDER_DAYS_MAX = 3650
/** `estimates.total_cents` is an integer column. */
const CENTS_MAX = 2_147_483_647
/** A bid's change orders are read whole: no bid carries this many. */
const ON_BID_READ = 200
/** Why a net change below zero cannot be drafted today. */
export const CREDIT_REFUSED = "The database holds an estimate's total at $0 or more (estimates_total_cents_check), so a credit cannot be drafted this way: the tab's own Create draft is refused for a negative net change too. Draft it at 0 and put the credit on the lines in Estimates, or ask for the rule to change."

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HASH_RE = /^[0-9a-f]{64}$/
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/
const MONEY_RE = /^-?\d+(\.\d{1,2})?$/
const QUANTITY_RE = /^\d+(\.\d{1,3})?$/

export type Json = Record<string, unknown>
const obj = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null)
const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v))
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)
const by = (column: string, value: unknown): RowFilter[] => [{ column, op: 'eq', value }]
/** A numeric column as PostgREST answers it: a number, or digits as words. */
const price = (v: unknown): number | string | null => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? v : null)

/** The call, shaped: the form's fields by the names the seat gives them, and the net change in cents when it was given. */
export type ChangeOrderPayload = {
  bid_id: string
  description: string
  reason: string
  impact_on_cost: string
  impact_on_schedule: string
  response_by: string
  net_change_cents: number | null
  /** The form's cost lines, as the form holds them: what was typed, as words. */
  cost_lines: ChangeOrderCostLine[]
  /** Whole days as the form holds them: '14' adds, '-3' takes off, '0' is no change, '' is not stated. */
  schedule_days: string
  /** The completion date after this change, YYYY-MM-DD, or ''. */
  revised_completion_date: string
  submitted_to: string
  company: string
  contact: string
  phone_email: string
}

export type ChangeOrderInput = { ok: true; p: ChangeOrderPayload; target: string; planHash: string | null } | { ok: false; error: string }

const LONG_KEYS = ['description', 'reason', 'impact_on_cost', 'impact_on_schedule'] as const
const SHORT_KEYS = ['submitted_to', 'company', 'contact', 'phone_email'] as const
const KNOWN_KEYS: readonly string[] = ['bid_id', ...LONG_KEYS, ...SHORT_KEYS, 'response_by', 'net_change', 'cost_lines', 'schedule_days', 'revised_completion_date']
const LINE_KEYS: readonly string[] = ['item', 'quantity', 'unit_price']

const SHAPE = `needs change_order — { bid_id (a bids.id — find_bid), description (the form's Detailed Description of the Change), reason?, cost_lines? ([{ item, quantity? (left out, 1), unit_price? (dollars; a minus is a credit line; left out, the item is not yet priced) }], the form's cost lines: each priced one is a line of the draft and their sum is the net change), impact_on_cost? (the cost text as you would type it on the form), net_change? (dollars, the confirm sheet's Net change to contract, for a change with no priced line: 0 for a schedule-only change; left out, it is read off impact_on_cost when that holds one clear figure), schedule_days? (whole days: 14 adds, -3 takes off, 0 is no change), revised_completion_date? (YYYY-MM-DD), impact_on_schedule? (why the time changes), response_by? (YYYY-MM-DD; left out, a week from today as the form starts it), submitted_to?, company?, contact?, phone_email? }.`

/** A real calendar day written YYYY-MM-DD. */
function isRealDay(ymd: string): boolean {
  if (!YMD_RE.test(ymd)) return false
  const d = new Date(`${ymd}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === ymd
}

/** Dollars as given (a number, or digits written as a word) → cents, or the reason it cannot be read. */
function dollarsToCents(v: unknown, name = 'net_change'): number | string {
  const text = typeof v === 'number' ? (Number.isFinite(v) ? String(v) : '') : typeof v === 'string' ? v.trim().replace(/[$,]/g, '') : ''
  if (!MONEY_RE.test(text)) return `${name} is dollars as a number with at most two decimals (2450, 2450.5 or 0), not ${JSON.stringify(v)}.`
  const cents = Math.round(Number(text) * 100)
  if (!Number.isSafeInteger(cents) || Math.abs(cents) > CENTS_MAX) return `${name} ${JSON.stringify(v)} is more than an estimate's total can hold.`
  return cents === 0 ? 0 : cents
}

/** The form's cost lines from the call, as the form holds them, or the reason one cannot be read. */
function costLinesFrom(v: unknown): ChangeOrderCostLine[] | string {
  if (v == null) return []
  if (!Array.isArray(v)) return 'cost_lines is a list of { item, quantity?, unit_price? }, or left out.'
  if (v.length > CHANGE_ORDER_LINES_MAX) return `cost_lines holds ${v.length} lines; the most one change order takes is ${CHANGE_ORDER_LINES_MAX}.`
  const out: ChangeOrderCostLine[] = []
  for (let i = 0; i < v.length; i++) {
    const at = `cost_lines[${i}]`
    const line = obj(v[i])
    if (!line) return `${at} is { item, quantity?, unit_price? }.`
    const unknown = Object.keys(line).filter((k) => !LINE_KEYS.includes(k))
    if (unknown.length) return `${at} has no field ${unknown.map((k) => `"${k}"`).join(', ')}: a line is { item, quantity?, unit_price? }.`
    const item = typeof line.item === 'string' ? line.item.trim() : ''
    if (!item) return `${at} names no item. A line says what it is for.`
    if (item.length > CHANGE_ORDER_SHORT_MAX) return `${at}.item is ${item.length} characters; the most it takes is ${CHANGE_ORDER_SHORT_MAX}.`
    let quantity = ''
    if (line.quantity != null) {
      const text = typeof line.quantity === 'number' ? (Number.isFinite(line.quantity) ? String(line.quantity) : '') : typeof line.quantity === 'string' ? line.quantity.trim() : ''
      if (!QUANTITY_RE.test(text) || Number(text) <= 0) return `${at}.quantity is a number above zero with at most three decimals, not ${JSON.stringify(line.quantity)}. Left out, it is 1.`
      quantity = text
    }
    let unitPrice = ''
    if (line.unit_price != null) {
      const cents = dollarsToCents(line.unit_price, `${at}.unit_price`)
      if (typeof cents === 'string') return cents
      unitPrice = (cents / 100).toFixed(2)
    }
    out.push({ id: String(i + 1), item, quantity, unitPrice })
  }
  return out
}

/** plan_change_order / apply_change_order's input, shaped. apply_ must quote a 64-hex plan_hash. `today` is the company's day. */
export function changeOrderInput(verb: ChangeOrderVerb, input: Json, today: string): ChangeOrderInput {
  const src = obj(input.change_order)
  if (!src) return { ok: false, error: `${verb} ${SHAPE}` }
  const fail = (why: string): ChangeOrderInput => ({ ok: false, error: `${verb}: ${why}` })
  const unknown = Object.keys(src).filter((k) => !KNOWN_KEYS.includes(k))
  if (unknown.length) return fail(`change_order has no field ${unknown.map((k) => `"${k}"`).join(', ')}. ${SHAPE}`)
  const bidId = typeof src.bid_id === 'string' ? src.bid_id.trim().toLowerCase() : ''
  if (!UUID_RE.test(bidId)) return fail(`bid_id is the bid's id, which find_bid gives. ${SHAPE}`)
  const text = (key: string, max: number): string | { error: string } => {
    const v = src[key]
    if (v == null) return ''
    if (typeof v !== 'string') return { error: `${key} is words, or left out.` }
    if (v.length > max) return { error: `${key} is ${v.length} characters; the most it takes is ${max}.` }
    return v
  }
  const words: Record<string, string> = {}
  for (const key of LONG_KEYS) {
    const v = text(key, CHANGE_ORDER_TEXT_MAX)
    if (typeof v !== 'string') return fail(v.error)
    words[key] = v
  }
  for (const key of SHORT_KEYS) {
    const v = text(key, CHANGE_ORDER_SHORT_MAX)
    if (typeof v !== 'string') return fail(v.error)
    words[key] = v.trim()
  }
  if (!words.description!.trim()) return fail(`description says what changes, and a change order with none says nothing. ${SHAPE}`)
  let responseBy = ymdAddDays(today, RESPONSE_DEFAULT_DAYS)
  if (src.response_by != null) {
    const day = typeof src.response_by === 'string' ? src.response_by.trim() : ''
    if (!isRealDay(day)) return fail(`response_by is a day written YYYY-MM-DD, not ${JSON.stringify(src.response_by)}. Left out, it is a week from today, as the form starts it.`)
    responseBy = day
  }
  let netChangeCents: number | null = null
  if (src.net_change != null) {
    const cents = dollarsToCents(src.net_change)
    if (typeof cents === 'string') return fail(cents)
    netChangeCents = cents
  }
  const costLines = costLinesFrom(src.cost_lines)
  if (typeof costLines === 'string') return fail(costLines)
  let scheduleDays = ''
  if (src.schedule_days != null) {
    const n = typeof src.schedule_days === 'number' ? src.schedule_days : typeof src.schedule_days === 'string' && /^-?\d+$/.test(src.schedule_days.trim()) ? Number(src.schedule_days.trim()) : NaN
    if (!Number.isInteger(n) || Math.abs(n) > CHANGE_ORDER_DAYS_MAX) return fail(`schedule_days is whole days (14 adds, -3 takes off, 0 is no change), not ${JSON.stringify(src.schedule_days)}.`)
    scheduleDays = String(n === 0 ? 0 : n)
  }
  let revisedCompletionDate = ''
  if (src.revised_completion_date != null) {
    const day = typeof src.revised_completion_date === 'string' ? src.revised_completion_date.trim() : ''
    if (!isRealDay(day)) return fail(`revised_completion_date is a day written YYYY-MM-DD, not ${JSON.stringify(src.revised_completion_date)}.`)
    revisedCompletionDate = day
  }
  let planHash: string | null = null
  if (verb === 'apply_change_order') {
    const h = typeof input.plan_hash === 'string' ? input.plan_hash.trim().toLowerCase() : ''
    if (!HASH_RE.test(h)) return fail('needs plan_hash — the 64-hex value plan_change_order replied with.')
    planHash = h
  }
  const p: ChangeOrderPayload = {
    bid_id: bidId,
    description: words.description!,
    reason: words.reason!,
    impact_on_cost: words.impact_on_cost!,
    impact_on_schedule: words.impact_on_schedule!,
    response_by: responseBy,
    net_change_cents: netChangeCents,
    cost_lines: costLines,
    schedule_days: scheduleDays,
    revised_completion_date: revisedCompletionDate,
    submitted_to: words.submitted_to!,
    company: words.company!,
    contact: words.contact!,
    phone_email: words.phone_email!,
  }
  return { ok: true, p, target: bidId, planHash }
}

// ── the world the plan reads ─────────────────────────────────────────────────────────────────────────────────────

export type ChangeOrderBid = { id: string; bid_number: string | null; project_name: string | null; address: string | null; customer_id: string | null; outcome: string | null; submitted_to: string | null; agreed_value: number | string | null; bid_value: number | string | null }
export type ChangeOrderCustomer = { id: string; name: string | null; master_user_id: string | null }
export type ChangeOrderOnBid = { id: string; estimate_number: number | null; status: string | null; title: string; total_cents: number }
export type OwnerSetting = { key: string; value_text: string | null }
export type OwnerCandidate = { id: string; role: string; archived_at: string | null }

export type ChangeOrderWorld = {
  me: { userId: string }
  bid: ChangeOrderBid | null
  /** The bid's customer as you read it; null when the bid has none or RLS hides it, as the tab's join answers null. */
  customer: ChangeOrderCustomer | null
  /** The change orders the bid already holds, by number. */
  onBid: ChangeOrderOnBid[]
  /** The owner rule's two settings; read only when the customer names no owner. */
  settings: OwnerSetting[]
  /** The master accounts; read only when neither setting holds a value. */
  masters: OwnerCandidate[]
}

/** The change orders a bid holds, by number: the plan's read and the apply's read-back. */
export async function readChangeOrdersOnBid(reader: Reader, bidId: string): Promise<ChangeOrderOnBid[]> {
  const rows = await reader.rows(CHANGE_ORDER_TABLE, {
    select: 'id,estimate_number,status,title,total_cents',
    filters: [...by('bid_id', bidId), ...by('doc_kind', 'change_order')],
    order: [{ column: 'estimate_number', ascending: true }],
    limit: ON_BID_READ,
  })
  return rows.map((r: Row) => ({ id: str(r.id), estimate_number: typeof r.estimate_number === 'number' ? r.estimate_number : null, status: strOrNull(r.status), title: str(r.title), total_cents: typeof r.total_cents === 'number' ? r.total_cents : 0 }))
}

/** The bid, its customer, the change orders on it, and what the owner rule reads when the customer names no owner. */
export async function readChangeOrderWorld(reader: Reader, p: ChangeOrderPayload, me: { userId: string }): Promise<ChangeOrderWorld> {
  const bidRow = (await reader.rows('bids', { select: 'id,bid_number,project_name,address,customer_id,outcome,submitted_to,agreed_value,bid_value', filters: by('id', p.bid_id), limit: 1 }))[0]
  if (!bidRow) return { me, bid: null, customer: null, onBid: [], settings: [], masters: [] }
  const bid: ChangeOrderBid = { id: str(bidRow.id), bid_number: strOrNull(bidRow.bid_number), project_name: strOrNull(bidRow.project_name), address: strOrNull(bidRow.address), customer_id: strOrNull(bidRow.customer_id), outcome: strOrNull(bidRow.outcome), submitted_to: strOrNull(bidRow.submitted_to), agreed_value: price(bidRow.agreed_value), bid_value: price(bidRow.bid_value) }
  const customerRow = bid.customer_id ? (await reader.rows('customers', { select: 'id,name,master_user_id', filters: by('id', bid.customer_id), limit: 1 }))[0] : undefined
  const customer: ChangeOrderCustomer | null = customerRow ? { id: str(customerRow.id), name: strOrNull(customerRow.name), master_user_id: strOrNull(customerRow.master_user_id) } : null
  const onBid = await readChangeOrdersOnBid(reader, p.bid_id)
  if (customer?.master_user_id) return { me, bid, customer, onBid, settings: [], masters: [] }
  const settingRows = await reader.rows('app_settings', { select: 'key,value_text', filters: [{ column: 'key', op: 'in', value: [COMPANY_OWNER_USER_ID_KEY, JOB_OWNER_OVERRIDE_DEFAULT_KEY] }], limit: 2 })
  const settings: OwnerSetting[] = settingRows.map((r: Row) => ({ key: str(r.key), value_text: strOrNull(r.value_text) }))
  if (settings.some((s) => s.value_text?.trim())) return { me, bid, customer, onBid, settings, masters: [] }
  const masterRows = await reader.rows('users', { select: 'id,role,archived_at', filters: by('role', 'master_technician'), limit: ON_BID_READ })
  const masters: OwnerCandidate[] = masterRows.map((r: Row) => ({ id: str(r.id), role: str(r.role), archived_at: strOrNull(r.archived_at) }))
  return { me, bid, customer, onBid, settings, masters }
}

// ── the rules ────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Whose account the draft is stamped with, the tab's rule: the bid's customer's owner, else the company owner account
 * (chooseCompanyOwnerUserId: the setting, else the org-wide override, else the one live master, else you).
 */
export function changeOrderOwner(world: Pick<ChangeOrderWorld, 'me' | 'customer' | 'settings' | 'masters'>): { id: string; how: string } {
  if (world.customer?.master_user_id) return { id: world.customer.master_user_id, how: "the account the bid's customer is stamped with" }
  const setting = (key: string) => world.settings.find((r) => r.key === key)?.value_text?.trim() || null
  const company = setting(COMPANY_OWNER_USER_ID_KEY)
  if (company) return { id: company, how: 'the company owner account (Settings → company_owner_user_id)' }
  const legacy = setting(JOB_OWNER_OVERRIDE_DEFAULT_KEY)
  if (legacy) return { id: legacy, how: 'the org-wide job-owner override' }
  const live = world.masters.filter((m) => m.role === 'master_technician' && !m.archived_at)
  if (live.length === 1) return { id: live[0]!.id, how: 'the one live master account' }
  return { id: world.me.userId, how: 'you (no company owner account is set)' }
}

const onBidShown = (r: ChangeOrderOnBid) => ({ estimate_number: r.estimate_number, status: r.status, title: r.title, total: formatSignedDollars(r.total_cents) })

export type ChangeOrderDryRun = { ok: true; reply: Json; row: BridgedChangeOrderRow } | { ok: false; refused: string }

/**
 * The dry run: the row "Create draft →" would insert, in the tab's own words and numbers, with what the draft does
 * not hold and what to look at twice. Refused in words for a bid it cannot read, a net change nobody stated and the
 * cost text does not settle, and a credit.
 */
export function changeOrderDryRun(p: ChangeOrderPayload, world: ChangeOrderWorld, today?: string): ChangeOrderDryRun {
  const no = (refused: string): ChangeOrderDryRun => ({ ok: false, refused })
  const bid = world.bid
  if (!bid) return no(`No bid ${p.bid_id} — it does not exist, or RLS hides it from you. find_bid gives a bid's id.`)
  const label = bidLabel(bid)
  // Priced lines are the cost, as on the form: their sum is the net, and the sheet shows it and does not ask.
  const priced = pricedCostLines(p.cost_lines)
  const open = toBePricedCostLines(p.cost_lines)
  const itemized = priced.length > 0
  const read = parseCostImpact(p.impact_on_cost)
  const stated = p.net_change_cents
  const summed = itemized ? costLinesNetCents(p.cost_lines) : null
  if (summed !== null && stated !== null && stated !== summed) {
    return no(`${label}: the priced cost_lines add up to ${formatSignedDollars(summed)} and net_change says ${formatSignedDollars(stated)}. With priced lines the net is their sum, worked out and never typed, so leave net_change out or make the two agree. Nothing was written.`)
  }
  if (summed === null && stated === null && read === null) {
    return no(
      p.impact_on_cost.trim()
        ? `impact_on_cost holds no single dollar figure the form can read (several amounts and no "Net" or "Total" line, or none with a $). The confirm sheet asks a person for the number there, so pass net_change in dollars (0 for a schedule-only change), or the breakdown as cost_lines. Nothing was written.`
        : `Neither cost_lines, net_change nor impact_on_cost says what the change does to the contract. Pass priced cost_lines, or net_change in dollars: 0 for a schedule-only change. Nothing was written.`,
    )
  }
  const cents = summed ?? stated ?? read!
  if (Math.abs(cents) > CENTS_MAX) return no(`${label}: the cost_lines add up to more than an estimate's total can hold. Nothing was written.`)
  if (cents < 0) return no(`${label}: a net change of ${formatSignedDollars(cents)} is a credit. ${CREDIT_REFUSED} Nothing was written.`)
  // The contract summary and this change order's number on the bid, from the same rows the tab reads.
  const contract = summarizeChangeOrderContract({ bid, prior: world.onBid, thisCents: cents })
  const draft = buildBridgedChangeOrderDraft({
    form: {
      detailedDescriptionOfChange: p.description,
      reasonForChange: p.reason,
      impactOnSchedule: p.impact_on_schedule,
      impactOnCost: p.impact_on_cost,
      responseRequestDate: p.response_by,
      submittedTo: p.submitted_to,
      costLines: p.cost_lines,
      scheduleDays: p.schedule_days,
      revisedCompletionDate: p.revised_completion_date,
    },
    netChangeCents: cents,
    contract,
    projectName: bid.project_name,
  })
  const owner = changeOrderOwner(world)
  const row = bridgedChangeOrderRow({ bid: { id: bid.id, address: bid.address, customer_id: world.customer?.id ?? null }, masterUserId: owner.id, createdBy: world.me.userId, draft })
  const money = formatSignedDollars(cents)

  const look: string[] = []
  if (!itemized && stated !== null && read !== null && read !== stated) look.push(`impact_on_cost reads as ${formatSignedDollars(read)} by the form's own rule and net_change says ${money}. The draft takes net_change; the cost text rides along as typed.`)
  if (itemized && read !== null && read !== cents) look.push(`impact_on_cost reads as ${formatSignedDollars(read)} by the form's own rule and the cost_lines add up to ${money}. The draft takes the lines; the cost text rides on the internal note as typed.`)
  if (!itemized && cents !== 0 && !p.impact_on_cost.trim()) look.push('impact_on_cost is empty, so the one cost line has no description. The breakdown is what a GC reads beside the number: cost_lines gives each item its own line.')
  if (open.length) look.push(`${open.length === 1 ? 'One line has' : `${open.length} lines have`} no price. ${open.length === 1 ? 'It stays' : 'They stay'} out of the net and ${open.length === 1 ? 'is' : 'are'} listed under "Not yet priced" in the description the customer reads.`)
  if (world.onBid.length) look.push(`${label} already holds ${world.onBid.length === 1 ? 'a change order' : `${world.onBid.length} change orders`}, listed under on_this_bid. This makes one more, No. ${contract.number}.`)
  if (bid.outcome !== 'won' && bid.outcome !== 'started_or_complete') look.push(`${label} is not marked won (its outcome reads ${bid.outcome ?? 'open'}). The tab makes a change order on any bid; a change order changes a contract.`)
  if (contract.originalCents === null) look.push(`${label} holds no agreed price and no bid value, so the draft's note carries no contract price before and after.`)
  if (today && p.response_by < today) look.push(`response_by ${p.response_by} is before today, ${today}.`)
  if (today && p.revised_completion_date && p.revised_completion_date < today) look.push(`revised_completion_date ${p.revised_completion_date} is before today, ${today}.`)
  if (bid.customer_id && !world.customer) look.push(`${label} names a customer you cannot read, so the draft carries no customer, as the tab's own read would leave it.`)

  const paperOnly: Json = {}
  if (p.company) paperOnly.company = p.company
  if (p.contact) paperOnly.contact = p.contact
  if (p.phone_email) paperOnly.phone_email = p.phone_email

  return {
    ok: true,
    row,
    reply: {
      bid: { id: bid.id, label, outcome: bid.outcome ?? 'open', customer: world.customer?.name ?? null, submitted_to: bid.submitted_to },
      net_change: { amount: money, cents, from: itemized ? 'the priced cost_lines, added up' : stated !== null ? 'net_change, as you gave it' : 'impact_on_cost, read by the confirm sheet\'s own rule' },
      draft: {
        title: row.title,
        for_address: row.for_address,
        total: money,
        number_on_bid: contract.number,
        lines: draft.line_items_snapshot.length === 0 ? 'None: a $0 draft has no cost lines, as the sheet makes it. Add them in Estimates if the price changes.' : draft.line_items_snapshot.map((l) => ({ line_item: l.line_item, description: l.description, quantity: l.quantity, unit_price: formatSignedDollars(l.unit_price_cents), amount: formatSignedDollars(l.amount_cents) })),
        ...(open.length ? { not_yet_priced: open.map((l) => toBePricedItemWords(l)) } : {}),
        description_of_change: draft.change_order_fields.description_of_change,
        reason_for_change: draft.change_order_fields.reason_for_change,
        impact_on_schedule: draft.change_order_fields.impact_on_schedule,
        response_requested_by: draft.change_order_fields.response_requested_by,
        terms: draft.terms_snapshot,
        internal_notes: draft.internal_notes,
        contract: contract.originalCents === null ? 'The bid holds no price, so no contract summary is noted.' : contractSummaryRows(contract).map((r) => ({ label: r.label, amount: r.cents === null ? null : formatSignedDollars(r.cents) })),
        stamped_to: { user_id: owner.id, how: owner.how },
      },
      ...(Object.keys(paperOnly).length ? { not_kept: { ...paperOnly, why: 'The draft has no place for these. On the tab they print on the paper copy alone (Copy to clipboard, Open in Google Docs), and nothing of them is written.' } } : {}),
      ...(p.submitted_to ? {} : { submitted_to: `Not written. The tab leaves it off the draft; pass submitted_to to have "Bid submitted to: …" on the internal note${bid.submitted_to ? ` (the bid's own reads "${bid.submitted_to}")` : ''}.` }),
      ...(look.length ? { look_twice: look } : {}),
      on_this_bid: world.onBid.map(onBidShown),
      reads: `A change order draft for ${label}: net change ${money}.`,
      writes: [`one ${CHANGE_ORDER_TABLE} row, a change order linked to ${label}, inserted as you`],
      through: "Bids → Change order → Send for signature → Create draft: the same row, built by the tab's own kernel, under the table's own RLS. No function and no service role.",
      follows: [
        'The database gives the draft its number, and it opens in Estimates at /estimates/<number>.',
        ...(p.impact_on_cost.trim() ? ['Above Impact on cost the draft shows the cost text as you typed it, under "From the Bids form — Impact on Cost as typed".'] : []),
      ],
      sends: 'Nothing is sent. It is a draft with no customer link: nobody is texted, emailed or notified, and nobody outside can open it.',
      not_done: ['Sending it for signature: that is a person\'s press on the draft in Estimates, and no verb does it.', 'Apply to job, after it is signed: the draft\'s own press in Estimates.', 'The paper copy: the tab\'s Copy to clipboard and Open in Google Docs.'],
    },
  }
}

/** What apply_change_order answers with: the draft's number, where it opens, and that nothing was sent. */
export function changeOrderAppliedWords(world: ChangeOrderWorld, made: { id: string; estimate_number: number | null; status: string | null; total_cents: number }, onBidNow: ChangeOrderOnBid[] | null): Json {
  const label = world.bid ? bidLabel(world.bid) : 'the bid'
  const n = made.estimate_number
  return {
    estimate_id: made.id,
    estimate_number: n,
    done: `Change order draft${n != null ? ` #${n}` : ''} made for ${label}: net change ${formatSignedDollars(made.total_cents)}.`,
    status: made.status ?? 'draft',
    opens: n != null ? `/estimates/${n}` : '/estimates',
    not_sent: 'It is a draft. Nothing was sent to anyone, and it is not out for signature.',
    on_this_bid: onBidNow ? onBidNow.map(onBidShown) : 'The bid\'s change orders could not be read back; read_rows on estimates with bid_id reads them.',
    next: `Read it in Estimates${n != null ? ` at /estimates/${n}` : ''}, adjust the lines and the terms there if they need it, and send it for signature from the draft. That send is a person's press.`,
  }
}
