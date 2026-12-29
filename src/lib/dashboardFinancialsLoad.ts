/**
 * The Dashboard "Financials" one-pager's reads (AR / AP / Not billed), with the client passed in (v2.5880) so the
 * Bridge's weekly sheet can make the same reads as the service role on the edge. All math lives in the pure
 * `dashboardFinancials` kernel so the cards match Jobs Stages / Supply Houses / the Payroll ledger; the hook
 * `hooks/useDashboardFinancials.ts` binds the app's client, reads the ZZ test job ids per user and keeps the state.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../types/database'
import { withSupabaseRetry } from '../utils/errorHandling'
import { stubNetPay } from './payStubDeductions'
import { loadSubPay } from './bridge/loadSubPay'
import type { SubPay } from './bridge/subPay'
import { readSubLaborDueJobRows } from './subLaborDueRows'
import { localYmdFromDate } from './payStubPayments'
import { loadUpcomingClockSessions } from './upcomingPayrollSessions'
import {
  buildUpcomingPayrollSummary,
  upcomingPayrollFetchStartYmd,
  type UpcomingClockSessionRow,
} from './upcomingPayrollSummary'
import {
  buildApBucket,
  buildApBucketFromAggregates,
  buildArBuckets,
  buildUnbilledBucket,
  buildUpcomingApSection,
  mergeUpcomingIntoAp,
  upcomingApSectionFromAggregates,
  financialJobLabel,
  type FinancialBucket,
  type FinancialInvoicePaymentRow,
  type FinancialInvoiceRow,
  type FinancialJobRow,
  type FinancialPayrollStubRow,
  type FinancialSupplyInvoiceRow,
  type UpcomingPayrollApSection,
} from './dashboardFinancials'
import type { ArExcluded } from './dashboardFinancials'
import { LEAN_STATS_ACTIVE_JOB_STATUSES } from './jobs/leanStatsStatuses'
import { loadUnlinkedMoney } from './billing/loadUnlinkedMoney'
import { withoutZzTestJobMoney } from './jobs/zzTestJobVisibility'
import { openAmount } from './materials/payments/supplyPayment'

/** Detail for one unpaid supply-house bill — powers the AP row click-through modal. */
export type DashboardApBill = {
  /** Matches the AP FinancialItem key (`supply:<invoice id>`). */
  itemKey: string
  /** The supply house's id, for a press that opens that house; absent on a bill read before this was added. */
  houseId?: string | null
  houseName: string
  invoiceNumber: string
  purchaseOrderNumber: string | null
  invoiceDateYmd: string | null
  dueDateYmd: string | null
  /** The bill's whole amount. */
  amount: number
  /** What its payments have put on it so far: above zero on a bill paid in part. */
  amountPaid: number
  /** What is left on it (`openAmount`): what the card counts and the row shows. */
  open: number
  /** Attachment URL (Google Drive in practice); null when none recorded. */
  link: string | null
  /** Job allocations for this bill (pct desc); label via financialJobLabel. */
  jobs: Array<{ jobId: string; label: string; pct: number }>
}

export type DashboardFinancials = {
  /** Headline AR — excludes jobs flagged into Collections. */
  ar: FinancialBucket
  /** Parked receivables: billed jobs flagged difficult to collect. ar + arCollections = all billed-unpaid. */
  arCollections: FinancialBucket
  /** Collections money the office marked Uncollectible (v2.4784): shown, never owed. */
  arUncollectible: FinancialBucket
  /** Bills an in kind deal pays (punch list #301): scheduled, shown and never in `ar` or `arCollections`. */
  arInKind: FinancialBucket
  /** Billed rows the kernel kept out of AR — on a paid or missing job (journey J4-2's "$488 Unknown job"). */
  arExcluded: ArExcluded
  /** Includes the estimated upcoming payroll (mergeUpcomingIntoAp) — all team labor owed, not just stubbed weeks. */
  ap: FinancialBucket & { supplyTotal: number; payrollTotal: number; subLaborTotal: number; upcomingTotal: number; subPay?: SubPay | null }
  /** Estimated payroll for worked-but-unreported weeks — same kernel as the Payroll ledger header. */
  apUpcoming: UpcomingPayrollApSection
  /** Keyed by AP item key. */
  apBills: Record<string, DashboardApBill>
  unbilled: FinancialBucket
}

const CHUNK = 200

async function chunked<T>(ids: string[], fetchChunk: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; i < ids.length; i += CHUNK) {
    out.push(...(await fetchChunk(ids.slice(i, i + CHUNK))))
  }
  return out
}

export type DashboardFinancialsReadOpts = {
  /**
   * Assistants can't read pay_stubs/people_pay_config since the pay lockdown (v2.660) —
   * they get org-level aggregates from get_dashboard_payroll_totals instead of per-person rows.
   */
  assistantAggregates: boolean
  /** Only the Bridge needs pay dates. A null result flags an incomplete forecast. */
  subPayToday?: string
  /** ZZ test jobs to leave out (punch list #61): every role but a dev who shows them reads AR and Unbilled without them; null keeps them. */
  zzTestJobIds: ReadonlySet<string> | null
}

/**
 * The Financials one-pager's data: fetched once per call, every number from the pure kernel. Upcoming-payroll inputs
 * are best-effort: a failure there degrades to an empty "upcoming" section (Payroll-ledger precedent) instead of
 * failing the whole load.
 */
export async function loadDashboardFinancials(db: SupabaseClient<Database>, opts: DashboardFinancialsReadOpts): Promise<DashboardFinancials> {
  const assistantAggregates = opts.assistantAggregates
    // Upcoming-payroll inputs are best-effort: a failure there degrades to an empty
    // "upcoming" section (Payroll-ledger precedent) instead of failing the whole load.
    const [jobsRes, invoicesRes, supplyRes, stubsRes, usersRes, payConfigRes, payrollTotalsRes, subRead] = await Promise.all([
      withSupabaseRetry(
        async () =>
          await db
            .from('jobs_ledger')
            .select('id, hcp_number, click_number, job_name, job_address, status, revenue, payments_made, last_work_date, collections_at, uncollectible_at, pct_complete, customer_id, customer_name, gc_customer_id, bill_to_party, in_kind_arrangement_id, gcCustomer:customers!jobs_ledger_gc_customer_id_fkey(name)')
            // The bill-truth spine's cohort (waiting / working / RTB / billed + NULL): a billed
            // invoice on a waiting job is owed like one on a working job; paid jobs never ship,
            // so their leftover bills read as excluded (see buildArBuckets).
            .or(`status.in.(${LEAN_STATS_ACTIVE_JOB_STATUSES.join(',')}),status.is.null`),
        'dashboard financials jobs',
      ),
      withSupabaseRetry(
        async () =>
          await db
            .from('jobs_ledger_invoices')
            .select('id, job_id, amount, status, billed_at, sequence_order, bill_to_party, bill_to_email')
            .in('status', ['ready_to_bill', 'billed']),
        'dashboard financials invoices',
      ),
      withSupabaseRetry(
        async () =>
          await db
            .from('supply_house_invoices')
            .select('id, amount, amount_paid, invoice_date, due_date, link, invoice_number, purchase_order_number, supply_house_id, supply_houses(name)')
            .eq('is_paid', false),
        'dashboard financials supply invoices',
      ),
      assistantAggregates
        ? Promise.resolve(null)
        : withSupabaseRetry(
            async () =>
              await db
                .from('pay_stubs')
                .select('id, person_name, period_start, period_end, gross_pay'),
            'dashboard financials pay reports',
          ),
      assistantAggregates
        ? Promise.resolve(null)
        : withSupabaseRetry(
            async () => await db.from('users').select('id, name'),
            'dashboard financials users',
          ).catch(() => null),
      assistantAggregates
        ? Promise.resolve(null)
        : withSupabaseRetry(
            async () => await db.from('people_pay_config').select('person_name, hourly_wage'),
            'dashboard financials pay config',
          ).catch(() => null),
      // Assistant path: org-level payroll aggregates (never per-person rows).
      assistantAggregates
        ? withSupabaseRetry(
            async () => await db.rpc('get_dashboard_payroll_totals'),
            'dashboard financials payroll totals',
          )
            .then(
              (t) =>
                t as {
                  payroll_due_total: number
                  payroll_due_count: number
                  upcoming_total: number
                  upcoming_person_week_count: number
                } | null,
            )
            .catch(() => null)
        : Promise.resolve(null),
      // Sub-labor balances are best-effort too — RLS or errors degrade to $0, not a failed load.
      readSubLaborDueJobRows(db, !!opts.subPayToday)
        .then(async (rows) => ({
          rows,
          subPay: opts.subPayToday ? await loadSubPay(db, rows, opts.subPayToday).catch(() => null) : undefined,
        }))
        .catch(() => ({ rows: [], subPay: opts.subPayToday ? null : undefined })),
    ])

    // v2.4784: `uncollectible_at` is in the select ahead of the generated types — hence the unknown.
    // ZZ test jobs leave here, before anything reads them: their bills are then never billed ids, so
    // their payments and unlinked money are never read either (by their names and the shared ids).
    const zzJobIds = opts.zzTestJobIds
    const read = {
      jobs: (jobsRes ?? []) as unknown as FinancialJobRow[],
      invoices: (invoicesRes ?? []) as FinancialInvoiceRow[],
      payments: [] as Array<{ job_id: string }>,
    }
    const { jobs, invoices } = zzJobIds ? withoutZzTestJobMoney(read, zzJobIds) : read
    const supplyInvoices = (supplyRes ?? []) as unknown as Array<
      FinancialSupplyInvoiceRow & {
        supply_house_id?: string | null
        due_date: string | null
        link: string | null
        invoice_number: string
        purchase_order_number: string | null
      }
    >
    const apBills: Record<string, DashboardApBill> = {}
    for (const inv of supplyInvoices) {
      apBills[`supply:${inv.id}`] = {
        itemKey: `supply:${inv.id}`,
        houseId: inv.supply_house_id ?? null,
        houseName: (inv.supply_houses?.name ?? '').trim() || 'Supply house',
        invoiceNumber: inv.invoice_number,
        purchaseOrderNumber: inv.purchase_order_number?.trim() || null,
        invoiceDateYmd: inv.invoice_date,
        dueDateYmd: inv.due_date,
        amount: Number(inv.amount ?? 0),
        amountPaid: Number(inv.amount_paid ?? 0),
        open: openAmount(inv),
        link: inv.link?.trim() || null,
        jobs: [],
      }
    }
    const stubs = (stubsRes ?? []) as Array<{
      id: string
      person_name: string
      period_start: string
      period_end: string
      gross_pay: number
    }>

    const billedInvoiceIds = invoices.filter((i) => i.status === 'billed').map((i) => i.id)
    const stubIds = stubs.map((s) => s.id)
    const supplyInvoiceIds = supplyInvoices.map((i) => i.id)

    // Upcoming-payroll inputs — mirrors PeoplePayStubsTab's upcomingInputs (payroll is
    // person_name-keyed, clock_sessions is user_id-keyed; trimmed-name match).
    const userIdByPersonName: Record<string, string> = {}
    for (const u of (usersRes ?? []) as Array<{ id: string; name: string | null }>) {
      const n = (u.name ?? '').trim()
      if (n && !userIdByPersonName[n]) userIdByPersonName[n] = u.id
    }
    const hourlyWageByPersonName: Record<string, number> = {}
    const personNames: string[] = []
    for (const r of (payConfigRes ?? []) as Array<{ person_name: string; hourly_wage: number | null }>) {
      const n = r.person_name.trim()
      if (!n || !userIdByPersonName[n] || n in hourlyWageByPersonName) continue
      hourlyWageByPersonName[n] = Number(r.hourly_wage ?? 0)
      personNames.push(n)
    }
    const stubsByPerson: Record<string, Array<{ period_start: string; period_end: string }>> = {}
    const lastStubEndByPerson: Record<string, string> = {}
    for (const s of stubs) {
      const n = s.person_name.trim()
      ;(stubsByPerson[n] ??= []).push({ period_start: s.period_start, period_end: s.period_end })
      if (!lastStubEndByPerson[n] || s.period_end > lastStubEndByPerson[n]!) lastStubEndByPerson[n] = s.period_end
    }
    const todayYmd = localYmdFromDate(new Date())
    const upcomingFetchStart = upcomingPayrollFetchStartYmd({ personNames, lastStubEndByPerson, todayYmd })
    const rosterIds = personNames.map((n) => userIdByPersonName[n]!)

    const [invoicePayments, stubPayments, stubDeductions, stubAdditional, upcomingSessions, supplyAllocations] = await Promise.all([
      chunked(billedInvoiceIds, async (chunk) =>
        ((await withSupabaseRetry(
          async () =>
            await db.from('jobs_ledger_payments').select('invoice_id, amount').in('invoice_id', chunk),
          'dashboard financials invoice payments',
        )) ?? []) as FinancialInvoicePaymentRow[],
      ),
      chunked(stubIds, async (chunk) =>
        ((await withSupabaseRetry(
          async () => await db.from('pay_stub_payments').select('pay_stub_id, amount').in('pay_stub_id', chunk),
          'dashboard financials stub payments',
        )) ?? []) as Array<{ pay_stub_id: string; amount: number | null }>,
      ),
      chunked(stubIds, async (chunk) =>
        ((await withSupabaseRetry(
          async () => await db.from('pay_stub_deductions').select('pay_stub_id, amount').in('pay_stub_id', chunk),
          'dashboard financials stub deductions',
        )) ?? []) as Array<{ pay_stub_id: string; amount: number | null }>,
      ),
      chunked(stubIds, async (chunk) =>
        ((await withSupabaseRetry(
          async () =>
            await db.from('pay_stub_additional_lines').select('pay_stub_id, line_total').in('pay_stub_id', chunk),
          'dashboard financials stub additional lines',
        )) ?? []) as Array<{ pay_stub_id: string; line_total: number | null }>,
      ),
      // Paged (v2.2759): a roster window back to the oldest unpaid stub is
      // past PostgREST's 1,000-row cap, which understated the estimate.
      personNames.length === 0
        ? Promise.resolve([] as UpcomingClockSessionRow[])
        : loadUpcomingClockSessions(db, rosterIds, upcomingFetchStart).catch(
            () => [] as UpcomingClockSessionRow[],
          ),
      // Job allocations per unpaid supply bill — best-effort (the bill modal shows '—' without them).
      chunked(supplyInvoiceIds, async (chunk) =>
        ((await withSupabaseRetry(
          async () =>
            await db
              .from('supply_house_invoice_job_allocations')
              .select('invoice_id, job_id, pct')
              .in('invoice_id', chunk),
          'dashboard financials supply allocations',
        )) ?? []) as Array<{ invoice_id: string; job_id: string; pct: number | null }>,
      ).catch(() => [] as Array<{ invoice_id: string; job_id: string; pct: number | null }>),
    ])

    // Resolve labels for allocated jobs not already in the (status-filtered) jobs fetch.
    const jobLabelById = new Map<string, string>(jobs.map((j) => [j.id, financialJobLabel(j)]))
    const missingJobIds = [...new Set(supplyAllocations.map((a) => a.job_id))].filter((id) => !jobLabelById.has(id))
    if (missingJobIds.length > 0) {
      try {
        const extraJobs = await chunked(missingJobIds, async (chunk) =>
          ((await withSupabaseRetry(
            async () =>
              await db.from('jobs_ledger').select('id, hcp_number, click_number, job_name').in('id', chunk),
            'dashboard financials allocation job labels',
          )) ?? []) as Array<{ id: string; hcp_number: string | null; click_number: string | null; job_name: string | null }>,
        )
        for (const j of extraJobs) jobLabelById.set(j.id, financialJobLabel(j))
      } catch {
        // labels fall back to '—' below
      }
    }
    for (const a of supplyAllocations) {
      const bill = apBills[`supply:${a.invoice_id}`]
      if (!bill) continue
      bill.jobs.push({ jobId: a.job_id, label: jobLabelById.get(a.job_id) ?? '—', pct: Number(a.pct ?? 0) })
    }
    for (const bill of Object.values(apBills)) bill.jobs.sort((a, b) => b.pct - a.pct)

    const sumByStub = (rows: Array<{ pay_stub_id: string }>, value: (r: never) => number) => {
      const m = new Map<string, number>()
      for (const r of rows) m.set(r.pay_stub_id, (m.get(r.pay_stub_id) ?? 0) + value(r as never))
      return m
    }
    const paidByStub = sumByStub(stubPayments, (r: { amount: number | null }) => Number(r.amount ?? 0))
    const lessByStub = sumByStub(stubDeductions, (r: { amount: number | null }) => Number(r.amount ?? 0))
    const addByStub = sumByStub(stubAdditional, (r: { line_total: number | null }) => Number(r.line_total ?? 0))

    const payrollStubs: FinancialPayrollStubRow[] = stubs.map((s) => ({
      id: s.id,
      person_name: s.person_name,
      period_start: s.period_start,
      period_end: s.period_end,
      netPay: stubNetPay(Number(s.gross_pay ?? 0), lessByStub.get(s.id) ?? 0, addByStub.get(s.id) ?? 0),
      paidSum: paidByStub.get(s.id) ?? 0,
    }))

    const upcomingSummary = buildUpcomingPayrollSummary({
      personNames,
      userIdByPersonName,
      hourlyWageByPersonName,
      stubsByPerson,
      sessions: upcomingSessions,
      todayYmd,
      nowMs: Date.now(),
    })

    // v2.5010: a payment put on the job with no bill picked pays its bills oldest first (the owner's call of
    // 2026-10-09) — the AR buckets also read the unlinked money and the paid bills it walks.
    const unlinked = await loadUnlinkedMoney<FinancialInvoicePaymentRow & { job_id: string }, FinancialInvoiceRow>(
      db,
      invoices.filter((i) => i.status === 'billed').map((i) => i.job_id),
      {
        paymentColumns: 'job_id, invoice_id, amount, paid_on, sequence_order',
        invoiceColumns: 'id, job_id, amount, status, billed_at, sequence_order, bill_to_party, bill_to_email',
        label: 'dashboard financials',
        withPaidBillPayments: true,
      },
    )
    const arBuckets = buildArBuckets(
      jobs,
      [...invoices, ...unlinked.paidBills],
      [...invoicePayments, ...unlinked.unlinkedPayments, ...unlinked.paidBillPayments],
    )
    const subLaborRows = subRead.rows
    const apBase = assistantAggregates
      ? buildApBucketFromAggregates(
          supplyInvoices,
          {
            dueTotal: Number(payrollTotalsRes?.payroll_due_total ?? 0),
            dueCount: Number(payrollTotalsRes?.payroll_due_count ?? 0),
          },
          subLaborRows,
        )
      : buildApBucket(supplyInvoices, payrollStubs, subLaborRows)
    const apUpcoming = assistantAggregates
      ? upcomingApSectionFromAggregates({
          upcomingTotal: Number(payrollTotalsRes?.upcoming_total ?? 0),
          upcomingCount: Number(payrollTotalsRes?.upcoming_person_week_count ?? 0),
        })
      : buildUpcomingApSection(upcomingSummary.lines)
    return {
      ar: arBuckets.ar,
      arCollections: arBuckets.collections,
      arUncollectible: arBuckets.uncollectible,
      arInKind: arBuckets.inKind,
      arExcluded: arBuckets.excluded,
      // All team labor owed counts toward AP — stubbed weeks at net-pay remainder plus the
      // estimated upcoming weeks (the drill-down still breaks the estimate out on its own line).
      ap: { ...mergeUpcomingIntoAp(apBase, apUpcoming), subPay: subRead.subPay },
      apUpcoming,
      apBills,
      unbilled: buildUnbilledBucket(jobs, invoices),
    }
}
