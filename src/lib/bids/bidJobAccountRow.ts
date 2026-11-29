/**
 * One supply house's account on the job a bid became, as `list_bid_job_account_strip` answers it.
 * Its home is here, under `src/lib`, so the lowest layer can name it without reading the hook
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/hooks/useBidJobAccountStrip.ts` exports it again.
 */

export interface BidJobAccountRow {
  bid_id: string
  job_id: string | null
  job_hcp_number: string | null
  job_click_number: string | null
  job_name: string | null
  job_address: string | null
  supply_house_id: string
  house_name: string
  policy: string | null
  quoted: boolean
  status: string | null
  account_ref: string | null
  opened_via: string | null
  opened_at: string | null
  requested_at: string | null
  rep_contact_id: string | null
  rep_name: string | null
  rep_phone: string | null
  rep_email: string | null
}
