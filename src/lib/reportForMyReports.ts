/**
 * A type `components/MyReportsModal.tsx` draws from, at home under `src/lib` so a hook can name it without
 * reading a component (punch list #434). The component exports it again.
 */

export type ReportForMyReports = {
  id: string
  template_id: string
  template_name: string
  job_display_name: string
  job_ledger_id?: string | null
  project_id?: string | null
  bid_id?: string | null
  created_at: string
  created_by_name: string
  field_values?: Record<string, string>
  reported_at_lat?: number | null
  reported_at_lng?: number | null
}
