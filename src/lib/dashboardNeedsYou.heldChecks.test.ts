import { describe, expect, it } from 'vitest'
import { NEEDS_YOU_RANK, buildNeedsYouItems, type NeedsYouInputs } from './dashboardNeedsYou'
import type { HeldChecksNeedsYouLine } from './jobs/heldCheck'
import { NEEDS_YOU_ITEM_ACTOR, groupNeedsYouItems } from './needsYouActor'
import { needsYouDoor, needsYouSecondaryDoor } from './needsYouDoors'
import { NEEDS_YOU_SOURCES, needsYouSourceEnabled } from './needsYouSources'
import { plainWordsFailures } from './plainWords'
import { plainSentence } from './valuesInPlace'

/**
 * The held checks' line (punch list #437, piece 3): a check at the bank that nobody has held for its bills, or one
 * the bank has answered. Its own file, as the Customers line has: two cards' tests at the shared file's end conflict.
 * Every name, check number and amount here is made up.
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

const one: HeldChecksNeedsYouLine = {
  count: 1,
  tone: 'amber',
  title: 'A check is at the bank.',
  detail: '$16,455.50, check 1184, from Marisol Okafor. The bank says it clears Dec 2. It fits 4 bills at one address.',
  shown: '$16,455.50, check 1184, from Marisol Okafor. The bank says it clears Dec 2. It fits 4 bills at one address.',
  figure: '',
  press: { act: 'hold', label: 'Hold it for these 4 bills' },
  links: [
    { act: 'see', label: 'See its bills \u203a' },
    { act: 'else', label: 'It is for something else \u203a' },
  ],
  checkId: 'b1',
  holdId: null,
}
const several: HeldChecksNeedsYouLine = { count: 3, tone: 'red', title: '3 checks to look at', detail: '2 at the bank with no hold. 1 the bank has answered.', shown: '2 at the bank with no hold. 1 the bank has answered.', figure: '3', press: { act: 'all', label: 'See the checks \u203a' }, links: [], checkId: null, holdId: null }
const card = (line: HeldChecksNeedsYouLine | null) => buildNeedsYouItems(inputs({ heldChecks: line })).find((i) => i.key === 'held-checks')

describe('held-checks (punch list #437, piece 3)', () => {
  it('draws nothing with no line', () => {
    expect(card(null)).toBeUndefined()
    expect(buildNeedsYouItems(inputs()).some((i) => i.key === 'held-checks')).toBe(false)
  })

  it('says one check under Checks with the hold as its press and its two other doors as links', () => {
    const c = card(one)!
    expect(c).toMatchObject({ severity: 'amber', kicker: 'Checks', title: one.title, detail: one.detail, figure: '', actionLabel: 'Hold it for these 4 bills' })
    expect(c.secondary).toEqual([
      { key: 'held-see', label: 'See its bills \u203a' },
      { key: 'held-else', label: 'It is for something else \u203a' },
    ])
    expect(c.shown).toEqual({ title: one.title, names: one.shown, peek: null, chips: [] })
    expect(plainWordsFailures(`${c.title} ${plainSentence(c.detail)}`)).toEqual([])
  })

  it('says several as a count with one press and no links, red when one came back', () => {
    const c = card(several)!
    expect(c).toMatchObject({ severity: 'red', title: '3 checks to look at', figure: '3', actionLabel: 'See the checks \u203a' })
    expect(c.secondary).toBeUndefined()
  })

  it('a cleared check with liens to release is a blue line', () => {
    expect(card({ ...one, tone: 'green', press: { act: 'release', label: 'Release the liens \u203a' }, links: [], checkId: null, holdId: 'h1' })?.severity).toBe('blue')
  })

  it('is the office\u2019s line, on the received-money tier beside the deposits to match', () => {
    expect(NEEDS_YOU_ITEM_ACTOR['held-checks']).toBe('assistant')
    expect(NEEDS_YOU_RANK['held-checks']).toBe(NEEDS_YOU_RANK['ar-deposits'])
    const items = buildNeedsYouItems(inputs({ heldChecks: one, arBankEnabled: true, arBankUnallocatedCount: 2 }))
    expect(items.map((i) => i.key).sort()).toEqual(['ar-deposits', 'held-checks'])
    expect(groupNeedsYouItems(items, 'assistant').yours.map((i) => i.key)).toContain('held-checks')
  })

  it('is read for the office\u2019s four on both hosts and for nobody else', () => {
    expect(NEEDS_YOU_SOURCES).toContain('heldChecks')
    for (const role of ['dev', 'master_technician', 'assistant', 'controller'] as const) {
      expect(needsYouSourceEnabled('heldChecks', role, 'dashboard')).toBe(true)
      expect(needsYouSourceEnabled('heldChecks', role, 'quickfill')).toBe(true)
    }
    for (const role of ['estimator', 'primary', 'superintendent', 'subcontractor', 'helpers'] as const) expect(needsYouSourceEnabled('heldChecks', role, 'dashboard')).toBe(false)
  })

  it('its door is the press the line worked out, and the card when nothing says which', () => {
    expect(needsYouDoor({ key: 'held-checks' }, { role: 'assistant', heldCheckAct: 'hold' }, 'dashboard')).toEqual({ kind: 'held-check', act: 'hold' })
    expect(needsYouDoor({ key: 'held-checks' }, { role: 'assistant', heldCheckAct: 'case' }, 'quickfill')).toEqual({ kind: 'held-check', act: 'case' })
    expect(needsYouDoor({ key: 'held-checks' }, { role: 'assistant' }, 'dashboard')).toEqual({ kind: 'held-check', act: 'all' })
    expect(needsYouSecondaryDoor({ key: 'held-checks' }, 'held-see')).toEqual({ kind: 'held-check', act: 'see' })
    expect(needsYouSecondaryDoor({ key: 'held-checks' }, 'held-else')).toEqual({ kind: 'held-check', act: 'else' })
  })
})
