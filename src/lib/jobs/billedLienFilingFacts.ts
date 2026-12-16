/**
 * The filing facts a billed job's lien clock stands on (finding 976, punch list #479's step 2 on the Pipeline's row).
 *
 * The billed rows' read kept one filing day a job, the earliest affidavit, and one release day a job, the latest
 * release the county recorded of any lien. The two were never matched lien to lien, so on a job with two filed
 * liens one recorded release stopped the row's clock for the other, whose copies were still owed.
 *
 * Each lien reads for itself here, as `lienReleaseStanding.ts` reads it for the Lien window: a release belongs to a
 * lien by `releaseForAffidavit`. The row stands on the earliest lien whose release the county has not recorded, since
 * its dates fall first. Only when every lien is released does the job read released. A job with no lien on file reads
 * its newest recorded release for itself, as before.
 *
 * Pure. The app counts the days and does not judge the law.
 */
import { releaseForAffidavit } from './lienPayoff'
import { isRecordedRelease } from './lienDeadlines'

export type BilledLienFilingRow = {
  id: string
  job_id: string
  kind: string
  filed_at: string | null
  created_at: string
  recording_number: string | null
  fields: unknown
  served_at?: string | null
  serve_due?: string | null
}

export type BilledLienFilingFacts = { filedYmd: string | null; servedYmd: string | null; serveDueYmd: string | null; releasedYmd: string | null }

const day = (v: string | null | undefined): string | null => (v ? v.slice(0, 10) : null)

/**
 * `live` is one job's affidavit and release rows with the voided ones left out. `createdYmd` turns a row's
 * `created_at` into its day in the company calendar: an affidavit with no filing day dates from the day it was made.
 */
export function billedLienFilingFacts(live: ReadonlyArray<BilledLienFilingRow>, createdYmd: (iso: string) => string): BilledLienFilingFacts {
  const releases = live.filter((f) => f.kind === 'release_of_record')
  const liens = live
    .filter((f) => f.kind === 'affidavit')
    .map((row) => ({ row, when: day(row.filed_at) ?? createdYmd(row.created_at ?? '') }))
    .filter((l) => l.when)
    .sort((a, b) => a.when.localeCompare(b.when) || a.row.id.localeCompare(b.row.id))
  let latestRecorded: string | null = null
  for (const r of releases) {
    if (!isRecordedRelease(r)) continue
    const when = day(r.filed_at)
    if (when && (!latestRecorded || when > latestRecorded)) latestRecorded = when
  }
  const standing = liens.find((l) => {
    const release = releaseForAffidavit({ ...l.row, amount: null, county: null }, releases, liens.length)
    return !(release && isRecordedRelease(release))
  })
  const on = standing ?? liens[0] ?? null
  return {
    filedYmd: on?.when ?? null,
    servedYmd: on ? day(on.row.served_at) : null,
    serveDueYmd: on ? day(on.row.serve_due) : null,
    // A lien still standing keeps the row's clock, whatever was recorded for the job's other liens.
    releasedYmd: standing ? null : latestRecorded,
  }
}
