import { ownerReviewHold } from '../lib/jobs/lienOwnerReview'
import { readOwnerReviews } from '../lib/jobs/lienOwnerReviewIo'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { parseLienClaimCorrection } from '../lib/jobs/lienClaimCorrectionIo'
import type { LienClaimCorrection } from '../lib/jobs/lienClaimCorrection'
import { supabase } from '../lib/supabase'
import { withSupabaseRetry } from '../utils/errorHandling'
import { chunkIds } from '../lib/supabasePaging'
import { readMailPiecesBySource } from '../lib/mail/lienMailPiecesIo'
import { gcNoticeRowsWithBilledOpen } from '../lib/jobs/lienBilledOpen'
import { EMPTY_LIEN_RETAINAGE_QUEUE } from '../lib/jobs/lienDeskRetainage'
import { letterTwoByJobFrom } from '../lib/jobs/lienLetterTwo'
import { ownerCallByJobFrom } from '../lib/jobs/lienOwnerCall'
import { formatYmdMonthDay } from '../lib/jobs/billedExpectedPay'
import { buildLienDeskQueue, parseLienNoticePolicy, summarizeLienDeskForNeedsYou, type LienDeskItemRow, type LienNoticePolicy } from '../lib/jobs/lienDesk'
import { zzTestJobIds } from '../lib/jobs/zzTestJobVisibility'
import { lienJobIdsOffDesk, withLienOffDeskColumns } from '../lib/jobs/lienInKind'
import { isZzTestName } from '../lib/jobs/zzTestJobSweep'
import { buildGcOnNotice, type GcNoticeJob, type GcNoticeOwnerState, type GcNoticeSummary, type GcUnpaidMonthRow } from '../lib/jobs/gcOnNotice'
import { lienPropertyOwnerDisplayName, resolveLienProperty, type CustomerAddressRow, type JobPropertyOwnerLike } from '../lib/jobs/lienProperty'
import { envelopeKey } from '../lib/jobs/runEnvelopes'
import { ownerKind, type OwnerToConfirmRow } from '../lib/jobs/ownerConfirm'
import { parsePromisedPayDatesRpc, type PromisedPayDate } from '../lib/jobs/billedExpectedPay'
import { parseCustomerTerms, type CustomerPaymentTerms } from '../lib/customerPaymentTerms'
import { LIEN_DESK_JOB_COLUMNS, type LienDeskData, type LienDeskGc, type LienDeskJob } from './useLienDeskData'
import type { Database } from '../types/database'
import type { GcNoticeJobWork } from '../lib/jobs/gcNoticeJobsBand'

type FixtureRow = Database['public']['Tables']['jobs_ledger_fixtures']['Row']
type InvoiceRow = Database['public']['Tables']['jobs_ledger_invoices']['Row']
type PaymentRow = Database['public']['Tables']['jobs_ledger_payments']['Row']

/** One job's work for the jobs band (v2.3819): the three tables a Pipeline row carries, plus the stage on record and the percent. */
export type GcNoticeBandWork = GcNoticeJobWork & {
  status: string | null
  pctComplete: number | null
  fixtures: FixtureRow[]
  invoices: InvoiceRow[]
  payments: PaymentRow[]
}

/**
 * Put a GC on notice (v2.3470): everything the modal reads for one GC —
 * the GC-scoped RPC (`list_gc_unpaid_months`: every job with unpaid work,
 * every month, no window), the live desk items on those jobs, the jobs, the
 * GC with its standing rule and payment terms, the property records and
 * owner overrides (folded into an owner state per job), the promises, whether
 * we have noticed or held this GC before, and the Legal desk matter's jobs.
 * `desk` is the same shape the Lien desk's hook returns, so the run kernel
 * and the run modal take it unchanged.
 */
export type GcOnNoticeData = {
  gc: LienDeskGc | null
  gcTerms: CustomerPaymentTerms
  rows: GcUnpaidMonthRow[]
  jobs: GcNoticeJob[]
  summary: GcNoticeSummary
  desk: LienDeskData
  /** The Fix-ups row shape per job — what the owner lookup and `confirmOwnerForProperty` take. */
  ownerRowByJob: Record<string, OwnerToConfirmRow>
  /** "D. & A. Miller · mail to 212 Kettle Dr" per job with an owner on file. */
  ownerLineByJob: Record<string, string>
  /** The property record's county per job, when it has one (v2.3479). */
  countyByJob: Record<string, string>
  /** The jobs band (v2.3819): each job's line items, bills and payments with its stage and percent; a job whose work could not be read is absent. */
  workByJob: Record<string, GcNoticeBandWork>
  gcHasPriorNotice: boolean
  gcHeldBefore: boolean
  /** The latest live promise across this GC's jobs, if any. */
  promise: PromisedPayDate | null
  /** Jobs already on the GC's Legal desk matter (payer key `c:<gc id>`); the save must keep them. */
  legalMatterJobIds: string[]
  legalMatterExists: boolean
}

function ownerStateFor(job: LienDeskJob | undefined, address: CustomerAddressRow | null, override: JobPropertyOwnerLike): GcNoticeOwnerState {
  const property = resolveLienProperty(address, override)
  const o = property.owner
  const name = o.ownerCompany || o.ownerName
  // The answer on the property record wins over the guess from the printed name (v2.7439, `lienPublicProperty.ts`):
  // answered public, the job is off the lien path and leaves the run whatever the owner block holds; answered
  // private, a name that only sounds public no longer holds it. Unanswered, the run guesses as before.
  if (property.publicAnswer === 'public') return 'public'
  if (!name || !o.mailingAddress) return 'missing'
  if (property.publicAnswer !== 'private' && ownerKind(name) === 'public') return 'public'
  if (ownerReviewHold(job, address, o)) return 'unconfirmed'
  return 'on_file'
}

/**
 * `hideZzTestJobs` (punch list #61, PR 3): a ZZ test job under this GC leaves the run (its months, desk items,
 * line items, bills and payments) right after the jobs are read, by the joined rows' own names; a ZZ test GC's
 * run drops every job (review on #5250).
 */
export function useGcOnNoticeData(
  gcId: string | null,
  todayYmd: string,
  hideZzTestJobs = false,
): { data: GcOnNoticeData | null; loading: boolean; refetch: () => void } {
  const [data, setData] = useState<GcOnNoticeData | null>(null)
  const [loading, setLoading] = useState(false)
  const [tick, setTick] = useState(0)
  const refetch = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    if (!gcId) {
      setData(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    void (async () => {
      try {
        // ZZ test jobs (punch list #61, PR 3): a run for a ZZ test GC is a test run, so its GC's name is read with the
        // months; then every list below is filtered into new arrays at the read (review on #5250), before the band is built.
        const [rowsRaw, gcNameRows] = await Promise.all([
          withSupabaseRetry(() => supabase.rpc('list_gc_unpaid_months' as never, { p_gc_customer_id: gcId } as never), 'GC on notice: unpaid months'),
          hideZzTestJobs
            ? withSupabaseRetry(() => supabase.from('customers').select('name').eq('id', gcId), 'GC on notice: the GC name').catch(() => [])
            : Promise.resolve([] as { name: string | null }[]),
        ])
        if (cancelled) return
        const zzGc = hideZzTestJobs && isZzTestName(((gcNameRows ?? []) as { name: string | null }[])[0]?.name)
        const rowsRead = ((rowsRaw ?? []) as unknown as GcUnpaidMonthRow[]).map((r) => ({
          ...r,
          approved_hours: Number(r.approved_hours) || 0,
          open_balance: Number(r.open_balance) || 0,
        }))
        const jobIdsRead = [...new Set(rowsRead.map((r) => r.job_id))]
        const jobsRead: (LienDeskJob & { status?: string | null; pct_complete?: number | null })[] = []
        const itemsRead: LienDeskItemRow[] = []
        const fixtureRowsRead: FixtureRow[] = []
        const invoiceRowsRead: InvoiceRow[] = []
        const paymentRowsRead: PaymentRow[] = []
        // A ZZ test GC's jobs all leave the run, so their lists are not read.
        for (const chunk of chunkIds(zzGc ? [] : jobIdsRead)) {
          if (chunk.length === 0) continue
          const [part, itemPart, fixturePart, invoicePart, paymentPart] = await Promise.all([
            withSupabaseRetry(
              () =>
                supabase
                  .from('jobs_ledger')
                  .select(withLienOffDeskColumns(`${LIEN_DESK_JOB_COLUMNS}, status, pct_complete`))
                  .in('id', chunk),
              'GC on notice: jobs',
            ),
            withSupabaseRetry(
              () => supabase.from('job_lien_desk_items').select('*').in('job_id', chunk).eq('kind', 'notice_53_056').is('voided_at', null).order('created_at', { ascending: false }),
              'GC on notice: desk items',
            ),
            // The jobs band (v2.3819): the work behind each job — read as the Pipeline row reads it; a failed read leaves the band's row without lines, never the run without the job.
            withSupabaseRetry(() => supabase.from('jobs_ledger_fixtures').select('*').in('job_id', chunk).order('sequence_order'), 'GC on notice: line items').catch(() => []),
            withSupabaseRetry(() => supabase.from('jobs_ledger_invoices').select('*').in('job_id', chunk).order('sequence_order'), 'GC on notice: bills').catch(() => []),
            withSupabaseRetry(() => supabase.from('jobs_ledger_payments').select('*').in('job_id', chunk).order('sequence_order'), 'GC on notice: payments').catch(() => []),
          ])
          jobsRead.push(...((part ?? []) as (LienDeskJob & { status?: string | null; pct_complete?: number | null })[]))
          itemsRead.push(...((itemPart ?? []) as LienDeskItemRow[]))
          fixtureRowsRead.push(...((fixturePart ?? []) as FixtureRow[]))
          invoiceRowsRead.push(...((invoicePart ?? []) as InvoiceRow[]))
          paymentRowsRead.push(...((paymentPart ?? []) as PaymentRow[]))
        }
        // A ZZ test GC's run drops every job (as a ZZ customer's page does); otherwise a job by its own or its customer's name.
        // v2.7253: a job an open in-kind deal pays leaves the run too (`lienInKind.ts`).
        const offJobIds = zzGc ? new Set(jobIdsRead) : lienJobIdsOffDesk(jobsRead, hideZzTestJobs ? zzTestJobIds(jobsRead) : null)
        const kept = (jobId: string) => !offJobIds?.has(jobId)
        const rows = offJobIds ? rowsRead.filter((r) => kept(r.job_id)) : rowsRead
        const jobIds = offJobIds ? jobIdsRead.filter(kept) : jobIdsRead
        const jobs = offJobIds ? jobsRead.filter((j) => kept(j.id)) : jobsRead
        const items = offJobIds ? itemsRead.filter((i) => kept(i.job_id)) : itemsRead
        const fixtureRows = offJobIds ? fixtureRowsRead.filter((f) => kept(f.job_id)) : fixtureRowsRead
        const invoiceRows = offJobIds ? invoiceRowsRead.filter((i) => kept(i.job_id)) : invoiceRowsRead
        const paymentRows = offJobIds ? paymentRowsRead.filter((p) => kept(p.job_id)) : paymentRowsRead
        const workByJob: Record<string, GcNoticeBandWork> = {}
        for (const j of jobs) {
          workByJob[j.id] = { status: j.status ?? null, pctComplete: j.pct_complete != null && Number.isFinite(Number(j.pct_complete)) ? Number(j.pct_complete) : null, fixtures: [], invoices: [], payments: [] }
        }
        // A billed job's money is what its sent bills owe (v2.4970), as the desk counts it; a job not billed yet keeps what it will bill.
        const moneyRows = gcNoticeRowsWithBilledOpen(rows, new Map(jobs.map((j) => [j.id, { id: j.id, status: (j as { status?: string | null }).status ?? null, revenue: j.revenue, payments_made: j.payments_made }])), invoiceRows, paymentRows)
        for (const f of fixtureRows) workByJob[f.job_id]?.fixtures.push(f)
        for (const i of invoiceRows) workByJob[i.job_id]?.invoices.push(i)
        for (const p of paymentRows) workByJob[p.job_id]?.payments.push(p)
        const addressIds = [...new Set(jobs.map((j) => j.customer_address_id).filter((v): v is string => Boolean(v)))]
        const [gcRows, addrRows, ownerRows, promisesRaw, priorNoticeRows, heldRows, matterRows, correctionRows, mailPiecesByItem] = await Promise.all([
          withSupabaseRetry(
            () => supabase.from('customers').select('id, name, address, contact_info, lien_notice_policy, lien_notice_policy_note, payment_terms, payment_terms_note').eq('id', gcId),
            'GC on notice: the GC',
          ),
          addressIds.length ? withSupabaseRetry(() => supabase.from('customer_addresses').select('*').in('id', addressIds), 'GC on notice: property records') : Promise.resolve([] as CustomerAddressRow[]),
          jobIds.length
            ? withSupabaseRetry(() => supabase.from('job_property_owners').select('job_id, owner_mode, owner_name, company_name, mailing_address, owner_email').in('job_id', jobIds), 'GC on notice: owner overrides')
            : Promise.resolve([]),
          withSupabaseRetry(() => supabase.rpc('list_job_promised_pay_dates' as never), 'GC on notice: promises').catch(() => null),
          withSupabaseRetry(() => supabase.from('job_lien_filings').select('job_id, jobs_ledger!inner(gc_customer_id)').eq('kind', 'notice_53_056').is('voided_at', null).eq('jobs_ledger.gc_customer_id', gcId), 'GC on notice: prior notices').catch(() => []),
          withSupabaseRetry(() => supabase.from('job_lien_desk_items').select('job_id, jobs_ledger!inner(gc_customer_id)').eq('status', 'held').eq('jobs_ledger.gc_customer_id', gcId), 'GC on notice: prior holds').catch(() => []),
          withSupabaseRetry(() => supabase.from('legal_matters').select('id, legal_matter_jobs(job_id)').eq('payer_key', `c:${gcId}`), 'GC on notice: legal matter').catch(() => []),
          jobIds.length ? withSupabaseRetry(() => supabase.from('job_lien_claim_corrections').select('*').in('job_id', jobIds), 'GC on notice: claim corrections').catch(() => []) : Promise.resolve([]),
          // The copies already mailed through Docsmit (v2.5532): the run builds them as mailed, so it never offers them again.
          readMailPiecesBySource(items.filter((i) => i.status === 'approved').map((i) => i.id), 'GC on notice: pieces in the run'),
        ])
        if (cancelled) return
        const gcRow = ((gcRows ?? []) as { id: string; name: string | null; address: string | null; contact_info: unknown; lien_notice_policy: string | null; lien_notice_policy_note: string | null; payment_terms: string | null; payment_terms_note: string | null }[])[0] ?? null
        const ci = (gcRow?.contact_info ?? null) as { email?: unknown } | null
        const policy: LienNoticePolicy = parseLienNoticePolicy(gcRow?.lien_notice_policy)
        const gc: LienDeskGc | null = gcRow
          ? { id: gcRow.id, name: (gcRow.name ?? '').trim(), address: (gcRow.address ?? '').trim(), email: typeof ci?.email === 'string' ? ci.email.trim() : '', policy, policyNote: (gcRow.lien_notice_policy_note ?? '').trim() }
          : null
        const gcTerms = parseCustomerTerms(gcRow ? { payment_terms: gcRow.payment_terms, payment_terms_note: gcRow.payment_terms_note } : null, null).terms
        const addressesById: Record<string, CustomerAddressRow> = {}
        for (const a of (addrRows ?? []) as CustomerAddressRow[]) addressesById[a.id] = a
        const ownerByJob: Record<string, JobPropertyOwnerLike> = {}
        for (const o of (ownerRows ?? []) as (NonNullable<JobPropertyOwnerLike> & { job_id: string })[]) ownerByJob[o.job_id] = o
        const promisesByJob = parsePromisedPayDatesRpc(promisesRaw) ?? {}
        await readOwnerReviews(jobs)
        const jobsById: Record<string, LienDeskJob> = {}
        for (const j of jobs) jobsById[j.id] = j
        const gcsById: Record<string, LienDeskGc> = gc ? { [gc.id]: gc } : {}
        const queue = buildLienDeskQueue(moneyRows, items, gc ? { [gc.id]: policy } : {}, todayYmd, jobsById)
        // The claim set by hand per job (v2.3684): the run claims the corrected figure, as the desk does.
        const claimCorrectionsByJob: Record<string, LienClaimCorrection> = {}
        for (const raw of (correctionRows ?? []) as unknown[]) {
          const c = parseLienClaimCorrection(raw)
          if (c) claimCorrectionsByJob[c.jobId] = c
        }
        const gcHasPriorNotice = ((priorNoticeRows ?? []) as unknown[]).length > 0
        const gcHeldBefore = ((heldRows ?? []) as unknown[]).length > 0
        const desk: LienDeskData = {
          queue,
          summary: summarizeLienDeskForNeedsYou(queue),
          rows: moneyRows,
          items,
          affidavits: { entries: [], piles: { needs_property: [], needs_notice: [], to_draft: [], awaiting: [], ready: [], held: [], filed: [], missed: [] }, counts: { needs_property: 0, needs_notice: 0, to_draft: 0, awaiting: 0, ready: 0, held: 0, filed: 0, missed: 0 } },
          affidavitRows: [],
          retainage: EMPTY_LIEN_RETAINAGE_QUEUE(),
          retainageRows: [],
          letterTwoByJob: letterTwoByJobFrom(items, (id) => Math.max(0, Number(jobsById[id]?.revenue ?? 0) - Number(jobsById[id]?.payments_made ?? 0)), todayYmd, formatYmdMonthDay),
          ownerCallByJob: ownerCallByJobFrom(items),
          jobsById,
          gcsById,
          addressesById,
          ownerByJob,
          promisesByJob,
          gcsWithPriorNotice: new Set(gcHasPriorNotice && gc ? [gc.id] : []),
          gcsHeldBefore: new Set(gcHeldBefore && gc ? [gc.id] : []),
          claimCorrectionsByJob, affidavitMonthsByJob: {}, filingsByJob: {},
          mailPiecesByItem,
        }
        const ownerStateOf = (jobId: string): GcNoticeOwnerState => {
          const job = jobsById[jobId]
          const address = job?.customer_address_id ? addressesById[job.customer_address_id] ?? null : null
          return ownerStateFor(job, address, ownerByJob[jobId] ?? null)
        }
        // The owner's envelope (v2.3720): the same name and mailing address the run mails to.
        const ownerKeyOf = (jobId: string): string => {
          const job = jobsById[jobId]
          const address = job?.customer_address_id ? addressesById[job.customer_address_id] ?? null : null
          const property = resolveLienProperty(address, ownerByJob[jobId] ?? null)
          return envelopeKey(lienPropertyOwnerDisplayName(property.owner), property.owner.mailingAddress)
        }
        const folded = buildGcOnNotice(moneyRows, items, ownerStateOf, todayYmd, (jobId) => claimCorrectionsByJob[jobId] ?? null, ownerKeyOf)
        const ownerRowByJob: Record<string, OwnerToConfirmRow> = {}
        const ownerLineByJob: Record<string, string> = {}
        const countyByJob: Record<string, string> = {}
        for (const j of folded.jobs) {
          const job = jobsById[j.jobId]
          const address = job?.customer_address_id ? addressesById[job.customer_address_id] ?? null : null
          const property = resolveLienProperty(address, ownerByJob[j.jobId] ?? null)
          const name = lienPropertyOwnerDisplayName(property.owner)
          if (name && property.owner.mailingAddress) ownerLineByJob[j.jobId] = `${name} · mail to ${property.owner.mailingAddress}`
          if (property.county) countyByJob[j.jobId] = property.county
          const first = j.months[0]
          ownerRowByJob[j.jobId] = {
            jobId: j.jobId,
            hcpNumber: job?.hcp_number ?? '',
            clickNumber: job?.click_number ?? '',
            jobAddress: (job?.job_address ?? '').trim(),
            status: j.jobStatus,
            customerId: job?.customer_id ?? null,
            customerName: (job?.customer_name ?? '').trim(),
            gcCustomerId: job?.gc_customer_id ?? null,
            gcName: gc?.name ?? '',
            customerAddressId: job?.customer_address_id ?? null,
            hasOwner: j.ownerState !== 'missing',
            ownerConfirmed: j.ownerState === 'on_file' || j.ownerState === 'public',
            propertyKind: j.propertyKind,
            firstWorkMonth: first?.key ?? '',
            firstDeadline: first?.deadline || null,
            firstMonthFromCreation: first?.fromCreation ?? false,
          }
        }
        let promise: PromisedPayDate | null = null
        for (const id of jobIds) {
          const p = promisesByJob[id]
          if (p && (!promise || p.promisedYmd > promise.promisedYmd)) promise = p
        }
        const matter = ((matterRows ?? []) as { id: string; legal_matter_jobs?: { job_id: string }[] | null }[])[0] ?? null
        setData({
          gc,
          gcTerms,
          rows: moneyRows,
          jobs: folded.jobs,
          summary: folded.summary,
          desk,
          ownerRowByJob,
          ownerLineByJob,
          countyByJob,
          workByJob,
          gcHasPriorNotice,
          gcHeldBefore,
          promise,
          legalMatterJobIds: (matter?.legal_matter_jobs ?? []).map((m) => m.job_id),
          legalMatterExists: Boolean(matter),
        })
      } catch {
        if (!cancelled) setData(null)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [gcId, todayYmd, tick, hideZzTestJobs])

  return useMemo(() => ({ data, loading, refetch }), [data, loading, refetch])
}
