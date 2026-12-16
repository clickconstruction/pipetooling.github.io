import { describe, expect, it } from 'vitest'
import { NEEDS_YOU_RANK } from './dashboardNeedsYou'
import { needsYouDoor, needsYouSecondaryDoor, type NeedsYouDoorData } from './needsYouDoors'

const base: NeedsYouDoorData = { role: 'assistant' }
const keys = Object.keys(NEEDS_YOU_RANK) as Array<keyof typeof NEEDS_YOU_RANK>

describe('needsYouDoor · one table for both hosts (punch list #146)', () => {
  it('answers for every key the rank table knows, on both hosts', () => {
    for (const key of keys) {
      for (const host of ['dashboard', 'quickfill'] as const) {
        const door = needsYouDoor({ key }, base, host)
        expect(door, `${key} on ${host}`).toBeTruthy()
        if (door.kind === 'href') expect(door.href.startsWith('/')).toBe(true)
      }
    }
  })

  it('opens the assigned Astra request on the Robot Board', () => {
    expect(needsYouDoor({ key: 'astra-review' }, { ...base, astraBidId: 'b-10' }, 'dashboard')).toEqual({ kind: 'href', href: '/bids?tab=robot-board&astra=b-10' })
    expect(needsYouDoor({ key: 'astra-review' }, base, 'quickfill')).toEqual({ kind: 'href', href: '/bids?tab=robot-board' })
  })

  it('the robot’s fixtures that wait open the bid on Counts, where the check is', () => {
    expect(needsYouDoor({ key: 'robot-fixtures-wait' }, { ...base, robotFixturesWaitBidId: 'b-9001' }, 'dashboard')).toEqual({ kind: 'href', href: '/bids?tab=counts&bidId=b-9001' })
    expect(needsYouDoor({ key: 'robot-fixtures-wait' }, base, 'quickfill')).toEqual({ kind: 'href', href: '/bids?tab=bid-board' })
  })

  it('the six windows open in place on both hosts', () => {
    for (const key of ['ar-deposits', 'tally-team', 'lien-unconditional', 'lien-waivers-to-sign', 'todays-sends', 'statement-round'] as const) {
      expect(needsYouDoor({ key }, base, 'dashboard')).toEqual({ kind: 'window', window: key })
      expect(needsYouDoor({ key }, base, 'quickfill')).toEqual({ kind: 'window', window: key })
    }
  })

  it('the clock sessions land on People → Hours from the Dashboard and on the People Hours station from Quickfill', () => {
    expect(needsYouDoor({ key: 'hours-approvals' }, base, 'dashboard')).toEqual({ kind: 'href', href: '/people?tab=hours&approvals=1' })
    expect(needsYouDoor({ key: 'hours-approvals' }, base, 'quickfill')).toEqual({ kind: 'station', station: 'people-hours-new', href: '/people?tab=hours&approvals=1' })
    expect(needsYouDoor({ key: 'typed-hours' }, base, 'quickfill')).toEqual({ kind: 'href', href: '/people?tab=hours&approvals=1&typed=1' })
  })

  it('the dispatch lines are the inbox station, with the viewer’s inbox as the fallback', () => {
    expect(needsYouDoor({ key: 'dispatch-requests-aged' }, base, 'quickfill')).toEqual({ kind: 'station', station: 'dispatch-inbox', href: '/dispatch-mode/inbox' })
    expect(needsYouDoor({ key: 'customer-waiting' }, { ...base, customerWaitingInboxHref: '/bids?tab=inbox' }, 'dashboard')).toEqual({ kind: 'station', station: 'dispatch-inbox', href: '/bids?tab=inbox' })
  })

  it('a returned check opens its case in place, the list with several, Edit Job before the cases load (v2.6096)', () => {
    expect(needsYouDoor({ key: 'returned-check' }, { ...base, returnedCheckIds: ['tx-1'] }, 'quickfill')).toEqual({ kind: 'window', window: 'returned-check', depositId: 'tx-1' })
    expect(needsYouDoor({ key: 'returned-check' }, { ...base, returnedCheckIds: ['tx-1', 'tx-2'] }, 'dashboard')).toEqual({ kind: 'window', window: 'returned-check', depositId: null })
    expect(needsYouDoor({ key: 'returned-check' }, { ...base, returnedCheckIds: [], returnedCheckFirstJobId: 'j-9' }, 'quickfill')).toEqual({ kind: 'href', href: '/jobs?tab=stages&edit=j-9&editFocus=payments' })
  })

  it('the two Legal desk lines open the desk\u2019s page on the account, the firm\u2019s acts on the firm tab (punch list #182)', () => {
    expect(needsYouDoor({ key: 'legal-review' }, { ...base, legalReviewKey: 'c:abc' }, 'dashboard')).toEqual({ kind: 'href', href: '/legal-desk?account=c%3Aabc' })
    expect(needsYouDoor({ key: 'legal-review' }, base, 'dashboard')).toEqual({ kind: 'href', href: '/legal-desk' })
    expect(needsYouDoor({ key: 'legal-firm-activity' }, { ...base, legalFirmActivityKey: 'c:abc' }, 'quickfill')).toEqual({ kind: 'href', href: '/legal-desk?account=c%3Aabc&tab=firm' })
    expect(needsYouDoor({ key: 'legal-actions' }, base, 'dashboard')).toEqual({ kind: 'href', href: '/legal-desk?view=actions' })
    expect(needsYouDoor({ key: 'legal-firm-activity' }, base, 'dashboard')).toEqual({ kind: 'href', href: '/legal-desk?tab=firm' })
  })

  it('a test report asks for the modal with the first draft, the Stages board behind it', () => {
    expect(needsYouDoor({ key: 'test-reports-ready' }, { ...base, testReportFirst: { jobId: 'j-1', reportId: 'r-1' } }, 'quickfill')).toEqual({ kind: 'test-report', first: { jobId: 'j-1', reportId: 'r-1' }, href: '/jobs?tab=stages' })
  })

  it('materials on site (punch list #209, v2.6728): the desk, or the one job’s page when it holds every box due or every shortfall', () => {
    expect(needsYouDoor({ key: 'materials-count-due' }, base, 'dashboard')).toEqual({ kind: 'href', href: '/jobs?tab=materials' })
    expect(needsYouDoor({ key: 'materials-count-due' }, { ...base, materialsStaleJobId: 'j-7' }, 'quickfill')).toEqual({ kind: 'href', href: '/jobs?tab=materials&job=j-7' })
    expect(needsYouDoor({ key: 'materials-missing-week' }, { ...base, materialsMissingJobId: 'j-7' }, 'dashboard')).toEqual({ kind: 'href', href: '/jobs?tab=materials&job=j-7' })
    expect(needsYouDoor({ key: 'materials-missing-week' }, { ...base, materialsStaleJobId: 'j-7' }, 'dashboard')).toEqual({ kind: 'href', href: '/jobs?tab=materials' })
  })

  it('the first row of a pile is the landing where one is known', () => {
    expect(needsYouDoor({ key: 'paid-claims-stale' }, { role: 'estimator', staleClaimsFirstBidId: 'b-1' }, 'dashboard')).toEqual({ kind: 'href', href: '/bids?tab=bid-board&bidId=b-1' })
    expect(needsYouDoor({ key: 'paid-claims-stale' }, { role: 'assistant', staleClaimsFirstBidId: 'b-1' }, 'dashboard')).toEqual({ kind: 'href', href: '/jobs?tab=stages' })
    expect(needsYouDoor({ key: 'submittal-sent-back' }, { ...base, submittalFirstBidId: { 'submittal-sent-back': 'b 2' } }, 'dashboard')).toEqual({ kind: 'href', href: '/bids?tab=submittals&bidId=b%202' })
    expect(needsYouDoor({ key: 'team-reviews' }, { ...base, teamReviewFirstId: 'u-1' }, 'dashboard')).toEqual({ kind: 'href', href: '/prospects?tab=team&stage=review&rate=u-1' })
    expect(needsYouDoor({ key: 'lien-notice-batch' }, { ...base, lienBatchGcId: 'gc-1' }, 'quickfill')).toEqual({ kind: 'href', href: '/jobs?tab=stages&gcnotice=gc-1' })
    expect(needsYouDoor({ key: 'lien-notice-batch' }, base, 'quickfill')).toEqual({ kind: 'href', href: '/lien-desk' })
    // The leader's lien card (v2.7435): a press opens its own notice; the line alone opens the pile.
    expect(needsYouDoor({ key: 'lien-notice-approve' }, base, 'dashboard')).toEqual({ kind: 'href', href: '/lien-desk?tab=notices&pile=awaiting' })
    expect(needsYouDoor({ key: 'lien-notice-approve', openHref: '/lien-desk?tab=notices&job=j1&pile=awaiting' }, base, 'quickfill')).toEqual({ kind: 'href', href: '/lien-desk?tab=notices&job=j1&pile=awaiting' })
    expect(needsYouDoor({ key: 'bulk-hours' }, { ...base, bulkHoursTypist: { actorId: 'u-2', actorName: 'Rosa M' } }, 'dashboard')).toEqual({ kind: 'href', href: '/people?tab=hours&approvals=1&typed=1&typist=u-2&typistName=Rosa%20M' })
  })

  it('secondary links: snooze and dismiss go to the line’s nudge, the lien desk links to the pile', () => {
    expect(needsYouSecondaryDoor({ key: 'bulk-delete' }, 'snooze')).toEqual({ kind: 'nudge', nudge: 'bulk-delete', action: 'snooze' })
    expect(needsYouSecondaryDoor({ key: 'robot-asleep' }, 'dismiss')).toEqual({ kind: 'nudge', nudge: 'robot-asleep', action: 'dismiss' })
    expect(needsYouSecondaryDoor({ key: 'lien-notice-draft' }, 'missed')).toEqual({ kind: 'href', href: '/lien-desk?tab=notices&pile=missed' })
    // The late-notice line (v2.7273) opens the same lens: the desk drafts the late notice from the closed month's row.
    expect(needsYouSecondaryDoor({ key: 'lien-notice-draft' }, 'late-notice')).toEqual({ kind: 'href', href: '/lien-desk?tab=notices&pile=missed' })
    expect(needsYouSecondaryDoor({ key: 'lien-notice-draft' }, 'letter-two')).toEqual({ kind: 'href', href: '/lien-desk?tab=notices&pile=sent' })
    expect(needsYouSecondaryDoor({ key: 'lien-notice-draft' }, 'snooze')).toBeNull()
    expect(needsYouSecondaryDoor({ key: 'tally-self' }, 'snooze')).toBeNull()
  })

  it('receipts-to-chase opens the Team queue on both hosts (punch list #299)', () => {
    expect(needsYouDoor({ key: 'receipts-to-chase' }, { role: 'assistant' }, 'dashboard')).toEqual({ kind: 'href', href: '/tally?tab=transactions' })
    expect(needsYouDoor({ key: 'receipts-to-chase' }, { role: 'assistant' }, 'quickfill')).toEqual({ kind: 'href', href: '/tally?tab=transactions' })
  })

  it('in-kind-credit-due opens the oldest month on the customer’s page, and the customers list when the customer is gone (punch list #301)', () => {
    const first = { customerId: 'c1', arrangementId: 'a1', month: '2026-11-01' }
    expect(needsYouDoor({ key: 'in-kind-credit-due' }, { role: 'dev', inKindCreditFirst: first }, 'dashboard')).toEqual({ kind: 'href', href: '/customers/c1?inKind=a1&month=2026-11-01' })
    expect(needsYouDoor({ key: 'in-kind-credit-due' }, { role: 'dev', inKindCreditFirst: { ...first, customerId: null } }, 'dashboard')).toEqual({ kind: 'href', href: '/customers' })
    expect(needsYouDoor({ key: 'in-kind-credit-due' }, { role: 'dev' }, 'dashboard')).toEqual({ kind: 'href', href: '/customers' })
  })

  it('loads-to-call opens Materials → Deliveries on both hosts (punch list #502)', () => {
    expect(needsYouDoor({ key: 'loads-to-call' }, { role: 'assistant' }, 'dashboard')).toEqual({ kind: 'href', href: '/materials?tab=deliveries' })
    expect(needsYouDoor({ key: 'loads-to-call' }, { role: 'assistant' }, 'quickfill')).toEqual({ kind: 'href', href: '/materials?tab=deliveries' })
  })

  it('stages-done-not-billed opens the first stage’s job in the Pipeline, and the Pipeline when there is none (punch list #397, PR 7)', () => {
    expect(needsYouDoor({ key: 'stages-done-not-billed' }, { role: 'assistant', stagesDoneFirstJobId: 'j1' }, 'dashboard')).toEqual({ kind: 'href', href: '/jobs?tab=stages&jobDetail=j1' })
    expect(needsYouDoor({ key: 'stages-done-not-billed' }, { role: 'assistant', stagesDoneFirstJobId: 'j1' }, 'quickfill')).toEqual({ kind: 'href', href: '/jobs?tab=stages&jobDetail=j1' })
    expect(needsYouDoor({ key: 'stages-done-not-billed' }, { role: 'assistant' }, 'dashboard')).toEqual({ kind: 'href', href: '/jobs?tab=stages' })
  })

  it('gc-picks-unread opens the builder on its Share side, and the Document builder tab when no builder is known (punch list #404, step 10)', () => {
    expect(needsYouDoor({ key: 'gc-picks-unread' }, { role: 'dev', gcPicksFirstBuilderId: 'sub-nda' }, 'dashboard')).toEqual({ kind: 'href', href: '/documents?tab=builder&builder=sub-nda&side=share' })
    expect(needsYouDoor({ key: 'gc-picks-unread' }, { role: 'dev', gcPicksFirstBuilderId: 'sub-nda' }, 'quickfill')).toEqual({ kind: 'href', href: '/documents?tab=builder&builder=sub-nda&side=share' })
    expect(needsYouDoor({ key: 'gc-picks-unread' }, { role: 'dev' }, 'dashboard')).toEqual({ kind: 'href', href: '/documents?tab=builder' })
  })

  it('job-paper-proposals opens the first proposal’s job on Documents, and the Pipeline when there is none (punch list #389, step 6)', () => {
    expect(needsYouDoor({ key: 'job-paper-proposals' }, { role: 'assistant', paperProposalFirstJobId: 'j1' }, 'dashboard')).toEqual({ kind: 'href', href: '/jobs?tab=stages&jobDetail=j1&jobTab=documents' })
    expect(needsYouDoor({ key: 'job-paper-proposals' }, { role: 'assistant', paperProposalFirstJobId: 'j1' }, 'quickfill')).toEqual({ kind: 'href', href: '/jobs?tab=stages&jobDetail=j1&jobTab=documents' })
    expect(needsYouDoor({ key: 'job-paper-proposals' }, { role: 'assistant' }, 'dashboard')).toEqual({ kind: 'href', href: '/jobs?tab=stages' })
  })
})
