import { describe, expect, it } from 'vitest'
import { formatYmdMonthDay } from './jobs/billedExpectedPay'
import { NEEDS_YOU_RANK, buildNeedsYouItems, needsYouKind, rankNeedsYouItems, supplyMoveWindowSeverity, visibleNeedsYouItems, type NeedsYouInputs, type NeedsYouItem } from './dashboardNeedsYou'
import { SUPPLY_MOVE_WINDOW_CLOSE } from './ageState'
import type { BankReturnedPayments } from './jobs/bankReturnedDeposits'
import type { LienLeaderSignCard } from './jobs/lienLeaderSignCard'
import type { BulkHoursAlert } from './clock/bulkHoursAlert'
import { todayYmdInAppTz, ymdAddDays } from '../utils/dateUtils'

function inputs(overrides: Partial<NeedsYouInputs> = {}): NeedsYouInputs {
  return {
    role: 'dev',
    arBankUnallocatedCount: 0,
    arBankEnabled: true,
    tallyStaleUnlinkedCount: 0,
    tallyStaffStalePeopleCount: 0,
    tallyStaffStaleTxCount: 0,
    tallyStaffEligible: true,
    tallyMinAgeDays: 2,
    lostBidNudge: null,
    lostBidNudgeLoading: false,
    teamReviewsOverdue: [],
    teamReviewCadenceDays: 30,
    roadmapNudges: [],
    jobFollowupsEnabled: true,
    jobFollowupCount: 0,
    jobFollowupStageCounts: null,
    gcReviewEnabled: true,
    gcReviewStatus: null,
    gcReviewNudge: null,
    gcReviewIsWednesday: false,
    bulkDeleteAlerts: null,
    claimDevRefusedCount: null,
    claimDevLookbackDays: 7,
    robotAuditsEnabled: true,
    robotAuditsPending: 0,
    robotLockedShadows: null,
    d22UncodedEnabled: true,
    d22UncodedCount: 0,
    lienUnconditionalEnabled: true,
    lienUnconditionalOwed: null,
    lienWaiversToSignEnabled: true,
    lienWaiversToSign: null,
    demandDeadlineEnabled: true,
    demandDeadlineOverdue: null,
    lienWatchEnabled: true,
    lienWatch: null,
    hoursApprovalsEnabled: true,
    hoursApprovals: null,
    hoursApprovalsMinAgeDays: 3,
    labelApprovalsEnabled: true,
    labelApprovals: null,
    labelApprovalsMinAgeDays: 3,
    ...overrides,
  }
}

function typedBurst(over: Partial<BulkHoursAlert> = {}): BulkHoursAlert {
  return {
    actorId: 'u-taunya',
    actorName: 'Taunya',
    days: 8,
    people: 2,
    seconds: 257_400,
    waitingDays: 6,
    firstTypedAt: '2026-09-30T15:00:00.000Z',
    lastTypedAt: '2026-09-30T15:25:10.000Z',
    windowStart: '2026-09-30T15:00:00.000Z',
    windowEnd: '2026-09-30T16:00:00.000Z',
    peopleNames: ['Darren', 'Michael A'],
    firstWorkDate: '2026-09-21',
    lastWorkDate: '2026-09-25',
    ...over,
  }
}

function burst(over: Partial<{ actor_name: string; bundles: number; window_start: string }> = {}) {
  return {
    actor_id: 'a1',
    actor_name: 'Taunya',
    bundles: 7,
    row_count: 20,
    window_start: '2026-08-28T16:00:00Z',
    window_end: '2026-08-28T16:05:00Z',
    tables: ['jobs_ledger'],
    ...over,
  }
}

describe('legal reminders', () => {
  it('shows the current private count, escalates on the due date and clears when none remain', () => {
    const base = { count: 2, today: '2026-11-01', todayCount: 0, overdue: 0, unassigned: 1 }
    const nudge = (legalActions: NeedsYouInputs['legalActions']) =>
      buildNeedsYouItems(inputs({ legalActions })).find(i => i.key === 'legal-actions')
    expect(nudge(base)).toMatchObject({ severity: 'amber', figure: '2' })
    expect(nudge({ ...base, todayCount: 1 })?.severity).toBe('red')
    expect(nudge({ ...base, overdue: 1 })?.severity).toBe('red')
    expect(nudge({ ...base, count: 0, unassigned: 0 })).toBeUndefined()
    expect(nudge('unavailable')?.title).toBe('Check legal reminders')
  })
})

describe('customer waiting (v2.3248): tier 0, red while uncalled, amber once called', () => {
  it('names the lead and the wait; sorts first; quiet when disabled or null', () => {
    const on = buildNeedsYouItems(inputs({
      customerWaitingEnabled: true,
      customerWaiting: { count: 1, uncalled: 1, oldestMinutes: 14, leadName: 'Jane Doe' },
      dispatchAgedEnabled: true,
      dispatchAged: { count: 2, total: 5, oldestAgeDays: 4 },
      dispatchMinAgeDays: 3,
    }))
    expect(on[0]).toMatchObject({ key: 'customer-waiting', severity: 'red', kicker: 'Customer portal', figure: '1', actionLabel: 'Open the inbox', title: 'Jane Doe is waiting · 14 min' })
    const many = buildNeedsYouItems(inputs({ customerWaitingEnabled: true, customerWaiting: { count: 3, uncalled: 2, oldestMinutes: 75, leadName: 'Jane Doe' } }))
    expect(many.find((i) => i.key === 'customer-waiting')?.title).toBe('3 customers waiting · oldest 1 h 15 min')
    const called = buildNeedsYouItems(inputs({ customerWaitingEnabled: true, customerWaiting: { count: 1, uncalled: 0, oldestMinutes: 0, leadName: 'Jane Doe' } }))
    expect(called.find((i) => i.key === 'customer-waiting')).toMatchObject({ severity: 'amber', title: 'Jane Doe was called — request still open' })
    expect(buildNeedsYouItems(inputs({ customerWaitingEnabled: true, customerWaiting: null })).some((i) => i.key === 'customer-waiting')).toBe(false)
    expect(buildNeedsYouItems(inputs({ customerWaitingEnabled: false, customerWaiting: { count: 1, uncalled: 1, oldestMinutes: 5, leadName: 'X' } })).some((i) => i.key === 'customer-waiting')).toBe(false)
  })
})

describe('aging queues (journey-map #40): dispatch requests + HR reports', () => {
  it('dispatch: amber past the min age, red once the oldest passes the red line, quiet otherwise', () => {
    const on = buildNeedsYouItems(inputs({
      dispatchAgedEnabled: true,
      dispatchAged: { count: 2, total: 5, oldestAgeDays: 4 },
      dispatchMinAgeDays: 3,
      dispatchRedDays: 7,
    }))
    const item = on.find((i) => i.key === 'dispatch-requests-aged')
    expect(item).toMatchObject({ severity: 'amber', kicker: 'Dispatch inbox', figure: '2', actionLabel: 'Open Dispatch inbox' })
    expect(item?.title).toBe('2 dispatch requests have waited 3+ days')
    expect(item?.detail).toContain('the oldest asked 4 days ago')
    expect(item?.detail).toContain('(5 open in all)')

    const red = buildNeedsYouItems(inputs({ dispatchAgedEnabled: true, dispatchAged: { count: 1, total: 1, oldestAgeDays: 46 }, dispatchMinAgeDays: 3, dispatchRedDays: 7 }))
    expect(red.find((i) => i.key === 'dispatch-requests-aged')).toMatchObject({ severity: 'red', title: 'A dispatch request has waited 3+ days' })
    expect(red.find((i) => i.key === 'dispatch-requests-aged')?.detail).not.toContain('open in all')

    expect(buildNeedsYouItems(inputs({ dispatchAgedEnabled: true, dispatchAged: null })).some((i) => i.key === 'dispatch-requests-aged')).toBe(false)
    expect(buildNeedsYouItems(inputs({ dispatchAgedEnabled: false, dispatchAged: { count: 3, total: 3, oldestAgeDays: 40 } })).some((i) => i.key === 'dispatch-requests-aged')).toBe(false)
    expect(buildNeedsYouItems(inputs({ dispatchAged: { count: 3, total: 3, oldestAgeDays: 40 } })).some((i) => i.key === 'dispatch-requests-aged')).toBe(false)
  })

  it('hr reports: same shape, dev-gated by the caller, names the oldest', () => {
    const on = buildNeedsYouItems(inputs({ hrReportsEnabled: true, hrReportsAged: { count: 1, total: 2, oldestAgeDays: 11 }, hrReportsMinAgeDays: 3, hrReportsRedDays: 7 }))
    const item = on.find((i) => i.key === 'hr-reports-pending')
    expect(item).toMatchObject({ severity: 'red', kicker: 'HR reports', figure: '1', actionLabel: 'Open pending reports' })
    expect(item?.title).toBe('A field report has waited 3+ days to be filed')
    expect(item?.detail).toContain('the oldest 11 days ago (2 pending in all)')
    const amber = buildNeedsYouItems(inputs({ hrReportsEnabled: true, hrReportsAged: { count: 3, total: 3, oldestAgeDays: 4 }, hrReportsMinAgeDays: 3, hrReportsRedDays: 7 }))
    expect(amber.find((i) => i.key === 'hr-reports-pending')).toMatchObject({ severity: 'amber', title: '3 field reports have waited 3+ days to be filed' })
    expect(buildNeedsYouItems(inputs({ hrReportsEnabled: false, hrReportsAged: { count: 3, total: 3, oldestAgeDays: 40 } })).some((i) => i.key === 'hr-reports-pending')).toBe(false)
    expect(buildNeedsYouItems(inputs({ hrReportsEnabled: true, hrReportsAged: null })).some((i) => i.key === 'hr-reports-pending')).toBe(false)
  })

  it('hr reports: with no wait a report from the field shows the same day (punch list #410)', () => {
    const today = buildNeedsYouItems(inputs({ hrReportsEnabled: true, hrReportsAged: { count: 1, total: 1, oldestAgeDays: 0 }, hrReportsMinAgeDays: 0, hrReportsRedDays: 7 }))
    const item = today.find((i) => i.key === 'hr-reports-pending')
    expect(item).toMatchObject({ severity: 'amber', title: 'A field report waits to be filed', figure: '1' })
    expect(item?.detail).toContain('the oldest today.')
    const more = buildNeedsYouItems(inputs({ hrReportsEnabled: true, hrReportsAged: { count: 3, total: 3, oldestAgeDays: 2 }, hrReportsMinAgeDays: 0, hrReportsRedDays: 7 }))
    expect(more.find((i) => i.key === 'hr-reports-pending')).toMatchObject({ title: '3 field reports wait to be filed' })
    expect(more.find((i) => i.key === 'hr-reports-pending')?.detail).toContain('the oldest 2 days ago.')
  })

  it('ranks: dispatch sits with the revenue-chasing tier, HR reports with people/planning', () => {
    const items = buildNeedsYouItems(inputs({
      dispatchAgedEnabled: true,
      dispatchAged: { count: 1, total: 1, oldestAgeDays: 4 },
      dispatchMinAgeDays: 3,
      hrReportsEnabled: true,
      hrReportsAged: { count: 9, total: 9, oldestAgeDays: 4 },
      hrReportsMinAgeDays: 3,
      lostBidNudge: { count: 50, value: 0 },
    }))
    expect(items.map((i) => i.key)).toEqual(['dispatch-requests-aged', 'hr-reports-pending', 'lost-bids'])
  })
})

describe('capacity under 60% three weeks running (Job Summary follow-up 3)', () => {
  const streak = {
    weeks: [
      { weekStartYmd: '2026-08-24', utilizationPct: 48.2, fieldHours: 38.6, availableHours: 80 },
      { weekStartYmd: '2026-08-31', utilizationPct: 52.4, fieldHours: 41.9, availableHours: 80 },
      { weekStartYmd: '2026-09-07', utilizationPct: 41, fieldHours: 32.8, availableHours: 80 },
    ],
    fieldHours: 113.3,
    availableHours: 240,
    thresholdPct: 60,
    source: 'roster' as const,
    crewNow: 2,
  }
  it('names the three weeks with their numbers, the hours behind them, and opens Capacity', () => {
    const item = buildNeedsYouItems(inputs({ capacityUnderEnabled: true, capacityUnder: streak })).find((i) => i.key === 'capacity-under')
    expect(item).toMatchObject({ severity: 'amber', kicker: 'Capacity', figure: '41%', actionLabel: 'Open Capacity' })
    expect(item?.title).toBe('Field capacity has run under 60% three weeks running')
    expect(item?.detail).toContain('48% · 52% · 41% for the weeks of Aug 24, Aug 31 and Sep 7')
    expect(item?.detail).toContain('113 of 240 available field hours, against a field roster of 2')
    expect(NEEDS_YOU_RANK['capacity-under']).toBe(50)
  })
  it('says when the crew was estimated from who clocked in; quiet while loading, with no streak, or off', () => {
    const clocked = buildNeedsYouItems(inputs({ capacityUnderEnabled: true, capacityUnder: { ...streak, source: 'clocked' } })).find((i) => i.key === 'capacity-under')
    expect(clocked?.detail).toContain('against who clocked in, since the roster could not be read')
    expect(buildNeedsYouItems(inputs({ capacityUnderEnabled: true, capacityUnder: null })).some((i) => i.key === 'capacity-under')).toBe(false)
    expect(buildNeedsYouItems(inputs({ capacityUnderEnabled: true })).some((i) => i.key === 'capacity-under')).toBe(false)
    expect(buildNeedsYouItems(inputs({ capacityUnderEnabled: false, capacityUnder: streak })).some((i) => i.key === 'capacity-under')).toBe(false)
  })
})

describe('jobs stale open (v2.2825)', () => {
  it('names the pile, the money, and how many are the reader’s own; quiet while loading or off', () => {
    const on = buildNeedsYouItems(inputs({ staleOpenEnabled: true, staleOpen: { count: 25, total: 343162, mine: 3, minIdleDays: 21 } }))
    const item = on.find((i) => i.key === 'jobs-stale-open')
    expect(item).toMatchObject({ severity: 'amber', kicker: 'Jobs', figure: '25', actionLabel: 'Review them' })
    expect(item?.title).toBe('25 open jobs have sat idle 21+ days')
    expect(item?.detail).toContain('$343,162 of contract')
    expect(item?.detail).toContain('3 are yours')
    expect(item?.detail).toContain('Each card says what the job needs')
    expect(buildNeedsYouItems(inputs({ staleOpenEnabled: true, staleOpen: { count: 1, total: 900, mine: 1, minIdleDays: 21 } })).find((i) => i.key === 'jobs-stale-open')?.title).toBe('An open job has sat idle 21+ days')
    expect(buildNeedsYouItems(inputs({ staleOpenEnabled: true, staleOpen: null })).some((i) => i.key === 'jobs-stale-open')).toBe(false)
    expect(buildNeedsYouItems(inputs({ staleOpenEnabled: false, staleOpen: { count: 5, total: 1, mine: 0, minIdleDays: 21 } })).some((i) => i.key === 'jobs-stale-open')).toBe(false)
  })
})

describe('buildNeedsYouItems', () => {
  it('unpriced work-order drafts (v2.2829): one item, names the subs, gated by the flag', () => {
    const one = buildNeedsYouItems(inputs({ unpricedWorkOrdersEnabled: true, unpricedWorkOrders: { count: 1, subNames: ['Rudy'], oldestDays: 2 } }))
    expect(one.map((i) => i.key)).toEqual(['work-orders-unpriced'])
    expect(one[0]!.title).toBe('A sub work order is waiting for a price')
    expect(one[0]!.detail).toContain('for Rudy')
    expect(one[0]!.detail).toContain('2 days ago')
    expect(one[0]!.actionLabel).toBe('Price it')
    const many = buildNeedsYouItems(inputs({ unpricedWorkOrdersEnabled: true, unpricedWorkOrders: { count: 4, subNames: ['A', 'B', 'C', 'D'], oldestDays: 0 } }))
    expect(many[0]!.title).toBe('4 sub work orders are waiting for a price')
    expect(many[0]!.detail).toContain('for A, B and 2 more')
    expect(many[0]!.figure).toBe('4')
    expect(buildNeedsYouItems(inputs({ unpricedWorkOrdersEnabled: false, unpricedWorkOrders: { count: 3, subNames: [], oldestDays: null } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ unpricedWorkOrdersEnabled: true, unpricedWorkOrders: null }))).toEqual([])
  })

  it("the owner's weekly review of the assumed lines (punch list #234 PR 1c): one gray line with the money, gated by the flag", () => {
    const one = buildNeedsYouItems(inputs({ lineBudgetsReviewEnabled: true, lineBudgetsReview: { lines: 4, projects: 2, assumedUsd: 9_400, totalUsd: 168_000 } }))
    expect(one.map((i) => i.key)).toEqual(['line-budgets-review'])
    expect(one[0]).toMatchObject({ severity: 'gray', title: '4 assumed lines on 2 projects awarded this week', detail: '$9,400 of $168,000 on the company split. Looks right stamps them with your name and leaves them assumed. Tune opens the job.', figure: '4', actionLabel: 'Review' })
    expect(buildNeedsYouItems(inputs({ lineBudgetsReviewEnabled: true, lineBudgetsReview: { lines: 1, projects: 1, assumedUsd: 500, totalUsd: 500 } }))[0]!.title).toBe('1 assumed line on 1 project awarded this week')
    expect(NEEDS_YOU_RANK['line-budgets-review']).toBe(40)
    expect(buildNeedsYouItems(inputs({ lineBudgetsReviewEnabled: false, lineBudgetsReview: { lines: 4, projects: 2, assumedUsd: 1, totalUsd: 1 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ lineBudgetsReviewEnabled: true, lineBudgetsReview: { lines: 0, projects: 0, assumedUsd: 0, totalUsd: 0 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ lineBudgetsReviewEnabled: true, lineBudgetsReview: null }))).toEqual([])
  })

  it('materials on site (punch list #209, v2.6728): the week’s shortfalls with the money, the boxes due a count, gated by the flag', () => {
    const both = buildNeedsYouItems(inputs({ materialsOnSiteEnabled: true, materialsOnSite: { staleBoxes: 12, staleJobs: 3, missingLines: 3, missingMoneyWeek: 1_240, missingJobs: 2 } }))
    expect(both.map((i) => i.key)).toEqual(['materials-missing-week', 'materials-count-due'])
    expect(both[0]).toMatchObject({ severity: 'amber', kicker: 'Materials on site', title: '$1,240 of material walked away this week', figure: '$1,240', actionLabel: 'Open the desk' })
    expect(both[0]!.detail).toBe("3 lines on 2 jobs: a count under what the ledger expected, or a Can't find press on the phone. The money is the parts book's price. The desk sorts the jobs losing money to the top, and the job page says who last touched the box.")
    expect(both[1]).toMatchObject({ severity: 'gray', kicker: 'Materials on site', title: '12 boxes on 3 jobs not counted in 14 days', figure: '12', actionLabel: 'Open the desk' })
    expect(NEEDS_YOU_RANK['materials-missing-week']).toBe(40)
    expect(NEEDS_YOU_RANK['materials-count-due']).toBe(60)
    // One job, one line, no price: the line counts the lines and opens the job.
    const one = buildNeedsYouItems(inputs({ materialsOnSiteEnabled: true, materialsOnSite: { staleBoxes: 1, staleJobs: 1, missingLines: 1, missingMoneyWeek: 0, missingJobs: 1 } }))
    expect(one[0]).toMatchObject({ key: 'materials-missing-week', title: '1 line of material came up short this week', figure: '1', actionLabel: 'Open the job' })
    expect(one[0]!.detail).toContain('Nothing short has a price yet.')
    expect(one[1]).toMatchObject({ key: 'materials-count-due', title: 'A box on one job has not been counted in 14 days', actionLabel: 'Open the job' })
    // Each fact alone, and quiet when off, null or empty.
    expect(buildNeedsYouItems(inputs({ materialsOnSiteEnabled: true, materialsOnSite: { staleBoxes: 0, staleJobs: 0, missingLines: 2, missingMoneyWeek: 80, missingJobs: 1 } })).map((i) => i.key)).toEqual(['materials-missing-week'])
    expect(buildNeedsYouItems(inputs({ materialsOnSiteEnabled: true, materialsOnSite: { staleBoxes: 2, staleJobs: 1, missingLines: 0, missingMoneyWeek: 0, missingJobs: 0 } })).map((i) => i.key)).toEqual(['materials-count-due'])
    expect(buildNeedsYouItems(inputs({ materialsOnSiteEnabled: false, materialsOnSite: { staleBoxes: 2, staleJobs: 1, missingLines: 2, missingMoneyWeek: 80, missingJobs: 1 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ materialsOnSiteEnabled: true, materialsOnSite: null }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ materialsOnSiteEnabled: true, materialsOnSite: { staleBoxes: 0, staleJobs: 0, missingLines: 0, missingMoneyWeek: 0, missingJobs: 0 } }))).toEqual([])
  })

  it('a month of in-kind credit nobody has entered (punch list #301): one amber billing line, gated by the flag', () => {
    const due = (month: string, amount: number, partner = 'Calloway Holdings') => ({ arrangementId: 'a1', customerId: 'c1', partner, month, amount })
    const one = buildNeedsYouItems(inputs({ inKindCreditsEnabled: true, inKindCredits: { due: [due('2026-11-01', 1500)], total: 1500 } }))
    expect(one.map((i) => i.key)).toEqual(['in-kind-credit-due'])
    expect(one[0]).toMatchObject({ severity: 'amber', kicker: 'In kind', title: 'November’s in kind credit is not entered', detail: 'Calloway Holdings', figure: '$1,500', actionLabel: 'Enter it' })
    const two = buildNeedsYouItems(inputs({ inKindCreditsEnabled: true, inKindCredits: { due: [due('2026-10-01', 3000), due('2026-11-01', 1500)], total: 4500 } }))
    expect(two[0]).toMatchObject({ title: '2 months of in kind credit are not entered', detail: 'Calloway Holdings, from October', figure: '$4,500', actionLabel: 'Enter the oldest' })
    const twoCustomers = buildNeedsYouItems(inputs({ inKindCreditsEnabled: true, inKindCredits: { due: [due('2026-10-01', 500, 'Able Shop'), due('2026-11-01', 1500)], total: 2000 } }))
    expect(twoCustomers[0]).toMatchObject({ detail: '2 customers, the oldest is Able Shop' })
    // A month settled with no credit suggests $0: the line counts the month instead of showing $0.
    const zero = buildNeedsYouItems(inputs({ inKindCreditsEnabled: true, inKindCredits: { due: [due('2026-10-01', 0)], total: 0 } }))
    expect(zero[0]).toMatchObject({ figure: '1' })
    expect(NEEDS_YOU_RANK['in-kind-credit-due']).toBe(30)
    expect(buildNeedsYouItems(inputs({ inKindCreditsEnabled: false, inKindCredits: { due: [due('2026-11-01', 1500)], total: 1500 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ inKindCreditsEnabled: true, inKindCredits: { due: [], total: 0 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ inKindCreditsEnabled: true, inKindCredits: null }))).toEqual([])
  })

  it('a load that needs a call (punch list #502, decision 10): one Deliveries line, red when it holds work, gated by the flag', () => {
    const row = (title: string, holdsNextWork = false) => ({ title, status: 'due Dec 5, not in', holdsNextWork })
    const one = buildNeedsYouItems(inputs({ loadsToCallEnabled: true, loadsToCall: { rows: [row('ZZ Test water heaters')], holding: 0 } }))
    expect(one.map((i) => i.key)).toEqual(['loads-to-call'])
    expect(one[0]).toMatchObject({ severity: 'amber', kicker: 'Deliveries', title: 'A load needs a call', figure: '1', actionLabel: 'Open Deliveries' })
    expect(one[0]!.detail).toBe('ZZ Test water heaters, due Dec 5, not in. Open Deliveries to call who brings it.')
    const two = buildNeedsYouItems(inputs({ loadsToCallEnabled: true, loadsToCall: { rows: [row('ZZ Test cast iron', true), row('ZZ Test water heaters')], holding: 1 } }))
    expect(two[0]).toMatchObject({ severity: 'red', title: '2 loads need a call', figure: '2' })
    expect(two[0]!.detail).toBe('ZZ Test cast iron, due Dec 5, not in. 1 more. One holds work that starts by the next working day. Open Deliveries to call who brings it.')
    expect(NEEDS_YOU_RANK['loads-to-call']).toBe(40)
    expect(buildNeedsYouItems(inputs({ loadsToCallEnabled: false, loadsToCall: { rows: [row('ZZ Test water heaters')], holding: 0 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ loadsToCallEnabled: true, loadsToCall: { rows: [], holding: 0 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ loadsToCallEnabled: true, loadsToCall: null }))).toEqual([])
  })

  it('a stage at 100% that is not billed (punch list #397, PR 7): one amber billing line, gated by the flag', () => {
    const row = (name: string, priceUsd: number, jobLabel = '#900 ZZ Test Oak') => ({ fixtureId: name, jobId: 'j1', jobLabel, name, priceUsd })
    const one = buildNeedsYouItems(inputs({ stagesDoneEnabled: true, stagesDone: { rows: [row('Rough In', 14_400)], usd: 14_400 } }))
    expect(one.map((i) => i.key)).toEqual(['stages-done-not-billed'])
    expect(one[0]).toMatchObject({ severity: 'amber', kicker: 'Billing', title: 'A stage reads 100% and is not billed', figure: '$14,400', actionLabel: 'Open the job' })
    expect(one[0]!.detail).toBe('Rough In on #900 ZZ Test Oak, $14,400. The crew put it at 100%. Open the job to bill it.')
    const two = buildNeedsYouItems(inputs({ stagesDoneEnabled: true, stagesDone: { rows: [row('Rough In', 14_400), row('Top Out', 9_600)], usd: 24_000 } }))
    expect(two[0]).toMatchObject({ title: '2 stages read 100% and are not billed', figure: '$24,000' })
    expect(NEEDS_YOU_RANK['stages-done-not-billed']).toBe(40)
    expect(buildNeedsYouItems(inputs({ stagesDoneEnabled: false, stagesDone: { rows: [row('Rough In', 14_400)], usd: 14_400 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ stagesDoneEnabled: true, stagesDone: { rows: [], usd: 0 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ stagesDoneEnabled: true, stagesDone: null }))).toEqual([])
  })

  it('answers a customer owes us before a stage (punch list #382, PR 6): one amber line with the count, gated by the flag', () => {
    const owed = { sites: [{ key: 'dev-1', developmentId: 'dev-1', jobId: 'j1', name: 'ZZ Test Heron Point', contact: 'Ray', answers: 6, stages: 2 }], answers: 6, stages: 2 }
    const one = buildNeedsYouItems(inputs({ startAnswersOwedEnabled: true, startAnswersOwed: owed }))
    expect(one.map((i) => i.key)).toEqual(['start-answers-owed'])
    expect(one[0]).toMatchObject({ severity: 'amber', kicker: 'Before we start', title: 'Ray owes us 6 answers on 2 stages', figure: '6', actionLabel: 'Open the list' })
    expect(one[0]!.detail).toBe('ZZ Test Heron Point. Each is something that must be true before a stage starts. Ask before the day we decide.')
    expect(NEEDS_YOU_RANK['start-answers-owed']).toBe(40)
    expect(buildNeedsYouItems(inputs({ startAnswersOwedEnabled: false, startAnswersOwed: owed }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ startAnswersOwedEnabled: true, startAnswersOwed: { sites: [], answers: 0, stages: 0 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ startAnswersOwedEnabled: true, startAnswersOwed: null }))).toEqual([])
  })

  it('a GC sent their picks (punch list #404, step 10): one blue line with the count, gated by the flag', () => {
    const row = (pickId: string, customerName = 'ZZ Test Northgate Builders') => ({ pickId, builderId: 'sub-nda', builderName: 'Sub NDA', customerName, sentAt: '2026-11-26T15:00:00Z' })
    const one = buildNeedsYouItems(inputs({ gcPicksUnreadEnabled: true, gcPicksUnread: { rows: [row('p1')] } }))
    expect(one.map((i) => i.key)).toEqual(['gc-picks-unread'])
    expect(one[0]).toMatchObject({ severity: 'blue', kicker: 'Document builder', title: 'A GC sent their picks', figure: '1', actionLabel: 'Open the builder' })
    expect(one[0]!.detail).toBe('ZZ Test Northgate Builders sent their picks for the Sub NDA on Nov 26. The picks set nothing. Open the builder to read them.')
    const two = buildNeedsYouItems(inputs({ gcPicksUnreadEnabled: true, gcPicksUnread: { rows: [row('p1'), row('p2', 'ZZ Test Tidewater Homes')] } }))
    expect(two[0]).toMatchObject({ title: '2 sends of picks to read', figure: '2' })
    expect(NEEDS_YOU_RANK['gc-picks-unread']).toBe(60)
    expect(buildNeedsYouItems(inputs({ gcPicksUnreadEnabled: false, gcPicksUnread: { rows: [row('p1')] } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ gcPicksUnreadEnabled: true, gcPicksUnread: { rows: [] } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ gcPicksUnreadEnabled: true, gcPicksUnread: null }))).toEqual([])
  })

  it('a GC’s proposal that waits on the office (punch list #389, step 6): one amber line, gated by the flag', () => {
    const row = (proposalId: string, jobLabel = '#900 ZZ Test Oak') => ({ proposalId, jobId: 'j1', jobLabel, byName: 'ZZ Test Pat', proposedAt: '2026-11-20T15:00:00Z' })
    const one = buildNeedsYouItems(inputs({ jobPaperProposalsEnabled: true, jobPaperProposals: { rows: [row('p1')] } }))
    expect(one.map((i) => i.key)).toEqual(['job-paper-proposals'])
    expect(one[0]).toMatchObject({ severity: 'amber', kicker: 'Papers before a job opens', title: 'A GC proposed stricter settings', figure: '1', actionLabel: 'Open the job' })
    expect(one[0]!.detail).toBe('ZZ Test Pat proposed them for the paper on #900 ZZ Test Oak. Nothing changes until you answer. Open the job to take it or decline.')
    const two = buildNeedsYouItems(inputs({ jobPaperProposalsEnabled: true, jobPaperProposals: { rows: [row('p1'), row('p2', '#901 ZZ Test Elm')] } }))
    expect(two[0]).toMatchObject({ title: '2 GC proposals wait on an answer', figure: '2' })
    expect(NEEDS_YOU_RANK['job-paper-proposals']).toBe(40)
    expect(buildNeedsYouItems(inputs({ jobPaperProposalsEnabled: false, jobPaperProposals: { rows: [row('p1')] } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ jobPaperProposalsEnabled: true, jobPaperProposals: { rows: [] } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ jobPaperProposalsEnabled: true, jobPaperProposals: null }))).toEqual([])
  })

  it('working jobs with no kind (punch list #238): one gray hygiene line, gated by the flag', () => {
    const one = buildNeedsYouItems(inputs({ jobKindGapsEnabled: true, jobKindGaps: { count: 1 } }))
    expect(one.map((i) => i.key)).toEqual(['jobs-no-kind'])
    expect(one[0]).toMatchObject({ severity: 'gray', title: 'A job working has no kind', figure: '1', actionLabel: 'See it' })
    const many = buildNeedsYouItems(inputs({ jobKindGapsEnabled: true, jobKindGaps: { count: 7 } }))
    expect(many[0]).toMatchObject({ title: '7 jobs working have no kind', figure: '7', actionLabel: 'See them' })
    expect(NEEDS_YOU_RANK['jobs-no-kind']).toBe(60)
    expect(buildNeedsYouItems(inputs({ jobKindGapsEnabled: false, jobKindGaps: { count: 7 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ jobKindGapsEnabled: true, jobKindGaps: { count: 0 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ jobKindGapsEnabled: true, jobKindGaps: null }))).toEqual([])
  })

  it('card charges waiting on a receipt the text cannot get (punch list #299): one gray line with why, gated by the flag', () => {
    const detail = '2 with no cell on file, 1 after a STOP. Each row names its next press.'
    const one = buildNeedsYouItems(inputs({ receiptChasesEnabled: true, receiptChases: { count: 1, detail } }))
    expect(one.map((i) => i.key)).toEqual(['receipts-to-chase'])
    expect(one[0]).toMatchObject({ severity: 'gray', kicker: 'Card receipts', title: 'A card charge waits on a receipt the text cannot get', detail, figure: '1', actionLabel: 'See it' })
    const many = buildNeedsYouItems(inputs({ receiptChasesEnabled: true, receiptChases: { count: 120, detail } }))
    expect(many[0]).toMatchObject({ title: '120 card charges wait on a receipt the text cannot get', figure: '99+', actionLabel: 'See them' })
    expect(NEEDS_YOU_RANK['receipts-to-chase']).toBe(40)
    expect(buildNeedsYouItems(inputs({ receiptChasesEnabled: false, receiptChases: { count: 3, detail } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ receiptChasesEnabled: true, receiptChases: { count: 0, detail } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ receiptChasesEnabled: true, receiptChases: null }))).toEqual([])
  })

  it('returns nothing when every source is quiet', () => {
    expect(buildNeedsYouItems(inputs())).toEqual([])
  })

  it('mirrors the banner gating: loading sources contribute no item', () => {
    const items = buildNeedsYouItems(
      inputs({
        arBankUnallocatedCount: null,
        tallyStaleUnlinkedCount: null,
        lostBidNudge: { count: 61, value: 8_700_000 },
        lostBidNudgeLoading: true,
        jobFollowupCount: null,
      }),
    )
    expect(items).toEqual([])
  })

  it('builds all four v1 items with faithful copy (their worst-first order matches the old stack)', () => {
    const items = buildNeedsYouItems(
      inputs({
        arBankUnallocatedCount: 2,
        tallyStaleUnlinkedCount: 89,
        tallyStaffStalePeopleCount: 3,
        tallyStaffStaleTxCount: 41,
        lostBidNudge: { count: 61, value: 8_700_000 },
      }),
    )
    expect(items.map((i) => i.key)).toEqual(['ar-deposits', 'tally-self', 'tally-team', 'lost-bids'])
    expect(items[0]?.title).toBe('Allocate 2 bank deposits')
    expect(items[0]?.figure).toBe('2')
    expect(items[1]?.title).toBe('89 purchases need a job')
    expect(items[2]?.detail).toContain('3 people have 41 purchases')
    expect(items[3]?.detail).toContain('unexplained')
  })

  it('respects role/eligibility gates (AR + team tally off, sub keeps own tally)', () => {
    const items = buildNeedsYouItems(
      inputs({
        role: 'subcontractor',
        arBankEnabled: false,
        arBankUnallocatedCount: 5,
        tallyStaleUnlinkedCount: 6,
        tallyStaffEligible: false,
        tallyStaffStalePeopleCount: 3,
        tallyStaffStaleTxCount: 41,
      }),
    )
    expect(items.map((i) => i.key)).toEqual(['tally-self'])
  })

  it('team tally needs BOTH counts > 0, like the banner it replaces', () => {
    expect(buildNeedsYouItems(inputs({ tallyStaffStalePeopleCount: 3, tallyStaffStaleTxCount: 0 }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ tallyStaffStalePeopleCount: 0, tallyStaffStaleTxCount: 5 }))).toEqual([])
  })

  it('team reviews ranks below job-followups but above lost-bids, with the banner copy', () => {
    const items = buildNeedsYouItems(
      inputs({
        lostBidNudge: { count: 61, value: 8_700_000 },
        teamReviewsOverdue: [
          { id: 'u1', name: 'Ana' },
          { id: 'u2', name: 'Bo' },
          { id: 'u3', name: 'Cy' },
          { id: 'u4', name: 'Di' },
        ],
        teamReviewCadenceDays: 45,
        jobFollowupCount: 9,
        jobFollowupStageCounts: null,
      }),
    )
    expect(items.map((i) => i.key)).toEqual(['job-followups', 'team-reviews', 'lost-bids'])
    const tr = items[1]
    expect(tr?.title).toBe('Team reviews due')
    expect(tr?.detail).toBe('No review from you in 45+ days.')
    expect(tr?.figure).toBe('4')
  })

  it('team reviews copy is the same for one person, and empty gate', () => {
    expect(buildNeedsYouItems(inputs())).toEqual([])
    const items = buildNeedsYouItems(inputs({ teamReviewsOverdue: [{ id: 'u1', name: 'Ana' }] }))
    expect(items[0]?.detail).toBe('No review from you in 30+ days.')
  })

  it('roadmap nudge is its own group AFTER the company stack, however big its figure (Tier-2 #41)', () => {
    const items = buildNeedsYouItems(
      inputs({
        teamReviewsOverdue: [{ id: 'u1', name: 'Ana' }],
        roadmapNudges: [
          { roadmapId: 'r1', title: 'Farm 1', needsName: 56, ready: 4, next: { taskId: 't1', label: '10.2 setup auto watering' } },
        ],
        jobFollowupCount: 9,
      }),
    )
    expect(items.map((i) => i.key)).toEqual(['job-followups', 'team-reviews', 'roadmap-needs-person'])
    const rm = items[2]
    expect(rm?.kind).toBe('roadmap')
    expect(needsYouKind(rm!)).toBe('roadmap')
    expect(needsYouKind(items[0]!)).toBe('company')
    expect(rm?.title).toBe('Farm 1 · 56 roadmap tasks need a person')
    expect(rm?.detail).toBe('next: 10.2 setup auto watering — open the Plan to hand them out.')
    expect(rm?.figure).toBe('56')
  })

  it('roadmap nudge reaches the office (punch list #188 row 37, v2.6758) and the builder drops it for every other role (Tier-2 #41)', () => {
    const nudge = [{ roadmapId: 'r1', title: 'Farm 1', needsName: 56, ready: 4, next: null }]
    for (const role of ['master_technician', 'assistant', 'controller'] as const) {
      const items = buildNeedsYouItems(inputs({ role, roadmapNudges: nudge, teamReviewsOverdue: [{ id: 'u1', name: 'Ana' }] }))
      expect(items.map((i) => i.key), `role ${role}`).toEqual(['team-reviews', 'roadmap-needs-person'])
    }
    for (const role of ['primary', 'estimator', 'superintendent', 'subcontractor', 'helpers', null] as const) {
      const items = buildNeedsYouItems(inputs({ role, roadmapNudges: nudge, teamReviewsOverdue: [{ id: 'u1', name: 'Ana' }] }))
      expect(items.map((i) => i.key), `role ${role}`).toEqual(['team-reviews'])
    }
    expect(buildNeedsYouItems(inputs({ role: 'dev', roadmapNudges: nudge })).map((i) => i.key)).toEqual(['roadmap-needs-person'])
  })

  it('visibleNeedsYouItems is the same rule on a prebuilt list', () => {
    const roadmap: NeedsYouItem = { key: 'roadmap-needs-person', kind: 'roadmap', severity: 'amber', kicker: '', title: '', detail: '', figure: '5', actionLabel: '' }
    const company: NeedsYouItem = { key: 'team-reviews', severity: 'amber', kicker: '', title: '', detail: '', figure: '1', actionLabel: '' }
    expect(visibleNeedsYouItems([roadmap, company], 'dev')).toHaveLength(2)
    expect(visibleNeedsYouItems([roadmap, company], 'assistant')).toHaveLength(2)
    expect(visibleNeedsYouItems([roadmap, company], 'estimator').map((i) => i.key)).toEqual(['team-reviews'])
  })

  it('roadmap nudge sums and lists multiple roadmaps', () => {
    const items = buildNeedsYouItems(
      inputs({
        roadmapNudges: [
          { roadmapId: 'r1', title: 'Farm 1', needsName: 40, ready: 0, next: null },
          { roadmapId: 'r2', title: 'Shop', needsName: 16, ready: 2, next: null },
        ],
      }),
    )
    expect(items[0]?.title).toBe('56 roadmap tasks need a person')
    expect(items[0]?.detail).toBe('Farm 1 · 40 · Shop · 16 — open the Plan to hand them out.')
  })

  it('job follow-ups outranks lost-bid hygiene, with the banner breakdown', () => {
    const items = buildNeedsYouItems(
      inputs({
        lostBidNudge: { count: 61, value: 8_700_000 },
        jobFollowupCount: 68,
        jobFollowupStageCounts: { billed: 41, working: 15, waiting: 12, ready_to_bill: 0, collections: 0 },
      }),
    )
    expect(items.map((i) => i.key)).toEqual(['job-followups', 'lost-bids'])
    expect(items[0]?.title).toBe('68 jobs are waiting on a follow-up')
    expect(items[0]?.detail).toBe(
      '41 billed with no nudge · 15 working with no recent notes · 12 waiting with nothing scheduled — review them one card at a time.',
    )
    expect(items[0]?.figure).toBe('68')
    expect(items[0]?.actionLabel).toBe('Start review')
  })

  it('job follow-ups respects the office gate and survives a missing breakdown', () => {
    expect(buildNeedsYouItems(inputs({ jobFollowupsEnabled: false, jobFollowupCount: 9 }))).toEqual([])
    const items = buildNeedsYouItems(inputs({ jobFollowupCount: 1 }))
    expect(items[0]?.title).toBe('One job is waiting on a follow-up')
    expect(items[0]?.detail).toBe('review them one card at a time.')
  })

  it('GC weekly: only the due state becomes an item, ranked above the work queues', () => {
    const due = { gcs_outstanding: 11, gcs_certified: 3, gcs_sent: 1 }
    const items = buildNeedsYouItems(
      inputs({ jobFollowupCount: 9, gcReviewStatus: due, gcReviewNudge: 'due', gcReviewIsWednesday: true }),
    )
    expect(items.map((i) => i.key)).toEqual(['gc-review-weekly', 'job-followups'])
    const gc = items[0]
    expect(gc?.title).toBe('GC review is due today')
    expect(gc?.detail).toBe(
      '3 of 11 GCs certified · 1 statement sent — certify each group and send it off so every GC knows what they owe.',
    )
    // Badge = GCs not yet certified AND sent: without gcs_done, min(certified, sent) is the best lower bound on the intersection.
    expect(gc?.figure).toBe('10')
    expect(buildNeedsYouItems(inputs({ gcReviewStatus: due, gcReviewNudge: 'due' }))[0]?.title).toBe(
      'GC review is still due this week',
    )
  })

  it('GC weekly: all certified but nothing sent still shows every GC as to-do and says so', () => {
    const certifiedNotSent = { gcs_outstanding: 10, gcs_certified: 10, gcs_sent: 0, gcs_done: 0 }
    const gc = buildNeedsYouItems(inputs({ gcReviewStatus: certifiedNotSent, gcReviewNudge: 'due' }))[0]
    expect(gc?.figure).toBe('10')
    expect(gc?.detail).toBe(
      '10 of 10 GCs certified · 0 statements sent — every group is certified; send each statement off so every GC knows what they owe.',
    )
    const partlyDone = { gcs_outstanding: 10, gcs_certified: 7, gcs_sent: 5, gcs_done: 4 }
    expect(buildNeedsYouItems(inputs({ gcReviewStatus: partlyDone, gcReviewNudge: 'due' }))[0]?.figure).toBe('6')
  })

  it('GC weekly: done/hidden states and the enabled gate contribute no item', () => {
    const due = { gcs_outstanding: 4, gcs_certified: 0, gcs_sent: 0 }
    expect(buildNeedsYouItems(inputs({ gcReviewStatus: { gcs_outstanding: 4, gcs_certified: 4, gcs_sent: 4 }, gcReviewNudge: 'done' }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ gcReviewStatus: due, gcReviewNudge: 'hidden' }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ gcReviewEnabled: false, gcReviewStatus: due, gcReviewNudge: 'due' }))).toEqual([])
  })

  it('bulk-delete is a red item with snooze/dismiss secondaries, worst of all', () => {
    const items = buildNeedsYouItems(
      inputs({
        jobFollowupCount: 9,
        bulkDeleteAlerts: [burst(), burst({ actor_name: 'Wendi', bundles: 5 }), burst({ bundles: 7 })],
      }),
    )
    expect(items.map((i) => i.key)).toEqual(['bulk-delete', 'job-followups'])
    const bd = items[0]
    expect(bd?.severity).toBe('red')
    expect(bd?.title).toBe('Bulk deletions detected')
    expect(bd?.detail).toContain('19 records across 3 bursts by 2 people')
    expect(bd?.detail).toContain('newest: Taunya')
    expect(bd?.figure).toBe('3')
    expect(bd?.secondary?.map((s) => s.key)).toEqual(['snooze', 'dismiss'])
  })

  it('bulk-delete singular copy, and null (hidden/snoozed/dismissed) contributes no item', () => {
    expect(buildNeedsYouItems(inputs({ bulkDeleteAlerts: null }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ bulkDeleteAlerts: [] }))).toEqual([])
    const items = buildNeedsYouItems(inputs({ bulkDeleteAlerts: [burst({ bundles: 1 })] }))
    expect(items[0]?.title).toBe('Bulk deletion detected')
    expect(items[0]?.detail).toContain('Taunya deleted 1 record at once')
  })

  it('bulk-hours is a red item under the attack tier, days as the figure, snooze/dismiss secondaries', () => {
    const items = buildNeedsYouItems(inputs({ jobFollowupCount: 9, bulkDeleteAlerts: [burst()], bulkHoursAlerts: [typedBurst()] }))
    expect(items.map((i) => i.key)).toEqual(['bulk-delete', 'bulk-hours', 'job-followups'])
    const bh = items[1]
    expect(bh?.severity).toBe('red')
    expect(bh?.kicker).toBe('Hours added in bulk')
    expect(bh?.title).toBe('Taunya typed hours onto 8 days in 25 minutes')
    expect(bh?.detail).toBe('Darren, Michael A · Sep 21–25 · 71.5 h the clock did not record, 6 days still waiting, 2 already looked at. Nothing is blocked; this is so a second person sees it the same day.')
    expect(bh?.figure).toBe('8')
    expect(bh?.actionLabel).toBe('Look at them')
    expect(bh?.secondary?.map((s) => s.key)).toEqual(['snooze', 'dismiss'])
  })

  it('bulk-hours with several bursts sums the days; null or empty contributes no item', () => {
    expect(buildNeedsYouItems(inputs({ bulkHoursAlerts: null }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ bulkHoursAlerts: [] }))).toEqual([])
    const items = buildNeedsYouItems(inputs({ bulkHoursAlerts: [typedBurst(), typedBurst({ actorId: 'u-wendi', actorName: 'Wendi', days: 3 })] }))
    expect(items[0]?.title).toBe('Hours typed in bulk 2 times')
    expect(items[0]?.detail).toContain('11 days across 2 bursts by 2 people — newest: Taunya typed hours onto 8 days in 25 minutes.')
    expect(items[0]?.figure).toBe('11')
  })

  it('claim-dev shares the alert tier (bigger figure first), keeping the rotate-the-code warning', () => {
    const items = buildNeedsYouItems(inputs({ bulkDeleteAlerts: [burst()], claimDevRefusedCount: 2 }))
    expect(items.map((i) => i.key)).toEqual(['claim-dev', 'bulk-delete'])
    const cd = items[0]
    expect(cd?.severity).toBe('red')
    expect(cd?.title).toBe('Someone tried to become a dev')
    expect(cd?.detail).toContain('2 refused attempts to use the admin code in the last 7 days')
    expect(cd?.detail).toContain('rotate the code')
    expect(cd?.secondary?.map((s) => s.key)).toEqual(['snooze', 'dismiss'])
    expect(buildNeedsYouItems(inputs({ claimDevRefusedCount: 0 }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ claimDevRefusedCount: null }))).toEqual([])
  })

  it('robot-audits (v2.2573): amber work-queue item for the auditing roles, gone at zero or when disabled', () => {
    expect(buildNeedsYouItems(inputs({ robotAuditsPending: 0 }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ robotAuditsEnabled: false, robotAuditsPending: 23 }))).toEqual([])
    const one = buildNeedsYouItems(inputs({ robotAuditsPending: 1 }))
    expect(one[0]?.key).toBe('robot-audits')
    expect(one[0]?.severity).toBe('amber')
    expect(one[0]?.title).toBe('One robot bid is waiting on your audit')
    expect(one[0]?.actionLabel).toBe('Open Audits')
    const many = buildNeedsYouItems(inputs({ robotAuditsPending: 23 }))
    expect(many[0]?.title).toBe('23 robot bids are waiting on your audit')
    expect(many[0]?.figure).toBe('23')
    expect(buildNeedsYouItems(inputs({ robotAuditsPending: 120 }))[0]?.figure).toBe('99+')
  })

  it('robot-audits (v2.4230): the questions lead — the fifteen-minute item, said first, one door', () => {
    const both = buildNeedsYouItems(inputs({ robotAuditsPending: 31, robotQuestionsWaiting: 19 }))
    expect(both[0]?.title).toBe('19 robot questions (about 15 min) and 31 audits are waiting on you')
    expect(both[0]?.figure).toBe('19')
    expect(both[0]?.detail).toMatch(/^Answer the questions first/)
    expect(both[0]?.actionLabel).toBe('Open Audits')
    const onlyQuestions = buildNeedsYouItems(inputs({ robotAuditsPending: 0, robotQuestionsWaiting: 1 }))
    expect(onlyQuestions[0]?.title).toBe('1 robot question (about 1 min) is waiting on you')
    expect(buildNeedsYouItems(inputs({ robotAuditsEnabled: false, robotQuestionsWaiting: 19 }))).toEqual([])
    // No questions: the audits wording as before.
    expect(buildNeedsYouItems(inputs({ robotAuditsPending: 2, robotQuestionsWaiting: 0 }))[0]?.title).toBe('2 robot bids are waiting on your audit')
  })

  it('robot-locked (v2.3126): no sealed shadows (null, [], or disabled) → no item', () => {
    expect(buildNeedsYouItems(inputs({ robotLockedShadows: null }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ robotLockedShadows: [] }))).toEqual([])
    const sealed = [{ shadowBid: '490', referenceBid: '481', project: 'Gallenby Park', lockedAt: '2026-09-06T12:00:00Z', teacher: 'Wendi' }]
    expect(buildNeedsYouItems(inputs({ robotAuditsEnabled: false, robotLockedShadows: sealed }))).toEqual([])
  })

  it('robot-locked (v2.3126): one names the bid, many count them — blue, figure = count, opens the Robot Board (v2.3222)', () => {
    const one = buildNeedsYouItems(inputs({
      robotLockedShadows: [{ shadowBid: '490', referenceBid: '481', project: 'Gallenby Park', lockedAt: '2026-09-06T12:00:00Z', teacher: 'Wendi' }],
    }))
    expect(one[0]).toMatchObject({
      key: 'robot-locked',
      severity: 'blue',
      kicker: 'Robot bid',
      title: 'The robot has a sealed number on b481 (Gallenby Park)',
      figure: '1',
      actionLabel: 'Open Robot Board',
    })
    expect(one[0]?.detail).toBe('Locked before ours went out — the score lands the moment we send, and the envelope opens for you right then. Nothing to do; this is the head start.')
    expect(needsYouKind(one[0] as NeedsYouItem)).toBe('company')
    const many = buildNeedsYouItems(inputs({
      robotLockedShadows: [
        { shadowBid: '492', referenceBid: '485', project: null, lockedAt: '2026-09-07T09:00:00Z', teacher: null },
        { shadowBid: '491', referenceBid: '483', project: 'Elm St', lockedAt: '2026-09-06T18:00:00Z', teacher: 'Wendi' },
        { shadowBid: '490', referenceBid: '481', project: 'Gallenby Park', lockedAt: '2026-09-06T12:00:00Z', teacher: 'Wendi' },
      ],
    }))
    expect(many[0]?.title).toBe('The robot has sealed numbers on 3 live bids')
    expect(many[0]?.figure).toBe('3')
    expect(buildNeedsYouItems(inputs({
      robotLockedShadows: [{ shadowBid: '490', referenceBid: '481', project: null, lockedAt: '2026-09-06T12:00:00Z', teacher: null }],
    }))[0]?.title).toBe('The robot has a sealed number on b481')
  })

  it('d22-uncoded (v2.2627): amber hygiene item for the ledger-teaching roles, gone at zero or when disabled', () => {
    expect(buildNeedsYouItems(inputs({ d22UncodedCount: 0 }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ d22UncodedEnabled: false, d22UncodedCount: 40 }))).toEqual([])
    const one = buildNeedsYouItems(inputs({ d22UncodedCount: 1 }))
    expect(one[0]?.key).toBe('d22-uncoded')
    expect(one[0]?.severity).toBe('amber')
    expect(one[0]?.kicker).toBe('Division 22')
    expect(one[0]?.title).toBe('One fixture name has no Division 22 code')
    expect(one[0]?.actionLabel).toBe('Pin codes')
    const many = buildNeedsYouItems(inputs({ d22UncodedCount: 1182 }))
    expect(many[0]?.title).toBe('1182 fixture names have no Division 22 code')
    expect(many[0]?.figure).toBe('99+')
    expect(many[0]?.detail).toContain('pin a name once and every bid is fixed')
  })

  it('returned-check (v2.3795): amber money item naming job, amount and reason; gone at zero, disabled, or while loading', () => {
    const item = (over: Partial<BankReturnedPayments> = {}): BankReturnedPayments => ({
      count: 1,
      total: 13680,
      first: { paymentId: 'p1', jobId: 'j-878', jobLabel: 'J878 Tune 5 – Seguin', amount: 13680, reason: 'Insufficient funds', postedYmd: '2026-09-18' },
      items: [{ paymentId: 'p1', jobId: 'j-878', jobLabel: 'J878 Tune 5 – Seguin', amount: 13680, reason: 'Insufficient funds', postedYmd: '2026-09-18' }],
      ...over,
    })
    expect(buildNeedsYouItems(inputs({ bankReturnedEnabled: true, bankReturned: null }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ bankReturnedEnabled: false, bankReturned: item() }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ bankReturnedEnabled: true, bankReturned: { count: 0, total: 0, first: null, items: [] } }))).toEqual([])
    const one = buildNeedsYouItems(inputs({ bankReturnedEnabled: true, bankReturned: item() }))
    expect(one).toHaveLength(1)
    expect(one[0]?.key).toBe('returned-check')
    expect(one[0]?.severity).toBe('amber')
    expect(one[0]?.title).toBe('A deposit the bank returned is still counted as paid ($13,680)')
    expect(one[0]?.detail).toContain('J878 Tune 5 – Seguin · $13,680 · Insufficient funds')
    expect(one[0]?.detail).toContain('Unlink and remove')
    expect(one[0]?.figure).toBe('1')
    expect(one[0]?.actionLabel).toBe('Open J878')
    const many = buildNeedsYouItems(
      inputs({
        bankReturnedEnabled: true,
        bankReturned: item({
          count: 5,
          total: 30000,
          items: Array.from({ length: 5 }, (_, i) => ({ paymentId: `p${i}`, jobId: `j${i}`, jobLabel: `J${900 + i} Job ${i}`, amount: 6000, reason: '', postedYmd: null })),
        }),
      }),
    )
    expect(many[0]?.title).toBe('5 deposits the bank returned are still counted as paid ($30,000)')
    expect(many[0]?.detail).toContain('J902 Job 2 · $6,000 and 2 more.')
    expect(many[0]?.detail).not.toContain('J903')
  })

  it('v2.4325: the case list drives the card — on a job or not, one sentence per check, the case opens', () => {
    const row = (over: Record<string, unknown>) =>
      ({
        mercury_transaction_id: 'tx',
        counterparty_name: 'Lowbeck',
        amount: 5622.49,
        kind: 'checkDeposit',
        posted_at: '2026-09-28T22:00:00Z',
        failed_at: '2026-10-01T13:41:00Z',
        bank_reason: 'Stop payment',
        source: 'bank',
        opened_at: '2026-10-01T13:41:00Z',
        closed_at: null,
        closed_reason: null,
        closed_note: null,
        closed_by: null,
        replaced_by_mercury_transaction_id: null,
        notified_at: null,
        live_payments: [],
        last_job: { job_id: 'job-650', job_number: '650', job_name: 'AXO Schertz', removed_at: '2026-10-01T02:19:00Z', removed_by: 'Taunya', job_revenue: 33500, job_payments_made: 24477.51 },
        recorded_payment: null,
        ...over,
      }) as never
    const one = buildNeedsYouItems(inputs({ bankReturnedEnabled: true, bankReturnCases: [row({})], todayYmd: '2026-10-01' }))
    expect(one[0]).toMatchObject({ key: 'returned-check', severity: 'amber', title: "Lowbeck's $5,622 check came back", figure: '1', actionLabel: 'Open the check' })
    expect(one[0]?.detail).toBe('Lowbeck · $5,622 · off #650 since 9/30 · came back today. Each one sits on top of To match in Accounts Receivable with its next step.')
    const rejected = buildNeedsYouItems(inputs({ bankReturnedEnabled: true, bankReturnCases: [row({ counterparty_name: 'Sal Ilmotti', amount: 600, source: 'rejected', last_job: null, recorded_payment: { payment_id: 'p', job_id: 'j', job_number: '1040', job_name: 'Ilmotti PRV', amount: 600, paid_on: '2026-09-29', job_revenue: 600, job_payments_made: 600 } })], todayYmd: '2026-10-01' }))
    expect(rejected[0]?.title).toBe("Sal Ilmotti's $600 check never reached the bank")
    const two = buildNeedsYouItems(inputs({ bankReturnedEnabled: true, bankReturnCases: [row({}), row({ mercury_transaction_id: 'tx2', counterparty_name: 'Southern Pine', amount: 13680 })], todayYmd: '2026-10-01' }))
    expect(two[0]).toMatchObject({ title: '2 checks came back ($19,302)', actionLabel: 'Open Accounts Receivable' })
    expect(buildNeedsYouItems(inputs({ bankReturnedEnabled: true, bankReturnCases: [], todayYmd: '2026-10-01' }))).toEqual([])
    // v2.4950: a card dispute and a failed bank debit on a Stripe bill ride the same card.
    const stripeCase = (source: string, kind: string) => ({ kind, object_id: 'x', mode: 'test', status: null, due_by: null, lost_at: null, lost_notified_at: null, amount: 500, invoice_id: 'i', invoice_sequence_order: 0, invoice_status: 'paid', job_id: 'job-878', job_number: '878', job_name: 'Tune 5', payment_live: source === 'stripe_dispute' })
    const disputed = row({ counterparty_name: 'Hadlow Construction', amount: 500, source: 'stripe_dispute', last_job: null, stripe_case: stripeCase('stripe_dispute', 'dispute') })
    expect(buildNeedsYouItems(inputs({ bankReturnedEnabled: true, bankReturnCases: [disputed], todayYmd: '2026-10-01' }))[0]).toMatchObject({ title: 'Hadlow Construction disputed a $500 card payment', actionLabel: 'Open the payment' })
    const debit = row({ counterparty_name: 'Hadlow Construction', amount: 500, source: 'stripe_debit', last_job: null, stripe_case: stripeCase('stripe_debit', 'debit_failed') })
    expect(buildNeedsYouItems(inputs({ bankReturnedEnabled: true, bankReturnCases: [debit], todayYmd: '2026-10-01' }))[0]?.title).toBe("Hadlow Construction's $500 bank payment did not go through")
    expect(buildNeedsYouItems(inputs({ bankReturnedEnabled: true, bankReturnCases: [row({}), disputed], todayYmd: '2026-10-01' }))[0]?.title).toBe('2 payments came back ($6,122)')
  })

  it('returned-check shares the received-money tier with ar-deposits, above lien-unconditional', () => {
    const items = buildNeedsYouItems(
      inputs({
        arBankUnallocatedCount: 2,
        bankReturnedEnabled: true,
        bankReturned: { count: 1, total: 100, first: null, items: [{ paymentId: 'p', jobId: 'j', jobLabel: 'J1 x', amount: 100, reason: '', postedYmd: null }] },
        lienUnconditionalOwed: { count: 1, total: 2200 },
      }),
    )
    expect(items.map((i) => i.key)).toEqual(['ar-deposits', 'returned-check', 'lien-unconditional'])
  })

  it('lien-unconditional (v2.2582): blue money item, gone at zero, disabled, or while loading', () => {
    expect(buildNeedsYouItems(inputs({ lienUnconditionalOwed: { count: 0, total: 0 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ lienUnconditionalEnabled: false, lienUnconditionalOwed: { count: 2, total: 3000 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ lienUnconditionalOwed: null }))).toEqual([])
    const one = buildNeedsYouItems(inputs({ lienUnconditionalOwed: { count: 1, total: 2200 } }))
    expect(one[0]?.key).toBe('lien-unconditional')
    expect(one[0]?.severity).toBe('blue')
    expect(one[0]?.title).toBe('A payment cleared behind a conditional release')
    expect(one[0]?.detail).toContain('$2,200')
    expect(one[0]?.detail).toContain('Open the list')
    expect(one[0]?.actionLabel).toBe('Issue release')
    const many = buildNeedsYouItems(inputs({ lienUnconditionalOwed: { count: 3, total: 5400 } }))
    expect(many[0]?.title).toBe('3 payments cleared behind conditional releases')
    expect(many[0]?.figure).toBe('3')
    expect(many[0]?.actionLabel).toBe('Issue releases')
  })

  it('docsmit-credit (6b): amber under the warn line, red at zero, quiet above it, before the first read, or disabled', () => {
    const credit = (balance: number | null, warn = 25) => ({ balance, asOf: '2026-10-14T14:17:00Z', warn, nowIso: '2026-10-14T16:20:00Z' })
    expect(buildNeedsYouItems(inputs({ docsmitCreditEnabled: true, docsmitCredit: credit(120) }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ docsmitCreditEnabled: true, docsmitCredit: credit(null) }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ docsmitCreditEnabled: false, docsmitCredit: credit(3) }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ docsmitCreditEnabled: true, docsmitCredit: null }))).toEqual([])
    const low = buildNeedsYouItems(inputs({ docsmitCreditEnabled: true, docsmitCredit: credit(12.4) }))
    expect(low.map((i) => [i.key, i.severity, i.title, i.figure, i.actionLabel])).toEqual([['docsmit-credit', 'amber', 'Docsmit credit is low: $12.40', '$12', 'Open the Lien desk']])
    expect(low[0]!.detail).toMatch(/^Docsmit credit \$12\.40, under your \$25 line · read 2 h ago\. /)
    const out = buildNeedsYouItems(inputs({ docsmitCreditEnabled: true, docsmitCredit: credit(0) }))
    expect(out.map((i) => [i.key, i.severity, i.title])).toEqual([['docsmit-credit', 'red', 'Docsmit credit is out']])
  })

  it('lien watches (v2.2645): serve-copy red, notice/file windows amber, quiet at empty/disabled/loading', () => {
    expect(buildNeedsYouItems(inputs({ lienWatch: { noticeDue: [], filingDue: [], serveDue: [] } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ lienWatchEnabled: false, lienWatch: { noticeDue: [], filingDue: [], serveDue: [{ serveDue: '2026-09-09' }] } }))).toEqual([])
    const items = buildNeedsYouItems(
      inputs({
        lienWatch: {
          serveDue: [{ serveDue: '2026-09-09' }],
          noticeDue: [
            { deadline: '2026-10-15', openBalance: 2711.5 },
            { deadline: '2026-11-16', openBalance: 900 },
          ],
          filingDue: [{ deadline: '2026-11-16', openBalance: 2711.5 }],
        },
      }),
    )
    // v2.3405: the per-job notice card is gone — the Lien desk counts months (below).
    expect(items.map((i) => i.key)).toEqual(['lien-serve-copy', 'lien-file-window'])
    expect(items[0]?.severity).toBe('red')
    expect(items[0]?.title).toBe('A filed lien has not been served')
    expect(items[1]?.title).toBe('A lien filing window closes 2026-11-16')
  })

  it('one lien card (v2.3704): the next deadline leads, the colour says the urgency, the closed windows are one secondary line', () => {
    const quiet = { office: { jobs: 0, months: 0, dollars: 0, needsOwner: 0, earliestDeadline: null, ready: 0, next: { deadline: null, notices: 0, dollars: 0, gcIds: [], gcNames: [], toDraft: 0, needsOwner: 0, affidavitBy: null } }, leader: { jobs: 0, dollars: 0, earliestDeadline: null, affidavitBy: null }, held: 0, missed: { jobs: 0, months: 0, dollars: 0, lines: [], lateNotice: { jobs: 0, months: 0, dollars: 0, by: null }, gone: { jobs: 0, months: 0, dollars: 0 } } }
    const missed = { jobs: 5, months: 5, dollars: 51_780, lines: [], lateNotice: { jobs: 0, months: 0, dollars: 0, by: null }, gone: { jobs: 5, months: 5, dollars: 51_780 } }
    const next = { deadline: '2026-10-15', notices: 10, dollars: 101_681, gcIds: ['rlc', 'kestrin', 'brund', 'halden'], gcNames: ['RLC- Dunmere Mallin', 'Kestrin Contracting', 'Brund & Assoc.', 'TF Halden'], toDraft: 9, needsOwner: 1, affidavitBy: null }
    const in23 = ymdAddDays(todayYmdInAppTz(), 23)
    const desk = { ...quiet, office: { ...quiet.office, jobs: 10, months: 10, dollars: 101_681, needsOwner: 1, earliestDeadline: in23, next: { ...next, deadline: in23 } }, missed }
    const a = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: desk }))
    expect(a.map((i) => i.key)).toEqual(['lien-notice-draft'])
    expect(a[0]?.severity).toBe('gray')
    expect(a[0]?.title).toMatch(/^Next lien deadline: \w{3} \d{1,2} · in 2[234] days$/)
    expect(a[0]?.detail).toBe('10 notices to 4 GCs — RLC- Dunmere Mallin, Kestrin Contracting and 2 more. 9 on the desk to draft, 1 waiting on the owner of record.')
    expect(a[0]?.figure).toBe('$101,681')
    expect(a[0]?.secondary).toEqual([{ key: 'missed', label: '5 windows closed with nothing recorded · $51,780 · note them ›' }])
    // Inside seven days: red, the days lead, the sentence says what is lost.
    const in5 = ymdAddDays(todayYmdInAppTz(), 5)
    const urgent = { ...desk, office: { ...desk.office, next: { ...next, deadline: in5, notices: 4, dollars: 41_850, gcIds: ['rlc', 'kestrin'], gcNames: ['RLC- Dunmere Mallin', 'Kestrin Contracting'], toDraft: 3, needsOwner: 1 } }, missed: { jobs: 0, months: 0, dollars: 0, lines: [], lateNotice: { jobs: 0, months: 0, dollars: 0, by: null }, gone: { jobs: 0, months: 0, dollars: 0 } } }
    const b = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: urgent }))
    expect(b[0]?.severity).toBe('red')
    expect(b[0]?.title).toMatch(/^4 lien windows close in [456] days · \w{3} \d{1,2}$/)
    expect(b[0]?.detail).toMatch(/^4 notices to 2 GCs — RLC- Dunmere Mallin and Kestrin Contracting\. 3 on the desk to draft, 1 waiting on the owner of record\. Mail by \w{3} \d{1,2} or the lien right on that work is gone\.$/)
    expect(b[0]?.secondary).toBeUndefined()
    // Nothing upcoming, something missed: one quiet card of its own.
    const onlyMissed = { ...quiet, missed }
    const c = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: onlyMissed }))
    expect(c.map((i) => i.key)).toEqual(['lien-window-missed'])
    expect(c[0]).toMatchObject({ severity: 'gray', title: '5 lien windows closed with nothing recorded', figure: '$51,780', actionLabel: 'See it on the desk' })
    // Letter two (v2.3760): a secondary line on the deadline card, first; its own card when nothing else is due.
    const withTwo = { ...desk, office: { ...desk.office, letterTwo: { due: 2, overdue: 1, jobIds: ['j1', 'j2'] } } }
    const d = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: withTwo }))
    expect(d[0]?.secondary).toEqual([
      { key: 'letter-two', label: '2 sent notices at day 10+ — the attorney’s letter (1 past day 14) ›' },
      { key: 'missed', label: '5 windows closed with nothing recorded · $51,780 · note them ›' },
    ])
    const onlyTwo = { ...quiet, office: { ...quiet.office, letterTwo: { due: 1, overdue: 0, jobIds: ['j1'] } } }
    const e = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: onlyTwo }))
    expect(e.map((i) => i.key)).toEqual(['lien-notice-draft'])
    expect(e[0]).toMatchObject({ severity: 'amber', title: 'The attorney’s letter is due on a sent notice', figure: '1', actionLabel: 'Open the Lien desk' })
    expect(e[0]?.detail).toContain('the GC has neither paid nor authorized the owner to pay us')
  })

  it('a closed window whose affidavit can still be filed reads send the late notice by <day>, not gone (v2.7273, punch list #335, row 4)', () => {
    const quiet = { office: { jobs: 0, months: 0, dollars: 0, needsOwner: 0, earliestDeadline: null, ready: 0, next: { deadline: null, notices: 0, dollars: 0, gcIds: [], gcNames: [], toDraft: 0, needsOwner: 0, affidavitBy: null } }, leader: { jobs: 0, dollars: 0, earliestDeadline: null, affidavitBy: null }, held: 0, missed: { jobs: 0, months: 0, dollars: 0, lines: [], lateNotice: { jobs: 0, months: 0, dollars: 0, by: null }, gone: { jobs: 0, months: 0, dollars: 0 } } }
    const in17 = ymdAddDays(todayYmdInAppTz(), 17)
    const day17 = formatYmdMonthDay(in17)
    // Two jobs can still send a late notice (the affidavit's day is 17 days ahead); three are gone for good.
    const mixed = { jobs: 5, months: 5, dollars: 51_780, lines: [], lateNotice: { jobs: 2, months: 2, dollars: 20_000, by: in17 }, gone: { jobs: 3, months: 3, dollars: 31_780 } }
    // On the deadline card: two secondary lines, the late notice first, each opening the Missed lens.
    const in23 = ymdAddDays(todayYmdInAppTz(), 23)
    const next = { deadline: in23, notices: 1, dollars: 9_000, gcIds: ['rlc'], gcNames: ['RLC- Dunmere Mallin'], toDraft: 1, needsOwner: 0, affidavitBy: null }
    const a = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: { ...quiet, office: { ...quiet.office, jobs: 1, months: 1, dollars: 9_000, earliestDeadline: in23, next }, missed: mixed } }))
    expect(a[0]?.secondary).toEqual([
      { key: 'late-notice', label: `2 windows closed with nothing sent · $20,000 · send the late notice by ${day17} ›` },
      { key: 'missed', label: '3 windows closed with nothing recorded · $31,780 · note them ›' },
    ])
    // Nothing upcoming: the late notice leads its own card, amber, with the gone windows as a second sentence.
    const b = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: { ...quiet, missed: mixed } }))
    expect(b.map((i) => i.key)).toEqual(['lien-window-missed'])
    expect(b[0]).toMatchObject({ severity: 'amber', title: `Send 2 late lien notices by ${day17} · in 17 days`, figure: '$51,780', actionLabel: 'Open the Missed pile' })
    expect(b[0]?.detail).toBe(`$20,000 still owed on 2 jobs whose notice windows closed with nothing sent. A late notice still carries the lien until ${day17}, the affidavit's last day. Draft it from the desk's Missed pile. 3 more windows closed for good: $31,780 on 3 jobs, and the lien right on that work is gone. Note them on the desk so the record says who saw them.`)
    // Red inside a week of the affidavit's day, as the clock is; one job, singular words, no gone sentence.
    const in5 = ymdAddDays(todayYmdInAppTz(), 5)
    const lateOnly = { jobs: 1, months: 1, dollars: 4_000, lines: [], lateNotice: { jobs: 1, months: 1, dollars: 4_000, by: in5 }, gone: { jobs: 0, months: 0, dollars: 0 } }
    const c = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: { ...quiet, missed: lateOnly } }))
    expect(c[0]).toMatchObject({ severity: 'red', title: `Send the late lien notice by ${formatYmdMonthDay(in5)} · in 5 days`, figure: '$4,000' })
    expect(c[0]?.detail).toBe(`$4,000 still owed on one job whose notice window closed with nothing sent. A late notice still carries the lien until ${formatYmdMonthDay(in5)}, the affidavit's last day. Draft it from the desk's Missed pile.`)
    // Every affidavit day passed: the words the card has always had.
    const goneOnly = { jobs: 1, months: 1, dollars: 4_000, lines: [], lateNotice: { jobs: 0, months: 0, dollars: 0, by: null }, gone: { jobs: 1, months: 1, dollars: 4_000 } }
    const g = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: { ...quiet, missed: goneOnly } }))
    expect(g[0]).toMatchObject({ severity: 'gray', title: '1 lien window closed with nothing recorded', detail: '$4,000 still owed on that job; the lien right on that work is gone. Note it on the desk so the record says who saw it.' })
  })

  it('lien-notice-draft / lien-notice-approve (v2.3405): the office pile and the leader’s decisions, quiet when empty or loading', () => {
    const desk = {
      office: { jobs: 3, months: 5, dollars: 52_000, needsOwner: 2, earliestDeadline: '2099-01-15', ready: 1, next: { deadline: '2099-01-15', notices: 3, dollars: 52_000, gcIds: ['h'], gcNames: ['Harborline Builders'], toDraft: 1, needsOwner: 2, affidavitBy: null } },
      leader: { jobs: 2, dollars: 40_304, earliestDeadline: '2099-01-15', affidavitBy: null },
      held: 1,
      missed: { jobs: 0, months: 0, dollars: 0, lines: [], lateNotice: { jobs: 0, months: 0, dollars: 0, by: null }, gone: { jobs: 0, months: 0, dollars: 0 } },
    }
    expect(buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: null }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ lienDeskEnabled: false, lienDesk: desk, lienDeskLeader: true }))).toEqual([])
    const office = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: desk, lienDeskLeader: false }))
    expect(office.map((i) => i.key)).toEqual(['lien-notice-draft'])
    expect(office[0]?.title).toMatch(/^Next lien deadline: Jan 15 · in \d+ days$/)
    expect(office[0]?.severity).toBe('gray')
    expect(office[0]?.detail).toBe('3 notices to Harborline Builders. 1 on the desk to draft, 2 waiting on the owner of record. 1 approved and waiting to go out.')
    expect(office[0]?.figure).toBe('$52,000')
    // The leader's notices are a card of their own since v2.7435: the line reads off `buildLienLeaderSignCard`, and with no card there is no line.
    const sign = (over: Partial<LienLeaderSignCard> = {}): LienLeaderSignCard => ({
      count: 2,
      tone: 'blue',
      kicker: 'Lien notices · your signature',
      title: '2 lien notices wait on your signature',
      line: [{ text: '$40,304', strong: true }, { text: ' on 2 jobs' }],
      phoneLines: [[{ text: '$40,304', strong: true }, { text: ' on 2 jobs' }]],
      detail: '$40,304 on 2 jobs',
      figure: '$40,304',
      rows: [{ jobId: 'j1', label: '650 · ZZ Test Job', number: '650', claim: 40_304, claimWords: '$40,304', gcName: 'ZZ Test GC', chips: [], monthsWords: 'Jul', monthNamed: false, href: '/lien-desk?tab=notices&job=j1&pile=awaiting', pressLabel: 'Open 650 to sign ▸', pressTitle: 'Open the notice for 650 ZZ Test Job on the Lien desk', primary: true }],
      more: null,
      ...over,
    })
    expect(buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: desk, lienDeskLeader: true })).map((i) => i.key)).toEqual(['lien-notice-draft'])
    const leader = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: desk, lienDeskLeader: true, lienLeaderSign: sign() }))
    expect(leader.map((i) => i.key)).toEqual(['lien-notice-draft', 'lien-notice-approve'])
    expect(leader[1]).toMatchObject({ severity: 'blue', kicker: 'Lien notices · your signature', title: '2 lien notices wait on your signature', detail: '$40,304 on 2 jobs.', figure: '2', actionLabel: 'Open 650 to sign', openHref: '/lien-desk?tab=notices&job=j1&pile=awaiting' })
    expect(leader[1]?.lienSign?.rows).toHaveLength(1)
    expect(leader[1]?.first).toBeUndefined()
    // Red, with a window inside the week or closed: the card leads the whole list, whatever the other lines' tiers.
    const red = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: desk, lienDeskLeader: true, lienLeaderSign: sign({ tone: 'red', title: 'Sign 1 lien notice today' }) }))
    expect(red.map((i) => i.key)).toEqual(['lien-notice-approve', 'lien-notice-draft'])
    expect(red[0]).toMatchObject({ severity: 'red', first: true, title: 'Sign 1 lien notice today' })
    expect(rankNeedsYouItems([{ ...red[1]!, key: 'bulk-delete' }, red[0]!]).map((i) => i.key)).toEqual(['lien-notice-approve', 'bulk-delete'])
    // The office seat never gets it, and the card alone is not enough with the desk switched off.
    expect(buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: desk, lienDeskLeader: false, lienLeaderSign: sign() })).map((i) => i.key)).toEqual(['lien-notice-draft'])
    expect(buildNeedsYouItems(inputs({ lienDeskEnabled: false, lienDesk: desk, lienDeskLeader: true, lienLeaderSign: sign() }))).toEqual([])
    // Put a GC on notice (v2.3479): a prepared run is one card per GC, taken out of the per-notice count.
    const withBatch = { ...desk, leader: { ...desk.leader, jobs: 9, dollars: 100_000, batches: [{ gcId: 'harborline', gcName: 'Harborline Builders', jobs: 7, dollars: 76_000, reason: 'GC is not paying its subs — the draw was spent', earliestDeadline: '2099-01-10' }] } }
    const batched = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: withBatch, lienDeskLeader: true, lienLeaderSign: sign() }))
    expect(batched.map((i) => i.key)).toEqual(['lien-notice-draft', 'lien-notice-batch', 'lien-notice-approve'])
    expect(batched[1]?.title).toBe('Approve the run for Harborline Builders')
    expect(batched[1]?.detail).toContain('$76,000 claimed on 7 notices. GC is not paying its subs — the draw was spent. The earliest window closes 2099-01-10.')
    expect(batched[1]?.figure).toBe('7')
    expect(batched[2]?.title).toBe('2 lien notices wait on your signature')
    expect(buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: withBatch, lienDeskLeader: false })).map((i) => i.key)).toEqual(['lien-notice-draft'])
    const empty = { ...desk, office: { ...desk.office, jobs: 0 }, leader: { ...desk.leader, jobs: 0 } }
    expect(buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: empty, lienDeskLeader: true }))).toEqual([])
  })

  it('demand-deadline (v2.2640): red follow-through item, quiet at zero/disabled/loading', () => {
    expect(buildNeedsYouItems(inputs({ demandDeadlineOverdue: { count: 0, total: 0 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ demandDeadlineEnabled: false, demandDeadlineOverdue: { count: 2, total: 5000 } }))).toEqual([])
    const one = buildNeedsYouItems(inputs({ demandDeadlineOverdue: { count: 1, total: 2711.5 } }))
    expect(one[0]?.key).toBe('demand-deadline')
    expect(one[0]?.severity).toBe('red')
    expect(one[0]?.title).toBe('A demand-letter deadline passed unpaid')
    expect(one[0]?.detail).toContain('$2,712')
    const many = buildNeedsYouItems(inputs({ demandDeadlineOverdue: { count: 3, total: 9000 } }))
    expect(many[0]?.title).toBe('3 demand-letter deadlines passed unpaid')
  })

  it('lien-unconditional sits in the received-money tier: below ar-deposits, above billing accuracy', () => {
    const items = buildNeedsYouItems(
      inputs({
        arBankUnallocatedCount: 5,
        tallyStaleUnlinkedCount: 2,
        lienUnconditionalOwed: { count: 1, total: 2200 },
      }),
    )
    expect(items.map((i) => i.key)).toEqual(['ar-deposits', 'lien-unconditional', 'tally-self'])
  })

  it('robot-audits shares the people/planning tier: below revenue chasing, above hygiene', () => {
    const items = buildNeedsYouItems(
      inputs({
        jobFollowupCount: 3,
        jobFollowupStageCounts: null,
        robotAuditsPending: 23,
        lostBidNudge: { count: 60, value: 8_700_000 },
      }),
    )
    expect(items.map((i) => i.key)).toEqual(['job-followups', 'robot-audits', 'lost-bids'])
  })

  it('worst-first: a full house ranks alerts, money, deadline, billing, chasing, people, hygiene', () => {
    const items = buildNeedsYouItems(
      inputs({
        arBankUnallocatedCount: 2,
        tallyStaleUnlinkedCount: 97,
        tallyStaffStalePeopleCount: 2,
        tallyStaffStaleTxCount: 2,
        lostBidNudge: { count: 60, value: 8_700_000 },
        teamReviewsOverdue: [{ id: 'u1', name: 'Ana' }],
        roadmapNudges: [{ roadmapId: 'r1', title: 'Farm 1', needsName: 56, ready: 4, next: null }],
        jobFollowupCount: 68,
        jobFollowupStageCounts: null,
        gcReviewStatus: { gcs_outstanding: 11, gcs_certified: 0, gcs_sent: 0 },
        gcReviewNudge: 'due',
        bulkDeleteAlerts: [burst()],
        claimDevRefusedCount: 1,
      }),
    )
    expect(items.map((i) => i.key)).toEqual([
      'bulk-delete', // tier 0, tie with claim-dev on figure 1 → build order
      'claim-dev',
      'ar-deposits',
      'gc-review-weekly',
      'tally-self', // 97 beats the team's 2 in the shared billing tier
      'tally-team',
      'job-followups',
      'team-reviews',
      'lost-bids',
      'roadmap-needs-person', // kind: roadmap — its own group after the company stack (Tier-2 #41)
    ])
  })

  it('rankNeedsYouItems treats 99+ as bigger than any two-digit figure and keeps ties stable', () => {
    const item = (key: NeedsYouItem['key'], figure: string): NeedsYouItem => ({
      key,
      severity: 'amber',
      kicker: '',
      title: key,
      detail: '',
      figure,
      actionLabel: '',
    })
    const ranked = rankNeedsYouItems([item('tally-team', '99'), item('tally-self', '99+')])
    expect(ranked.map((i) => i.key)).toEqual(['tally-self', 'tally-team'])
    const tie = rankNeedsYouItems([item('team-reviews', '5'), item('robot-audits', '5')])
    expect(tie.map((i) => i.key)).toEqual(['team-reviews', 'robot-audits'])
    // A roadmap-kind item groups after company items even when it would outrank them by tier.
    const grouped = rankNeedsYouItems([{ ...item('roadmap-needs-person', '99+'), kind: 'roadmap' }, item('lost-bids', '1')])
    expect(grouped.map((i) => i.key)).toEqual(['lost-bids', 'roadmap-needs-person'])
  })

  it('singular copy reads naturally', () => {
    const items = buildNeedsYouItems(inputs({ arBankUnallocatedCount: 1, tallyStaleUnlinkedCount: 1, lostBidNudge: { count: 1, value: 0 } }))
    expect(items[0]?.title).toBe('Allocate a bank deposit')
    expect(items[1]?.title).toBe('One purchase needs a job')
    expect(items[2]?.title).toBe('One lost bid has no reason recorded · all trades')
    // v2.2896: the all-trade scope gloss leads even when there is no dollar figure.
    expect(items[2]?.detail.startsWith('Across every trade — work them')).toBe(true)
  })

  it('typed-hours: shows as soon as hand-typed hours wait on this viewer, with no age gate', () => {
    const typed = { count: 1, seconds: 39600, people: 1, approvedCount: 0, firstLine: 'Taunya typed 11.0h for Michael A' }
    // Quiet: not enabled (the default — Quickfill never names it), loading, or none.
    expect(buildNeedsYouItems(inputs({ typedHours: typed }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ typedHoursEnabled: true, typedHours: null }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ typedHoursEnabled: true, typedHours: { ...typed, count: 0 } }))).toEqual([])

    const one = buildNeedsYouItems(inputs({ typedHoursEnabled: true, typedHours: typed }))
    expect(one).toHaveLength(1)
    expect(one[0]?.key).toBe('typed-hours')
    expect(one[0]?.severity).toBe('amber')
    expect(one[0]?.figure).toBe('1')
    expect(one[0]?.title).toBe('Hours typed by hand want a second look')
    expect(one[0]?.detail).toBe(
      'Taunya typed 11.0h for Michael A — time the clock did not record. Whoever typed hours cannot approve them, so they wait for you.',
    )
    expect(one[0]?.actionLabel).toBe('Look at them')

    const three = buildNeedsYouItems(
      inputs({ typedHoursEnabled: true, typedHours: { count: 3, seconds: 48600, people: 2, approvedCount: 1, firstLine: typed.firstLine } }),
    )
    expect(three[0]?.title).toBe('3 entries of hours typed by hand want a second look')
    expect(three[0]?.detail).toContain('Taunya typed 11.0h for Michael A and 2 more — 13.5h in all that the clock did not record.')
    expect(three[0]?.detail).toContain('One was typed onto hours already approved, and counts in pay now.')
  })

  it('hours-approvals: appears only once the oldest pending day crosses the age gate', () => {
    const pending = { sessions: 152, totalHours: 799.1, people: 12, oldestAgeDays: 19 }
    // Quiet: disabled, loading, empty, or a fresh queue.
    expect(buildNeedsYouItems(inputs({ hoursApprovalsEnabled: false, hoursApprovals: pending }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ hoursApprovals: null }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ hoursApprovals: { ...pending, sessions: 0 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ hoursApprovals: { ...pending, oldestAgeDays: 2 } }))).toEqual([])
    // At the gate it shows, amber, with the count as the figure.
    const items = buildNeedsYouItems(inputs({ hoursApprovals: pending }))
    expect(items).toHaveLength(1)
    expect(items[0]?.key).toBe('hours-approvals')
    expect(items[0]?.severity).toBe('amber')
    expect(items[0]?.figure).toBe('99+')
    expect(items[0]?.title).toBe('152 clock sessions are waiting on approval')
    expect(items[0]?.detail).toContain('12 people have 799h unapproved')
    expect(items[0]?.detail).toContain('19 days ago')
  })

  it('hours-approvals: singular copy reads naturally', () => {
    const items = buildNeedsYouItems(
      inputs({ hoursApprovals: { sessions: 1, totalHours: 7.5, people: 1, oldestAgeDays: 3 } }),
    )
    expect(items[0]?.title).toBe('A clock session is waiting on approval')
    expect(items[0]?.detail.startsWith('One person has 8h unapproved')).toBe(true)
    expect(items[0]?.figure).toBe('1')
  })
})

describe('label approvals (journey-map Tier-2 #27)', () => {
  const backlog = { pending: 349, stale: 340, staleAmount: 139_250.5, oldestAgeDays: 16 }

  it('counts only the stale exceptions, once the oldest crosses the age gate; quiet when disabled, loading, fresh, or empty', () => {
    expect(buildNeedsYouItems(inputs({ labelApprovalsEnabled: false, labelApprovals: backlog }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ labelApprovals: null }))).toEqual([])
    // A same-week trickle: pending rows exist but none is old enough.
    expect(buildNeedsYouItems(inputs({ labelApprovals: { pending: 12, stale: 0, staleAmount: 0, oldestAgeDays: 1 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ labelApprovals: { ...backlog, oldestAgeDays: 2 } }))).toEqual([])

    const items = buildNeedsYouItems(inputs({ labelApprovals: backlog }))
    expect(items).toHaveLength(1)
    expect(items[0]?.key).toBe('label-approvals')
    expect(items[0]?.severity).toBe('amber')
    expect(items[0]?.figure).toBe('99+')
    expect(items[0]?.title).toBe('340 bank-label suggestions have waited 3+ days for an OK')
    expect(items[0]?.detail).toContain('$139,251 of card charges and transfers')
    expect(items[0]?.detail).toContain('16 days ago')
    expect(items[0]?.detail).toContain('plus 9 newer still inside the 3-day window')
    expect(items[0]?.actionLabel).toBe('Open approvals')
  })

  it('singular copy reads naturally and omits the "newer" tail when everything pending is stale', () => {
    const items = buildNeedsYouItems(
      inputs({ labelApprovals: { pending: 1, stale: 1, staleAmount: 412.18, oldestAgeDays: 5 } }),
    )
    expect(items[0]?.title).toBe('A bank-label suggestion has waited 3+ days for an OK')
    expect(items[0]?.figure).toBe('1')
    expect(items[0]?.detail.startsWith('$412 of card charges')).toBe(true)
    expect(items[0]?.detail).not.toContain('newer')
  })

  it('ranks as billing accuracy: above hours approvals, below a stale tally', () => {
    const items = buildNeedsYouItems(
      inputs({
        labelApprovals: backlog,
        hoursApprovals: { sessions: 3, totalHours: 20, people: 1, oldestAgeDays: 9 },
        tallyStaleUnlinkedCount: 2,
      }),
    )
    expect(items.map((i) => i.key)).toEqual(['tally-self', 'label-approvals', 'hours-approvals'])
  })
})

describe('statement round (v2.2771; the office week since punch list #49)', () => {
  it('speaks to whoever is at the keyboard, names broken promises, and opens the list; silent when empty or disabled', () => {
    const items = buildNeedsYouItems(
      inputs({
        statementRoundEnabled: true,
        statementRound: { count: 3, total: 146000, gcNames: ['Kestrin Contracting', 'Sheffield', 'TF Halden'], late: 1 },
      }),
    )
    const sr = items.find((i) => i.key === 'statement-round')
    expect(sr?.kicker).toBe('GC statements')
    expect(sr?.title).toBe('3 GC statements are ready to send')
    expect(sr?.detail).toBe('Kestrin Contracting, Sheffield, TF Halden · $146,000 checked and ready · 1 broke a promise — grouped by the account man to ask.')
    expect(sr?.figure).toBe('3')
    expect(sr?.actionLabel).toBe('Open the list')
    const one = buildNeedsYouItems(inputs({ statementRoundEnabled: true, statementRound: { count: 1, total: 26000, gcNames: ['Kestrin'], late: 0 } })).find((i) => i.key === 'statement-round')
    expect(one?.title).toBe('One GC statement is ready to send')
    expect(one?.detail).toBe('Kestrin · $26,000 checked and ready — grouped by the account man to ask.')
    const four = buildNeedsYouItems(inputs({ statementRoundEnabled: true, statementRound: { count: 4, total: 96257.27, gcNames: ['RLC- Dunmere Mallin', 'Kestrin Contracting', 'Sheffield', 'TF Halden'] } })).find((i) => i.key === 'statement-round')
    expect(four?.detail).toBe('RLC- Dunmere Mallin, Kestrin Contracting, Sheffield +1 more · $96,257 checked and ready — grouped by the account man to ask.')
    expect(buildNeedsYouItems(inputs({ statementRoundEnabled: true, statementRound: null }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ statementRoundEnabled: false, statementRound: { count: 1, total: 5, gcNames: ['x'] } }))).toEqual([])
  })
})

describe('bid follow-ups (v2.4426, punch list #80)', () => {
  it('no item when no promised call is due', () => {
    expect(buildNeedsYouItems(inputs({})).some((i) => i.key === 'bid-followups')).toBe(false)
    expect(buildNeedsYouItems(inputs({ bidFollowupsDue: null })).some((i) => i.key === 'bid-followups')).toBe(false)
  })

  it('a call due today is amber and names the builders and the dollars', () => {
    const item = buildNeedsYouItems(inputs({ bidFollowupsDue: { count: 2, overdueCount: 0, value: 75_900, names: ['City of Riverton', 'Hilltop Builders'] } })).find((i) => i.key === 'bid-followups')
    expect(item).toMatchObject({ severity: 'amber', kicker: 'Calls you promised', title: '2 bid follow-ups are due', figure: '2', actionLabel: 'Open the call queue' })
    expect(item?.detail).toMatch(/^City of Riverton · Hilltop Builders — \$[\d.,k]+ pending\.$/i)
  })

  it('a missed day is red and says so', () => {
    const one = buildNeedsYouItems(inputs({ bidFollowupsDue: { count: 1, overdueCount: 1, value: 0, names: ['City of Riverton'] } })).find((i) => i.key === 'bid-followups')
    expect(one).toMatchObject({ severity: 'red', title: 'One bid follow-up is due', detail: 'City of Riverton. The day has passed.' })
    const some = buildNeedsYouItems(inputs({ bidFollowupsDue: { count: 3, overdueCount: 1, value: 0, names: ['A', 'B', 'C'] } })).find((i) => i.key === 'bid-followups')
    expect(some?.detail).toBe('A · B · C. 1 is past the day.')
    const all = buildNeedsYouItems(inputs({ bidFollowupsDue: { count: 2, overdueCount: 2, value: 0, names: ['A', 'B'] } })).find((i) => i.key === 'bid-followups')
    expect(all?.detail).toBe('A · B. Every day has passed.')
  })

  it('ranks with the revenue chase: above the lost-bids hygiene card', () => {
    const items = buildNeedsYouItems(inputs({ lostBidNudge: { count: 9, value: 1000 }, lostBidNudgeLoading: false, bidFollowupsDue: { count: 1, overdueCount: 0, value: 0, names: ['A'] } }))
    const keys = items.map((i) => i.key)
    expect(keys.indexOf('bid-followups')).toBeLessThan(keys.indexOf('lost-bids'))
  })
})

describe('lost-bids card ↔ Why we lost lens scope gloss (J14-F6)', () => {
  it('the card names its all-trade scope and says the lens opens on one trade, so 60 → 59 reads as scope, not drift', () => {
    const items = buildNeedsYouItems(inputs({ role: 'estimator', lostBidNudge: { count: 60, value: 1_250_000 }, lostBidNudgeLoading: false }))
    const card = items.find((i) => i.key === 'lost-bids')
    expect(card?.figure).toBe('60')
    expect(card?.detail).toContain('across every trade')
    expect(card?.detail).toContain('it opens on one trade')
  })
})

describe('job-account gap items', () => {
  const gaps = { jobs: 3, pairs: 4, allocatedTotal: 6340.25, houseNames: 'Ferguson, Moore Supply' }
  it('builds the one evidence item from the RPC row, gated on the enable flag', () => {
    const items = buildNeedsYouItems(inputs({ jobAccountGapsEnabled: true, jobAccountGaps: gaps }))
    const item = items.find((i) => i.key === 'job-account-missing')!
    expect(item.title).toBe('3 jobs bought parts at a house with no job account')
    expect(item.detail).toContain('$6,340')
    expect(item.detail).toContain('at Ferguson, Moore Supply')
    expect(item.detail).toContain('(4 job-and-house pairs)')
    expect(item.figure).toBe('3')
    expect(item.severity).toBe('gray')
    expect(item.actionLabel).toBe('Review them')
    expect(buildNeedsYouItems(inputs({ jobAccountGapsEnabled: false, jobAccountGaps: gaps })).some((i) => i.key.startsWith('job-account'))).toBe(false)
    expect(buildNeedsYouItems(inputs({ jobAccountGapsEnabled: true, jobAccountGaps: null })).some((i) => i.key.startsWith('job-account'))).toBe(false)
    expect(buildNeedsYouItems(inputs({ jobAccountGapsEnabled: true, jobAccountGaps: { ...gaps, jobs: 0, pairs: 0 } })).some((i) => i.key.startsWith('job-account'))).toBe(false)
  })
  it('reads singular at one and drops the pairs note when pairs equal jobs', () => {
    const only = buildNeedsYouItems(inputs({ jobAccountGapsEnabled: true, jobAccountGaps: { jobs: 1, pairs: 1, allocatedTotal: 213.77, houseNames: 'Ferguson' } }))
    const item = only.find((i) => i.key === 'job-account-missing')!
    expect(item.title).toBe('A job bought parts at a house with no job account')
    expect(item.detail).not.toContain('pairs')
  })
})

describe('supply-payments-how (the finish-later list’s Needs You line, v2.7469)', () => {
  const find = (over: Partial<NeedsYouInputs>) => buildNeedsYouItems(inputs(over)).find((i) => i.key === 'supply-payments-how')

  it('counts the supply house payments that still need how they were paid', () => {
    const item = find({ supplyPaymentsToFinishEnabled: true, supplyPaymentsToFinish: { count: 3 } })!
    expect(item.kicker).toBe('Supply houses')
    expect(item.title).toBe('3 supply house payments need how they were paid')
    expect(item.detail).toBe('Each was marked paid with the day and the amount. Say card, ACH or check, with its number.')
    expect(item.figure).toBe('3')
    expect(item.actionLabel).toBe('Finish them')
    expect(item.severity).toBe('gray')
    expect(NEEDS_YOU_RANK['supply-payments-how']).toBe(60)
  })

  it('words one payment as one', () => {
    const item = find({ supplyPaymentsToFinishEnabled: true, supplyPaymentsToFinish: { count: 1 } })!
    expect(item.title).toBe('One supply house payment needs how it was paid')
    expect(item.actionLabel).toBe('Finish it')
  })

  it('draws no line at zero, while loading, or when the source is off', () => {
    expect(find({ supplyPaymentsToFinishEnabled: true, supplyPaymentsToFinish: { count: 0 } })).toBeUndefined()
    expect(find({ supplyPaymentsToFinishEnabled: true, supplyPaymentsToFinish: null })).toBeUndefined()
    expect(find({ supplyPaymentsToFinishEnabled: false, supplyPaymentsToFinish: { count: 4 } })).toBeUndefined()
  })
})

describe('job-account-window (the move window’s Needs You line, punch list #132)', () => {
  const TODAY = '2026-10-21'
  const win: NonNullable<NeedsYouInputs['supplyMoveWindow']> = { count: 14, dollars: 7474.71, asked: 3, soonestDueYmd: '2026-10-25' }
  const build = (over: Partial<typeof win>, today = TODAY) =>
    buildNeedsYouItems(inputs({ supplyMoveWindowEnabled: true, supplyMoveWindow: { ...win, ...over }, todayYmd: today })).find((i) => i.key === 'job-account-window')

  it('reads the strip’s four numbers as one line, amber while the soonest window closes within a week', () => {
    const item = build({})!
    expect(item.kicker).toBe('Job accounts')
    expect(item.title).toBe('$7,474.71 on 14 current invoices is not on a job account yet')
    expect(item.detail).toBe('A house moves a charge only while it is current. Soonest window closes Sun Oct 25, in 4 days. 3 asked, awaiting the house.')
    expect(item.figure).toBe('14')
    expect(item.actionLabel).toBe('Work the list')
    expect(item.severity).toBe('amber')
    expect(NEEDS_YOU_RANK['job-account-window']).toBe(40)
  })

  it('reads singular at one, drops the asked clause at zero, and is gray past a week', () => {
    const item = build({ count: 1, dollars: 213.5, asked: 0, soonestDueYmd: '2026-11-05' })!
    expect(item.title).toBe('$213.50 on one current invoice is not on a job account yet')
    expect(item.detail).toBe('A house moves a charge only while it is current. Soonest window closes Thu Nov 5, in 15 days.')
    expect(item.severity).toBe('gray')
  })

  it('turns red within three days, with today and tomorrow in words — the thresholds are the named ones', () => {
    expect(SUPPLY_MOVE_WINDOW_CLOSE).toEqual({ redWithinDays: 3, amberWithinDays: 7 })
    const today = build({ soonestDueYmd: '2026-10-21' })!
    expect(today.severity).toBe('red')
    expect(today.detail).toContain('Soonest window closes today, Wed Oct 21.')
    const tomorrow = build({ soonestDueYmd: '2026-10-22' })!
    expect(tomorrow.severity).toBe('red')
    expect(tomorrow.detail).toContain('Soonest window closes tomorrow, Thu Oct 22.')
    expect(build({ soonestDueYmd: '2026-10-24' })!.severity).toBe('red')
    expect(build({ soonestDueYmd: '2026-10-24' })!.detail).toContain('Sat Oct 24, in 3 days.')
    expect(build({ soonestDueYmd: '2026-10-25' })!.severity).toBe('amber')
    expect(build({ soonestDueYmd: '2026-10-28' })!.severity).toBe('amber')
    expect(build({ soonestDueYmd: '2026-10-29' })!.severity).toBe('gray')
    expect(supplyMoveWindowSeverity(null)).toBe('gray')
    // No date known (never from the RPC while count > 0): the sentence is left out, the line stays gray.
    const undated = build({ soonestDueYmd: null })!
    expect(undated.severity).toBe('gray')
    expect(undated.detail).toBe('A house moves a charge only while it is current. 3 asked, awaiting the house.')
  })

  it('draws nothing at zero, when disabled, or while loading', () => {
    const none = (over: Partial<NeedsYouInputs>) => buildNeedsYouItems(inputs(over)).some((i) => i.key === 'job-account-window')
    expect(none({ supplyMoveWindowEnabled: true, supplyMoveWindow: { ...win, count: 0, dollars: 0 } })).toBe(false)
    expect(none({ supplyMoveWindowEnabled: false, supplyMoveWindow: win })).toBe(false)
    expect(none({ supplyMoveWindowEnabled: true, supplyMoveWindow: null })).toBe(false)
    expect(none({ supplyMoveWindowEnabled: true })).toBe(false)
  })
})

describe('price-matrix-ready (Price Matrix PR 5)', () => {
  const first = { bidId: 'b359', bidLabel: 'BP359', project: 'SkyLab BA-2', picks: 23, toSettle: 4, expiredHouses: 1 }
  it('one ready matrix reads as its own sentence, amber while rows wait on a choice', () => {
    const items = buildNeedsYouItems(inputs({ priceMatrixEnabled: true, priceMatrixReady: { count: 1, first } }))
    const it1 = items.find((i) => i.key === 'price-matrix-ready')!
    expect(it1.severity).toBe('amber')
    expect(it1.title).toBe('The robot priced BP359 SkyLab BA-2 — 23 picks ready, 4 to settle')
    expect(it1.detail).toMatch(/already expired when read/)
    expect(it1.figure).toBe('1')
    expect(it1.actionLabel).toBe('Review matrix')
  })
  it('nothing to settle → blue; several ready → the count leads', () => {
    const items = buildNeedsYouItems(inputs({ priceMatrixEnabled: true, priceMatrixReady: { count: 3, first: { ...first, toSettle: 0, expiredHouses: 0 } } }))
    const it1 = items.find((i) => i.key === 'price-matrix-ready')!
    expect(it1.severity).toBe('blue')
    expect(it1.title).toBe('3 robot price matrices are ready — newest BP359 SkyLab BA-2')
    expect(it1.detail).toMatch(/Apply picks to costs/)
  })
  it('disabled or empty → no item', () => {
    expect(buildNeedsYouItems(inputs({ priceMatrixEnabled: false, priceMatrixReady: { count: 1, first } })).some((i) => i.key === 'price-matrix-ready')).toBe(false)
    expect(buildNeedsYouItems(inputs({ priceMatrixEnabled: true, priceMatrixReady: null })).some((i) => i.key === 'price-matrix-ready')).toBe(false)
  })
})

describe('robot-backlog (v2.3287, dev only)', () => {
  const backlog = {
    bidsWaiting: 4, bidsRequested: 2, oldestRequestMs: 3 * 86400000, firstBid: 'BP482 Marriott shell', requestOverdue: false,
    matricesOpen: 2, matricesStuck: 0, oldestMatrixMs: 5 * 3600000, firstMatrix: 'BP359 SkyLab BA-2',
  }
  it('reads as one sentence with both piles, their ages, and the first of each — blue, hygiene tier', () => {
    const items = buildNeedsYouItems(inputs({ robotBacklogEnabled: true, robotBacklog: backlog }))
    const it1 = items.find((i) => i.key === 'robot-backlog')!
    expect(it1.severity).toBe('blue')
    expect(it1.title).toBe('Robots have work waiting')
    expect(it1.detail).toBe('4 bids want a shadow (oldest asked 3 days ago) · 2 price matrices queued (oldest 5 hours) — BP482 Marriott shell · BP359 SkyLab BA-2 matrix. The next round takes the top row by itself while the Mac is awake. Nothing to press.')
    expect(it1.figure).toBe('6')
    expect(it1.actionLabel).toBe('Open the Console')
    expect(it1.secondary?.map((s) => s.key)).toEqual(['snooze', 'dismiss'])
    expect(items[items.length - 1]!.key).toBe('robot-backlog')
  })
  it('amber only when something is stuck: a silent matrix, or a request over a week old', () => {
    const stuck = buildNeedsYouItems(inputs({ robotBacklogEnabled: true, robotBacklog: { ...backlog, matricesStuck: 1 } })).find((i) => i.key === 'robot-backlog')!
    expect(stuck.severity).toBe('amber')
    expect(stuck.title).toBe('A robot needs a person')
    expect(stuck.detail).toMatch(/^A matrix has been working with no heartbeat for over an hour, or sit blocked\. 4 bids/)
    expect(stuck.detail).toMatch(/ The Console row says what it needs\.$/)
    const overdue = buildNeedsYouItems(inputs({ robotBacklogEnabled: true, robotBacklog: { ...backlog, requestOverdue: true } })).find((i) => i.key === 'robot-backlog')!
    expect(overdue.severity).toBe('amber')
    expect(overdue.detail).toMatch(/^A bid request has waited over a week\. /)
  })
  it('one pile alone, singulars, and no request yet', () => {
    const only = buildNeedsYouItems(inputs({ robotBacklogEnabled: true, robotBacklog: { ...backlog, bidsWaiting: 1, bidsRequested: 0, oldestRequestMs: null, matricesOpen: 0, oldestMatrixMs: null, firstMatrix: null } })).find((i) => i.key === 'robot-backlog')!
    expect(only.detail).toBe('1 bid wants a shadow (nobody asked yet) — BP482 Marriott shell. The next round takes the top row by itself while the Mac is awake. Nothing to press.')
    const mx = buildNeedsYouItems(inputs({ robotBacklogEnabled: true, robotBacklog: { ...backlog, bidsWaiting: 0, bidsRequested: 0, oldestRequestMs: null, firstBid: null, matricesOpen: 1 } })).find((i) => i.key === 'robot-backlog')!
    expect(mx.detail).toBe('1 price matrix queued (oldest 5 hours) — BP359 SkyLab BA-2 matrix. The next round takes the top row by itself while the Mac is awake. Nothing to press.')
  })
  it('disabled, null, or empty → no item', () => {
    expect(buildNeedsYouItems(inputs({ robotBacklogEnabled: false, robotBacklog: backlog })).some((i) => i.key === 'robot-backlog')).toBe(false)
    expect(buildNeedsYouItems(inputs({ robotBacklogEnabled: true, robotBacklog: null })).some((i) => i.key === 'robot-backlog')).toBe(false)
    expect(buildNeedsYouItems(inputs({ robotBacklogEnabled: true, robotBacklog: { ...backlog, bidsWaiting: 0, matricesOpen: 0 } })).some((i) => i.key === 'robot-backlog')).toBe(false)
  })
})

describe('legal-review (Legal portal PR 2)', () => {
  const review = { underReview: 3, withFirm: 1, requested: [{ key: 'c:sam', name: 'Seth Cadwell', by: 'Taunya', note: 'Ready for your eyes.', days: 2 }], oldestDays: 69, firstKey: 'c:sam', balanceUnderReview: 22375 }
  it('devs get one card that names who asked and how long the oldest has sat', () => {
    const it1 = buildNeedsYouItems(inputs({ legalReviewEnabled: true, legalReview: review })).find((i) => i.key === 'legal-review')!
    expect(it1.title).toBe('3 Collections accounts await your review before an attorney sees them')
    expect(it1.detail).toContain('1 asked for your eyes: Seth Cadwell — Taunya “Ready for your eyes.”')
    expect(it1.detail).toContain('Oldest has sat 69 days')
    expect(it1.detail).toContain('1 already with the firm')
    expect(it1.severity).toBe('amber')
    expect(it1.figure).toBe('3')
  })
  it('stays blue with nothing asked and nothing old; absent when disabled or empty', () => {
    const quiet = buildNeedsYouItems(inputs({ legalReviewEnabled: true, legalReview: { ...review, requested: [], oldestDays: 3, withFirm: 0 } })).find((i) => i.key === 'legal-review')!
    expect(quiet.severity).toBe('blue')
    expect(buildNeedsYouItems(inputs({ legalReviewEnabled: false, legalReview: review })).some((i) => i.key === 'legal-review')).toBe(false)
    expect(buildNeedsYouItems(inputs({ legalReviewEnabled: true, legalReview: { ...review, underReview: 0 } })).some((i) => i.key === 'legal-review')).toBe(false)
  })
})

describe('legal-firm-activity (Legal portal PR 4)', () => {
  const activity = { count: 3, fees: 1, feeTotal: 450, steps: 0, questions: 1, settlements: 0, reads: 0, answers: 0, signoffs: 0, payments: 1, paymentTotal: 2000, firstKey: 'c:tle', firstName: 'The Rowan Corner', latestAt: '2026-09-11T11:00:00Z' }
  it('one amber card naming payments to apply, questions and fees', () => {
    const it1 = buildNeedsYouItems(inputs({ legalFirmActivityEnabled: true, legalFirmActivity: activity })).find((i) => i.key === 'legal-firm-activity')!
    expect(it1.title).toBe('The law firm has 3 things for you')
    expect(it1.detail).toContain('1 payment received by counsel ($2,000) to apply to the job')
    expect(it1.detail).toContain('1 question to answer')
    expect(it1.detail).toContain('1 fee or cost added ($450)')
    expect(it1.detail).toContain('starts with The Rowan Corner')
    expect(it1.severity).toBe('amber')
  })
  it('fees alone stay blue; absent when disabled or empty', () => {
    expect(buildNeedsYouItems(inputs({ legalFirmActivityEnabled: true, legalFirmActivity: { ...activity, count: 1, questions: 0, answers: 0, signoffs: 0, payments: 0 } })).find((i) => i.key === 'legal-firm-activity')!.severity).toBe('blue')
    expect(buildNeedsYouItems(inputs({ legalFirmActivityEnabled: false, legalFirmActivity: activity })).some((i) => i.key === 'legal-firm-activity')).toBe(false)
  })
  it('a settlement ask leads, amber (#85 item 20)', () => {
    const it1 = buildNeedsYouItems(inputs({ legalFirmActivityEnabled: true, legalFirmActivity: { ...activity, count: 1, fees: 0, questions: 0, payments: 0, settlements: 1 } })).find((i) => i.key === 'legal-firm-activity')!
    expect(it1.detail).toMatch(/^1 settlement to sign off/)
    expect(it1.severity).toBe('amber')
  })
})

describe('submittals (stage 4b)', () => {
  const nudge = {
    notStarted: { count: 1, first: { bidId: 'b5', bidLabel: 'B411 DLF', days: 7 } },
    unopened: { count: 2, first: { bidId: 'b1', bidLabel: 'B398 ZZ Test', days: 8, names: ['Marco Ellis'] } },
    sentBack: { count: 1, first: { bidId: 'b3', bidLabel: 'B375 SkyLab', revNumber: 2, rows: 2 } },
    leadTime: { count: 1, first: { bidId: 'b3', bidLabel: 'B375 SkyLab', tag: 'WC-1', leadDays: 28, landsYmd: '2026-10-18', windowEndYmd: '2026-10-02', overrunDays: 16 } },
  }
  it('four cards, worded from the nudge, ranked lead time first', () => {
    const items = buildNeedsYouItems(inputs({ submittalsEnabled: true, submittalNudge: nudge }))
    const keys = items.filter((i) => i.key.startsWith('submittal-')).map((i) => i.key)
    expect([...keys].sort()).toEqual(['submittal-lead-time', 'submittal-not-started', 'submittal-sent-back', 'submittal-unopened'])
    const lead = items.find((i) => i.key === 'submittal-lead-time')!
    expect(lead.title).toBe('A lead time runs past its stage window — B375 SkyLab WC-1')
    expect(lead.detail).toContain('lands Oct 18, and the job\'s earliest stage window ends Oct 2 — 16 days late')
    expect(lead.severity).toBe('red')
    const back = items.find((i) => i.key === 'submittal-sent-back')!
    expect(back.title).toBe('2 rows sent back on B375 SkyLab Rev 2, no resubmit yet')
    expect(back.detail).toContain('A Rev 3 draft with those rows is one tap on the Submittals tab. Nothing is sent until you share it')
    const un = items.find((i) => i.key === 'submittal-unopened')!
    expect(un.title).toBe('2 shared submittals sit unopened — B398 ZZ Test longest, 8 days')
    expect(un.detail).toContain('Marco Ellis has not opened their link')
    const ns = items.find((i) => i.key === 'submittal-not-started')!
    expect(ns.title).toBe('Won 7 days ago, no submittal started — B411 DLF')
    expect(ns.figure).toBe('1')
    expect(rankNeedsYouItems(items).findIndex((i) => i.key === 'submittal-lead-time')).toBeLessThan(rankNeedsYouItems(items).findIndex((i) => i.key === 'submittal-not-started'))
  })
  it('off, null, or all-zero draws nothing', () => {
    expect(buildNeedsYouItems(inputs({ submittalsEnabled: false, submittalNudge: nudge })).some((i) => i.key.startsWith('submittal-'))).toBe(false)
    expect(buildNeedsYouItems(inputs({ submittalsEnabled: true, submittalNudge: null })).some((i) => i.key.startsWith('submittal-'))).toBe(false)
    const zero = { notStarted: { count: 0, first: null }, unopened: { count: 0, first: null }, sentBack: { count: 0, first: null }, leadTime: { count: 0, first: null } }
    expect(buildNeedsYouItems(inputs({ submittalsEnabled: true, submittalNudge: zero })).some((i) => i.key.startsWith('submittal-'))).toBe(false)
  })
})

describe('price-requests-late (Price requests PR 4, v2.3573)', () => {
  const first = { bidId: 'b398', bidLabel: 'BP398', project: 'ZZ Test', house: 'National Wholesale', daysLate: 7 }
  it('one late request names the house, the bid and the days; amber, revenue tier', () => {
    const items = buildNeedsYouItems(inputs({ priceRequestsLateEnabled: true, priceRequestsLate: { count: 1, first } }))
    const it1 = items.find((i) => i.key === 'price-requests-late')!
    expect(it1.severity).toBe('amber')
    expect(it1.title).toBe('National Wholesale is 7 days past the date you asked for on BP398 ZZ Test, with nothing in')
    expect(it1.figure).toBe('1')
    expect(it1.actionLabel).toBe('Open Price requests')
  })
  it('several → the count leads and the longest overdue is named', () => {
    const items = buildNeedsYouItems(inputs({ priceRequestsLateEnabled: true, priceRequestsLate: { count: 3, first: { ...first, daysLate: 1 } } }))
    expect(items.find((i) => i.key === 'price-requests-late')!.title).toBe('3 price requests are past their date with nothing in — longest National Wholesale on BP398 ZZ Test, 1 day')
  })
  it('disabled or empty → no item', () => {
    expect(buildNeedsYouItems(inputs({ priceRequestsLateEnabled: false, priceRequestsLate: { count: 1, first } })).some((i) => i.key === 'price-requests-late')).toBe(false)
    expect(buildNeedsYouItems(inputs({ priceRequestsLateEnabled: true, priceRequestsLate: null })).some((i) => i.key === 'price-requests-late')).toBe(false)
  })
})

describe('the suit watch card (v2.3781)', () => {
  it('amber inside 90 days with counsel named, red inside 30, red and reworded once the year has run', () => {
    const one = buildNeedsYouItems(inputs({ lienWatch: { noticeDue: [], filingDue: [], serveDue: [], suitDue: [{ suitDate: '2027-07-15', daysLeft: 76, openBalance: 12_400 }] } }))
    const card = one.find((i) => i.key === 'lien-suit-year')!
    expect(card.severity).toBe('amber')
    expect(card.title).toBe('A filed lien’s year to sue ends 2027-07-15')
    expect(card.detail).toContain('$12,400 is still open behind a recorded affidavit')
    expect(card.detail).toContain('counsel on the suit by 2027-04-16')
    expect(card.figure).toBe('$12,400')
    expect(card.actionLabel).toBe('Open By job')
    const soon = buildNeedsYouItems(inputs({ lienWatch: { noticeDue: [], filingDue: [], serveDue: [], suitDue: [{ suitDate: '2027-07-15', daysLeft: 20, openBalance: 12_400 }, { suitDate: '2027-09-01', daysLeft: 68, openBalance: 3_000 }] } })).find((i) => i.key === 'lien-suit-year')!
    expect(soon.severity).toBe('red')
    expect(soon.title).toBe('2 filed liens’ years to sue end soon (first: 2027-07-15)')
    expect(soon.figure).toBe('$15,400')
    const ran = buildNeedsYouItems(inputs({ lienWatch: { noticeDue: [], filingDue: [], serveDue: [], suitDue: [{ suitDate: '2027-07-15', daysLeft: -10, openBalance: 12_400 }] } })).find((i) => i.key === 'lien-suit-year')!
    expect(ran.severity).toBe('red')
    expect(ran.title).toBe('A filed lien’s year to sue has run out')
    expect(ran.detail).toContain('that day has passed; talk to counsel')
  })
  it('is quiet with nothing due, and the older shape without suitDue still works', () => {
    expect(buildNeedsYouItems(inputs({ lienWatch: { noticeDue: [], filingDue: [], serveDue: [], suitDue: [] } })).some((i) => i.key === 'lien-suit-year')).toBe(false)
    expect(buildNeedsYouItems(inputs({ lienWatch: { noticeDue: [], filingDue: [], serveDue: [] } })).some((i) => i.key === 'lien-suit-year')).toBe(false)
  })
})

describe('tracking owed (v2.4119)', () => {
  it('one amber card naming how many mailed notices have no number; quiet when none', () => {
    const items = buildNeedsYouItems(inputs({ lienWatch: { noticeDue: [], filingDue: [], serveDue: [], trackingOwed: [{ jobId: 'j1', filingId: 'f1', recipients: ['owner', 'original_contractor'], sentOn: '2026-09-29' }, { jobId: 'j2', filingId: 'f2', recipients: ['owner'], sentOn: '2026-09-29' }] } }))
    const card = items.find((i) => i.key === 'lien-tracking-owed')!
    expect(card).toMatchObject({ severity: 'amber', kicker: 'Lien notices', title: '2 mailed notices have no tracking number', figure: '2', actionLabel: 'Open the Lien desk' })
    expect(card.detail).toContain('3 certified sends have no number')
    expect(buildNeedsYouItems(inputs({ lienWatch: { noticeDue: [], filingDue: [], serveDue: [], trackingOwed: [] } })).some((i) => i.key === 'lien-tracking-owed')).toBe(false)
  })
})

describe('lien-waivers-to-sign (v2.4276)', () => {
  it('an amber money-tier item for the signer, naming the count and the dollars; gone at zero, disabled, or while loading', () => {
    const one = buildNeedsYouItems(inputs({ lienWaiversToSign: { count: 1, total: 15406 } }))
    expect(one.map((i) => i.key)).toEqual(['lien-waivers-to-sign'])
    expect(one[0]).toMatchObject({ severity: 'amber', kicker: 'Lien waivers', title: 'A lien waiver waits for your signature · $15,406', figure: '1', actionLabel: 'Sign it' })
    const four = buildNeedsYouItems(inputs({ lienWaiversToSign: { count: 4, total: 38077 } }))
    expect(four[0]).toMatchObject({ title: '4 lien waivers wait for your signature · $38,077', actionLabel: 'Sign them' })
    expect(buildNeedsYouItems(inputs({ lienWaiversToSign: { count: 0, total: 0 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ lienWaiversToSignEnabled: false, lienWaiversToSign: { count: 2, total: 100 } }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ lienWaiversToSign: null }))).toEqual([])
  })
})

describe('vehicle-records-missing (v2.4700)', () => {
  const ram = { vehicleId: 'v-ram', name: '2016 Ford F-250', holderUserId: 'u-1', holderName: 'Sam P.', missing: ['insurance', 'registration', 'service'] as const, insuranceOnPlan: false }
  const gap = (id: string, name: string, missing: Array<'insurance' | 'registration' | 'service'>, holderName: string | null = 'Lee', insuranceOnPlan = false) => ({ vehicleId: id, name, holderUserId: `u-${id}`, holderName, missing, insuranceOnPlan })

  it('one vehicle reads as its own sentence: what is missing, who drives it, where to add it', () => {
    const items = buildNeedsYouItems(inputs({ vehicleRecordGapsEnabled: true, vehicleRecordGaps: [{ ...ram, missing: [...ram.missing] }] }))
    const item = items.find((i) => i.key === 'vehicle-records-missing')!
    expect(item.title).toBe('The 2016 Ford F-250 has no insurance, registration or service on file')
    expect(item.detail).toBe('Sam P. drives it. Add them on People → Vehicles. Review prices a company truck from these, so until they are entered they count as $0 there.')
    expect(item).toMatchObject({ kicker: 'Vehicles', figure: '1', severity: 'gray', actionLabel: 'Open Vehicles' })
  })

  it('several vehicles list the first three with what each is missing, then how many more', () => {
    const gaps = [
      { ...ram, missing: [...ram.missing] },
      gap('a', '2019 Ford F-150', ['insurance', 'service']),
      gap('b', '2021 Ford Transit', ['registration'], null),
      gap('c', '2018 Chevy Express', ['service']),
    ]
    const item = buildNeedsYouItems(inputs({ vehicleRecordGapsEnabled: true, vehicleRecordGaps: gaps })).find((i) => i.key === 'vehicle-records-missing')!
    expect(item.title).toBe('4 vehicles are missing insurance, registration or service')
    expect(item.detail).toBe(
      '2016 Ford F-250 (Sam P.): insurance, registration and service. 2019 Ford F-150 (Lee): insurance and service. 2021 Ford Transit: registration. And 1 more. Add them on People → Vehicles. Review prices a company truck from these, so until they are entered they count as $0 there.',
    )
    expect(item.figure).toBe('4')
  })

  it('a vehicle on an insurance plan at $0 is insured: the words name the missing cost, not the coverage', () => {
    const one = buildNeedsYouItems(inputs({ vehicleRecordGapsEnabled: true, vehicleRecordGaps: [{ ...ram, missing: [...ram.missing], insuranceOnPlan: true }] }))
    expect(one.find((i) => i.key === 'vehicle-records-missing')!.title).toBe('The 2016 Ford F-250 has no insurance cost, registration or service on file')
    const two = buildNeedsYouItems(inputs({ vehicleRecordGapsEnabled: true, vehicleRecordGaps: [{ ...ram, missing: [...ram.missing], insuranceOnPlan: true }, gap('a', '2019 Ford F-150', ['insurance'], 'Lee', false)] }))
    expect(two.find((i) => i.key === 'vehicle-records-missing')!.detail).toContain('2016 Ford F-250 (Sam P.): insurance cost, registration and service. 2019 Ford F-150 (Lee): insurance. ')
  })

  it('shows only when enabled and something is missing', () => {
    const gaps = [{ ...ram, missing: [...ram.missing] }]
    expect(buildNeedsYouItems(inputs({ vehicleRecordGapsEnabled: false, vehicleRecordGaps: gaps })).some((i) => i.key === 'vehicle-records-missing')).toBe(false)
    expect(buildNeedsYouItems(inputs({ vehicleRecordGapsEnabled: true, vehicleRecordGaps: null })).some((i) => i.key === 'vehicle-records-missing')).toBe(false)
    expect(buildNeedsYouItems(inputs({ vehicleRecordGapsEnabled: true, vehicleRecordGaps: [] })).some((i) => i.key === 'vehicle-records-missing')).toBe(false)
  })
})

describe('lien-notice-sign (v2.5087)', () => {
  it('the leader’s signatures on approved notices: one line with the count, ranked above his approvals; quiet for the office, at zero, and for a summary without the count', () => {
    const base = {
      office: { jobs: 0, months: 0, dollars: 0, needsOwner: 0, earliestDeadline: null, ready: 3, next: { deadline: null, notices: 0, dollars: 0, gcIds: [], gcNames: [], toDraft: 0, needsOwner: 0, affidavitBy: null } },
      leader: { jobs: 0, dollars: 0, earliestDeadline: null, affidavitBy: null, toSign: 3 },
      held: 0,
      missed: { jobs: 0, months: 0, dollars: 0, lines: [], lateNotice: { jobs: 0, months: 0, dollars: 0, by: null }, gone: { jobs: 0, months: 0, dollars: 0 } },
    }
    const leader = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: base, lienDeskLeader: true }))
    expect(leader.map((i) => i.key)).toEqual(['lien-notice-sign'])
    expect(leader[0]?.title).toBe('Sign 3 lien notices before the run')
    expect(leader[0]?.figure).toBe('3')
    expect(leader[0]?.actionLabel).toBe('Sign them')
    expect(leader[0]?.severity).toBe('blue')
    const one = buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: { ...base, leader: { ...base.leader, toSign: 1 } }, lienDeskLeader: true }))
    expect(one[0]?.title).toBe('Sign a lien notice before the run')
    expect(one[0]?.actionLabel).toBe('Sign it')
    expect(buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: base, lienDeskLeader: false })).map((i) => i.key)).toEqual([])
    expect(buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: { ...base, leader: { ...base.leader, toSign: 0 } }, lienDeskLeader: true }))).toEqual([])
    expect(buildNeedsYouItems(inputs({ lienDeskEnabled: true, lienDesk: { ...base, leader: { jobs: 0, dollars: 0, earliestDeadline: null, affidavitBy: null } }, lienDeskLeader: true }))).toEqual([])
    // Signing ranks above approving: a quick press that unblocks the run.
    expect(NEEDS_YOU_RANK['lien-notice-sign']).toBeLessThan(NEEDS_YOU_RANK['lien-notice-approve'])
  })
})

describe('robot-asleep and robot-blocked (v2.5734, punch list #142)', () => {
  const nowMs = Date.parse('2026-10-21T19:38:00Z')
  it('the fleet asleep: the owner hears since when, with the fix, snooze and dismiss until the next round', () => {
    const items = buildNeedsYouItems(inputs({ robotSilenceEnabled: true, robotSilence: { lastSeenAt: '2026-10-21T19:05:00Z', asleep: true }, nowMs }))
    const it1 = items.find((i) => i.key === 'robot-asleep')!
    expect(it1.severity).toBe('amber')
    expect(it1.title).toBe('The robots have not made a round since 2:05 PM')
    expect(it1.detail).toBe('The Mac is asleep, or its rounds were never set up. Wake it. The rounds start again on their own. If they stay quiet, press Set up on this Mac on the Console with the rounds ticked.')
    expect(it1.actionLabel).toBe('Open the Console')
    expect(it1.secondary?.map((s) => s.key)).toEqual(['snooze', 'dismiss'])
  })
  it('awake, disabled or never → no item', () => {
    expect(buildNeedsYouItems(inputs({ robotSilenceEnabled: true, robotSilence: { lastSeenAt: '2026-10-21T19:36:00Z', asleep: false }, nowMs })).some((i) => i.key === 'robot-asleep')).toBe(false)
    expect(buildNeedsYouItems(inputs({ robotSilenceEnabled: false, robotSilence: { lastSeenAt: '2026-10-21T19:05:00Z', asleep: true }, nowMs })).some((i) => i.key === 'robot-asleep')).toBe(false)
    expect(buildNeedsYouItems(inputs({ robotSilenceEnabled: true, robotSilence: { lastSeenAt: null, asleep: false }, nowMs })).some((i) => i.key === 'robot-asleep')).toBe(false)
  })
  it('the robot blocked on the plans: one bid names it, several count them, the needs sheet is the door', () => {
    const one = buildNeedsYouItems(inputs({ robotBlockedEnabled: true, robotBlocked: { count: 1, first: { bidId: 'b-507', bidNumber: '507', project: 'Live Oak Pediatrics' } } })).find((i) => i.key === 'robot-blocked')!
    expect(one.title).toBe('The robot is blocked on b507 Live Oak Pediatrics')
    expect(one.detail).toBe("It cannot open the plans. Share the folder with the robots' account, or attach the PDF. It reruns on the next round.")
    expect(one.actionLabel).toBe('Open the needs sheet')
    expect(one.figure).toBe('1')
    const two = buildNeedsYouItems(inputs({ robotBlockedEnabled: true, robotBlocked: { count: 2, first: { bidId: 'b-507', bidNumber: '507', project: 'Live Oak Pediatrics' } } })).find((i) => i.key === 'robot-blocked')!
    expect(two.title).toBe('The robot is blocked on 2 bids')
    expect(buildNeedsYouItems(inputs({ robotBlockedEnabled: true, robotBlocked: { count: 0, first: null } })).some((i) => i.key === 'robot-blocked')).toBe(false)
  })
  it('the robot’s fixtures that wait on her check: one bid names it, several count them, Counts is the door', () => {
    const first = { bidId: 'b-9001', bidNumber: '9001', project: 'ZZ Test Ridgeway medical office', found: 8, foundAt: '2026-12-08T15:14:00Z' }
    const one = buildNeedsYouItems(inputs({ robotFixturesWaitEnabled: true, robotFixturesWait: { count: 1, first } })).find((i) => i.key === 'robot-fixtures-wait')!
    expect(one.title).toBe('The robot found 8 fixtures on ZZ Test Ridgeway medical office')
    expect(one.detail).toBe('Check them to see them. About 3 minutes.')
    expect(one.actionLabel).toBe('Check them')
    expect(one.figure).toBe('1')
    expect(one.severity).toBe('amber')
    const two = buildNeedsYouItems(inputs({ robotFixturesWaitEnabled: true, robotFixturesWait: { count: 2, first } })).find((i) => i.key === 'robot-fixtures-wait')!
    expect(two.title).toBe('The robot found fixtures on 2 bids')
    expect(buildNeedsYouItems(inputs({ robotFixturesWaitEnabled: true, robotFixturesWait: null })).some((i) => i.key === 'robot-fixtures-wait')).toBe(false)
    expect(buildNeedsYouItems(inputs({ robotFixturesWaitEnabled: false, robotFixturesWait: { count: 1, first } })).some((i) => i.key === 'robot-fixtures-wait')).toBe(false)
  })
})

describe('robot-answered (v2.5737, punch list #142)', () => {
  it('the asker hears the robot answered, blue, with the Plans panel as the door', () => {
    const items = buildNeedsYouItems(inputs({ robotAnswered: { count: 1, title: 'The robot answered your question on b511', detail: 'Is there a grease interceptor on this job? Open the bid\'s Plans panel to read the answer.', firstBidId: 'h1' } }))
    const it1 = items.find((i) => i.key === 'robot-answered')!
    expect(it1.severity).toBe('blue')
    expect(it1.actionLabel).toBe('Open the Plans panel')
    expect(it1.figure).toBe('1')
    expect(buildNeedsYouItems(inputs({ robotAnswered: null })).some((i) => i.key === 'robot-answered')).toBe(false)
  })
})
