import { describe, expect, it } from 'vitest'
import {
  CUSTOMER_MESSAGES_HREF,
  CUSTOMER_MESSAGES_LINE_ON,
  NEEDS_YOU_RANK,
  buildNeedsYouItems,
  customerMessagesLine,
  type NeedsYouInputs,
} from './dashboardNeedsYou'
import type { CustomerMessagesCounts } from './followUp/customerCounts'
import { plainWordsFailures } from './plainWords'

/**
 * The Customers line (residential build, R8 · 14): customers who need a reply, what we owe them, and senders to sort, as
 * one Needs you line. Its own file, as the GC projects line has: two cards' tests at the shared file's end conflict.
 */
function inputs(overrides: Partial<NeedsYouInputs> = {}): NeedsYouInputs {
  return {
    role: 'assistant',
    arBankUnallocatedCount: 0,
    arBankEnabled: false,
    tallyStaleUnlinkedCount: 0,
    tallyStaffStalePeopleCount: 0,
    tallyStaffStaleTxCount: 0,
    tallyStaffEligible: false,
    tallyMinAgeDays: 2,
    lostBidNudge: null,
    lostBidNudgeLoading: false,
    teamReviewsOverdue: [],
    teamReviewCadenceDays: 30,
    roadmapNudges: [],
    jobFollowupsEnabled: false,
    jobFollowupCount: 0,
    jobFollowupStageCounts: null,
    gcReviewEnabled: false,
    gcReviewStatus: null,
    gcReviewNudge: null,
    gcReviewIsWednesday: false,
    bulkDeleteAlerts: null,
    claimDevRefusedCount: null,
    claimDevLookbackDays: 7,
    robotAuditsEnabled: false,
    robotAuditsPending: 0,
    robotLockedShadows: null,
    d22UncodedEnabled: false,
    d22UncodedCount: 0,
    lienUnconditionalEnabled: false,
    lienUnconditionalOwed: null,
    lienWaiversToSignEnabled: false,
    lienWaiversToSign: null,
    demandDeadlineEnabled: false,
    demandDeadlineOverdue: null,
    lienWatchEnabled: false,
    lienWatch: null,
    hoursApprovalsEnabled: false,
    hoursApprovals: null,
    hoursApprovalsMinAgeDays: 3,
    labelApprovalsEnabled: false,
    labelApprovals: null,
    labelApprovalsMinAgeDays: 3,
    ...overrides,
  }
}

/** The mockup's card 14: 3 need a reply, 1 we owe, 2 to sort. */
const mockup: CustomerMessagesCounts = { needReply: 3, weOwe: 1, toSort: 2 }
const card = (over: Partial<NeedsYouInputs>) => buildNeedsYouItems(inputs({ customerMessagesEnabled: true, ...over })).find((i) => i.key === 'customer-messages')

describe('customer-messages (residential build, R8 · 14)', () => {
  it('is on now that Messages has its page (R2 PR 3b), so the Dashboard passes it enabled and it draws', () => {
    expect(CUSTOMER_MESSAGES_LINE_ON).toBe(true)
    expect(card({ customerMessagesEnabled: CUSTOMER_MESSAGES_LINE_ON, customerMessages: mockup })).toBeDefined()
  })

  it('with the switch off, the Dashboard passes it disabled and nothing draws', () => {
    expect(card({ customerMessagesEnabled: false, customerMessages: mockup })).toBeUndefined()
  })

  it('leads with replies and separates secondary work', () => {
    expect(card({ customerMessages: mockup })).toMatchObject({
      severity: 'amber',
      kicker: 'Customers',
      title: '3 customers need a reply',
      detail: '1 follow-up owed. 2 to sort by job or teammate.',
      figure: '3',
      actionLabel: 'Review messages',
    })
  })

  it('keeps the figure on the headline group, including when replies run out', () => {
    expect(customerMessagesLine({ needReply: 1, weOwe: 0, toSort: 0 })).toMatchObject({ title: '1 customer needs a reply', figure: '1' })
    expect(customerMessagesLine({ needReply: 0, weOwe: 2, toSort: 1 })).toMatchObject({ title: '2 customers need follow-up', figure: '2', detail: '1 to sort by job or teammate.' })
    expect(customerMessagesLine({ needReply: 0, weOwe: 0, toSort: 1 })).toMatchObject({ title: '1 customer to sort', figure: '1' })
    expect(customerMessagesLine({ needReply: 120, weOwe: 1, toSort: 0 })).toMatchObject({ title: '120 customers need a reply', figure: '99+' })
  })

  it('shows nothing when off, loading or with all three at zero', () => {
    expect(card({ customerMessagesEnabled: false, customerMessages: mockup })).toBeUndefined()
    expect(card({ customerMessages: null })).toBeUndefined()
    expect(card({ customerMessages: { needReply: 0, weOwe: 0, toSort: 0 } })).toBeUndefined()
  })

  it('sits beside the quiet jobs in the revenue chasing tier', () => {
    expect(NEEDS_YOU_RANK['customer-messages']).toBe(NEEDS_YOU_RANK['job-followups'])
  })

  it('opens Messages on its customers', () => {
    expect(CUSTOMER_MESSAGES_HREF).toBe('/messages?kind=customer')
  })

  it('passes the plain words rules', () => {
    const item = card({ customerMessages: mockup })!
    for (const words of [item.kicker, item.title, item.detail, item.actionLabel]) expect(plainWordsFailures(words)).toEqual([])
  })
})
