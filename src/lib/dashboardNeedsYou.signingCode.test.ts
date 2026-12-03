import { describe, expect, it } from 'vitest'
import { NEEDS_YOU_RANK, buildNeedsYouItems, type NeedsYouInputs } from './dashboardNeedsYou'
import { CODE_NEEDS_YOU_HREF, CODE_NEEDS_YOU_PRESS, codeNeedsYouItem, codeNeedsYouLines } from './contracts/codeNeedsYou'
import { NEEDS_YOU_ITEM_ACTOR } from './needsYouActor'
import { needsYouDoor } from './needsYouDoors'
import { needsYouSourceEnabled } from './needsYouSources'
import type { UserRole } from '../types/userRole'

/**
 * A signing code the viewer showed and walked off from (punch list #458, step 7b): the Needs you line that says who
 * signed after the code ended and who has not. Its own file, as the Customers line has. Every name here is made up.
 */
function inputs(overrides: Partial<NeedsYouInputs> = {}): NeedsYouInputs {
  return {
    role: 'master_technician',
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

const NOW = Date.parse('2026-12-01T18:00:00.000Z')
const after = codeNeedsYouItem(
  codeNeedsYouLines(
    [{ id: 'c1', ends_at: '2026-12-01T17:00:00.000Z', ended_at: '2026-12-01T16:30:00.000Z', site_address: '118 Old Quarry Trl, Sampleton, TX' }],
    [
      { signing_code_id: 'c1', status: 'signed', signer_consented_at: '2026-12-01T16:31:00.000Z' },
      { signing_code_id: 'c1', status: 'sent', signer_consented_at: null },
    ],
    NOW,
  ),
)

describe('the Needs you line for a signing code that ended', () => {
  it('says who signed after the code closed and who has not, in blue, with both counted in its number, and opens Agreements', () => {
    const items = buildNeedsYouItems(inputs({ signingCodeAfterEnabled: true, signingCodeAfter: after }))
    const item = items.find((i) => i.key === 'signing-code-after')!
    expect(item).toMatchObject({
      severity: 'blue',
      kicker: 'Signing code',
      title: '1 signed after you closed your signing code',
      detail: 'The code was for 118 Old Quarry Trl, Sampleton, TX. 1 more person started and has not signed. Each signed paper is on Agreements.',
      // One signed after and one more has not signed: the number counts both people the line names (finding 761).
      figure: '2',
      actionLabel: CODE_NEEDS_YOU_PRESS,
    })
    for (const host of ['dashboard', 'quickfill'] as const) expect(needsYouDoor(item, { role: 'master_technician' }, host)).toEqual({ kind: 'href', href: CODE_NEEDS_YOU_HREF })
  })

  it('is not drawn with nothing to say, or with the source off', () => {
    expect(buildNeedsYouItems(inputs({ signingCodeAfterEnabled: true, signingCodeAfter: null })).some((i) => i.key === 'signing-code-after')).toBe(false)
    expect(buildNeedsYouItems(inputs({ signingCodeAfterEnabled: false, signingCodeAfter: after })).some((i) => i.key === 'signing-code-after')).toBe(false)
    expect(buildNeedsYouItems(inputs()).some((i) => i.key === 'signing-code-after')).toBe(false)
  })

  it('is the viewer’s own line, ranked as news: under everything someone waits on', () => {
    expect(NEEDS_YOU_ITEM_ACTOR['signing-code-after']).toBe('anyone')
    expect(NEEDS_YOU_RANK['signing-code-after']).toBe(60)
    expect(NEEDS_YOU_RANK['signing-code-after']).toBeGreaterThan(NEEDS_YOU_RANK['job-papers'])
  })

  it('is read for the four roles that show a code, and for nobody else', () => {
    const all: UserRole[] = ['dev', 'master_technician', 'assistant', 'controller', 'subcontractor', 'helpers', 'estimator', 'primary', 'superintendent']
    expect(all.filter((role) => needsYouSourceEnabled('signingCodeAfter', role, 'dashboard'))).toEqual(['dev', 'master_technician', 'assistant', 'controller'])
    expect(needsYouSourceEnabled('signingCodeAfter', null, 'dashboard')).toBe(false)
  })
})
