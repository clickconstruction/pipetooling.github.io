/**
 * Types `components/EstimatorInboxSection.tsx` draws from, at home under `src/lib` so a hook can name them without
 * reading a component (punch list #434). The component exports them again.
 */

export type EstimatorInboxRow = {
  id: string
  title: string
  links: string[] | null
  created_at: string | null
  from_user_id: string
  reference_summary: string | null
  /** The development the question is about (v2 PR 4): the reference line is a door to its page. */
  development_id?: string | null
  location_lat: number | null
  location_lng: number | null
  sender: { name: string | null; email: string | null } | null
  status: 'open' | 'closed'
  closed_at: string | null
  closed_by_user_id: string | null
  closed_by: { name: string | null } | null
  closed_note: string | null
  /** Customer Waiting (v2.3247): 'high' = a customer is waiting; open high rows lead the list. */
  priority?: 'normal' | 'high' | null
  priority_changed_at?: string | null
  /** Who last tapped Call on this request, and when (log_request_call). */
  last_called_at?: string | null
  last_called_by?: { name: string | null } | null
  /** Structured context (portal requests: customer, words, phone). Parsed by portalRequestPayload.ts. */
  pending_payload?: unknown
  /** Thread notes on this request (from estimator_request_notes). */
  note_count?: number
  last_note_at?: string | null
}

export type EstimatorThreadNoteRow = {
  id: string
  body: string
  created_at: string
  author: { name: string | null } | null
}
