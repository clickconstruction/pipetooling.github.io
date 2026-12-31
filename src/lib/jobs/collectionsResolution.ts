import {
  appliedByInvoiceUnderRule,
  openBillRowsForJob,
  type BillTruthInvoice,
  type BillTruthPayment,
  type BillTruthJob,
} from '../billing/billTruth'
import type { JobStepperStatus } from './jobStatusStepper'
import { canManageCollections } from './stagesRoleGates'

export type Process = 'queue' | 'lien' | 'dispute' | 'dispute_queue' | 'dispute_lien'
export type Choice = 'queue' | 'lien' | 'dispute'
export type ResolutionAction = Choice | 'return' | 'resume'
export type ResolutionPreview = BillTruthJob & {
  status: JobStepperStatus
  process: Process | null
  name: string | null
  number: string | null
  address: string | null
  last_work: string | null
  payer: string
  lien_blocked: boolean
  note: string | null
  reason: string | null
  invoices: BillTruthInvoice[]
  payments: BillTruthPayment[]
}

export function canChooseResolution(role: string | null, readOnly = false) {
  return !readOnly && canManageCollections(role)
}

export function activeProcess(job: {
  collections_at?: string | null
  status: string | null
  collections_process?: string | null
}): Process | null {
  if (!job.collections_at) return null
  const route = job.collections_process
  if (route === 'lien' || route === 'dispute' || route === 'dispute_lien' || route === 'dispute_queue') return route
  return job.status === 'billed' ? 'queue' : null
}

export function processLabel(route: Process) {
  if (route === 'lien') return 'Lien Desk · Review started'
  if (route === 'queue') return 'Payment follow-up active'
  return 'Legal Desk · In dispute'
}

export function resolutionBills(job: ResolutionPreview) {
  const applied = appliedByInvoiceUnderRule([job], job.invoices, job.payments)
  const rows = openBillRowsForJob(job, job.invoices, applied)
  // A previously paid bill is history, never a reason to offer routine calls on a new shell.
  const open = rows.filter((row) => !row.settled && !(row.kind === 'shell' && job.invoices.some((i) => i.status === 'paid')))
  const drafts = job.invoices.filter((i) => i.status === 'ready_to_bill')
  const paid =
    job.invoices.filter((i) => i.status === 'paid').length + rows.filter((row) => row.kind === 'invoice' && row.settled).length
  const total = open.reduce((sum, row) => sum + Math.round(row.remaining * 100), 0) / 100
  return { open, total, paid, drafts, routine: job.status === 'billed' && total > 0 && !job.process }
}
