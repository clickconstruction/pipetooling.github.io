import { describe, expect, it } from 'vitest'
import { NEEDS_YOU_RANK, buildNeedsYouItems, type NeedsYouInputs } from './dashboardNeedsYou'
import { NEEDS_YOU_ITEM_ACTOR } from './needsYouActor'
import { needsYouDoor } from './needsYouDoors'
import { needsYouSourceEnabled } from './needsYouSources'

/**
 * An unsigned change order about to stop a crew (punch list #507, decision 7), as one Needs you line. Its own file,
 * as the Follow up line has: two cards' tests at the shared file's end conflict.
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

const row = (number: number, daysLeft: number, projectId = 'p1') => ({ changeOrderId: `co-${number}`, projectId, number, daysLeft })

describe('Needs you: an unsigned change order about to stop a crew (punch list #507)', () => {
  it('says nothing while the line is off, unread or empty', () => {
    const key = (i: NeedsYouInputs) => buildNeedsYouItems(i).find((x) => x.key === 'gc-holds-stop-crew')
    expect(key(inputs({ gcHoldsStopCrewEnabled: false, gcHoldsStopCrew: { rows: [row(1, 2)] } }))).toBeUndefined()
    expect(key(inputs({ gcHoldsStopCrewEnabled: true, gcHoldsStopCrew: null }))).toBeUndefined()
    expect(key(inputs({ gcHoldsStopCrewEnabled: true, gcHoldsStopCrew: { rows: [] } }))).toBeUndefined()
  })

  it('counts the change orders in red, with the soonest one’s day', () => {
    const item = buildNeedsYouItems(inputs({ gcHoldsStopCrewEnabled: true, gcHoldsStopCrew: { rows: [row(2, -1), row(1, 3)] } })).find((x) => x.key === 'gc-holds-stop-crew')
    expect(item).toMatchObject({
      severity: 'red',
      kicker: 'GC projects',
      title: '2 unsigned change orders have stopped a crew or are about to',
      detail: 'The work it holds was planned to start 1 day ago. Get the signature, or let it start.',
      figure: '2',
      actionLabel: 'Change orders',
    })
    expect(NEEDS_YOU_RANK['gc-holds-stop-crew']).toBeLessThan(NEEDS_YOU_RANK['gc-follow-up'])
    expect(NEEDS_YOU_ITEM_ACTOR['gc-holds-stop-crew']).toBe('anyone')
  })

  it('says a hold has stopped a crew once its start day has passed (finding 1101)', () => {
    const title = (rows: ReturnType<typeof row>[]) => buildNeedsYouItems(inputs({ gcHoldsStopCrewEnabled: true, gcHoldsStopCrew: { rows } })).find((x) => x.key === 'gc-holds-stop-crew')?.title
    expect(title([row(1, -1)])).toBe('An unsigned change order has stopped a crew')
    expect(title([row(1, 0)])).toBe('An unsigned change order is about to stop a crew')
    expect(title([row(2, -3), row(1, -1)])).toBe('2 unsigned change orders have stopped a crew')
    expect(title([row(1, 1), row(2, 3)])).toBe('2 unsigned change orders are about to stop a crew')
  })

  it('is the GC money team’s alone (pick 507-i)', () => {
    for (const role of ['dev', 'master_technician', 'controller'] as const) expect(needsYouSourceEnabled('gcHoldsStopCrew', role, 'dashboard')).toBe(true)
    for (const role of ['assistant', 'estimator', 'superintendent', 'subcontractor'] as const) expect(needsYouSourceEnabled('gcHoldsStopCrew', role, 'dashboard')).toBe(false)
  })

  it('opens the one job’s Change orders window, and GC projects for more jobs', () => {
    expect(needsYouDoor({ key: 'gc-holds-stop-crew' }, { gcHoldsStopCrewProjectIds: ['p1', 'p1'] } as never, 'dashboard')).toEqual({ kind: 'href', href: '/gc?changes=p1' })
    expect(needsYouDoor({ key: 'gc-holds-stop-crew' }, { gcHoldsStopCrewProjectIds: ['p1', 'p2'] } as never, 'dashboard')).toEqual({ kind: 'href', href: '/gc' })
  })
})
