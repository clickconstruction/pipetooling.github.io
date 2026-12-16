/**
 * A site's change orders as one list (punch list #491, PR 5): the Development page's card, its look on the
 * strip, the tag on a piece, the count tile with its card, and the lines in History.
 *
 * A change order belongs to a contract: the bid it was written on, or the job when it has no bid. This kernel
 * sorts a site's rows into their contracts, hands each contract to `contractChangeOrders` (the one source of a
 * row's number, state, path and press) and puts the lines back together by what they wait on, so the site reads
 * *Needs you*, then *Waiting on the customer*, then *Done*, and each row leads with its job.
 *
 * A change order names its job in one typed column, `estimates.contract_job_id`, which the database fills: the
 * job it is on, else the job the field wizard wrote it for, else the bid's job when the bid has exactly one.
 * The site places a row by the job window's rule (`changeOrderIsOnJob`): a row that names a job is that job's
 * alone, and a row that names none follows its bid. Pure. The rows come from `fetchDevelopmentPage.ts`.
 *
 * Since a line on a job remembers its change order (PR 8), a row on a job also says where its money stands. One
 * whose lines are on no bill, or on a draft nobody sent, needs a person and carries **Bill it** or the door to
 * its bill. The site's amber line then reads *Signed, not billed yet* and takes both kinds.
 */
import { pluralNoun } from '../batchWords'
import {
  contractChangeOrders,
  type ChangeOrderGroup,
  type ChangeOrderState,
  type ContractChangeOrderLine,
  type ContractChangeOrderRow,
  type ContractChangeOrders,
  type ContractSumLine,
} from '../changeOrders/contractChangeOrders'
import type { ChangeOrderBilling } from '../changeOrders/changeOrderBilling'
import { gcDeskCountWords, type GcDeskChangeOrderLine } from '../changeOrders/gcDeskChangeOrders'
import { COUNT_CARD_CAP, type CountCard, type CountRow } from './countCards'
import type { MemberBid, MemberJob, Members } from './overview'
import type { PieceRow } from './pieces'
import type { ChangeAbout, ChangeLine } from './whatChanged'

/** One change order as the site reads it: the list's row, with the bid it was written on and the job it names. */
export type SiteChangeOrderRow = ContractChangeOrderRow & {
  bid_id: string | null
  /** The job the change order is for (`estimates.contract_job_id`), or null while the database cannot say. */
  contract_job_id?: string | null
}

/**
 * The job a change order names, or null when it names none. `job_ledger_id` is read too: for a row on a job it
 * is the same fact, and it holds on a row read before the column was filled.
 */
export function siteChangeOrderJobId(row: Pick<SiteChangeOrderRow, 'contract_job_id' | 'job_ledger_id'>): string | null {
  return row.contract_job_id ?? row.job_ledger_id ?? null
}

/** Where a change order sits on the site: its contract's bid, the job it leads with, and the words for both. */
export type SiteChangeOrderPlace = {
  bidId: string | null
  jobId: string | null
  /** The small tag that leads the row: the job's number and name, or the bid's when no job carries it. */
  lead: string
  /** The record a History line is about. */
  about: ChangeAbout
}

export type SiteChangeOrderCounts = {
  billingUnavailable?: boolean
  total: number
  /** Drafts, and signed ones not on a job: our move. */
  needsYou: number
  drafts: number
  /** Signed by the customer and not on a job yet. */
  notOnJob: number
  notOnJobCents: number
  /** On a job with a line on no bill, or on a bill nobody sent. The amount is the whole change order's. */
  notBilled: number
  notBilledCents: number
  /** Of those, the ones with some lines on a bill already: the sum line then says *not all billed*. */
  partBilled: number
  /** Sent, with no answer yet. */
  waiting: number
  waitingCents: number
  /** Every one the customer signed, on a job or not. */
  signed: number
  signedCents: number
  done: number
}

export type SiteChangeOrders = {
  /** The lines of every contract as one list, in the card's own shape. A line's number is its number on its contract. */
  list: ContractChangeOrders
  /** Each line's place, by the line's key. */
  places: ReadonlyMap<string, SiteChangeOrderPlace>
  counts: SiteChangeOrderCounts
}

const LEAD_NAME_MAX = 28

function shortName(name: string | null | undefined): string {
  const t = (name ?? '').trim()
  return t.length > LEAD_NAME_MAX ? `${t.slice(0, LEAD_NAME_MAX - 1).trimEnd()}…` : t
}

/** Within a group the money that waits leads: signed before drafts. After that, the oldest first. */
const STATE_RANK: Record<ChangeOrderState, number> = { signed: 0, device: 1, draft: 1, sent: 0, on_job: 0, billed: 0, declined: 1, replaced: 2 }

function byWaiting(a: ContractChangeOrderLine, b: ContractChangeOrderLine): number {
  const rank = STATE_RANK[a.state] - STATE_RANK[b.state]
  if (rank !== 0) return rank
  const at = a.row?.created_at ?? ''
  const bt = b.row?.created_at ?? ''
  if (at !== bt) return at < bt ? -1 : 1
  return (a.row?.estimate_number ?? 0) - (b.row?.estimate_number ?? 0)
}

/** On a job and not billed yet: a line on no bill, or every line on a bill nobody sent. */
function owesBill(billing: ChangeOrderBilling | null | undefined): boolean {
  return !!billing && (billing.kind === 'open' || billing.kind === 'part' || billing.kind === 'draft')
}

const GROUP_ORDER: ChangeOrderGroup[] = ['you', 'customer', 'done']
const GROUP_LABELS: Record<ChangeOrderGroup, string> = { you: 'Needs you', customer: 'Waiting on the customer', done: 'Done' }

export function buildSiteChangeOrders(input: {
  members: Members
  rows: ReadonlyArray<SiteChangeOrderRow>
  bidLabel: (bid: MemberBid) => string
  jobLabel: (job: MemberJob) => string
  /** No row carries a press: the Development window reads and never writes. */
  readOnly?: boolean
  /**
   * Where each change order's money stands, by its id (`changeOrderBilling.ts`). Leave it out, or pass null, while
   * the lines were not read: a row on a job then says nothing about a bill.
   */
  billing?: Readonly<Record<string, ChangeOrderBilling>> | null
  /** False for a reader the Job window is closed to: a row keeps its words and loses **Bill it** and the bill's door. */
  canBill?: boolean
  now?: Date
}): SiteChangeOrders {
  const bidsById = new Map(input.members.bids.map((b) => [b.id, b]))
  const jobsById = new Map(input.members.jobs.map((j) => [j.id, j]))
  const jobsByBid = new Map<string, MemberJob[]>()
  for (const j of input.members.jobs) {
    if (!j.bid_id) continue
    jobsByBid.set(j.bid_id, [...(jobsByBid.get(j.bid_id) ?? []), j])
  }

  type Contract = { bid: MemberBid | null; rows: SiteChangeOrderRow[] }
  const contracts = new Map<string, Contract>()
  const places = new Map<string, SiteChangeOrderPlace>()
  const seen = new Set<string>()
  for (const row of input.rows) {
    // The two reads can bring one row twice.
    if (seen.has(row.id)) continue
    seen.add(row.id)
    const named = siteChangeOrderJobId(row)
    const ownJob = (named ? jobsById.get(named) : null) ?? null
    const bid = (row.bid_id ? bidsById.get(row.bid_id) : null) ?? (ownJob?.bid_id ? bidsById.get(ownJob.bid_id) : null) ?? null
    // A row whose bid and job are both off the site is not this site's.
    if (!bid && !ownJob) continue
    const key = bid ? `bid:${bid.id}` : `job:${ownJob!.id}`
    const contract = contracts.get(key) ?? { bid, rows: [] }
    contract.rows.push(row)
    contracts.set(key, contract)
    // The row leads with its job: the one it names, or the one job its bid became when it names none. A row
    // that names a job off the site is that job's alone, so it leads with its bid and borrows no other job.
    const bidJobs = bid && !named ? (jobsByBid.get(bid.id) ?? []) : []
    const job = ownJob ?? (bidJobs.length === 1 ? (bidJobs[0] ?? null) : null)
    places.set(
      row.id,
      job
        ? { bidId: bid?.id ?? null, jobId: job.id, lead: `${input.jobLabel(job)} ${shortName(job.job_name)}`.trim(), about: { kind: 'job', id: job.id, label: `${input.jobLabel(job)} ${(job.job_name ?? '').trim()}`.trim() } }
        : { bidId: bid!.id, jobId: null, lead: `${input.bidLabel(bid!)} ${shortName(bid!.project_name)}`.trim(), about: { kind: 'bid', id: bid!.id, label: `${input.bidLabel(bid!)} ${(bid!.project_name ?? '').trim()}`.trim() } },
    )
  }

  const lines: ContractChangeOrderLine[] = []
  for (const contract of contracts.values()) {
    for (const line of contractChangeOrders({ bid: contract.bid ?? {}, rows: contract.rows, ...(input.billing ? { billing: input.billing } : {}), ...(input.now ? { now: input.now } : {}) }).lines) {
      // Write it again fills the form on Bids, so that press stays on the bid. Here the row's name opens the change order.
      const kind = line.press?.kind
      const noBill = input.canBill === false && (kind === 'bill_it' || kind === 'open_bill')
      lines.push(input.readOnly || kind === 'write_again' || noBill ? { ...line, press: null } : line)
    }
  }
  lines.sort(byWaiting)

  const cents = (ls: ContractChangeOrderLine[]) => ls.reduce((sum, l) => sum + (l.netCents ?? 0), 0)
  const inState = (...states: ChangeOrderState[]) => lines.filter((l) => states.includes(l.state))
  const notOnJob = inState('signed')
  const signed = inState('signed', 'on_job', 'billed')
  const waiting = inState('sent')
  const notBilled = lines.filter((l) => owesBill(l.billing))
  const billingUnavailable = input.billing === null && lines.some((l) => l.state === 'on_job')
  const counts: SiteChangeOrderCounts = {
    ...(billingUnavailable ? { billingUnavailable: true } : {}),
    total: lines.length,
    needsYou: lines.filter((l) => l.group === 'you').length,
    drafts: inState('draft').length,
    notOnJob: notOnJob.length,
    notOnJobCents: cents(notOnJob),
    notBilled: notBilled.length,
    notBilledCents: cents(notBilled),
    partBilled: notBilled.filter((l) => l.billing?.kind === 'part').length,
    waiting: waiting.length,
    waitingCents: cents(waiting),
    signed: signed.length,
    signedCents: cents(signed),
    done: lines.filter((l) => l.group === 'done' && !(billingUnavailable && l.state === 'on_job')).length,
  }

  const groups = GROUP_ORDER.map((group) => ({ group, label: GROUP_LABELS[group], lines: lines.filter((l) => l.group === group) })).filter((g) => g.lines.length > 0)
  return {
    list: {
      lines,
      groups,
      // A site has no one contract price, so the card draws `siteSumLines` in place of a contract's sum.
      sum: { originalCents: null, signedCents: counts.signedCents, signedCount: counts.signed, nowCents: null, waitingCents: counts.waitingCents, waitingCount: counts.waiting },
      savedCount: lines.length,
    },
    places,
    counts,
  }
}

/** A sum line the card may draw in amber: the one to watch. */
export type SiteSumLine = ContractSumLine & { warn?: boolean }

/**
 * The site's sum, one fact a line. The amber line is the one to watch: the work the customer signed that no bill
 * sent to the customer carries yet (the second pass, point 8). It takes the signed ones not on a job and the ones
 * on a job whose lines are on no bill or on a draft nobody sent. It counts a change order's whole amount, since
 * a line's own amount is not read, and says *not all billed* when one has lines on a bill already.
 *
 * While no line on a job says it is not billed, the line keeps its narrower name, *Signed, not on the job yet*:
 * a change order put on its job before a line remembered it is unknown, and the sum claims nothing about it.
 */
export function siteSumLines(counts: SiteChangeOrderCounts): SiteSumLine[] {
  const lines: SiteSumLine[] = [{ label: `Signed on this site (${counts.signed})`, cents: counts.signedCents, signed: true }]
  if (counts.notBilled > 0) {
    lines.push({ label: `Signed, ${counts.partBilled > 0 ? 'not all billed yet' : 'not billed yet'} (${counts.notOnJob + counts.notBilled})`, cents: counts.notOnJobCents + counts.notBilledCents, signed: true, warn: true })
  } else if (counts.notOnJob > 0) {
    lines.push({ label: `Signed, not on the job yet (${counts.notOnJob})`, cents: counts.notOnJobCents, signed: true, warn: true })
  }
  if (counts.waiting > 0) lines.push({ label: `Waiting on the customer (${counts.waiting})`, cents: counts.waitingCents, signed: true, quiet: true })
  return lines
}

const needWords = (n: number): string => `${n} ${n === 1 ? 'needs' : 'need'} you`

/** What the look says of itself on the strip and on its folded card: the count, and in amber what needs a person. */
export function changeOrdersLookWords(counts: SiteChangeOrderCounts, gcDesk = 0): { n: number; count: string; need: string | null } {
  return { n: counts.total + gcDesk, count: String(counts.total + gcDesk), need: counts.billingUnavailable ? 'Billing unavailable' : counts.needsYou > 0 ? needWords(counts.needsYou) : null }
}

/** What the card says beside its name: *7 on this site*, and *2 on the GC desk* where the GC desk has some (PR 6). */
export function changeOrdersCardMeta(counts: SiteChangeOrderCounts, gcDesk = 0): string {
  const desk = gcDeskCountWords(gcDesk)
  if (counts.total === 0 && desk) return desk
  return [`${counts.total} on this site`, counts.billingUnavailable ? 'Billing unavailable' : null, desk].filter(Boolean).join(' · ')
}

/**
 * The job that leads each of the GC desk's lines on a site (punch list #491, PR 6), by the line's key: the same tag
 * the site's own rows lead with. A line whose job is not shown on the site is left out, with its lead.
 */
export function siteGcDeskLines(input: {
  members: Members
  lines: ReadonlyArray<GcDeskChangeOrderLine>
  jobLabel: (job: MemberJob) => string
}): { lines: GcDeskChangeOrderLine[]; leads: ReadonlyMap<string, string> } {
  const jobs = new Map(input.members.jobs.map((j) => [j.id, j]))
  const leads = new Map<string, string>()
  const lines = input.lines.filter((line) => {
    const job = jobs.get(line.jobId)
    if (!job) return false
    leads.set(line.key, `${input.jobLabel(job)} ${shortName(job.job_name)}`.trim())
    return true
  })
  return { lines, leads }
}

/** The small tag on a piece: *2 CO · 1 needs you*. It jumps to the card. */
export type PieceChangeOrderTag = { count: number; needsYou: number; words: string }

/** The tag of each piece that has a change order, by the piece's key. */
export function pieceChangeOrderTags(site: SiteChangeOrders, pieces: ReadonlyArray<PieceRow>): Map<string, PieceChangeOrderTag> {
  const tags = new Map<string, PieceChangeOrderTag>()
  for (const piece of pieces) {
    let count = 0
    let needsYou = 0
    for (const line of site.list.lines) {
      const place = site.places.get(line.key)
      if (!place) continue
      // A row with a job sits on that job's piece. A row with none sits on every piece of its bid.
      const here = place.jobId ? piece.job?.id === place.jobId : !!place.bidId && piece.bid?.id === place.bidId
      if (!here) continue
      count += 1
      if (line.group === 'you') needsYou += 1
    }
    if (count > 0) tags.set(piece.key, { count, needsYou, words: `${count} CO${needsYou > 0 ? ` · ${needWords(needsYou)}` : ''}` })
  }
  return tags
}

/** The count tile, or null on a site where no change order needs a person or waits on the customer. */
export function changeOrderTileWords(counts: SiteChangeOrderCounts): { cap: string; value: string; sub: string; tone?: 'amber' } | null {
  if (counts.billingUnavailable) return { cap: 'Change orders', value: String(counts.total), sub: 'Billing unavailable', tone: 'amber' }
  if (counts.needsYou === 0 && counts.waiting === 0) return null
  const withCustomer = counts.waiting > 0 ? `${counts.waiting} with the customer` : null
  if (counts.needsYou === 0) return { cap: 'Change orders', value: `${counts.waiting} waiting`, sub: 'on the customer' }
  const sub = [counts.notOnJob > 0 ? `${counts.notOnJob} signed, not on the job` : null, counts.notBilled > 0 ? `${counts.notBilled} not billed` : null, counts.drafts > 0 ? `${counts.drafts} ${pluralNoun('draft', counts.drafts)}` : null, withCustomer].filter((p): p is string => !!p).join(' · ')
  return { cap: 'Change orders', value: needWords(counts.needsYou), sub, tone: 'amber' }
}

/** `+$4,650` or `−$1,390`: a change order's amount as words, for a line that is words already. */
export function signedMoneyWords(cents: number, money: (n: number) => string): string {
  return `${cents < 0 ? '−' : '+'}${money(Math.abs(cents) / 100)}`
}

/**
 * The tile's card: what needs a person, then what waits on the customer, each row a door to its change order.
 * `money` is null for a reader who does not read the site's money, and the rows then carry no amount.
 */
export function changeOrderCountCard(site: SiteChangeOrders, money: ((n: number) => string) | null): CountCard {
  const { counts } = site
  const rowOf = (line: ContractChangeOrderLine): CountRow => ({
    key: line.key,
    door: line.row ? { kind: 'changeOrder', estimateNumber: line.row.estimate_number } : null,
    number: `CO ${line.number}`,
    name: [site.places.get(line.key)?.lead, line.what].filter(Boolean).join(' · '),
    value: money && line.netCents !== null ? signedMoneyWords(line.netCents, money) : null,
    meta: line.stateWord,
    press: null,
  })
  let room = COUNT_CARD_CAP
  let more = 0
  const groups = site.list.groups
    .filter((g) => g.group !== 'done')
    .map((g) => {
      const shown = g.lines.slice(0, Math.max(0, room))
      room -= shown.length
      more += g.lines.length - shown.length
      return { label: g.label, rows: shown.map(rowOf), state: String(g.lines.length) }
    })
    .filter((g) => g.rows.length > 0)
  const open = counts.needsYou + counts.waiting
  return {
    head: counts.billingUnavailable ? 'Billing unavailable' : counts.needsYou > 0 ? `${counts.needsYou} ${pluralNoun('change order', counts.needsYou)} ${counts.needsYou === 1 ? 'needs' : 'need'} you` : `${counts.waiting} ${pluralNoun('change order', counts.waiting)} waiting on the customer`,
    headMeta: counts.billingUnavailable ? 'Retry billing in Change orders.' : 'signed first, then the oldest',
    groups,
    more,
    folded: counts.done > 0 ? `${counts.done} done` : null,
    foot: { door: 'changeOrders', label: 'Go to Change orders ›', note: null },
    empty: !counts.billingUnavailable && open === 0 ? { lead: 'Nothing waiting on a change order.', rest: 'A draft, a signed one not on its job, one not billed and one out with the customer show here.' } : null,
  }
}

/**
 * The lines History draws for the site's change orders: written, sent and signed, each at its own time.
 * `money` is null for a reader who does not read the site's money.
 */
export function changeOrderHistoryLines(site: SiteChangeOrders, money: ((n: number) => string) | null): ChangeLine[] {
  const out: ChangeLine[] = []
  for (const line of site.list.lines) {
    const row = line.row
    const place = site.places.get(line.key)
    if (!row || !place) continue
    const amount = money && line.netCents !== null ? signedMoneyWords(line.netCents, money) : null
    const detail = [`CO ${line.number}`, line.what, amount].filter((p): p is string => !!p).join(' · ')
    const base = { kind: 'change_order' as const, about: place.about, detail, waitingDays: null }
    if (row.created_at) out.push({ ...base, id: `co-written:${row.id}`, at: row.created_at, verb: 'Change order written', by: (row.created_by_name ?? '').trim() || null })
    if (row.sent_at) out.push({ ...base, id: `co-sent:${row.id}`, at: row.sent_at, verb: 'Change order sent', by: null })
    if (row.acceptor_consented_at && (line.state === 'signed' || line.state === 'on_job' || line.state === 'billed')) {
      out.push({ ...base, id: `co-signed:${row.id}`, at: row.acceptor_consented_at, verb: 'Change order signed', by: (row.acceptor_printed_name ?? '').trim() || null })
    }
  }
  return out
}
