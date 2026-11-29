import type { Database } from '../../types/database'

/**
 * A bill with the job it is on, as `BilledPaymentConfirmationModal` takes one. Their home is here, under `src/lib`,
 * so a kernel that hands the window a bill can name them without reading it
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/components/jobs/BilledPaymentConfirmationModal.tsx` exports them again.
 */

type JobsLedgerInvoice = Database['public']['Tables']['jobs_ledger_invoices']['Row']

export type JobLikeForPayment = {
  id: string
  hcp_number: string | null
  click_number?: string | null
  job_name: string | null
  revenue: number | null
  payments_made: number | null
}

export type InvoiceWithJobLike = JobsLedgerInvoice & { job: JobLikeForPayment }
