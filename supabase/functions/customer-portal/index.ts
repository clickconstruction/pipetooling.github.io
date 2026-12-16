import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { gcPortalStages, loadGcStageInputs, type GcPortalStages, type GcStageAdmin } from '../_shared/gcStages.ts'
import { customerPageBuildersOrNone } from '../_shared/documentBuilderCustomerPage.ts'
import { gcJobPapersOrNone } from '../_shared/portalJobPapers.ts'
import { loadGcPageJobs } from '../_shared/startChecksPortal.ts'
import type { GcPageStage } from '../_shared/gcKernels/lib/startChecks/gcPage.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { PORTAL_COMPANY } from '../_shared/portalCompany.ts'
import { portalLetterhead } from '../_shared/portalLetterhead.ts'
import { sampleStateFromToken } from '../_shared/customerSample.ts'
import { sampleCustomerPortalResponse } from '../_shared/customerSampleFixtures.ts'
import { portalMyJobs, SAMPLE_MY_JOBS, type PortalMyJob, type PortalMyJobRating } from '../_shared/portalMyJobs.ts'
import { todayYmdInAppTz } from '../_shared/appTimeZone.ts'
import {
  buildPortalBills,
  buildPortalSharedBills,
  dedupeJobsById,
  jobLabel,
  jobNumber,
  type PortalInvoiceRow,
  type PortalJobRow,
  type PortalPaymentRow,
} from '../_shared/portalMergedBills.ts'
import { buildPortalScheduledBills, moneyJobsOf, type PortalDealJobRow } from '../_shared/portalScheduledBills.ts'
import { buildPortalProperties } from '../_shared/portalProperties.ts'
import { buildPortalChecks, type PortalChecksEventRow, type PortalChecksInvoiceRow, type PortalChecksPaymentRow } from '../_shared/portalChecks.ts'
import { buildPortalWaivers, type PortalWaiverInvoiceRow, type PortalWaiverReleaseRow, type PortalWaiverRow } from '../_shared/portalWaivers.ts'
import { buildPortalPropertyNotices, type PortalNoticeFilingRow, type PortalNoticeItemRow, type PortalPropertyNotice } from '../_shared/portalPropertyNotices.ts'
import { openBillJobIds, owedJobIdsForViewer, PORTAL_OPEN_INVOICE_STATUS } from '../_shared/portalBillMembership.ts'
import { linkMayBeStale, type OpenStripeBillRow } from '../_shared/stripeInvoiceLinkRefresh.ts'
import { refreshStripeInvoiceLinks } from '../_shared/stripeInvoiceLinkRefreshIo.ts'
import { publicViewDecision } from '../_shared/publicViewCounting.ts'
import { resolvePortalCustomerPhone } from '../_shared/portalCustomerPhone.ts'
import { testReportShortLabel, testReportTitle, type TestReportSystem, type TestReportType } from '../_shared/testReport.ts'
import { framesWaitingLine, signerNamesLine } from '../_shared/jobContractSigners.ts'
import { loadGcPortalJobs, type PortalGcJob } from '../_shared/gcPortal.ts'
import { GC_CARD_BILL_SETTING_KEY, gcCardBillOn, gcPortalCardBills, type PortalCardBill, type PortalCardRow } from '../_shared/gcCardBill.ts'
import { customerBillingEmail } from '../_shared/billToParty.ts'

/**
 * Customer portal payload (portal train PR 1; merged view + slugs in the
 * custom-links train): resolves a portal link token OR a custom address slug
 * and returns ONLY that company's data — open billed lines with pay links,
 * and the jobs a visit request may reference. No auth: the link is the
 * capability.
 *
 * Audiences: 'all' (default since the custom-links train) merges jobs where
 * the company is the customer with jobs where it is the GC (asGc/ownerName
 * mark the GC rows); 'customer' / 'gc' remain the scoped "Separate views".
 *
 * ?slug= resolves my.clickplumbing.com/<slug> → customer_portal_slugs → the
 * active 'all' link. First public resolve locks the slug (belt and
 * suspenders with the modal's Copy — catches links shared by screenshot).
 *
 * GC mode, the schedule's PR 15b: each GC job being built with a schedule drawn
 * carries the customer's schedule (`schedule`, G-90 to G-93), words and dates
 * only, worked out by `_shared/gcCustomerSchedule.ts` with the generated copy of
 * the kernels. That file loads with a dynamic import only for a customer with a
 * GC job of ours, so a homeowner's portal boots as before.
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const LINK_INACTIVE_MSG = 'This link is no longer active. Please contact our office for a new one.'

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const url = new URL(req.url)
    const rawToken = url.searchParams.get('token')?.trim()
    const rawSlug = url.searchParams.get('slug')?.trim().toLowerCase()

    // What customers see (Settings dev tab): the sample token renders the hard-coded sample
    // customer — the homeowner's statement, or `sample-gc` for the contractor's view. No rows.
    const sample = sampleStateFromToken(rawToken)
    if (sample) {
      const sampleBody = sampleCustomerPortalResponse(PORTAL_COMPANY, sample, todayYmdInAppTz(), Deno.env.get('APP_ORIGIN') ?? 'https://clicktooling.com')
      // Your jobs (v2.5948): the homeowner's sample carries two made-up jobs; the contractor's views carry none.
      return jsonResponse(sample === 'live' || sample === 'done' ? { ...(sampleBody as Record<string, unknown>), myJobs: SAMPLE_MY_JOBS } : sampleBody)
    }

    if ((!rawToken || rawToken.length < 16 || rawToken.length > 128) && !rawSlug) {
      return jsonResponse({ error: 'Missing token' }, 400)
    }

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    })

    let link: { customer_id: string; audience: string; revoked_at: string | null; token?: string | null } | null = null

    if (rawToken) {
      // v2 rows store the raw token; v1 hash-only rows were revoked at the v2
      // migration, but keep the hash fallback for any in-flight transition.
      link = (await admin
        .from('customer_portal_links')
        .select('customer_id, audience, revoked_at, token')
        .eq('token', rawToken)
        .maybeSingle()).data
      if (!link) {
        const tokenHash = await sha256Hex(rawToken)
        link = (await admin
          .from('customer_portal_links')
          .select('customer_id, audience, revoked_at, token')
          .eq('token_hash', tokenHash)
          .maybeSingle()).data
      }
      if (!link || link.revoked_at) {
        return jsonResponse({ error: LINK_INACTIVE_MSG }, 404)
      }
    } else if (rawSlug) {
      if (!/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(rawSlug)) {
        return jsonResponse({ error: LINK_INACTIVE_MSG }, 404)
      }
      const { data: slugRow } = await admin
        .from('customer_portal_slugs')
        .select('customer_id, slug, locked_at')
        .eq('slug', rawSlug)
        .maybeSingle()
      if (!slugRow) return jsonResponse({ error: LINK_INACTIVE_MSG }, 404)
      // The slug resolves ONLY to the merged 'all' link; no mint-on-demand —
      // a turned-off portal stays off no matter how it is addressed.
      link = (await admin
        .from('customer_portal_links')
        .select('customer_id, audience, revoked_at, token')
        .eq('customer_id', slugRow.customer_id)
        .eq('audience', 'all')
        .is('revoked_at', null)
        .maybeSingle()).data
      if (!link) return jsonResponse({ error: LINK_INACTIVE_MSG }, 404)
      if (!slugRow.locked_at) {
        await admin
          .from('customer_portal_slugs')
          .update({ locked_at: new Date().toISOString(), updated_at: new Date().toISOString() })
          .eq('customer_id', slugRow.customer_id)
          .is('locked_at', null)
        await admin
          .from('customer_portal_slug_events')
          .insert({ customer_id: slugRow.customer_id, event: 'locked', slug: slugRow.slug })
      }
    }
    if (!link) return jsonResponse({ error: LINK_INACTIVE_MSG }, 404)

    const { data: customer } = await admin
      .from('customers')
      .select('id, name, billing_email, contact_info')
      .eq('id', link.customer_id)
      .maybeSingle()
    if (!customer) return jsonResponse({ error: 'Not found' }, 404)

    // View counting (v2.2341): one row per validated portal load — fire-and-forget,
    // the statement must never fail because measurement did. Journey-map #37: an office
    // preview (`?preview=1`, the globe modal's iframe / Preview / chips fetch) or a request
    // carrying a verified staff session does NOT count — every "view" on record had been
    // staff. The shared predicate lives in `_shared/publicViewCounting.ts`.
    const viewDecision = await publicViewDecision(req, admin, Deno.env.get('SUPABASE_ANON_KEY'))

    // Messages cut 8b-i: a paper opened on the customer's page (`?paper=<kind>:<id>`): one portal_paper row for the
    // office's read-back, counted by the same rule as a page load (outside opens only), and only for a paper on one of
    // this customer's GC jobs. Answers at once; the statement is not built.
    const paperParam = url.searchParams.get('paper')
    if (paperParam) {
      const [kind, paperId] = paperParam.split(':')
      const table = kind === 'contract' ? 'gc_owner_contract_sends' : kind === 'change_order' ? 'gc_change_orders' : kind === 'pay_app' ? 'gc_owner_pay_apps' : null
      if (table && paperId && /^[0-9a-f-]{36}$/i.test(paperId) && viewDecision.count) {
        const { data: paper } = await admin.from(table).select('project_id').eq('id', paperId).maybeSingle()
        const projectId = (paper as { project_id?: string } | null)?.project_id
        if (projectId) {
          const { data: project } = await admin.from('projects').select('customer_id').eq('id', projectId).maybeSingle()
          if ((project as { customer_id?: string | null } | null)?.customer_id === link.customer_id) {
            await admin
              .from('public_page_views')
              .insert({ surface: 'portal_paper', entity_id: link.customer_id, via: rawToken ? 'token' : 'slug', paper_kind: kind, paper_id: paperId })
              .then(() => {}, () => {})
          }
        }
      }
      return jsonResponse({ ok: true })
    }
    if (viewDecision.count) {
      void admin
        .from('public_page_views')
        .insert({ surface: 'portal', entity_id: link.customer_id, via: rawToken ? 'token' : 'slug' })
        .then(() => {}, () => {})
    }

    // Office-only "Opened N times · last <date>" for the globe gear: the customer's own
    // view rows, read here with the service role (the table's RLS is dev-only) and returned
    // ONLY to a verified staff session — a customer's payload never carries it.
    let officeViewStats: { opens: number; lastOpenedAt: string | null } | null = null
    if (viewDecision.isStaff) {
      const [{ count }, { data: lastRow }] = await Promise.all([
        admin.from('public_page_views').select('id', { count: 'exact', head: true }).eq('surface', 'portal').eq('entity_id', link.customer_id),
        admin
          .from('public_page_views')
          .select('occurred_at')
          .eq('surface', 'portal')
          .eq('entity_id', link.customer_id)
          .order('occurred_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])
      officeViewStats = { opens: count ?? 0, lastOpenedAt: (lastRow as { occurred_at?: string } | null)?.occurred_at ?? null }
    }

    const jobSelect =
      'id, hcp_number, click_number, job_name, job_address, status, revenue, payments_made, customer_id, gc_customer_id, gc_shares_stage_dates, bill_to_party, show_bills_to_other_party, lien_retainage_held, billing_only, in_kind_arrangement_id, service_types:service_type_id(name)'
    let jobs: PortalDealJobRow[]
    if (link.audience === 'all') {
      const { data: jobsRaw } = await admin
        .from('jobs_ledger')
        .select(jobSelect)
        .or(`customer_id.eq.${link.customer_id},gc_customer_id.eq.${link.customer_id}`)
        .limit(500)
      jobs = dedupeJobsById((jobsRaw ?? []) as unknown as PortalDealJobRow[])
    } else {
      const jobFilterColumn = link.audience === 'gc' ? 'gc_customer_id' : 'customer_id'
      const { data: jobsRaw } = await admin
        .from('jobs_ledger')
        .select(jobSelect)
        .eq(jobFilterColumn, link.customer_id)
        .limit(500)
      jobs = (jobsRaw ?? []) as unknown as PortalDealJobRow[]
    }

    // Billed invoices on jobs of ANY non-paid status (working, waiting,
    // ready_to_bill, billed, collections…) — the same "open bill" rule as the
    // GC statement email payload RPC. Before this the job itself had to be
    // `billed`, which hid progress bills on in-progress jobs (J21-F1: ~49% of
    // the specimen customer's balance). buildPortalBills keeps the
    // invoice-less shell fallback restricted to `billed` jobs.
    const billJobIds = openBillJobIds(jobs)

    let invoices: PortalInvoiceRow[] = []
    let payments: PortalPaymentRow[] = []
    if (billJobIds.length > 0) {
      const { data: invRaw } = await admin
        .from('jobs_ledger_invoices')
        .select('id, job_id, amount, status, billed_at, sequence_order, hosted_invoice_url, bill_to_party, bill_to_email, bill_to_name, shown_to_party, stripe_invoice_id, stripe_mode, stripe_invoice_status')
        .in('job_id', billJobIds)
        .eq('status', PORTAL_OPEN_INVOICE_STATUS)
      invoices = (invRaw ?? []) as PortalInvoiceRow[]
      // Live pay links (v2.3590): Stripe expires a hosted link 30 days after the
      // due date. A bill past the stale margin is re-fetched from Stripe before
      // the payload is built and the row's link replaced, so Pay never opens
      // Stripe's "link expired" page. Young bills are provably live and cost
      // nothing; a Stripe failure leaves the stored link standing.
      const now = Date.now()
      const stale = invoices.filter(
        (i): i is PortalInvoiceRow & { stripe_invoice_id: string } => typeof i.stripe_invoice_id === 'string' && i.stripe_invoice_id.trim() !== '' && linkMayBeStale(i.billed_at, now),
      )
      if (stale.length > 0) {
        try {
          const rows: OpenStripeBillRow[] = stale.map((i) => ({
            id: i.id,
            stripe_invoice_id: i.stripe_invoice_id,
            stripe_mode: i.stripe_mode ?? null,
            hosted_invoice_url: i.hosted_invoice_url,
            stripe_invoice_status: i.stripe_invoice_status ?? null,
          }))
          const { renewedUrls, tally } = await refreshStripeInvoiceLinks(admin, rows, { log: 'customer-portal links' })
          if (renewedUrls.size > 0) invoices = invoices.map((i) => (renewedUrls.has(i.id) ? { ...i, hosted_invoice_url: renewedUrls.get(i.id)! } : i))
          if (tally.renewed > 0 || tally.failed > 0) console.log(`customer-portal links: ${stale.length} past the stale margin · ${tally.renewed} renewed · ${tally.failed} failed`)
        } catch (e) {
          console.warn('customer-portal links: refresh skipped —', e instanceof Error ? e.message : String(e))
        }
      }
      if (invoices.length > 0) {
        // paid_on + payment_type feed the statement's per-payment rows
        // (v2.2313); the internal `note` is deliberately NOT selected. Read by
        // job, not by invoice (v2.3592): a payment recorded on the job with no
        // bill attached pays the oldest bill that needs it, so it has to reach
        // the kernel too.
        const { data: payRaw } = await admin
          .from('jobs_ledger_payments')
          .select('id, job_id, invoice_id, amount, paid_on, sent_on, payment_type, reference_number, sequence_order')
          .in('job_id', [...new Set(invoices.map((i) => i.job_id))])
        payments = (payRaw ?? []) as PortalPaymentRow[]
      }
    }

    // The customer's short address (footer QR + "Your account, any time").
    // Merged view only — scoped "Separate views" links exist to show a split,
    // so they never advertise the merged address.
    let slug: string | null = null
    if (link.audience === 'all') {
      const { data: slugRow } = await admin
        .from('customer_portal_slugs')
        .select('slug')
        .eq('customer_id', link.customer_id)
        .maybeSingle()
      slug = (slugRow?.slug ?? '').trim() || null
    }

    // Owner names for AS GC rows (merged view only): one lookup for the
    // distinct customer ids that differ from the viewer.
    const ownerNames: Record<string, string> = {}
    if (link.audience === 'all') {
      const ownerIds = [
        ...new Set(
          jobs
            .map((j) => j.customer_id)
            .filter((id): id is string => typeof id === 'string' && id !== link.customer_id),
        ),
      ]
      if (ownerIds.length > 0) {
        const { data: owners } = await admin.from('customers').select('id, name').in('id', ownerIds)
        for (const o of (owners ?? []) as Array<{ id: string; name: string | null }>) {
          if (o.name) ownerNames[o.id] = o.name
        }
      }
    }

    // Who pays (v2.3346): the other parties' names — owners AND GCs — so a
    // bill the viewer does not owe can say who it went to.
    const partyNames: Record<string, string> = { ...ownerNames }
    {
      const otherIds = [
        ...new Set(
          jobs
            .flatMap((j) => [j.customer_id, j.gc_customer_id])
            .filter((id): id is string => typeof id === 'string' && id !== link.customer_id && !(id in partyNames)),
        ),
      ]
      if (otherIds.length > 0) {
        const { data: others } = await admin.from('customers').select('id, name').in('id', otherIds)
        for (const o of (others ?? []) as Array<{ id: string; name: string | null }>) {
          if (o.name) partyNames[o.id] = o.name
        }
      }
    }

    // Your payments (v2.4053): every sent bill and payment on the viewer's jobs, pre-scoped to
    // what they pay by _shared/portalChecks.ts; the page folds them into checks. A read failure
    // leaves it null and the section off — never the page.
    let checks: ReturnType<typeof buildPortalChecks> | null = null
    // The sent bills and payments read for Your payments are what Waivers reads too (v2.4278).
    let portalInv: PortalChecksInvoiceRow[] = []
    let portalPay: PortalChecksPaymentRow[] = []
    if (jobs.length > 0) {
      try {
        const jobIds = jobs.map((j) => j.id)
        const [{ data: cInv }, { data: cPay }] = await Promise.all([
          admin.from('jobs_ledger_invoices').select('id, job_id, amount, status, billed_at, sequence_order, bill_to_party, bill_to_email, shown_to_party').in('job_id', jobIds).in('status', ['billed', 'paid']),
          admin.from('jobs_ledger_payments').select('id, job_id, invoice_id, amount, paid_on, sent_on, payment_type, reference_number, sequence_order').in('job_id', jobIds),
        ])
        const payRows = (cPay ?? []) as PortalChecksPaymentRow[]
        portalInv = (cInv ?? []) as PortalChecksInvoiceRow[]
        portalPay = payRows
        let evRows: PortalChecksEventRow[] = []
        if (payRows.length > 0) {
          const { data: ev } = await admin
            .from('jobs_ledger_payment_events')
            .select('id, kind, payment_id, from_job_id, to_job_id, amount, created_at')
            .eq('kind', 'moved')
            .in('payment_id', payRows.map((p) => p.id))
          evRows = (ev ?? []) as PortalChecksEventRow[]
        }
        checks = buildPortalChecks({ jobs, invoices: (cInv ?? []) as PortalChecksInvoiceRow[], payments: payRows, events: evRows, viewerCustomerId: link.customer_id })
      } catch (e) {
        console.warn('customer-portal checks: skipped —', e instanceof Error ? e.message : String(e))
      }
    }

    // Waivers (v2.4278; v2.4304 Your papers): one row per sent bill with a SIGNED waiver — the
    // bills the viewer pays, and on their own property the bills the office shared with them —
    // the signed PDFs (on a waiver signed before a notary, the notarized PDF, v2.5989) as signed URLs
    // good for an hour. Pre-scoped by _shared/portalWaivers.ts; a read failure leaves waivers off — never the page.
    let waivers: Array<PortalWaiverRow & { conditional: PortalWaiverRow['conditional'] & { pdfUrl: string | null }; unconditional: PortalWaiverRow['unconditional'] & { pdfUrl: string | null } }> = []
    if (jobs.length > 0 && portalInv.length > 0) {
      try {
        const { data: relRaw } = await admin
          .from('job_lien_releases')
          .select('id, job_id, form_type, status, invoice_ids, created_at, signed_at, sent_to_customer_at, signed_pdf_path, notary_copy_path, voided_at, signer_printed_name')
          .in('job_id', jobs.map((j) => j.id))
          .is('voided_at', null)
          .eq('status', 'signed')
        const rows = buildPortalWaivers({ jobs, invoices: portalInv as PortalWaiverInvoiceRow[], payments: portalPay, releases: (relRaw ?? []) as PortalWaiverReleaseRow[], viewerCustomerId: link.customer_id })
        const urlFor = async (path: string | null): Promise<string | null> => {
          if (!path) return null
          const { data: signed } = await admin.storage.from('lien-release-documents').createSignedUrl(path, 3600)
          return signed?.signedUrl ?? null
        }
        waivers = await Promise.all(
          rows.map(async (r) => ({
            ...r,
            conditional: { ...r.conditional, pdfUrl: r.conditional.state === 'sent' || r.conditional.state === 'signed' ? await urlFor(r.conditional.pdfPath) : null, pdfPath: null },
            unconditional: { ...r.unconditional, pdfUrl: r.unconditional.state === 'sent' || r.unconditional.state === 'signed' ? await urlFor(r.unconditional.pdfPath) : null, pdfPath: null },
          })),
        )
      } catch (e) {
        console.warn('customer-portal waivers: skipped —', e instanceof Error ? e.message : String(e))
      }
    }

    // Share this bill (v2.3375): `bills` is what the viewer owes and nothing
    // else; `sharedBills` is what someone else pays and the office chose to
    // show them. Every other bill on their jobs is filtered out HERE — it never
    // reaches the payload, so nothing the page hides could be read from it.
    // A job an in kind deal pays is not money owed (v2.8314, punch list #301): its bill is off the statement, the
    // balance and every pay link. The ledger and the pay-by promise read the money jobs alone.
    const moneyJobs = moneyJobsOf(jobs)
    const bills = buildPortalBills({
      jobs: moneyJobs,
      invoices,
      payments,
      viewerCustomerId: link.customer_id,
      markGcRows: link.audience === 'all',
      ownerNames,
      // v2.4534: which bill an unlinked payment pays is decided across every sent bill of the job.
      sentBills: portalInv,
    })
    const owedBills = bills
    const sharedBills = buildPortalSharedBills({ jobs, invoices, payments, viewerCustomerId: link.customer_id, partyNames, sentBills: portalInv })
    // Scheduled in kind (v2.8314): the viewer's bills on the jobs a deal pays, for their own card. No pay link rides along.
    const scheduledBills = buildPortalScheduledBills({ jobs, invoices, payments, viewerCustomerId: link.customer_id, sentBills: portalInv })
    // The jobs this viewer owes on — the promise's scope (v2.3346).
    const owedJobIds = owedJobIdsForViewer(moneyJobs, invoices, link.customer_id)

    // The notice on your property (v2.3825): recorded § 53.056 notices on the jobs where this
    // viewer is the owner and a GC is on the job — sent only, never a draft; on its own, no
    // share tick needed (the owner already holds the paper). Read failures leave it empty.
    let propertyNotices: PortalPropertyNotice[] = []
    {
      const ownerJobIds = jobs.filter((j) => j.customer_id === link.customer_id && (j.gc_customer_id ?? '') !== '' && j.gc_customer_id !== link.customer_id).map((j) => j.id)
      if (ownerJobIds.length > 0) {
        const { data: filingRows } = await admin
          .from('job_lien_filings')
          .select('id, job_id, kind, amount, printed_claim, months_covered, packet_id, created_at, voided_at, sends, fields')
          .in('job_id', ownerJobIds)
          .eq('kind', 'notice_53_056')
          .is('voided_at', null)
        // The courtesy notice's record (punch list #231) rides the sent notice's desk item: read it so the card can say the reminder reached them.
        const filingIds = ((filingRows ?? []) as PortalNoticeFilingRow[]).map((f) => f.id)
        const { data: itemRows } = filingIds.length
          ? await admin.from('job_lien_desk_items').select('sent_filing_id, fields, voided_at').in('sent_filing_id', filingIds)
          : { data: [] as PortalNoticeItemRow[] }
        propertyNotices = buildPortalPropertyNotices({ jobs, filings: (filingRows ?? []) as PortalNoticeFilingRow[], viewerCustomerId: link.customer_id, items: (itemRows ?? []) as PortalNoticeItemRow[] })
      }
    }

    // Records for an owner, on their portal (punch list #86, PR 1): the request the office offered
    // to this customer that is not yet sent — what to sign, or that they signed. Never the packet.
    let ownerRecords: { id: string; address: string; ownerName: string; offeredOn: string; signed: { on: string; name: string } | null; sent: { on: string; downloadUrl: string | null } | null } | null = null
    {
      const { data: reqRows } = await admin
        .from('lien_owner_record_requests')
        .select('id, owner_name, property_address, file, sent_at, updated_at')
        .eq('customer_id', link.customer_id)
        .order('updated_at', { ascending: false })
        .limit(10)
      for (const r of (reqRows ?? []) as Array<{ id: string; owner_name: string; property_address: string; file: Record<string, unknown> | null; sent_at: string | null }>) {
        const f = (r.file && typeof r.file === 'object' ? r.file : {}) as Record<string, unknown>
        const offer = f.offer as { at?: string } | null | undefined
        if (!offer || typeof offer.at !== 'string') continue
        const ack = f.acknowledgment as { signedOn?: string; printedName?: string } | null | undefined
        // Sent on their portal (PR 2 / PR 4): the packet's PDF copy, as a signed URL good for an hour. A send by
        // another way shows nothing here: the owner has the paper.
        const sentRec = f.sent as { at?: string; how?: string } | null | undefined
        let sent: { on: string; downloadUrl: string | null } | null = null
        if (r.sent_at && sentRec && sentRec.how === 'portal') {
          const { data: copies } = await admin
            .from('sent_documents')
            .select('copy_path, copy_type')
            .eq('kind', 'owner_records_packet')
            .eq('source_table', 'lien_owner_record_requests')
            .eq('source_id', r.id)
            .not('copy_path', 'is', null)
            .order('sent_at', { ascending: false })
            .limit(1)
          const path = ((copies ?? [])[0] as { copy_path: string | null } | undefined)?.copy_path ?? null
          const { data: signedUrl } = path ? await admin.storage.from('sent-documents').createSignedUrl(path, 3600, { download: true }) : { data: null }
          const sentWhen = String(typeof sentRec.at === 'string' ? sentRec.at : r.sent_at)
          // Chicago's day: an evening send is not tomorrow's, and a bare YYYY-MM-DD is already a day.
          sent = { on: /^\d{4}-\d{2}-\d{2}$/.test(sentWhen) ? sentWhen : todayYmdInAppTz(new Date(sentWhen)), downloadUrl: signedUrl?.signedUrl ?? null }
        } else if (r.sent_at) {
          continue
        }
        ownerRecords = {
          id: r.id,
          address: r.property_address,
          ownerName: r.owner_name,
          offeredOn: offer.at.slice(0, 10),
          signed: ack && typeof ack.signedOn === 'string' ? { on: ack.signedOn, name: typeof ack.printedName === 'string' ? ack.printedName : '' } : null,
          sent,
        }
        break
      }
    }

    // Bank transfer details (v2.3308): the company's ACH / wire remittance
    // details and the check mailing address, one row entered at Settings →
    // Company and kept out of the public repo. Read with the service role
    // (RLS admits office roles only); the client kernel decides whether the
    // row is complete enough to show and honours show_on_portal.
    let bankTransfer: Record<string, unknown> | null = null
    {
      const { data: bt } = await admin
        .from('company_bank_transfer_details')
        .select('payee_name, bank_name, bank_note, routing_number, account_number, account_kind, beneficiary_address, check_mailing_address, show_on_portal')
        .eq('id', 'default')
        .maybeSingle()
      if (bt && (bt as { show_on_portal?: boolean }).show_on_portal !== false) bankTransfer = bt as Record<string, unknown>
    }

    // Test reports (v2.3304): SENT hydrostatic / pinpoint / gas reports on the
    // company's jobs — the inline line on the job and the standing card. Never
    // drafts, never money, never the tech; the PDF opens through
    // open-test-report-pdf with this same token.
    const testReports: Array<{
      id: string
      jobId: string
      jobNumber: string
      jobLabel: string
      jobAddress: string | null
      reportLabel: string
      title: string
      result: 'pass' | 'fail' | null
      testDateYmd: string
      certifierName: string | null
      certifierLicense: string | null
      sentAt: string | null
    }> = []
    if (jobs.length > 0) {
      const jobById = new Map(jobs.map((j) => [j.id, j]))
      const { data: repRaw } = await admin
        .from('job_test_reports')
        .select('id, job_id, test_type, system, result, test_date, certifier_name, certifier_license, sent_at')
        .in('job_id', jobs.map((j) => j.id))
        .eq('status', 'sent')
        .order('test_date', { ascending: false })
        .limit(100)
      for (const t of (repRaw ?? []) as Array<{ id: string; job_id: string; test_type: string; system: string | null; result: string | null; test_date: string; certifier_name: string | null; certifier_license: string | null; sent_at: string | null }>) {
        const j = jobById.get(t.job_id)
        if (!j) continue
        const type = t.test_type as TestReportType
        const system = (t.system === 'supply' || t.system === 'sewer' ? t.system : null) as TestReportSystem | null
        testReports.push({
          id: t.id,
          jobId: j.id,
          jobNumber: jobNumber(j),
          jobLabel: jobLabel(j),
          jobAddress: j.job_address ?? null,
          reportLabel: testReportShortLabel(type, system),
          title: testReportTitle(type, system),
          result: t.result === 'pass' || t.result === 'fail' ? t.result : null,
          testDateYmd: t.test_date,
          certifierName: t.certifier_name,
          certifierLicense: t.certifier_license,
          sentAt: t.sent_at,
        })
      }
    }

    // Your agreements (Contract Desk PR 5): the customer's job contracts —
    // signed ones as a record, sent ones with the same durable signing link.
    // Never drafts, never voided; amount from the frozen fields.
    const agreements: Array<{
      jobLabel: string
      jobAddress: string | null
      status: 'sent' | 'signed'
      templateName: string | null
      amountCents: number | null
      signedAt: string | null
      signerName: string | null
      signingProgress: string | null
      sentAt: string | null
      signUrl: string | null
    }> = []
    if (jobs.length > 0) {
      const jobById = new Map(jobs.map((j) => [j.id, j]))
      const { data: conRaw } = await admin
        .from('job_contracts')
        .select('job_id, status, template_name, public_token, fields, signed_at, signer_printed_name, last_sent_at, voided_at, recipient_name, signer_consented_at, co_signer_name, co_signed_at, co_signer_printed_name')
        .in('job_id', jobs.map((j) => j.id))
        .in('status', ['sent', 'signed'])
        .is('voided_at', null)
        .order('signed_at', { ascending: false })
      const origin = (Deno.env.get('APP_ORIGIN') ?? 'https://clicktooling.com').replace(/\/$/, '')
      for (const c of (conRaw ?? []) as Array<{
        job_id: string
        status: string
        template_name: string | null
        public_token: string | null
        fields: unknown
        signed_at: string | null
        signer_printed_name: string | null
        last_sent_at: string | null
        recipient_name: string | null
        signer_consented_at: string | null
        co_signer_name: string | null
        co_signed_at: string | null
        co_signer_printed_name: string | null
      }>) {
        const j = jobById.get(c.job_id)
        if (!j) continue
        const amt = c.fields && typeof c.fields === 'object' ? (c.fields as { amount_cents?: unknown }).amount_cents : null
        agreements.push({
          jobLabel: jobLabel(j),
          jobAddress: j.job_address ?? null,
          status: c.status === 'signed' ? 'signed' : 'sent',
          templateName: c.template_name,
          amountCents: typeof amt === 'number' && Number.isFinite(amt) ? Math.round(amt) : null,
          signedAt: c.signed_at,
          // v2.4596: both signers of a two-frame agreement, in the app's words (_shared/jobContractSigners.ts).
          signerName: signerNamesLine(c) || c.signer_printed_name,
          signingProgress: c.status === 'signed' ? null : framesWaitingLine(c) || null,
          sentAt: c.last_sent_at,
          signUrl: c.public_token ? `${origin}/contract/sign?t=${encodeURIComponent(c.public_token)}` : null,
        })
      }
    }

    // Only what this viewer owes counts (v2.3346); shared bills never do (v2.3375).
    const totalDue = Math.round(owedBills.reduce((s, b) => s + b.amount, 0) * 100) / 100

    // The stage sequence (Stage Plan PR 5): GC viewers, jobs that share stage dates with this
    // viewer, the line items whose eye is on — the company's voice (never a name), no money.
    const stages: Array<{ jobId: string; jobLabel: string; jobAddress: string | null; view: GcPortalStages['view']; askWindowId: string | null; askWindow: { start: string; end: string } | null; entries: never[] }> = []
    // Before we start (punch list #382, PR 9): what we need from this GC before each stage. Off until the job's own
    // switch is on, beside the sharing switch above. The bullets on them with the eye on, never one of ours, no name.
    const startChecks: Array<{ jobId: string; jobLabel: string; jobAddress: string | null; stages: GcPageStage[] }> = []
    if (link.audience === 'gc' || link.audience === 'all') {
      const sharing = jobs.filter((j) => j.gc_shares_stage_dates === true && j.gc_customer_id === link.customer_id)
      if (sharing.length > 0) {
        const page = await loadGcPageJobs(admin, sharing.map((j) => j.id))
        for (const j of sharing) {
          const stagesOf = page.get(j.id)
          if (stagesOf) startChecks.push({ jobId: j.id, jobLabel: jobLabel(j), jobAddress: (j.job_address ?? '').trim() || null, stages: stagesOf })
        }
        const inputs = await loadGcStageInputs(admin as unknown as GcStageAdmin, sharing.map((j) => j.id))
        const todayYmd = todayYmdInAppTz()
        for (const j of sharing) {
          const forJob = inputs.byJob(j.id)
          const out = gcPortalStages({ ...forJob, todayYmd })
          if (out.view.steps.length === 0 && out.view.also.length === 0) continue
          const askWin = out.askWindowId ? forJob.windows.find((w) => w.id === out.askWindowId) ?? null : null
          stages.push({
            jobId: j.id,
            jobLabel: jobLabel(j),
            jobAddress: (j.job_address ?? '').trim() || null,
            view: out.view,
            askWindowId: out.askWindowId,
            askWindow: askWin?.window_start && askWin.window_end ? { start: askWin.window_start, end: askWin.window_end } : null,
            // A client from before this release reads `entries[]`: empty, so it never prints a name.
            entries: [],
          })
        }
      }
    }

    // Receipt landing (v2.2878, J22-F3): the Stripe footer link carries
    // `?paid=1` and the page calls back with `return=stripe`; a refetch after
    // a pay tab sends `return=refresh`. Rides the same function-log path as
    // the statement line — `public_page_views.via` is CHECK-limited to
    // token/slug, so no row shape changes and no migration.
    const returnFrom = url.searchParams.get('return')?.trim() || null
    if (returnFrom === 'stripe') {
      console.log(
        JSON.stringify({
          event: 'portal_return_from_stripe',
          customer_id: link.customer_id,
          audience: link.audience,
          via: rawToken ? 'token' : 'slug',
        }),
      )
    }

    // Statement telemetry (J21-F1 follow-up): `public_page_views` has no payload
    // column, so the rendered total rides the function log as one structured
    // line — queryable against the office AR figure without DDL.
    console.log(
      JSON.stringify({
        event: 'portal_statement_rendered',
        customer_id: link.customer_id,
        audience: link.audience,
        via: rawToken ? 'token' : 'slug',
        return_from: returnFrom,
        statement_total_cents: Math.round(totalDue * 100),
        bill_count: owedBills.length,
        shared_bill_count: sharedBills.length,
        scheduled_bill_count: scheduledBills.length,
      }),
    )

    const requestableJobs = jobs
      .filter((j) => j.status !== 'paid')
      .slice(0, 100)
      .map((j) => ({ id: j.id, label: jobLabel(j) }))

    // Property rows for the visit picker (v2.2037): one row per address,
    // street + city only — customers never see job numbers or internal
    // names. requestableJobs stays alongside for stale-bundle clients.
    const requestableProperties = buildPortalProperties(
      jobs.map((j) => ({
        id: j.id,
        status: j.status,
        job_address: j.job_address,
        hcp_number: j.hcp_number,
        click_number: j.click_number,
      })),
    ).slice(0, 50)

    // Customer Waiting (v2.3246): the number on file, so the request form can
    // say "We'll call you at …" instead of asking for a number it already has.
    const customerPhone = await resolvePortalCustomerPhone(admin, link.customer_id)

    // Their Word PR 2: the latest pay-by date on record across the open-bill
    // jobs, so the statement can say "You told us to expect payment by …".
    // marked_by NULL with a customer-sourced event is the customer's own date.
    let promise: { promisedYmd: string; source: 'office' | 'customer' } | null = null
    if (owedJobIds.length > 0) {
      const { data: promRows } = await admin
        .from('job_promised_pay_dates')
        .select('job_id, promised_date, marked_by, marked_at')
        .in('job_id', owedJobIds)
        .order('marked_at', { ascending: false })
        .limit(1)
      const latest = (promRows ?? [])[0] as { job_id: string; promised_date: string; marked_by: string | null } | undefined
      if (latest?.promised_date) {
        let source: 'office' | 'customer' = 'office'
        if (!latest.marked_by) {
          const { data: ev } = await admin
            .from('job_payment_promises')
            .select('source')
            .eq('job_id', latest.job_id)
            .eq('promised_date', latest.promised_date)
            .is('voided_at', null)
            .order('created_at', { ascending: false })
            .limit(1)
          if (((ev ?? [])[0] as { source?: string } | undefined)?.source === 'customer') source = 'customer'
        }
        promise = { promisedYmd: String(latest.promised_date).slice(0, 10), source }
      }
    }

    // GC mode (Owner Billing O7c, v2.5025): the GC jobs we build for this customer, with the change orders waiting on
    // them and the work to accept. The customer's link only: a GC's link is Trades mode's.
    const gcJobs: PortalGcJob[] = link.audience === 'gc' ? [] : await loadGcPortalJobs(admin, link.customer_id)
    // The schedule's PR 15b: their schedule on each GC job being built (G-90 to G-93), worked out with the generated
    // copy of the kernels. Loaded only for a customer with a GC job of ours, so a homeowner's portal boots as before.
    if (gcJobs.length > 0) {
      try {
        const { loadCustomerSchedules } = await import('../_shared/gcCustomerSchedule.ts')
        const schedules = await loadCustomerSchedules(admin, link.customer_id, todayYmdInAppTz())
        for (const job of gcJobs) if (schedules[job.projectId]) job.schedule = schedules[job.projectId]
      } catch (e) {
        console.error('customer-portal: the schedule did not load', e)
      }
    }
    // Punch list #507, PR 3a: a change order out for signature that holds work says so, with its planned day. Read
    // only when one is out. A failed read leaves the change orders as they were.
    const sentChangeOrderIds = gcJobs.flatMap((j) => j.changeOrders.map((c) => c.id))
    if (sentChangeOrderIds.length > 0) {
      try {
        const { layChangeOrderWaits, loadChangeOrderWaitRows } = await import('../_shared/gcPortalWaits.ts')
        layChangeOrderWaits(gcJobs, await loadChangeOrderWaitRows(admin, sentChangeOrderIds), todayYmdInAppTz())
      } catch (e) {
        console.error('customer-portal: what the change orders hold did not load', e)
      }
    }
    // Messages cut 8b-i: the customer's page (shape B) on each GC job, the money, this week's line, the people, the
    // schedule's moves and the switches, and every sentence of ours as the office keeps it. A failed read leaves the
    // page as it was.
    let pageWords: { key: string; en: string; es: string }[] = []
    if (gcJobs.length > 0) {
      try {
        const { loadGcPortalPages, loadCustomerPageWords } = await import('../_shared/gcPortalPage.ts')
        await loadGcPortalPages(admin, gcJobs)
        pageWords = await loadCustomerPageWords(admin)
      } catch (e) {
        console.error('customer-portal: the page did not load', e)
      }
    }
    // Messages cut 8e: their thread for the page's Messages tab, only the lines between us and them by text, email or
    // their page (`_shared/gcPortalThread.ts`). Null: no page, or a read that failed, and the page draws no tab.
    let thread: unknown[] | null = null
    if (gcJobs.some((j) => j.page)) {
      try {
        const { loadPortalThread } = await import('../_shared/gcPortalThread.ts')
        thread = await loadPortalThread(admin, link.customer_id)
      } catch (e) {
        console.error('customer-portal: the thread did not load', e)
      }
    }

    // GC mode (Owner Billing O8b, v2.5123): the certified GC bills they may pay by card, with its 3% fee, and the
    // ones on card already (their fee shown under the bill). The offer needs the switch, the app_settings row
    // `gc_card_bill_on_v1` the owner turns on in Settings (O8c), off to start.
    let cardBills: PortalCardBill[] = []
    const billIds = bills.map((b) => b.invoiceId).filter((id): id is string => typeof id === 'string')
    if (billIds.length > 0 && link.audience !== 'gc') {
      const [{ data: certified }, { data: cardRows }, { data: setting }] = await Promise.all([
        admin.from('gc_owner_pay_apps').select('invoice_id').in('invoice_id', billIds),
        admin.from('gc_owner_card_bills').select('invoice_id, status, base, fee').in('invoice_id', billIds),
        admin.from('app_settings').select('value_text').eq('key', GC_CARD_BILL_SETTING_KEY).maybeSingle(),
      ])
      cardBills = gcPortalCardBills({
        on: gcCardBillOn((setting as { value_text?: string | null } | null)?.value_text),
        hasEmail: customerBillingEmail(customer as Parameters<typeof customerBillingEmail>[0]) !== '',
        bills,
        certifiedInvoiceIds: new Set(((certified ?? []) as Array<{ invoice_id: string | null }>).flatMap((r) => (r.invoice_id ? [r.invoice_id] : []))),
        cardRows: (cardRows ?? []) as PortalCardRow[],
      })
    }

    // Your jobs (v2.5948, punch list #185): the viewer's own open jobs and the paid ones they were asked to review, each
    // with its Pipeline stage and the review (the open ask's token for /rate, or their stars). Best effort: a failed read
    // leaves the card off, never the statement.
    let myJobs: PortalMyJob[] = []
    try {
      const ownIds = jobs.filter((j) => j.customer_id === link.customer_id && (!j.gc_customer_id || j.gc_customer_id === link.customer_id)).map((j) => j.id)
      const ratingRows = ownIds.length
        ? ((await admin.from('customer_ratings').select('job_id, public_token, asked_at, answered_at, score').in('job_id', ownIds.slice(0, 300))).data ?? [])
        : []
      myJobs = portalMyJobs(jobs, ratingRows as PortalMyJobRating[], link.customer_id)
    } catch (e) {
      console.error('customer-portal my jobs', e instanceof Error ? e.message : String(e))
    }

    // The Document builder (punch list #404, step 9): a builder the office sent this GC, under the job it is about.
    // Only on a page that shows the jobs they are the GC on.
    const builders = link.audience === 'gc' || link.audience === 'all' ? await customerPageBuildersOrNone(admin, link.customer_id, jobs.filter((j) => j.gc_customer_id === link.customer_id).map((j) => ({ id: j.id, label: jobLabel(j) }))) : []

    // Papers before a job opens (punch list #389, step 5): on a job that requires a paper built from settings, what
    // the paper asks in plain words and who has signed, as a count and as each sub business. No worker is named.
    // Only for the jobs this customer is the GC on, and nothing when the read fails.
    const jobPapers = link.audience === 'gc' || link.audience === 'all' ? await gcJobPapersOrNone(admin, jobs.filter((j) => j.gc_customer_id === link.customer_id).map((j) => ({ id: j.id, label: jobLabel(j) }))) : []

    return jsonResponse({
      // Whose letterhead (v2.5229): Click Construction for a customer whose every job is a GC job we build.
      company: portalLetterhead({ audience: link.audience, gcJobCount: gcJobs.length, jobs }),
      customerName: (customer as { name: string | null }).name ?? 'Customer',
      customerPhone,
      audience: link.audience,
      bills,
      sharedBills,
      scheduledBills,
      propertyNotices,
      totalDue,
      requestableJobs,
      requestableProperties,
      // Lets the slug-resolved page submit request forms (the slug and the
      // token are the same capability — both open this exact statement).
      requestToken: link.token ?? null,
      // Staff sessions only (journey-map #37): customer opens on record + the latest.
      ...(officeViewStats ? { officeViewStats } : {}),
      slug,
      agreements,
      testReports,
      stages,
      startChecks,
      builders,
      jobPapers,
      checks,
      waivers,
      promise,
      bankTransfer,
      ownerRecords,
      gcJobs,
      pageWords,
      thread,
      myJobs,
      cardBills,
    })
  } catch (e) {
    console.error('customer-portal error', e)
    return jsonResponse({ error: 'Something went wrong. Please try again.' }, 500)
  }
})
