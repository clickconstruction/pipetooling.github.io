/**
 * Finding 878 (punch list #486): the Pipeline keeps a light copy of the Lien desk's lists for its rows' chips, and
 * that copy was read again only by the presses that remembered to ask. Edit Job opened from most places reloaded the
 * jobs and left the chip on the old last day. These two say when a reload of the jobs moved a fact the desk's lists
 * are built on, so the Pipeline reads its copy again whoever made the save.
 */

/** The job facts the desk's lists are built on that a person can change from Edit Job or the Lien window. */
export interface LienDeskFactsJob {
  id: string
  gc_customer_id?: string | null
  lien_contract_ended_on?: string | null
  lien_contract_ended_how?: string | null
  lien_retainage_held?: number | string | null
  lien_last_work_on?: string | null
  uncollectible_at?: string | null
}

/** One line of facts per job, by job id. */
export function lienDeskFactsOf(jobs: ReadonlyArray<LienDeskFactsJob>): ReadonlyMap<string, string> {
  const out = new Map<string, string>()
  for (const j of jobs) {
    out.set(j.id, [j.gc_customer_id ?? '', j.lien_contract_ended_on ?? '', j.lien_contract_ended_how ?? '', j.lien_retainage_held == null ? '' : String(Number(j.lien_retainage_held)), j.lien_last_work_on ?? '', j.uncollectible_at ?? ''].join('|'))
  }
  return out
}

/**
 * True when a job in both reads carries different facts. A job that joined or left the list is a change of what the
 * page loaded, not of a job, so it reads nothing again.
 */
export function lienDeskFactsMoved(before: ReadonlyMap<string, string>, after: ReadonlyMap<string, string>): boolean {
  if (before === after) return false
  for (const [id, facts] of after) {
    const was = before.get(id)
    if (was !== undefined && was !== facts) return true
  }
  return false
}
