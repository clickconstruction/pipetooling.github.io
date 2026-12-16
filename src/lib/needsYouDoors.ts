import type { NeedsYouItem } from './dashboardNeedsYou'
import { CUSTOMER_MESSAGES_HREF } from './dashboardNeedsYou'
import { lienWindowHref } from './jobs/stagesDeepLinks'
import { LIEN_DESK_PATH, lienDeskHref } from './lien/lienDeskRoute'
import { roadmapPath } from './roadmapVisibility'
import { clausePaperHref } from './contracts/clauseRows'
import { legalDeskHref } from './legal/legalDeskRoute'
import { GC_FOLLOW_UP_HREF } from './gc/links'
import { messagesThreadHref } from './messages/customerThread'
import type { NeedsYouHost } from './needsYouSources'
import { lookAlikesHref } from './research/permitsLink'
import { materialsNeedsHref } from './needsYou/materialsOnSite'
import { RECEIPT_CHASE_TEAM_HREF } from './needsYou/fillInReceipts'
import { stagesDoneHref } from './needsYou/stagesDone'
import { LOADS_TO_CALL_HREF } from './needsYou/loadsToCall'
import { paperProposalsHref } from './needsYou/paperProposals'
import { gcHoldsStopCrewHref } from './needsYou/gcHoldsStopCrew'
import { gcPicksUnreadHref } from './needsYou/gcPicksUnread'
import { CODE_NEEDS_YOU_HREF } from './contracts/codeNeedsYou'
import { startOwedHref } from './needsYou/startAnswersOwed'
import type { UserRole } from '../types/userRole'
import type { HeldCheckDoorAct } from './jobs/heldCheck'

/**
 * Where a Needs You line's button goes (v2.5771, punch list #146): one table for both hosts.
 *
 * Until v2.5771 each host held its own `if / else if` chain on `item.key`, and a line added to
 * one host's chain was not in the other's. `needsYouDoor` answers for every key the type
 * knows, so a new key with no door is a compile error (the `switch` is exhaustive), and the
 * two hosts differ only where the page differs: an in-place window, a station on the same
 * page, a modal the host owns. The host dispatches on `kind`; nothing here navigates.
 */
export type NeedsYouDoor =
  /** `navigate(href)`. */
  | { kind: 'href'; href: string }
  /** A window the host mounts over the card. Since v2.6096 (punch list #178) the statement round (GC Review) and a returned check's case (the Accounts receivable window on that deposit) open in place too. */
  | { kind: 'window'; window: 'ar-deposits' | 'tally-team' | 'lien-unconditional' | 'lien-waivers-to-sign' | 'todays-sends' | 'statement-round' | 'returned-check' | 'held-checks' | 'line-budgets-review' | 'job-papers' | 'tagged-notes'; depositId?: string | null }
  /** The first draft test report in the Test report modal; `href` when there is none or no modal. */
  | { kind: 'test-report'; first: { jobId: string; reportId: string } | null; href: string }
  /** A held check's own press (punch list #437, piece 3): the host holds it, opens its hold or its case, or opens the Checks card (`all`). */
  | { kind: 'held-check'; act: HeldCheckDoorAct }
  /** A station on the Quickfill page, or the Teams Inbox card on the Dashboard; `href` when the host cannot show it. */
  | { kind: 'station'; station: 'dispatch-inbox' | 'people-hours-new'; href: string }

export type NeedsYouSecondaryDoor =
  | { kind: 'href'; href: string }
  /** A held check's two links, *See its bills* and *It is for something else*: the host opens the hold. */
  | { kind: 'held-check'; act: 'see' | 'else' }
  /** A nudge hook's own snooze or dismiss; the host owns the hook. */
  | { kind: 'nudge'; nudge: 'bulk-delete' | 'bulk-hours' | 'claim-dev' | 'robot-backlog' | 'robot-asleep'; action: 'snooze' | 'dismiss' }
  | null

/** What the doors read from the host's data: the first row of a pile, an id to land on. All optional; a door falls back to its page. */
export type NeedsYouDoorData = {
  role: UserRole | null
  staleClaimsFirstBidId?: string | null
  submittalFirstBidId?: Partial<Record<'submittal-lead-time' | 'submittal-sent-back' | 'submittal-unopened' | 'submittal-not-started', string | null>>
  returnedCheckIds?: string[] | null
  returnedCheckFirstJobId?: string | null
  /** Held checks (punch list #437, piece 3): what the line's press does, as `heldChecksNeedsYou` worked it out. */
  heldCheckAct?: HeldCheckDoorAct | null
  testReportFirst?: { jobId: string; reportId: string } | null
  priceRequestsLateBidId?: string | null
  priceMatrixReadyBidId?: string | null
  contractClausePaperId?: string | null
  teamReviewFirstId?: string | null
  roadmapFirstId?: string | null
  robotAnsweredBidId?: string | null
  robotBlockedBidId?: string | null
  astraBidId?: string
  robotFixturesWaitBidId?: string | null
  legalReviewKey?: string | null
  legalFirmActivityKey?: string | null
  demandDeadlineJobId?: string | null
  lienBatchGcId?: string | null
  ownerRecordsJobId?: string | null
  lienServeFirstJobId?: string | null
  bulkHoursTypist?: { actorId: string; actorName: string } | null
  customerWaitingInboxHref?: string | null
  /** The review ask (v2.5946): the first low answer's contact, whose thread the line opens. */
  lowRatingContactId?: string | null
  /** While you were off (v2.6060, punch list #141 PR 4): the first customer's line still waiting, whose thread the line opens. */
  whileOffFirst?: { contactId: string; messageId: string } | null
  /** Looks like a customer (punch list #307): the city whose Builders the line opens, this browser's own when it has some. */
  lookAlikeCity?: string | null
  /** The day back (punch list #256 PR 9): the first teammate whose countdown ended, whose desk opens on Bring back. */
  awayBackFirstUserId?: string | null
  /** Materials on site (punch list #209, v2.6728): the one job holding every box due, or every shortfall, when there is one. */
  materialsStaleJobId?: string | null
  materialsMissingJobId?: string | null
  /** In kind (punch list #301, PR 3): the oldest month with no credit, whose window the line opens on the customer's page. */
  inKindCreditFirst?: { customerId: string | null; arrangementId: string; month: string } | null
  /** The job that holds the first stage at 100% with no bill (punch list #397, PR 7). */
  stagesDoneFirstJobId?: string | null
  /** The job whose paper holds the GC's proposal that has waited longest (punch list #389, step 6). */
  paperProposalFirstJobId?: string | null
  /** The builder whose unread picks have waited longest (punch list #404, step 10): its name in the address. */
  gcPicksFirstBuilderId?: string | null
  /** The jobs of the unsigned change orders about to stop a crew (punch list #507): one job opens its Change orders window. */
  gcHoldsStopCrewProjectIds?: readonly string[]
  /** The first site that owes us answers before a stage (punch list #382, PR 6): its site, or its job when it is on none. */
  startOwedFirst?: { developmentId: string | null; jobId: string } | null
}

const STAGES = '/jobs?tab=stages'
// The Lien desk is a page since punch list #182: its doors are its own address, on the pile or the list each line names.
const LIEN_DESK = LIEN_DESK_PATH

export function needsYouDoor(item: Pick<NeedsYouItem, 'key'> & Partial<Pick<NeedsYouItem, 'openHref'>>, d: NeedsYouDoorData, host: NeedsYouHost): NeedsYouDoor {
  const href = (h: string): NeedsYouDoor => ({ kind: 'href', href: h })
  switch (item.key) {
    case 'ar-deposits':
      return { kind: 'window', window: 'ar-deposits' }
    case 'tally-self':
      return href('/tally?tab=transactions')
    case 'tally-team':
      return { kind: 'window', window: 'tally-team' }
    case 'todays-sends':
      return { kind: 'window', window: 'todays-sends' }
    case 'signing-code-after':
      // A signing code that ended (punch list #458, step 7b): the papers are on Agreements.
      return href(CODE_NEEDS_YOU_HREF)
    case 'job-papers':
      // Papers before a job opens: the job's prompt in place, on any page and for any role.
      return { kind: 'window', window: 'job-papers' }
    case 'tagged-notes':
      // Tagged job notes (punch list #363): the list in place, since the crew has no Pipeline to open.
      return { kind: 'window', window: 'tagged-notes' }
    case 'job-paper-proposals':
      // The job that holds the proposal, its window open on Documents (punch list #389, step 6). It answers nothing.
      return href(paperProposalsHref(d.paperProposalFirstJobId))
    case 'gc-picks-unread':
      // The builder's Share side, where Picks sent to you stands (punch list #404, step 10). It marks nothing read.
      return href(gcPicksUnreadHref(d.gcPicksFirstBuilderId))
    case 'while-off':
      // While you were off (v2.6060): the first line still waiting, at the line; Messages when none was read.
      return href(d.whileOffFirst ? messagesThreadHref(d.whileOffFirst.contactId, d.whileOffFirst.messageId) : '/messages')
    case 'rating-low':
      // The review ask (v2.5946): the first low answer's thread, where the app's line and the call land.
      return href(d.lowRatingContactId ? messagesThreadHref(d.lowRatingContactId) : '/messages')
    case 'lost-bids':
      return href('/bids?tab=why-we-lost')
    case 'bid-followups':
      return href('/bids?tab=call-queue')
    case 'money-on-my-bids':
      return href('/bids?tab=money')
    case 'paid-claims-stale':
      // The estimator's door is the won bid's Job block; the office's the Pipeline.
      return href(d.role === 'estimator' && d.staleClaimsFirstBidId ? `/bids?tab=bid-board&bidId=${d.staleClaimsFirstBidId}` : d.role === 'estimator' ? '/bids?tab=bid-board' : STAGES)
    case 'job-followups':
      return href('/jobs?tab=stages&followups=1')
    case 'contract-missing':
      return href('/jobs?tab=stages&contractSweep=1')
    case 'contract-stale':
      return href('/jobs?tab=stages&contract=sent')
    case 'work-orders-unpriced':
      return href('/jobs?tab=subs&wof=drafts')
    case 'in-kind-credit-due': {
      const first = d.inKindCreditFirst
      return href(first?.customerId ? `/customers/${first.customerId}?inKind=${first.arrangementId}&month=${first.month}` : '/customers')
    }
    case 'jobs-no-kind':
      return href('/jobs?tab=stages&kind=unset')
    case 'projects-no-baseline':
      return href('/jobs?tab=stages&kind=project')
    case 'start-answers-owed':
      // The first site's Schedule look, or the job's window for a job on no site (punch list #382, PR 6). It asks nobody.
      return href(startOwedHref(d.startOwedFirst))
    case 'loads-to-call':
      // Materials → Deliveries, whose first section is Needs a call (punch list #502). It calls nobody.
      return href(LOADS_TO_CALL_HREF)
    case 'stages-done-not-billed':
      // The job that holds the first finished stage, its window open (punch list #397, PR 7). It bills nothing.
      return href(stagesDoneHref(d.stagesDoneFirstJobId))
    case 'receipts-to-chase':
      // The Team queue, where each charge's line says what the text did and has + Ticket (punch list #299).
      return href(RECEIPT_CHASE_TEAM_HREF)
    case 'line-budgets-review':
      // The owner's weekly review opens over the card (punch list #234, PR 1c).
      return { kind: 'window', window: 'line-budgets-review' }
    case 'materials-count-due':
      // Materials on site (punch list #209, v2.6728): the desk, or the one job's page when it holds every box due.
      return href(materialsNeedsHref(d.materialsStaleJobId ?? null))
    case 'materials-missing-week':
      return href(materialsNeedsHref(d.materialsMissingJobId ?? null))
    case 'jobs-stale-open':
      return href('/jobs?tab=stages&followups=idle')
    case 'capacity-under':
      return href('/jobs?tab=job-summary&view=capacity')
    case 'job-account-missing':
      return href('/materials?tab=job-accounts&filter=no_account')
    case 'job-account-window':
      return href('/materials?tab=supply-houses&list=movable')
    case 'supply-payments-how':
      return href('/materials?tab=supply-houses&list=finish')
    case 'vehicle-records-missing':
      return href('/people?tab=vehicles')
    case 'submittal-lead-time':
    case 'submittal-sent-back':
    case 'submittal-unopened':
    case 'submittal-not-started': {
      const bidId = d.submittalFirstBidId?.[item.key]
      return href(bidId ? `/bids?tab=submittals&bidId=${encodeURIComponent(bidId)}` : '/bids?tab=submittals')
    }
    case 'returned-check': {
      // v2.4325: the case in Accounts Receivable; since v2.6096 that window opens in place, on the one case or on the
      // list of them (the cases sit on top of To match); before the cases load, Edit Job → ③ Payments received.
      const ids = d.returnedCheckIds ?? []
      if (ids.length >= 1) return { kind: 'window', window: 'returned-check', depositId: ids.length === 1 ? ids[0]! : null }
      return href(d.returnedCheckFirstJobId ? `/jobs?tab=stages&edit=${encodeURIComponent(d.returnedCheckFirstJobId)}&editFocus=payments` : STAGES)
    }
    case 'held-checks':
      // The line's own press when it speaks for one check; the Checks card when it speaks for several, or before the read lands.
      return { kind: 'held-check', act: d.heldCheckAct ?? 'all' }
    case 'test-reports-ready':
      return { kind: 'test-report', first: d.testReportFirst ?? null, href: STAGES }
    case 'price-requests-late':
      return href(d.priceRequestsLateBidId ? `/bids?tab=pricing&bidId=${d.priceRequestsLateBidId}` : '/bids?tab=pricing')
    case 'price-matrix-ready':
      return href(d.priceMatrixReadyBidId ? `/bids?tab=pricing&bidId=${d.priceMatrixReadyBidId}` : '/bids?tab=pricing')
    case 'gc-follow-up':
      return href(GC_FOLLOW_UP_HREF)
    case 'gc-holds-stop-crew':
      return href(gcHoldsStopCrewHref(d.gcHoldsStopCrewProjectIds ?? []))
    case 'permits-to-skim':
      return href('/prospects?tab=permits')
    case 'permit-look-alikes':
      // Builders with the Looks like a customer chip on, in the city that has some.
      return href(lookAlikesHref(d.lookAlikeCity))
    case 'customer-messages':
      return href(CUSTOMER_MESSAGES_HREF)
    case 'contract-clauses':
      return href(d.contractClausePaperId ? clausePaperHref(d.contractClausePaperId) : '/settings?tab=settings-clauses')
    case 'team-reviews':
      return href(`/prospects?tab=team&stage=review${d.teamReviewFirstId ? `&rate=${d.teamReviewFirstId}` : ''}`)
    case 'roadmap-needs-person':
      return href(roadmapPath(d.roadmapFirstId ?? undefined, d.roadmapFirstId ? 'plan' : null))
    case 'gc-review-weekly':
      return href('/jobs?tab=stages&gcReview=1')
    case 'statement-round':
      // v2.6096: GC Review, the round's list, in place over the card; the Pipeline's `?round=1` opens the same modal.
      return { kind: 'window', window: 'statement-round' }
    case 'bulk-delete':
      return href('/settings?tab=settings-data#settings-recently-deleted')
    case 'claim-dev':
      return href('/settings?tab=settings-advanced-tools#settings-claim-code')
    case 'robot-audits':
      return href('/bids?tab=audits')
    case 'robot-locked':
      return href('/bids?tab=robot-board')
    case 'robot-backlog':
    case 'robot-asleep':
      return href('/bids?tab=robot-console')
    case 'robot-answered':
      return href(d.robotAnsweredBidId ? `/bids?tab=submission-followup&bidId=${d.robotAnsweredBidId}&plans=1` : '/bids?tab=bid-board')
    case 'astra-review':
      return href(d.astraBidId ? '/bids?tab=robot-board&astra=' + encodeURIComponent(d.astraBidId) : '/bids?tab=robot-board')
    case 'robot-fixtures-wait':
      // The bid on Counts, where the check is.
      return href(d.robotFixturesWaitBidId ? `/bids?tab=counts&bidId=${d.robotFixturesWaitBidId}` : '/bids?tab=bid-board')
    case 'robot-blocked':
      return href(d.robotBlockedBidId ? `/bids?tab=bid-board&bidId=${d.robotBlockedBidId}&robot=needs` : '/bids?tab=robot-board')
    case 'legal-review':
      return href(legalDeskHref({ account: d.legalReviewKey ?? null }))
    case 'legal-actions':
      return href(legalDeskHref({ view: 'actions' }))
    case 'legal-firm-activity':
      return href(legalDeskHref({ account: d.legalFirmActivityKey ?? null, tab: 'fees_steps' }))
    case 'd22-uncoded':
      return href('/bids?tab=pricing&d22audit=1')
    case 'lien-unconditional':
      return { kind: 'window', window: 'lien-unconditional' }
    case 'lien-waivers-to-sign':
      return { kind: 'window', window: 'lien-waivers-to-sign' }
    case 'demand-deadline':
      return href(d.demandDeadlineJobId ? lienWindowHref(d.demandDeadlineJobId, 'demand') : STAGES)
    case 'lien-notice-batch':
      return href(d.lienBatchGcId ? `/jobs?tab=stages&gcnotice=${encodeURIComponent(d.lienBatchGcId)}` : LIEN_DESK)
    case 'lien-notice-sign':
    case 'docsmit-credit':
      return href(lienDeskHref({ kind: 'notice', pile: 'ready' }))
    case 'lien-window-missed':
      return href(lienDeskHref({ kind: 'notice', pile: 'missed' }))
    case 'lien-notice-approve':
      // The leader's card (v2.7435) hands the press its own notice; the line alone opens the pile.
      return href(item.openHref ?? lienDeskHref({ kind: 'notice', pile: 'awaiting' }))
    case 'lien-notice-draft':
      return href(LIEN_DESK)
    case 'lien-file-window':
      return href(lienDeskHref({ kind: 'affidavit' }))
    case 'lien-suit-year':
      return href(lienDeskHref({ kind: 'timeline' }))
    case 'lien-tracking-owed':
      return href(lienDeskHref({ kind: 'notice', pile: 'sent' }))
    case 'owner-records-signed':
      return href(d.ownerRecordsJobId ? lienDeskHref({ records: { jobId: d.ownerRecordsJobId } }) : LIEN_DESK)
    case 'lien-serve-copy':
      return href(d.lienServeFirstJobId ? lienWindowHref(d.lienServeFirstJobId, 'affidavit') : STAGES)
    case 'hours-approvals':
      // On Quickfill the People Hours station on the same page carries the approvals (punch list #146, the owner's call 1).
      return host === 'quickfill' ? { kind: 'station', station: 'people-hours-new', href: '/people?tab=hours&approvals=1' } : href('/people?tab=hours&approvals=1')
    case 'typed-hours':
      return href('/people?tab=hours&approvals=1&typed=1')
    case 'bulk-hours': {
      const t = d.bulkHoursTypist
      return href(`/people?tab=hours&approvals=1&typed=1${t ? `&typist=${encodeURIComponent(t.actorId)}&typistName=${encodeURIComponent(t.actorName)}` : ''}`)
    }
    case 'label-approvals':
      return href('/banking?tab=accounting')
    case 'dispatch-requests-aged':
      return { kind: 'station', station: 'dispatch-inbox', href: '/dispatch-mode/inbox' }
    case 'customer-waiting':
      return { kind: 'station', station: 'dispatch-inbox', href: d.customerWaitingInboxHref ?? '/dispatch-mode/inbox' }
    case 'hr-reports-pending':
      return href('/people?tab=hr')
    case 'away-back-day':
      // The desk with the Bring back window already up (the deep link's `flow`, v2.6590); the archived list when none is known.
      return href(d.awayBackFirstUserId ? `/people?tab=users&person=u:${d.awayBackFirstUserId}&flow=bring_back` : '/people?tab=users&archived=1')
  }
}

export function needsYouSecondaryDoor(item: Pick<NeedsYouItem, 'key'>, key: string): NeedsYouSecondaryDoor {
  const action = key === 'snooze' ? 'snooze' : key === 'dismiss' ? 'dismiss' : null
  if (item.key === 'bulk-delete' || item.key === 'bulk-hours' || item.key === 'claim-dev' || item.key === 'robot-backlog' || item.key === 'robot-asleep') {
    return action ? { kind: 'nudge', nudge: item.key, action } : null
  }
  if (item.key === 'held-checks') return key === 'held-see' ? { kind: 'held-check', act: 'see' } : key === 'held-else' ? { kind: 'held-check', act: 'else' } : null
  if (item.key === 'lien-notice-draft' && key === 'missed') return { kind: 'href', href: lienDeskHref({ kind: 'notice', pile: 'missed' }) }
  // The late-notice line (v2.7273) opens the same Missed lens: the desk drafts the late notice from the closed month's row.
  if (item.key === 'lien-notice-draft' && key === 'late-notice') return { kind: 'href', href: lienDeskHref({ kind: 'notice', pile: 'missed' }) }
  // Letter two is sent from a notice's Sent row (v2.4561).
  if (item.key === 'lien-notice-draft' && key === 'letter-two') return { kind: 'href', href: lienDeskHref({ kind: 'notice', pile: 'sent' }) }
  return null
}
