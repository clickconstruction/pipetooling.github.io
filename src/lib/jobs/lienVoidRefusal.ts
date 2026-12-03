/**
 * The void that is refused, and the void that takes words (finding 816, punch list #479, step 7).
 *
 * Voiding a filed affidavit that has a live release left the release with no lien. Payoffs, the Board and the tab
 * then offered a second release. The owner's answer (2026-12-02): the void is refused by a window, and its one blue
 * press takes the person to the release and shows where to press. The drawing is `mockup.html` on the card.
 *
 *   - **A saved release.** *Void the release first*, with **Take me there ›**. The press lights **Void** on the
 *     release's own line, with a line that says what to press. Once the release is voided, the affidavit's line
 *     says it can be voided now.
 *   - **A release the county recorded.** *The county recorded this lien's release*, with **Go to the release of
 *     record ›** beside Close. The press opens that lien's release on its paper and voids nothing.
 *
 * A release the county recorded voided from its own line with the same two presses as any record, and no words.
 * Its **Void** now opens a confirm window (the owner's pick of 2026-12-03): the county's record stands whatever the
 * app holds, the safe press keeps the release, and the red press names the act. A county day typed on the wrong
 * release still has a way out.
 *
 * Nothing here voids anything. The app counts the days and does not judge the law.
 */
import type { ConfirmDialogOptions } from '../confirmDialogPress'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { releaseForAffidavit, releaseOwnInstrument, type LienPayoffAffidavit, type LienPayoffRelease } from './lienPayoff'

type FilingLike = LienPayoffAffidavit & LienPayoffRelease & { kind: string }

/** Why an affidavit's void is refused: its release is saved, or the county has recorded it. */
export type AffidavitVoidRefusal = { kind: 'saved'; releaseId: string; savedYmd: string } | { kind: 'recorded'; releaseId: string; recordedYmd: string; instrument: string }

/**
 * Whether the void of this affidavit is refused. `live` is the job's filings with the voided ones left out. The
 * release is the affidavit's own as every other surface reads it (`releaseForAffidavit`): the one that names it, or
 * on a job with one filed lien the one saved before the key was kept. Null lets the void go on.
 */
export function affidavitVoidRefusal<F extends FilingLike>(affidavit: F, live: ReadonlyArray<F>): AffidavitVoidRefusal | null {
  if (affidavit.kind !== 'affidavit' || !affidavit.filed_at) return null
  const filed = live.filter((f) => f.kind === 'affidavit' && f.filed_at)
  const release = releaseForAffidavit(
    affidavit,
    live.filter((f) => f.kind === 'release_of_record'),
    filed.length,
  )
  if (!release) return null
  const recordedYmd = (release.filed_at ?? '').slice(0, 10)
  if (recordedYmd) return { kind: 'recorded', releaseId: release.id, recordedYmd, instrument: releaseOwnInstrument(release) }
  return { kind: 'saved', releaseId: release.id, savedYmd: calendarYmdInAppTzFromIso(release.created_at) }
}

/** The window that refuses the void. Its blue press is the way on, so it is the plain confirm: Cancel or Close is quiet. */
export function affidavitVoidRefusalWindow(refusal: AffidavitVoidRefusal, fmt: (ymd: string) => string): ConfirmDialogOptions {
  if (refusal.kind === 'saved') {
    return {
      title: 'Void the release first',
      message: `This lien has a release of record, saved ${fmt(refusal.savedYmd)}. A release needs its lien.\n\nVoid the release. Then void the affidavit.`,
      confirmLabel: 'Take me there ›',
      cancelLabel: 'Cancel',
    }
  }
  return {
    title: 'The county recorded this lien’s release',
    message: `${recordedSentence('The release', refusal.recordedYmd, refusal.instrument, fmt)} The county’s record stands.\n\nAsk counsel before either paper is voided.`,
    confirmLabel: 'Go to the release of record ›',
    cancelLabel: 'Close',
  }
}

/** True for a release whose void takes words: the county's day is kept on it. */
export function releaseVoidTakesWords(f: { kind: string; filed_at: string | null }): boolean {
  return f.kind === 'release_of_record' && Boolean((f.filed_at ?? '').slice(0, 10))
}

/** The confirm window on the void of a release the county recorded. Keeping it is the safe press, and the act is red. */
export function recordedReleaseVoidWindow(release: Pick<LienPayoffRelease, 'filed_at' | 'fields'>, fmt: (ymd: string) => string): ConfirmDialogOptions {
  return {
    title: 'The county recorded this release',
    message: `${recordedSentence('It', (release.filed_at ?? '').slice(0, 10), releaseOwnInstrument(release), fmt)} Voiding it here does not undo the county’s record.\n\nAsk counsel first.`,
    confirmLabel: 'Void the release anyway',
    cancelLabel: 'Keep the release',
    danger: true,
    cancelIsSafe: true,
  }
}

function recordedSentence(subject: string, ymd: string, instrument: string, fmt: (ymd: string) => string): string {
  return instrument ? `${subject} was recorded ${fmt(ymd)} as ${instrument}.` : `${subject} was recorded ${fmt(ymd)}.`
}

/** The lines the tab draws on the way: under the release's lit **Void**, and on the affidavit's line once the release is voided. */
export const VOID_REFUSAL_WORDS = {
  pressVoidHere: 'Press Void here, then Confirm void. Then void the affidavit.',
  wayBack: 'The release is voided. The affidavit can be voided now.',
} as const

/** The **Void** press of a filing's line, for the light. */
export function filingVoidPressSelector(filingId: string): string {
  return `[data-lien-filing-row="${filingId}"] [data-lien-filing-void]`
}
