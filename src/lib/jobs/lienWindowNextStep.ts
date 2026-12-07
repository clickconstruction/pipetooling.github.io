/**
 * The job's Lien window names its next step (punch list #82, PR 3): one card above the papers
 * that says what to do now, how long there is, and one button that goes there. Pure: it reads
 * the timeline's own *Next on the path* (`lienTimeline.ts`) and adds only where the button goes.
 *
 * A § 53.056 notice or a retainage notice is drafted, approved and sent on the Lien desk, so
 * those buttons open the desk on this job. The affidavit, its service and the release of
 * record are made in this window, so those buttons switch its tab. A step that is counsel's,
 * or a path with nothing left on it, has no button.
 *
 * An affidavit that is not drafted, waits on approval or is on hold (v2.7187, punch list #335, row 2)
 * is worked on the desk's Affidavits list, so that step's button opens the desk there. One
 * held by a fact stays on this window's tab, which lists the facts with their doors.
 */
import { LIEN_SERVE_STAGE_WORDS, type LienServeStage } from './lienServeStage'
import type { LienTimelineNext, LienTimelineWaitingOn } from './lienTimeline'
import type { StagesLienWindowTab } from './stagesDeepLinks'

/**
 * The names on the window's paper tabs (v2.7181, punch list #335, row 6). The third read *Mechanic's lien* while the billed
 * row, the header above it and the Lien desk all call that paper the affidavit, so a person told to *File the
 * affidavit* looked for a tab that was not there. A screen label only: no notice, affidavit or letter prints it.
 */
export const LIEN_WINDOW_TAB_LABEL: Record<StagesLienWindowTab, string> = {
  demand: 'Demand letter',
  notice: '§ 53.056 notice',
  affidavit: 'Lien affidavit',
  release_record: 'Release of record',
}

export type LienWindowNextDoor = { to: 'desk'; kind: 'notice' | 'retainage' | 'affidavit' } | { to: 'tab'; tab: 'notice' | 'affidavit' | 'release_record' }

export type LienWindowNextStep = {
  words: string
  aside: string
  /** "10 days left", "today", "4 days late"; '' when the step has no day. */
  daysWords: string
  tone: LienTimelineNext['tone']
  /** "Waiting on the GC: …" — '' when the move is ours or nobody's. */
  waitingWords: string
  button: { label: string; door: LienWindowNextDoor } | null
}

/**
 * Where the release step's press lands on the Release of record tab (finding 804). Until v2.9175 the press only picked
 * the tab, so on a tab already picked it did nothing a person could see. It now lands on the part of the tab the step's
 * work is on: the county's stamp once a release is saved, the line that says what holds it while money or a check
 * holds the release, and the print and save presses otherwise.
 */
export type LienReleaseTabSpot = 'stamp' | 'money' | 'actions'

export function lienReleaseTabSpot(i: { saved: boolean; held: boolean }): LienReleaseTabSpot {
  if (i.saved) return 'stamp'
  return i.held ? 'money' : 'actions'
}

export const LIEN_RELEASE_TAB_SPOT_SELECTOR: Record<LienReleaseTabSpot, string> = {
  stamp: '[data-lien-release-stamp]',
  money: '[data-lien-release-money]',
  actions: '[data-lien-release-actions]',
}

/**
 * Where **Go to the affidavit ›** lands on the Lien affidavit tab (v2.9230, finding 820): the paper's own presses. On a
 * tab already picked the press only picked the tab again, the dead press finding 804 mended for the release.
 */
export const LIEN_AFFIDAVIT_TAB_SPOT_SELECTOR = '[data-lien-paper-actions]'

/**
 * Where the same press lands while the paper is held by its checks (finding 891): the first check that is not met.
 * A held paper draws none of its presses, so the press had nowhere to land and said nothing.
 */
export const LIEN_AFFIDAVIT_TAB_HELD_SELECTOR = '[data-lien-affidavit-check="unmet"]'

export function lienNextStepDaysWords(daysLeft: number | null): string {
  if (daysLeft == null) return ''
  if (daysLeft < 0) return `${-daysLeft} ${daysLeft === -1 ? 'day' : 'days'} late`
  if (daysLeft === 0) return 'today'
  return `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`
}

const WHO: Record<string, string> = { ours: '', gc: 'the GC', owner: 'the owner', county: 'the county', counsel: 'counsel', bank: 'the bank' }

export function lienWindowNextStep(next: LienTimelineNext, waitingOn: LienTimelineWaitingOn | null, /** Where a filed lien's copies stand (`lienServeStage.ts`); absent reads as still to print. */ serveStage?: LienServeStage | null): LienWindowNextStep {
  let button: LienWindowNextStep['button'] = null
  switch (next.kind) {
    case 'notice':
    case 'late_notice':
      button = { label: 'Open it on the Lien desk', door: { to: 'desk', kind: 'notice' } }
      break
    case 'retainage':
      button = { label: 'Open it on the Lien desk', door: { to: 'desk', kind: 'retainage' } }
      break
    case 'affidavit':
      button =
        next.affidavitState === 'to_draft' || next.affidavitState === 'awaiting' || next.affidavitState === 'held'
          ? { label: 'Open it on the Lien desk', door: { to: 'desk', kind: 'affidavit' } }
          : { label: 'Go to the affidavit', door: { to: 'tab', tab: 'affidavit' } }
      break
    case 'serve':
      // The step's stage names the press, as on the desk's doors. *Record the service* until v2.7816.
      button = { label: LIEN_SERVE_STAGE_WORDS[serveStage ?? 'print'], door: { to: 'tab', tab: 'affidavit' } }
      break
    case 'release':
      button = { label: 'Go to the release of record', door: { to: 'tab', tab: 'release_record' } }
      break
    case 'suit':
    case 'lien_gone':
    case 'none':
      break
  }
  const who = waitingOn ? WHO[waitingOn.who] ?? '' : ''
  return {
    words: next.words,
    aside: next.aside,
    // A step with nothing left to do carries a day the clock stopped on, not a countdown.
    daysWords: next.kind === 'none' || next.kind === 'lien_gone' ? '' : lienNextStepDaysWords(next.daysLeft),
    tone: next.tone,
    waitingWords: waitingOn && who ? `Waiting on ${who}: ${waitingOn.words}` : '',
    button,
  }
}

/**
 * What the band draws beside the step (finding 1003). A step worked on the Lien desk has its press for the roles the
 * desk lets in. Anyone else who reads the window, a primary on their own job say, was handed the same press, and it
 * closed the window and landed them on the Dashboard with no word. They are told who does the step instead.
 */
export const LIEN_WINDOW_DESK_STEP_IS_THE_OFFICES = 'The office does this step on the Lien desk.'
/** The same step on a ZZ test job the desk leaves out (finding 1002): the office reads why the band has no press. */
export const LIEN_WINDOW_DESK_HIDES_TEST_JOBS = 'This step is worked on the Lien desk. The desk leaves test jobs out.'

export function lienWindowNextPress(step: Pick<LienWindowNextStep, 'button'> | null, mayOpenDesk: boolean): 'press' | 'office' | 'none' {
  const door = step?.button?.door
  if (!door) return 'none'
  if (door.to === 'tab') return 'press'
  return mayOpenDesk ? 'press' : 'office'
}

/** A reload of the window's lien records that failed (finding 817, v2.9240): the window keeps what it holds and says so. */
export const LIEN_WINDOW_FILINGS_UNREAD = 'The job’s lien records could not be read again. Close this window and open it again before you save.'
