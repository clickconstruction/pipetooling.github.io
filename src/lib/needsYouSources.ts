import type { UserRole } from '../types/userRole'
import { isAssistantLike } from './subcontractorLikeRole'
import { canTagInJobNotes } from './jobs/noteTags'
import { canAccessBanking } from './bankingAccess'
import { canWorkRobotAudits } from './bids/bidAudits'
import { canOpenGcProjects, canSeeGcMoney } from './gc/access'
import { canUseDocumentBuilder } from './documentBuilder/access'
import { canActOnAgreements } from './documents/agreementsLedger'
import { canRoleSeeArBankUnallocatedDashboardBanner } from './arBankUnallocatedRoles'

/**
 * Which Needs You sources a host reads for a role (v2.5771, punch list #146).
 *
 * `buildNeedsYouItems` is one builder with two hosts, the Dashboard card and Quickfill's
 * Needs you station. Until v2.5771 each host wired its own hooks and passed its own flags,
 * and the Quickfill host fell 24 sources behind the Dashboard's: nine office lines an
 * assistant works never reached the page the office works from. This table is the one home
 * of every source's gate, read by `useNeedsYouInputs` for both hosts, and
 * `needsYouSources.test.ts` holds the rule: a source the Dashboard enables for an office
 * role, Quickfill enables too, unless this file names the station that carries it or the
 * reason it is held back.
 */
export type NeedsYouHost = 'dashboard' | 'quickfill'

export type NeedsYouSource =
  | 'tally'
  | 'tallyStaff'
  | 'arBank'
  // A check at the bank to hold for its bills, or one the bank has answered (punch list #437, piece 3), the office's.
  | 'heldChecks'
  | 'lostBids'
  | 'bidFollowups'
  | 'staleClaims'
  | 'myMoney'
  | 'teamReviews'
  | 'roadmap'
  | 'gcReview'
  | 'statementRound'
  | 'bulkDelete'
  | 'bulkHours'
  | 'claimDev'
  | 'robotAudits'
  | 'robotBlocked'
  // The robot's fixtures on a bid of hers set Beside me, found and not yet checked (punch list #468, step 3).
  | 'robotFixturesWait'
  | 'd22'
  | 'hoursApprovals'
  | 'hrReports'
  | 'labelApprovals'
  | 'lien'
  | 'lienWaiversToSign'
  | 'contracts'
  | 'unpricedWorkOrders'
  | 'jobKindGaps'
  | 'inKindCredits'
  | 'baselineGaps'
  // A stage the crew put at 100% that sits on no bill (punch list #397, PR 7), the office's.
  | 'stagesDone'
  // What customers owe us before a stage starts (punch list #382, PR 6), the office's.
  | 'startAnswersOwed'
  // A load whose day passed, or one due today that holds work about to start (punch list #502), the office's.
  | 'loadsToCall'
  // The card charges waiting on a receipt the text cannot get (punch list #299, the step after PR 2), the office's.
  | 'receiptChases'
  | 'lineBudgetsReview'
  // Materials on site (punch list #209, v2.6728): the boxes due a count and the week's shortfalls, the office's.
  | 'materialsOnSite'
  | 'jobFollowups'
  | 'staleOpen'
  | 'capacityUnder'
  | 'jobAccountGaps'
  | 'supplyMoveWindow'
  // Supply house payments that still need how they were paid (v2.7469): the office's.
  | 'supplyPaymentsToFinish'
  | 'vehicleRecordGaps'
  | 'priceMatrix'
  // The Permits skim (punch list #302): permits waiting on a keep or a pass, the researchers'.
  | 'permitSkim'
  // Looks like a customer (punch list #307): names on permits that may be one of our customers, the researchers'.
  | 'lookAlikes'
  | 'gcFollowUp'
  // An unsigned change order about to stop a crew (punch list #507, decision 7): the GC money team's.
  | 'gcHoldsStopCrew'
  | 'contractClauses'
  | 'robotBacklog'
  | 'robotSilence'
  | 'legalReview'
  | 'legalFirmActivity'
  | 'testReports'
  | 'bankReturned'
  | 'submittals'
  | 'customerWaiting'
  | 'dispatchAged'
  | 'whileOff'
  // The day back (punch list #256 PR 9, v2.6590): an Away note's countdown has ended and the office asked to be told.
  | 'awayBackDay'
  // v2.6098 (punch list #178): the Customers line and Today's sends, sources of their own so the Messages station can carry them.
  | 'customerMessages'
  | 'todaysSends'
  // Tagged job notes (punch list #363): the job notes that tagged the viewer, whoever they are.
  | 'taggedNotes'
  // Papers before a job opens: the jobs that wait on the viewer's signature, whoever they are.
  | 'jobPapers'
  | 'signingCodeAfter'
  // A GC's proposal of stricter settings for a job's paper that waits on an answer (punch list #389, step 6), the office's.
  | 'jobPaperProposals'
  // The picks a GC sent from a walked builder that nobody has read (punch list #404, step 10), the Document builder's team's.
  | 'gcPicksUnread'

export const NEEDS_YOU_SOURCES: readonly NeedsYouSource[] = [
  'tally',
  'tallyStaff',
  'arBank',
  'heldChecks',
  'lostBids',
  'bidFollowups',
  'staleClaims',
  'myMoney',
  'teamReviews',
  'roadmap',
  'gcReview',
  'statementRound',
  'bulkDelete',
  'bulkHours',
  'claimDev',
  'robotAudits',
  'robotBlocked',
  'robotFixturesWait',
  'd22',
  'hoursApprovals',
  'hrReports',
  'labelApprovals',
  'lien',
  'lienWaiversToSign',
  'contracts',
  'unpricedWorkOrders',
  'jobKindGaps',
  'inKindCredits',
  'baselineGaps',
  'stagesDone',
  'startAnswersOwed',
  'loadsToCall',
  'receiptChases',
  'lineBudgetsReview',
  'materialsOnSite',
  'jobFollowups',
  'staleOpen',
  'capacityUnder',
  'jobAccountGaps',
  'supplyMoveWindow',
  'supplyPaymentsToFinish',
  'vehicleRecordGaps',
  'priceMatrix',
  'permitSkim',
  'lookAlikes',
  'gcFollowUp',
  'gcHoldsStopCrew',
  'contractClauses',
  'robotBacklog',
  'robotSilence',
  'legalReview',
  'legalFirmActivity',
  'testReports',
  'bankReturned',
  'submittals',
  'customerWaiting',
  'dispatchAged',
  'whileOff',
  'awayBackDay',
  'customerMessages',
  'todaysSends',
  'taggedNotes',
  'jobPapers',
  'signingCodeAfter',
  'jobPaperProposals',
  'gcPicksUnread',
]

/** The office set: the owner, the assistant and the controller. Most company lines are theirs. */
export function isNeedsYouOfficeRole(role: UserRole | null | undefined): boolean {
  return role === 'dev' || role === 'master_technician' || isAssistantLike(role)
}

/**
 * Sources Quickfill does not read because one of its own stations already carries the work.
 * The value is the station's id, so the test and the docs can name it.
 */
export const QUICKFILL_CARRIED_BY_STATION: Readonly<Partial<Record<NeedsYouSource, string>>> = {
  jobFollowups: 'job-followups',
  gcReview: 'gc-weekly-review',
  // v2.5841 (punch list #176, change 4): the People Hours station counts the same approvals queue and the Dispatch inbox
  // station is the same inbox; each counted twice in the round until then.
  hoursApprovals: 'people-hours-new',
  dispatchAged: 'dispatch-inbox',
  // v2.6093 (punch list #178, D's PR 4): the Job follow-ups station's Idle lane is the same idle queue, the Follow-ups
  // deck's card in place; the Dashboard keeps its line.
  staleOpen: 'job-followups',
  // v2.6098 (punch list #178, D's PR 7): the Messages station is Follow up's lanes with the Texts ledger folded in, so the
  // people waiting on us and the texts the morning run prepared are counted once in the round; the Dashboard keeps both lines.
  customerMessages: 'messages',
  todaysSends: 'messages',
}

/**
 * Sources held off Quickfill on purpose, each with the reason. The role may allow the work;
 * the reason says why the billing desk is not where it is done.
 */
export const QUICKFILL_HELD_BACK: Readonly<Partial<Record<NeedsYouSource, string>>> = {
  robotAudits: 'a takeoff judgement, the estimator’s; a fast fill-in would make it faster to get wrong',
  d22: 'the ledger-teaching roles pin Division 22 codes from the Pricing tab',
  submittals: 'the estimator builds Rev 1 from the picks; the office is told on the Dashboard',
  permitSkim: 'a judgement on what work to chase, made on the Permits tab with its pictures; the Dashboard carries the line',
  lookAlikes: 'a judgement on whose name is whose, made on Builders with each row’s reasons, and a read too heavy for a second host; the Dashboard carries the line',
}

/** Whether a role on a host reads a source. The role gates are the Dashboard host’s of v2.5759, moved here. */
export function needsYouSourceEnabled(source: NeedsYouSource, role: UserRole | null, host: NeedsYouHost): boolean {
  if (host === 'quickfill' && (source in QUICKFILL_CARRIED_BY_STATION || source in QUICKFILL_HELD_BACK)) return false
  const office = isNeedsYouOfficeRole(role)
  switch (source) {
    case 'tally':
      return role != null
    case 'tallyStaff':
    case 'statementRound':
    case 'hoursApprovals':
    case 'lien':
    case 'contracts':
    case 'unpricedWorkOrders':
    case 'jobKindGaps':
    case 'inKindCredits':
    case 'baselineGaps':
    case 'stagesDone':
    case 'loadsToCall':
    case 'jobPaperProposals':
    case 'startAnswersOwed':
    case 'receiptChases':
    case 'materialsOnSite':
    case 'jobFollowups':
    case 'staleOpen':
    case 'capacityUnder':
    case 'jobAccountGaps':
    case 'supplyMoveWindow':
    case 'supplyPaymentsToFinish':
    case 'legalFirmActivity':
    case 'testReports':
    case 'bankReturned':
    case 'heldChecks':
    case 'gcReview':
      return office
    case 'arBank':
      return canRoleSeeArBankUnallocatedDashboardBanner(role)
    case 'lostBids':
    case 'staleClaims':
      return office || role === 'estimator' || role === 'primary'
    case 'bidFollowups':
      return office || role === 'estimator'
    case 'myMoney':
      return role === 'estimator' || role === 'primary'
    case 'teamReviews':
    case 'roadmap':
    case 'bulkDelete':
    case 'bulkHours':
    case 'claimDev':
    case 'contractClauses':
    case 'customerWaiting':
    case 'dispatchAged':
      // The hook or the builder gates these itself (a reviewer, the dev, an approver, a group member).
      return role != null
    case 'whileOff':
      // While you were off (v2.6060, punch list #141 PR 4): the person's own held pushes, whoever they are.
      return role != null
    case 'taggedNotes':
      // Tagged job notes (punch list #363): every role the list of names can hold; a sub and an estimator are never tagged.
      return canTagInJobNotes(role)
    case 'jobPapers':
      // Papers before a job opens: everyone signs, the office too, so the line is anyone's who owes a paper.
      return role != null
    case 'signingCodeAfter':
      // What happened after a signing code ended (punch list #458, step 7b): the four roles that show one.
      return canActOnAgreements(role)
    case 'awayBackDay':
      // The day back (punch list #256 PR 9): the office set; `away_notes` reads empty for a master who is not pay-approved.
      return office
    case 'robotAudits':
    case 'robotBlocked':
    // The hook reads her own bids alone (`bids.estimator_id`), the person's answer of 2026-12-08.
    case 'robotFixturesWait':
      return canWorkRobotAudits(role)
    case 'd22':
      return role === 'dev' || role === 'estimator'
    case 'hrReports':
    case 'robotBacklog':
    case 'legalReview':
      return role === 'dev'
    case 'gcPicksUnread':
      // Whoever opens the Document builder tab: a dev alone today, as the picks' own policy has it.
      return canUseDocumentBuilder(role)
    case 'labelApprovals':
      return canAccessBanking(role)
    case 'lienWaiversToSign':
    case 'robotSilence':
    case 'lineBudgetsReview':
      return role === 'dev' || role === 'master_technician'
    case 'vehicleRecordGaps':
      return role === 'dev' || isAssistantLike(role)
    case 'priceMatrix':
    case 'submittals':
    case 'permitSkim':
    case 'lookAlikes':
      // The people who may research permits and answer on a name (`user_can_research_permits`).
      return office || role === 'estimator'
    case 'gcHoldsStopCrew':
      // The GC money team alone (pick 507-i): the Change orders window and both presses are theirs. The card's
      // decision 7 says the office: `canOpenGcProjects(role)` here is the one line that widens it.
      return canSeeGcMoney(role)
    case 'gcFollowUp':
    case 'customerMessages':
    case 'todaysSends':
      // The GC office team, as the lines were gated through `gcFollowUp` until v2.6098.
      return canOpenGcProjects(role)
  }
}

/** Every source's gate for a role on a host, as one record. */
export function needsYouSourceGates(role: UserRole | null, host: NeedsYouHost): Record<NeedsYouSource, boolean> {
  const out = {} as Record<NeedsYouSource, boolean>
  for (const s of NEEDS_YOU_SOURCES) out[s] = needsYouSourceEnabled(s, role, host)
  return out
}
