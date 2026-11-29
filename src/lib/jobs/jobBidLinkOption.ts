/**
 * A type `components/jobs/JobBidLinkChoiceModal.tsx` draws from, at home under `src/lib` so a hook can name it without
 * reading a component (punch list #434). The component exports it again.
 */

export type JobBidLinkOption = {
  id: string
  project_name: string | null
  bid_number: string | null
  customer_id: string | null
  customers: { name: string } | null
  service_type_id?: string | null
}
