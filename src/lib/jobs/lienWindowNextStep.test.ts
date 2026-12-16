import { describe, expect, it } from 'vitest'
import type { LienTimelineNext } from './lienTimeline'
import { LIEN_AFFIDAVIT_TAB_HELD_SELECTOR, LIEN_AFFIDAVIT_TAB_SPOT_SELECTOR, LIEN_RELEASE_TAB_SPOT_SELECTOR, LIEN_WINDOW_DESK_STEP_IS_THE_OFFICES, lienNextStepDaysWords, lienReleaseTabSpot, lienWindowNextPress, lienWindowNextStep } from './lienWindowNextStep'

const next = (over: Partial<LienTimelineNext>): LienTimelineNext => ({ kind: 'notice', words: 'Send the § 53.056 notice by Oct 15.', aside: '', date: '2026-10-15', daysLeft: 10, tone: 'amber', act: { kind: 'footer', label: 'Send for approval ›' }, ...over })

describe('lienWindowNextStep', () => {
  it('a notice and a retainage notice are worked on the Lien desk, on this job', () => {
    const n = lienWindowNextStep(next({}), null)
    expect([n.words, n.daysWords, n.tone]).toEqual(['Send the § 53.056 notice by Oct 15.', '10 days left', 'amber'])
    expect(n.button).toEqual({ label: 'Open it on the Lien desk', door: { to: 'desk', kind: 'notice' } })
    expect(lienWindowNextStep(next({ kind: 'retainage' }), null).button?.door).toEqual({ to: 'desk', kind: 'retainage' })
  })

  it('the affidavit, its service and the release of record are made in this window: the button switches the tab', () => {
    expect(lienWindowNextStep(next({ kind: 'affidavit' }), null).button).toEqual({ label: 'Go to the affidavit', door: { to: 'tab', tab: 'affidavit' } })
    // A filed lien's copies: the press reads the stage they are at (`lienServeStage.ts`).
    expect(lienWindowNextStep(next({ kind: 'serve' }), null).button).toEqual({ label: 'Print the copies to mail', door: { to: 'tab', tab: 'affidavit' } })
    expect(lienWindowNextStep(next({ kind: 'serve' }), null, 'record').button).toEqual({ label: 'Enter mail numbers', door: { to: 'tab', tab: 'affidavit' } })
    expect(lienWindowNextStep(next({ kind: 'release' }), null).button).toEqual({ label: 'Go to the release of record', door: { to: 'tab', tab: 'release_record' } })
  })

  it('an affidavit not drafted, waiting on approval or on hold is worked on the Lien desk; one held by a fact stays on the tab (v2.7187, punch list #335, row 2)', () => {
    const desk = { label: 'Open it on the Lien desk', door: { to: 'desk', kind: 'affidavit' } }
    const tab = { label: 'Go to the affidavit', door: { to: 'tab', tab: 'affidavit' } }
    expect(lienWindowNextStep(next({ kind: 'affidavit', affidavitState: 'to_draft' }), null).button).toEqual(desk)
    expect(lienWindowNextStep(next({ kind: 'affidavit', affidavitState: 'awaiting' }), null).button).toEqual(desk)
    expect(lienWindowNextStep(next({ kind: 'affidavit', affidavitState: 'held' }), null).button).toEqual(desk)
    // The tab lists the facts with their doors, and it is where an approved affidavit is printed and recorded.
    expect(lienWindowNextStep(next({ kind: 'affidavit', affidavitState: 'needs_property' }), null).button).toEqual(tab)
    expect(lienWindowNextStep(next({ kind: 'affidavit', affidavitState: 'ready' }), null).button).toEqual(tab)
    expect(lienWindowNextStep(next({ kind: 'affidavit', affidavitState: '' }), null).button).toEqual(tab)
    // No lien attaches to public property: no day, so no countdown beside the step.
    expect(lienWindowNextStep(next({ kind: 'affidavit', affidavitState: 'needs_property', date: '', daysLeft: null }), null).daysWords).toBe('')
  })

  it('counsel’s step and a finished path have no button; a finished path shows no countdown', () => {
    expect(lienWindowNextStep(next({ kind: 'suit' }), null).button).toBeNull()
    const gone = lienWindowNextStep(next({ kind: 'lien_gone', daysLeft: -30 }), null)
    expect([gone.button, gone.daysWords]).toEqual([null, ''])
    expect(lienWindowNextStep(next({ kind: 'none', daysLeft: null }), null).daysWords).toBe('')
  })

  it('says who we wait on when the move is not ours', () => {
    expect(lienWindowNextStep(next({}), { who: 'gc', words: 'payment or a reply' } as never).waitingWords).toBe('Waiting on the GC: payment or a reply')
    expect(lienWindowNextStep(next({}), { who: 'ours', words: 'the draft' } as never).waitingWords).toBe('')
    expect(lienWindowNextStep(next({}), null).waitingWords).toBe('')
  })

  it('the days read late, today, or left', () => {
    expect([lienNextStepDaysWords(-4), lienNextStepDaysWords(-1), lienNextStepDaysWords(0), lienNextStepDaysWords(1), lienNextStepDaysWords(12), lienNextStepDaysWords(null)]).toEqual(['4 days late', '1 day late', 'today', '1 day left', '12 days left', ''])
  })
})

describe('where the release step’s press lands on the Release of record tab (finding 804)', () => {
  it('lands on the print and save presses of a release that can go', () => {
    expect(lienReleaseTabSpot({ saved: false, held: false })).toBe('actions')
    expect(LIEN_RELEASE_TAB_SPOT_SELECTOR.actions).toBe('[data-lien-release-actions]')
    // The affidavit step lands on the paper's own presses (v2.9230, finding 820).
    expect(LIEN_AFFIDAVIT_TAB_SPOT_SELECTOR).toBe('[data-lien-paper-actions]')
    // A held paper draws none of them, so the step lands on the first check that is not met (finding 891).
    expect(LIEN_AFFIDAVIT_TAB_HELD_SELECTOR).toBe('[data-lien-affidavit-check="unmet"]')
  })

  it('lands on what holds it while money or a check holds the release', () => {
    expect(lienReleaseTabSpot({ saved: false, held: true })).toBe('money')
    expect(LIEN_RELEASE_TAB_SPOT_SELECTOR.money).toBe('[data-lien-release-money]')
  })

  it('lands on the county’s stamp once a release is saved, held or not', () => {
    expect(lienReleaseTabSpot({ saved: true, held: false })).toBe('stamp')
    expect(lienReleaseTabSpot({ saved: true, held: true })).toBe('stamp')
    expect(LIEN_RELEASE_TAB_SPOT_SELECTOR.stamp).toBe('[data-lien-release-stamp]')
  })
})

describe('what the band draws beside the step (finding 1003)', () => {
  const desk = { button: { label: 'Open it on the Lien desk', door: { to: 'desk', kind: 'notice' } } } as const
  const tab = { button: { label: 'Go to the affidavit', door: { to: 'tab', tab: 'affidavit' } } } as const

  it('a desk step has its press for a role the desk lets in, and says it is the office’s for anyone else', () => {
    expect(lienWindowNextPress(desk, true)).toBe('press')
    expect(lienWindowNextPress(desk, false)).toBe('office')
    expect(LIEN_WINDOW_DESK_STEP_IS_THE_OFFICES).toBe('The office does this step on the Lien desk.')
  })

  it('a step worked in the window keeps its press for everyone, and a step with no press draws nothing', () => {
    expect(lienWindowNextPress(tab, false)).toBe('press')
    expect(lienWindowNextPress({ button: null }, true)).toBe('none')
    expect(lienWindowNextPress(null, false)).toBe('none')
  })
})

