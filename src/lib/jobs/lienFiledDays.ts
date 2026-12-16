/**
 * A filed lien's filing day, at any age (v2.9393, run 23's finding 902).
 *
 * A lien in place carries its suit day, § 53.158: a year from the last day its affidavit could have been filed
 * (`suitDeadlineFor`). The desk took that day from the rows of its affidavit windows and its closed days. The
 * windows keep a job only while its day is no more than seven days past, and the closed days keep an older day only
 * where nothing was filed. So from the eighth day a filed lien had no day on the desk, and no suit day: the *Lien in
 * place* row with **Call counsel**, the red chip and the lapsed bin could not draw for a real lien.
 *
 * `list_lien_filed_days` reads that day for every job with a live filed affidavit. It fills in where the desk's own
 * rows have none and never replaces one of theirs: both come from the same database rule, and the desk's rows are
 * the ones its Board draws from.
 */

export type LienFiledDayRow = { job_id: string; deadline: string }

/** The read's rows as the desk keeps them: a job and its day, nothing else. A row short either is dropped. */
export function lienFiledDayRows(raw: unknown): LienFiledDayRow[] {
  if (!Array.isArray(raw)) return []
  const out: LienFiledDayRow[] = []
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue
    const row = r as Record<string, unknown>
    const jobId = typeof row.job_id === 'string' ? row.job_id : ''
    const day = typeof row.deadline === 'string' ? row.deadline.slice(0, 10) : ''
    if (jobId && /^\d{4}-\d{2}-\d{2}$/.test(day)) out.push({ job_id: jobId, deadline: day })
  }
  return out
}

/**
 * Each job's last day to file, for the suit day that hangs on it: the desk's own row where it has one, the filed
 * lien's day where it has none.
 */
export function lienFilingDayByJob(
  deskRows: ReadonlyArray<{ job_id: string; deadline: string | null | undefined }>,
  filedDays: ReadonlyArray<LienFiledDayRow>,
): Map<string, string> {
  const by = new Map<string, string>()
  for (const r of filedDays) by.set(r.job_id, r.deadline)
  for (const r of deskRows) if (r.deadline) by.set(r.job_id, r.deadline)
  return by
}

/**
 * The jobs whose detail the desk reads: every job on one of its four lists, then every job with a filed lien (finding
 * 975). A lien recorded by hand on a job with no desk paper and outside the lists' dates was on none of them, so its
 * filings were never read and its copies never reached *Filed · copies to mail*. The filed-lien read adds the job and
 * no row: the lists stay as they were. Each job once, the lists' order first.
 */
export function lienDeskJobIds(lists: ReadonlyArray<ReadonlyArray<{ job_id: string }>>, filedDays: ReadonlyArray<LienFiledDayRow>): string[] {
  return [...new Set([...lists.flatMap((list) => list.map((r) => r.job_id)), ...filedDays.map((d) => d.job_id)])]
}
