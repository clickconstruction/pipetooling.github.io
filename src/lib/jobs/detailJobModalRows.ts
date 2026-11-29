/**
 * A type `components/jobs/DetailJobModal.tsx` draws from, at home under `src/lib` so a hook can name it without
 * reading a component (punch list #434). The component exports it again.
 */

/** Matches Dashboard `assignedJobs` / `list_assigned_jobs_for_dashboard` shape used for My schedule. */
export type DetailJobModalAssignedJobRow = {
  id: string
  hcp_number: string
  job_name: string
  job_address: string
  google_drive_link: string | null
  job_pictures_link?: string | null
  job_plans_link: string | null
  revenue: number | null
  project_id?: string | null
}
