/**
 * A job's team (`jobs_ledger_team_members`): who the pickers offer, and the diff a save writes.
 *
 * The Edit Job form's Team row, the people window on Job activity / notes and the dev seat's `plan_job_team` all
 * change the same rows, so the two rules they share live here once: the roles a picker lists, and what a wanted
 * team asks of the team on record. It lives under `_shared` so the edge function reads it by path; the app reads it
 * through `src/lib/jobs/jobTeam.ts`, which exports it again, and it is no part of the generated kernel copy.
 * Pure: no imports, no env, no network. Tests: `src/lib/jobs/jobTeam.test.ts`.
 */

/**
 * The roles a job's people picker lists. A dev's own row is listed for a dev alone (`JOB_TEAM_DEV_ROLE`), the
 * roster's rule for dev rows. The enum's two retired roles, owner and master, are in neither.
 */
export const JOB_TEAM_PICKER_ROLES = ['assistant', 'master_technician', 'subcontractor', 'helpers', 'estimator', 'primary', 'superintendent', 'controller'] as const

/** The role a picker adds when the person choosing is a dev. */
export const JOB_TEAM_DEV_ROLE = 'dev'

/** True when a job's people picker lists this role for the person choosing. */
export function jobTeamPickerOffersRole(role: string | null | undefined, viewerIsDev: boolean): boolean {
  if (!role) return false
  if (role === JOB_TEAM_DEV_ROLE) return viewerIsDev
  return (JOB_TEAM_PICKER_ROLES as readonly string[]).includes(role)
}

/** What a wanted team asks of the team on record: the ids to insert and the ids to delete, each in its list's order. */
export function diffTeamMemberIds(
  currentIds: string[],
  persistedIds: Iterable<string>,
): { toAdd: string[]; toRemove: string[] } {
  const persisted = new Set(persistedIds)
  const current = new Set(currentIds)
  return {
    toAdd: [...current].filter((id) => !persisted.has(id)),
    toRemove: [...persisted].filter((id) => !current.has(id)),
  }
}
