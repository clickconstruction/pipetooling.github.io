/**
 * What the Development window draws, built from the Development page's own read (v2.8766). Every
 * figure comes from the kernel the page calls for it, so the window and the page cannot read a site
 * differently. Apart from `developmentWindow.ts`, the window's light rules, so the Bid Board's press
 * does not carry these kernels into the Bids page.
 */
import { labelJobsLedgerStatusForDashboard } from '../jobsLedgerStatusPipeline'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { buildCountTiles, type CountTile } from './countTiles'
import { DEVELOPMENT_PAGE_NAME } from './developmentWindow'
import type { DevelopmentPageData } from './fetchDevelopmentPage'
import { entryLine, mailLines } from './history'
import { foldSameDayRuns } from './historyFolds'
import { headCounts, shadowBidIds, sharedAddressWords, sitePeople, withoutShadowBids, type MemberBid, type MemberJob, type Members, type SitePeople } from './overview'
import { buildPieceRows, type PieceRow } from './pieces'
import { buildPlansView } from './plans'
import type { DevelopmentDoor } from './readDoor'
import { buildSiteMoney, unbilledTileWords } from './siteMoney'
import { buildWhatChanged, type ChangeAbout, type ChangeLine } from './whatChanged'

export type DevelopmentLook = {
  name: string
  archived: boolean
  createdAt: string
  /** The GC, else the customer most of the pieces name; the customer's id when there is a page to open. */
  who: { name: string; customerId: string | null } | null
  address: string | null
  city: string | null
  people: SitePeople
  tiles: CountTile[]
  /** The development's own bids and jobs. The records at its address that are not in it are the page's. */
  members: Members
  pieces: PieceRow[]
  shadowBidIds: Set<string>
  /** History, newest first, a day's run of one act folded to a line as the page folds it. */
  lines: ChangeLine[]
  /** Why the tied mail is not among the lines, when its read failed. */
  mailError: string | null
  /** No bid and no job in it. */
  empty: boolean
}

export type DevelopmentLookOptions = {
  door: DevelopmentDoor
  bidLabel: (bid: MemberBid) => string
  jobLabel: (job: MemberJob) => string
  money: (n: number) => string
  shortDay: (iso: string) => string
  nowMs: number
  todayYmd: string
}

/**
 * The look, from the page's read. Every figure comes from the kernel the page calls for it. History
 * holds what that one read brings: the records' own moves, the lines people kept and the tied mail.
 * The photos, the plan sets and the trips are reads of the page's own, so their lines are on the page.
 */
export function buildDevelopmentLook(data: DevelopmentPageData, o: DevelopmentLookOptions): DevelopmentLook {
  const members = data.inIt
  const shadows = shadowBidIds(members.bids, data.twinUserIds)
  const counted = withoutShadowBids(members, data.twinUserIds)
  const counts = headCounts(counted, data.requests, o.nowMs)
  const people = sitePeople({ members: counted, names: data.names, teamMembers: data.teamMembers, jobLabel: o.jobLabel })
  const plans = buildPlansView({ members, bidChanges: data.bidChanges, names: data.names, bidLabel: o.bidLabel, jobLabel: o.jobLabel })
  const pieces = buildPieceRows({ members, requests: data.requests, plans, customerName: data.customer?.name ?? null, nowMs: o.nowMs })
  // The fifth tile's other face needs the Money look's band; the overview door has no money and no fifth tile.
  const unbilled =
    o.door === 'office'
      ? unbilledTileWords(buildSiteMoney({ members: counted, invoices: data.invoices, names: data.names, teamMembers: data.teamMembers, jobLabel: o.jobLabel, paySpeed: data.paySpeed, payCalendars: data.payCalendars, acceptedByInvoice: data.acceptedByInvoice, todayYmd: o.todayYmd }), counts.openOnBillsUsd, o.money)
      : null

  const aboutJob = (id: string): ChangeAbout | null => {
    const j = members.jobs.find((x) => x.id === id)
    return j ? { kind: 'job', id, label: `${o.jobLabel(j)} ${(j.job_name ?? '').trim()}`.trim() } : null
  }
  const aboutBid = (id: string): ChangeAbout | null => {
    const b = members.bids.find((x) => x.id === id)
    return b ? { kind: 'bid', id, label: `${o.bidLabel(b)} ${(b.project_name ?? '').trim()}`.trim() } : null
  }
  const feed = buildWhatChanged({
    members,
    requests: data.requests,
    submissionEntries: data.submissionEntries,
    bidChanges: data.bidChanges,
    statusEvents: data.statusEvents,
    invoices: data.invoices,
    payments: data.payments,
    threadNotes: data.threadNotes,
    bidNotes: data.bidNotes,
    entryLines: data.historyEntries.map((e) => entryLine(e, { site: data.development.name, job: aboutJob, bid: aboutBid, customer: (id) => (data.customer && data.customer.id === id ? data.customer.name : null) })),
    // No door to Messages and no press on a mail's files: the window leaves by one press, to the page.
    mailLines: mailLines(data.tiedMail ?? [], { job: aboutJob, bid: aboutBid, contacts: data.mailContacts ?? [], names: data.names, threadHref: null }),
    customerContacts: data.customerContacts,
    customerNames: new Map(data.customers.map((c) => [c.id, c.name])),
    names: data.names,
    bidLabel: o.bidLabel,
    jobLabel: o.jobLabel,
    stageLabel: labelJobsLedgerStatusForDashboard,
    money: o.money,
    shortDay: o.shortDay,
    siteName: data.development.name,
    nowMs: o.nowMs,
  })

  const whoName = data.gcCustomer?.name ?? data.customer?.name ?? null
  return {
    name: data.development.name.trim() || '—',
    archived: !!data.development.archived_at,
    createdAt: data.development.created_at,
    who: whoName ? { name: whoName, customerId: data.customer?.id ?? null } : null,
    address: sharedAddressWords(members),
    city: data.development.city,
    people,
    tiles: buildCountTiles({ counts, unbilled, door: o.door, money: o.money }),
    members,
    pieces,
    shadowBidIds: shadows,
    lines: foldSameDayRuns(feed, calendarYmdInAppTzFromIso),
    mailError: data.tiedMailError ?? null,
    empty: members.bids.length + members.jobs.length === 0,
  }
}

/** What the History card says beside its name. */
export function developmentHistoryMeta(lineCount: number): string {
  return lineCount === 0 ? 'nothing yet' : 'newest first'
}

/** What the History card says under its lines: where the rest of the history is. */
export const DEVELOPMENT_HISTORY_REST_WORDS = `The ${DEVELOPMENT_PAGE_NAME} adds the photos, the plan sets and the trips, and its search.`
