/**
 * Where a job's release of record stands, for every surface that reads the job as one (finding 809, punch list #479,
 * step 2).
 *
 * A release has two days. The day its row is made is the day the office saved the paper: it is then signed before a
 * notary and taken to the county. The day the county recorded it is the row's `filed_at`, kept under **The county's
 * stamp**. Only the second releases the lien: until then the lien stands on the county's record.
 *
 * Five surfaces read any live release row as released and let the day its row was made stand in for the county's
 * day: the Lien window's head, its suit stop, the stop's window, the desk's path and the Accounts Receivable chip.
 * The Release of record tab, Payoffs and the Board already told the two apart. This is the one reading they share:
 *
 *   - `none`: no release.
 *   - `saved`: the row is made and the county has not recorded it. `savedYmd` is the day it was made.
 *   - `recorded`: the county's day is kept. `recordedYmd` is that day and `instrument` the release's own number.
 *
 * Each lien reads for itself. A job stands on its newest filed lien whose release the county has not recorded, and
 * on its newest filed lien once every one is released. So on a job with two liens, one release no longer makes the
 * whole job read released. A release whose lien was voided reads for itself.
 *
 * The app counts the days and does not judge the law.
 */
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { releaseHeldShort, releaseOwnInstrument, type LienPayoffAffidavit, type LienPayoffRelease } from './lienPayoff'
import { releaseTargets } from './lienReleaseOfRecord'

export type JobReleaseState = 'none' | 'saved' | 'recorded'

type FilingLike = LienPayoffAffidavit & LienPayoffRelease & { kind: string }

export type JobReleaseStanding<F> = {
  state: JobReleaseState
  /** The filed lien the job stands on, or null when the job has none. */
  lien: F | null
  /** That lien's own release, or null. */
  release: F | null
  /** 'YYYY-MM-DD': the day the release's row was made, in the company calendar. '' with no release. */
  savedYmd: string
  /** 'YYYY-MM-DD': the day the county recorded it. '' until that day is kept. */
  recordedYmd: string
  /** The instrument number the county gave the release itself. '' until it is kept. Never the lien's own number. */
  instrument: string
}

/** `live` is the job's filings with the voided ones left out. Rows of other kinds are ignored. */
export function jobReleaseStanding<F extends FilingLike>(live: ReadonlyArray<F>): JobReleaseStanding<F> {
  const releases = live.filter((f) => f.kind === 'release_of_record')
  const targets = releaseTargets(
    live.filter((f) => f.kind === 'affidavit'),
    releases,
  )
  const open = targets.filter((t) => t.state !== 'recorded')
  const on = open[open.length - 1] ?? targets[targets.length - 1] ?? null
  // No filed lien on the job (its affidavit was voided): the newest release reads for itself.
  const release = on ? on.release : ([...releases].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0] ?? null)
  if (!release) return { state: 'none', lien: on?.affidavit ?? null, release: null, savedYmd: '', recordedYmd: '', instrument: '' }
  const recordedYmd = (release.filed_at ?? '').slice(0, 10)
  return { state: recordedYmd ? 'recorded' : 'saved', lien: on?.affidavit ?? null, release, savedYmd: calendarYmdInAppTzFromIso(release.created_at), recordedYmd, instrument: releaseOwnInstrument(release) }
}

/**
 * How many saved releases the job's path is not on are held by bills that owe again (finding 1013). A job stands on
 * one lien, so on a job with two the path can follow the lien with no release while the other lien's release sits
 * saved and held. The path's Release stop counts those, so the hold is said whichever lien the path follows.
 * `releaseHeldShort` is the rule, the one the tab, the run and Payoffs share. A recorded release is never held.
 */
export function releasesHeldOffPath<F extends FilingLike>(live: ReadonlyArray<F>, standing: Pick<JobReleaseStanding<F>, 'release'>, open: number): number {
  return live.filter((f) => f.kind === 'release_of_record' && !(f.filed_at ?? '').slice(0, 10) && f.id !== standing.release?.id && releaseHeldShort(open, f.fields)).length
}

/** A stop window's line for the release: *Released Dec 3* once the county's day is kept, *Saved Dec 2 · not yet recorded at the county* until then. */
export function releaseStopWords(standing: Pick<JobReleaseStanding<unknown>, 'state' | 'savedYmd' | 'recordedYmd'>, fmt: (ymd: string) => string): string {
  if (standing.state === 'recorded') return `Released ${fmt(standing.recordedYmd)}`
  return `Saved ${fmt(standing.savedYmd)} · not yet recorded at the county`
}
