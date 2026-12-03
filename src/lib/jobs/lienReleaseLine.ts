/**
 * What a release of record's line says under **Filings on this job** (finding 816, punch list #479, step 7).
 *
 * The line read *Release of record* and nothing else. On a job with two liens the two releases could not be told
 * apart, and a release whose lien was voided looked like any other. The line now names three things:
 *
 *   - its lien: *for instrument N*, or *for the lien filed November 9, 2026* when the lien has no number yet;
 *   - its own day: *saved December 2, 2026* until the county’s day is kept, then *recorded December 4, 2026*;
 *   - where it stands: *not yet recorded*, or the number the county gave the release itself.
 *
 * A release names its lien in `fields.releasesFilingId`. One saved before that key was kept belongs to the job's
 * one filed lien, as `releaseForAffidavit` reads it. A release whose lien is voided says so, and one that names no
 * lien on a job with two says that.
 *
 * The app counts the days and does not judge the law.
 */
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { releaseAffidavitId, releaseOwnInstrument, type LienPayoffRelease } from './lienPayoff'

/** A filing as the line needs it: any row of the job, voided ones included. */
export type ReleaseLineFiling = { id: string; kind: string; filed_at: string | null; recording_number: string | null; voided_at?: string | null }

/** The lien a release's line names: a live filed lien, a voided one, or none. */
export type ReleaseLineLien = { how: 'live' | 'voided'; instrument: string; filedYmd: string } | { how: 'none' }

/** The lien this release belongs to, read from every filing on the job (`all`), voided ones included. */
export function releaseLineLien(release: Pick<LienPayoffRelease, 'fields'>, all: ReadonlyArray<ReleaseLineFiling>): ReleaseLineLien {
  const affidavits = all.filter((f) => f.kind === 'affidavit')
  const named = releaseAffidavitId(release)
  const liveFiled = affidavits.filter((a) => !a.voided_at && a.filed_at)
  // A release saved before the key was kept belongs to the job's one filed lien, and to none on a job with two.
  const lien = named ? affidavits.find((a) => a.id === named) : liveFiled.length === 1 ? liveFiled[0] : undefined
  if (!lien) return { how: 'none' }
  return { how: lien.voided_at ? 'voided' : 'live', instrument: (lien.recording_number ?? '').trim(), filedYmd: (lien.filed_at ?? '').slice(0, 10) }
}

/**
 * The line's words: *for instrument 2026-0412207 · saved December 2, 2026 · not yet recorded*. `fmt` writes a day
 * ('YYYY-MM-DD') as the line's other rows do.
 */
export function releaseLineWords(release: Pick<LienPayoffRelease, 'fields' | 'created_at' | 'filed_at'>, all: ReadonlyArray<ReleaseLineFiling>, fmt: (ymd: string) => string): string {
  const lien = releaseLineLien(release, all)
  const forLien =
    lien.how === 'none'
      ? 'names no lien on this job'
      : `${lien.instrument ? `for instrument ${lien.instrument}` : lien.filedYmd ? `for the lien filed ${fmt(lien.filedYmd)}` : 'for a lien not yet filed'}${lien.how === 'voided' ? ', which is voided' : ''}`
  const recordedYmd = (release.filed_at ?? '').slice(0, 10)
  if (!recordedYmd) return `${forLien} · saved ${fmt(calendarYmdInAppTzFromIso(release.created_at))} · not yet recorded`
  const own = releaseOwnInstrument(release)
  return `${forLien} · recorded ${fmt(recordedYmd)} · ${own ? `instrument ${own}` : 'no instrument number kept'}`
}
