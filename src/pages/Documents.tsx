import { Fragment, Suspense, lazy, useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { isOwnerOrDev } from '../lib/doorRoles'
import { calendarYmdInAppTzFromIso } from '../utils/dateUtils'
import { useAuth } from '../hooks/useAuth'
import type { Tables } from '../types/database'
import { formatErrorMessage, withRetry, withSupabaseRetry } from '../utils/errorHandling'
import { BID_UPDATE_NOT_APPLIED_MESSAGE, bidUpdateRefused } from '../lib/bids/updateGuard'
import { useToastContext } from '../contexts/ToastContext'
import { DocumentsTabRows } from '../components/documents/DocumentsTabRows'
import { useNarrowViewport640 } from '../hooks/useNarrowViewport640'
import { getBidServiceTypeTag } from '../utils/unifiedJobBidSearch'
import CustomerAcceptanceRecordModal from '../components/estimates/CustomerAcceptanceRecordModal'
import EstimateSentDocumentModal from '../components/estimates/EstimateSentDocumentModal'
import {
  LedgerBidProjectFolderIcon,
  LedgerDocIconFilled,
  LedgerDocIconOutline,
} from '../components/documents/DocumentsLedgerDocIcons'
import DocumentsAddDriveLinkModal, {
  type DocumentsBidLinkColumn,
} from '../components/documents/DocumentsAddDriveLinkModal'
import { openInExternalBrowser } from '../lib/openInExternalBrowser'
import { type DocumentsPageTab, documentsTabGroupsFor, parseDocumentsPageTabFromSearch, shownDocumentsPageTab } from '../lib/documentsPageTab'
import { canReadSentCopies } from '../lib/sent/sentCopies'
import { DocumentsAgreementsTab } from '../components/documents/DocumentsAgreementsTab'
import { AGREEMENTS_KIND_PARAM, AGREEMENTS_STATE_PARAM, canSeeAgreements } from '../lib/documents/agreementsLedger'
import { SITE_LINK_PARAM, siteLinkRefusedHere } from '../lib/documents/siteLinkAddress'
import { SITE_LINK_WORDS } from '../lib/documents/siteLink'
import { SiteLinkNotice } from '../components/documents/SiteLinkNotice'
import { siteLinkPressStyle } from '../components/documents/siteLinkPressStyle'
import { canUseDocumentBuilder } from '../lib/documentBuilder/access'
import { BUILDER_PARAM } from '../lib/documentBuilder/builders'
import { DocumentsSentLedger } from '../components/documents/DocumentsSentLedger'
import { DocumentsPhotosTab } from '../components/documents/DocumentsPhotosTab'
import { DocumentsPaintedMapsTab } from '../components/documents/DocumentsPaintedMapsTab'
import { FindAFileSection } from '../components/documents/FindAFileSection'
import { labelJobsLedgerStatus, normalizeJobsLedgerStatus } from '../lib/jobsLedgerStatusPipeline'
import DocumentsJobBilledInvoiceModal from '../components/documents/DocumentsJobBilledInvoiceModal'
import {
  isLienWaiverFormType,
  lienReleaseFormLabel,
  lienReleaseSnapshotToWaiverFields,
  lienReleasesOnJobs,
  type JobLienReleaseRow,
} from '../lib/jobs/lienReleaseTracking'
import { lienReleaseChipColors, lienReleaseChips } from '../lib/jobs/lienReleaseLifecycle'
import { formatContractStamp, jobContractChipColors, jobContractChips, jobContractSignersAuditLine, type JobContractRow } from '../lib/jobs/jobContractLifecycle'
import JobContractModal from '../components/jobs/JobContractModal'
import type { JobWithDetails } from '../types/jobWithDetails'
import { buildJobContractRecordHtml } from '../components/jobs/JobContractRecordModal'
import { buildLienWaiverPrintHtml, type LienWaiverSignature } from '../lib/jobsDocuments/lienWaiverRelease'
import { openHtmlPreviewWindow, openHtmlWindowWhenReady } from '../lib/jobsDocuments/printWindow'
import { lienReleaseRowSignatureWithInk } from '../lib/jobs/lienReleaseInk'
import { billingTypeLabel } from '../components/jobs/HostedStripeBillPanel'
import { useLedgerPrefixMap } from '../contexts/LedgerDisplayPrefixContext'
import { effectiveJobLedgerNumber, formatJobLedgerDocTitle } from '../lib/ledgerDisplayPrefixes'
import { bidSearchStatusChip } from '../lib/jobSearchEvidence'
import { jobPickerStatusChip } from '../lib/scheduleDispatchHub'
import SettingsCompanyDocumentsSection from '../components/settings/SettingsCompanyDocumentsSection'
import { useTestReportModalOptional } from '../contexts/TestReportModalContext'
import { fetchJobWithDetailsById } from '../lib/fetchJobWithDetailsById'
import { testReportDocumentChipColors, testReportDocumentRow, type TestReportDocumentRow, type TestReportDocumentRowSource } from '../lib/jobsDocuments/testReportDocumentRow'
import { testReportPdfSignedUrl } from '../lib/jobs/testReportDocumentOpen'
import { supplyInvoicePaidWordMatches } from '../lib/supplyInvoicePaidSearch'
import { EmptyState } from '../components/EmptyState'
import { documentsLedgerEmptyWords } from '../lib/documents/documentsEmptyWords'
import { documentsBidCountLinesByBid, loadDocumentsBidCountRows } from '../lib/documents/documentsBidCountLines'
import { DocumentsWhereFilesGo } from '../components/documents/DocumentsWhereFilesGo'
import { DocumentsCompanyFolder } from '../components/documents/DocumentsCompanyFolder'
import { canSetWhereFilesGo } from '../lib/documents/whereFilesGoTab'
import { MoneyText } from '../components/Money'
import { AddressBandRow, AddressSortControl, AddressSortSentence } from '../components/documents/DocumentsAddressSort'
import { useAddressSort } from '../hooks/useAddressSort'
import { bidRowAddresses, estimateRowAddresses, jobRowAddresses, ledgerRowId, supplyInvoiceRowAddresses } from '../lib/documents/ledgerRowAddresses'
import { DocumentsAddressGather, FindByAddressPress } from '../components/documents/DocumentsByAddress'
import type { PaperSite } from '../lib/addresses/paperSite'

type LedgerEstimateRow = Tables<'estimates'> & {
  customers: { name: string | null; address: string | null; contact_info: unknown } | null
  jobs_ledger?: { id: string; hcp_number: string; job_name: string; job_address?: string | null } | null
}

/** The most rows a ledger reads: its newest. A list sorted by address says so when it was cut here (punch list #456). */
const DOCUMENTS_LEDGER_CAP = 200

function formatMoney(cents: number): string {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(cents / 100)
}

/** Documents ledger: align labels with Estimates Stages buckets. */
/** Spike candidate — the Estimates ledger's status as a chip in the same palette as the Bids and Jobs ledgers. */
function documentsEstimateStatusChip(status: LedgerEstimateRow['status']): { label: string; background: string; color: string } {
  const label = documentsLedgerStatusLabel(status)
  if (status === 'customer_accepted') return { label, background: 'var(--bg-green-tint)', color: 'var(--text-green-800)' }
  if (status === 'sent') return { label, background: 'var(--bg-amber-tint)', color: 'var(--text-amber-700)' }
  if (status === 'declined') return { label, background: 'var(--bg-red-tint)', color: 'var(--text-red-700)' }
  return { label, background: 'var(--bg-muted)', color: 'var(--text-muted)' }
}

function documentsLedgerStatusLabel(status: LedgerEstimateRow['status']): string {
  switch (status) {
    case 'draft':
      return 'Unsent'
    case 'sent':
      return 'Sent'
    case 'declined':
      return 'Declined'
    case 'customer_accepted':
      return 'Accepted'
    default:
      return String(status)
  }
}

function ledgerLinkedJobHcp(r: LedgerEstimateRow): string | null {
  const t = (r.jobs_ledger?.hcp_number ?? '').trim()
  return t || null
}

function documentsLedgerRowMatchesSearch(r: LedgerEstimateRow, query: string): boolean {
  const t = query.trim().toLowerCase()
  if (!t) return true
  if (String(r.estimate_number).toLowerCase().includes(t)) return true
  if ((r.title ?? '').toLowerCase().includes(t)) return true
  const cx = ledgerCustomerColumnLines(r)
  if (cx.primary.toLowerCase().includes(t)) return true
  if (cx.secondary && cx.secondary.toLowerCase().includes(t)) return true
  const hcp = ledgerLinkedJobHcp(r)
  if (hcp && hcp.toLowerCase().includes(t)) return true
  const jn = (r.jobs_ledger?.job_name ?? '').trim()
  if (jn.toLowerCase().includes(t)) return true
  if (documentsLedgerStatusLabel(r.status).toLowerCase().includes(t)) return true
  if (String(r.status).toLowerCase().includes(t)) return true
  if (formatMoney(r.total_cents ?? 0).toLowerCase().includes(t)) return true
  return false
}

/** Same compact $Nk style as Bids `formatCompactCurrency` (bid_value is dollars, not cents). */
function formatBidValueCompact(n: number | null): string {
  if (n == null) return '—'
  const k = n / 1000
  if (k % 1 === 0) return `$${k}k`
  return `$${k.toFixed(1)}k`
}

type LedgerBidRow = Pick<
  Tables<'bids'>,
  | 'id'
  | 'project_name'
  | 'address'
  | 'bid_number'
  | 'service_type_id'
  | 'bid_value'
  | 'bid_date_sent'
  | 'outcome'
  | 'updated_at'
  | 'bid_submission_link'
  | 'drive_link'
  | 'selected_bid_version_id'
> & {
  customers: { name: string | null; address: string | null } | null
  service_type: { name: string } | null
}

function documentsBidStatusLabel(b: LedgerBidRow): string {
  if (b.outcome === 'won') return 'Won'
  if (b.outcome === 'lost') return 'Lost'
  if (b.outcome === 'started_or_complete') return 'Started/Complete'
  if (!b.bid_date_sent) return 'Unsent'
  return 'Sent'
}

function bidProposalCustomerLines(r: LedgerBidRow): { primary: string; secondary: string | null } {
  const cust = r.customers
  if (cust) {
    const name = (cust.name ?? '').trim()
    const address = (cust.address ?? '').trim()
    if (name && address) return { primary: name, secondary: address }
    if (name) return { primary: name, secondary: null }
    if (address) return { primary: address, secondary: null }
  }
  return { primary: '—', secondary: null }
}

function documentsBidProposalsRowMatchesSearch(
  r: LedgerBidRow,
  countLines: Array<{ fixture: string; count: number }>,
  query: string,
): boolean {
  const t = query.trim().toLowerCase()
  if (!t) return true
  if ((r.project_name ?? '').toLowerCase().includes(t)) return true
  if ((r.address ?? '').toLowerCase().includes(t)) return true
  if (r.bid_number != null && String(r.bid_number).toLowerCase().includes(t)) return true
  const cx = bidProposalCustomerLines(r)
  if (cx.primary.toLowerCase().includes(t)) return true
  if (cx.secondary && cx.secondary.toLowerCase().includes(t)) return true
  if (documentsBidStatusLabel(r).toLowerCase().includes(t)) return true
  if (bidSearchStatusChip(r.outcome, r.bid_date_sent).label.toLowerCase().includes(t)) return true
  if (String(r.outcome ?? '').toLowerCase().includes(t)) return true
  if (formatBidValueCompact(r.bid_value != null ? Number(r.bid_value) : null).toLowerCase().includes(t)) return true
  const st = (r.service_type?.name ?? '').trim()
  if (st.toLowerCase().includes(t)) return true
  for (const l of countLines) {
    if ((l.fixture ?? '').toLowerCase().includes(t)) return true
    if (String(l.count).includes(t)) return true
  }
  return false
}

function ledgerCustomerColumnLines(r: LedgerEstimateRow): { primary: string; secondary: string | null } {
  const cust = r.customers
  if (cust) {
    const name = (cust.name ?? '').trim()
    const address = (cust.address ?? '').trim()
    if (name && address) return { primary: name, secondary: address }
    if (name) return { primary: name, secondary: null }
    if (address) return { primary: address, secondary: null }
  }
  const email = r.customer_email?.trim()
  if (email) return { primary: email, secondary: null }
  const addr = r.for_address?.trim()
  if (addr) return { primary: addr, secondary: null }
  return { primary: '—', secondary: null }
}

const tableStyle: CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: '0.9rem',
}
const thStyle: CSSProperties = {
  textAlign: 'left',
  padding: '0.65rem 0.75rem',
  borderBottom: '2px solid var(--border)',
  fontWeight: 600,
  color: 'var(--text-700)',
}
const tdStyle: CSSProperties = {
  padding: '0.6rem 0.75rem',
  borderBottom: '1px solid var(--border)',
  verticalAlign: 'top',
}

const docsIconButtonStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '0.15rem',
  border: 'none',
  background: 'transparent',
  cursor: 'pointer',
  color: 'var(--text-700)',
  borderRadius: 4,
}

/** Soft “+” when no doc icon yet (Documents ledgers). */
const docsAddLinkButtonStyle: CSSProperties = {
  ...docsIconButtonStyle,
  minWidth: '1.75rem',
  minHeight: '1.75rem',
  fontSize: '1.15rem',
  lineHeight: 1,
  fontWeight: 300,
  color: '#c4c4c4',
  border: '1px dashed var(--border)',
  borderRadius: 4,
}

/** Spike candidate — ledger row grammar: site under the title, customer name alone, nowrap on the narrow cells. */
/** The service tag drawn inline before a title, so a wrapping title keeps the tag on its first line. */
const ledgerServiceTagStyle: CSSProperties = {
  display: 'inline-block',
  verticalAlign: 'text-bottom',
  marginRight: '0.35rem',
  padding: '0.1rem 0.28rem',
  fontSize: '0.65rem',
  fontWeight: 700,
  color: '#fff',
  borderRadius: 3,
  lineHeight: 1.2,
}

const ledgerTitleSubLineStyle: CSSProperties = {
  fontSize: '0.8rem',
  color: 'var(--text-muted)',
  marginTop: '0.1rem',
}

const ledgerStatusChipStyle: CSSProperties = {
  fontSize: '0.7rem',
  fontWeight: 600,
  padding: '0.08rem 0.5rem',
  borderRadius: 999,
  whiteSpace: 'nowrap',
}

const documentsLedgerSearchInputStyle: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '0.5rem 0.65rem',
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  fontSize: '0.9rem',
}

/** Screen-reader-only page title (no visible Documents heading). */
const documentsPageVisuallyHiddenH1Style: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  borderWidth: 0,
}

type DocumentsLedgerEmbedProps = {
  embedSearch?: string
  /** The Search tab's own clear, for an embedded ledger's Clear the search (punch list #184, sweep C). */
  onClearEmbedSearch?: () => void
}

const documentsLedgerEmbedHintStyle: CSSProperties = { color: 'var(--text-muted)', margin: 0 }

function DocumentsEstimatesLedger({ embedSearch, onClearEmbedSearch }: DocumentsLedgerEmbedProps = {}) {
  const embedded = embedSearch !== undefined
  const { user } = useAuth()
  const { showToast } = useToastContext()
  const [rows, setRows] = useState<LedgerEstimateRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [acceptanceRecordEstimateId, setAcceptanceRecordEstimateId] = useState<string | null>(null)
  const [sentPreviewEstimateId, setSentPreviewEstimateId] = useState<string | null>(null)
  const [addDriveLinkEstimate, setAddDriveLinkEstimate] = useState<{
    id: string
    estimateNumber: number
    title: string
  } | null>(null)

  const effectiveSearch = embedded ? embedSearch : search
  const filteredRows = useMemo(() => {
    if (!effectiveSearch.trim()) {
      if (embedded) return []
      return rows
    }
    return rows.filter((r) => documentsLedgerRowMatchesSearch(r, effectiveSearch))
  }, [rows, effectiveSearch, embedded])
  // Sort by address (punch list #456, step 8).
  const addressSort = useAddressSort({ rows: filteredRows, addressesOf: estimateRowAddresses, idOf: ledgerRowId, noun: 'estimate', cap: { read: rows.length, max: DOCUMENTS_LEDGER_CAP } })

  const load = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    try {
      const data = await withSupabaseRetry(
        async () =>
          await supabase
            .from('estimates')
            .select('*, customers(name, address, contact_info), jobs_ledger!estimates_job_ledger_id_fkey(id, hcp_number, job_name, job_address)')
            .in('status', ['draft', 'sent', 'declined', 'customer_accepted'])
            .order('updated_at', { ascending: false })
            .limit(DOCUMENTS_LEDGER_CAP),
        'load documents estimates ledger',
      )
      setRows((data ?? []) as LedgerEstimateRow[])
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not load estimates'), 'error')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [user?.id, showToast])

  useEffect(() => {
    void load()
  }, [load])

  if (!user?.id) {
    return <p style={{ color: 'var(--text-muted)' }}>Sign in to view the ledger.</p>
  }

  return (
    <div>
      <DocumentsAddDriveLinkModal
        open={addDriveLinkEstimate != null}
        onClose={() => setAddDriveLinkEstimate(null)}
        title="Add estimate document link"
        description={
          addDriveLinkEstimate ?
            `Estimate #${addDriveLinkEstimate.estimateNumber} — ${addDriveLinkEstimate.title}`
          : null
        }
        bidSaveColumn={null}
        bidNeedsTargetChoice={false}
        onSave={async (normalizedUrl) => {
          if (!addDriveLinkEstimate) return
          const updated = await withSupabaseRetry(
            async () =>
              await supabase
                .from('estimates')
                .update({
                  customer_attachment_url: normalizedUrl,
                  customer_attachment_label: null,
                })
                .eq('id', addDriveLinkEstimate.id)
                .eq('status', 'draft')
                .select('id'),
            'documents save estimate attachment url',
          )
          if (!updated || updated.length === 0) {
            showToast('This estimate is no longer a draft. Open it on Estimates to add or change the link.', 'error')
            return
          }
          showToast('Link saved', 'success')
          await load()
        }}
      />
      <CustomerAcceptanceRecordModal
        open={acceptanceRecordEstimateId != null}
        onClose={() => setAcceptanceRecordEstimateId(null)}
        estimateId={acceptanceRecordEstimateId}
      />
      <EstimateSentDocumentModal
        open={sentPreviewEstimateId != null}
        onClose={() => setSentPreviewEstimateId(null)}
        estimateId={sentPreviewEstimateId}
      />
      {!embedded && !loading && rows.length > 0 ? (
        <div style={{ marginBottom: '0.75rem', display: 'grid', gap: '0.6rem' }}>
          <input
            id="documents-estimates-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Title, customer, job, status, total…"
            autoComplete="off"
            aria-label="Search estimates in ledger"
            style={documentsLedgerSearchInputStyle}
          />
          <AddressSortControl on={addressSort.on} onChange={addressSort.setOn} />
          <AddressSortSentence text={addressSort.sentence} />
        </div>
      ) : null}
      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>Loading…</p>
      ) : rows.length === 0 ? (
        <EmptyState {...documentsLedgerEmptyWords('estimates', { total: 0, query: effectiveSearch, clearSearch: null })} />
      ) : embedded && !embedSearch.trim() ? (
        <p style={documentsLedgerEmbedHintStyle}>Results appear when you type a search above.</p>
      ) : filteredRows.length === 0 ? (
        <EmptyState {...documentsLedgerEmptyWords('estimates', { total: rows.length, query: effectiveSearch, clearSearch: embedded ? onClearEmbedSearch ?? null : () => setSearch('') })} />
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={tableStyle}>
            <thead>
              <tr>
                <th style={{ ...thStyle, width: '3rem' }}>Docs</th>
                <th style={thStyle}>Estimate</th>
                <th style={{ ...thStyle, minWidth: '9rem' }}>Customer</th>
                <th style={{ ...thStyle, width: '5.5rem' }}>Status</th>
                <th style={{ ...thStyle, textAlign: 'right', width: '6rem' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {addressSort.lines.flatMap(({ row: r, id: lineId, band }) => {
                const cx = ledgerCustomerColumnLines(r)
                const linkedHcp = ledgerLinkedJobHcp(r)
                const linkedJobName = (r.jobs_ledger?.job_name ?? '').trim()
                const linkedJobWords = linkedHcp ? `Job #${linkedHcp}` : linkedJobName || 'Job linked'
                const linkedJobTail = linkedJobName && !(linkedHcp && linkedJobName === linkedHcp) ? linkedJobName : null
                return [band ? <AddressBandRow key={`band:${lineId}`} group={band} noun='estimate' colSpan={5} /> : null, (
                  <tr key={lineId}>
                    <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        {r.status === 'customer_accepted' ? (
                          <button
                            type="button"
                            aria-label="Acceptance record"
                            style={{ ...docsIconButtonStyle, minHeight: 32, color: 'var(--text-link)', gap: '0.3rem', fontSize: '0.8125rem' }}
                            onClick={() => setAcceptanceRecordEstimateId(r.id)}
                          >
                            <LedgerDocIconFilled /> Acceptance record
                          </button>
                        ) : r.status === 'sent' ? (
                          <button
                            type="button"
                            aria-label="Sent copy"
                            style={{ ...docsIconButtonStyle, minHeight: 32, color: 'var(--text-link)', gap: '0.3rem', fontSize: '0.8125rem' }}
                            onClick={() => setSentPreviewEstimateId(r.id)}
                          >
                            <LedgerDocIconOutline /> Sent copy
                          </button>
                        ) : null}
                        {r.status === 'draft' ? (
                          <button
                            type="button"
                            aria-label="Add customer document link"
                            title="Add document link"
                            style={docsAddLinkButtonStyle}
                            onClick={() =>
                              setAddDriveLinkEstimate({
                                id: r.id,
                                estimateNumber: r.estimate_number,
                                title: (r.title ?? '').trim() || 'Untitled',
                              })
                            }
                          >
                            +
                          </button>
                        ) : null}
                      </div>
                    </td>
                    <td style={tdStyle}>
                      <Link to={`/estimates/${String(r.estimate_number)}`} style={{ color: 'var(--text-link)', fontWeight: 500 }}>
                        {(r.title ?? '').trim() || 'Untitled'}
                      </Link>
                      {r.job_ledger_id ? (
                        <div style={ledgerTitleSubLineStyle}>
                          <Link to={`/jobs?edit=${r.job_ledger_id}`} style={{ fontWeight: 500, color: 'var(--text-green-700)' }}>
                            {linkedJobWords}
                          </Link>
                          {linkedJobTail ? <span> · {linkedJobTail}</span> : null}
                        </div>
                      ) : null}
                    </td>
                    <td style={tdStyle} title={cx.secondary ?? undefined}>
                      {cx.primary}
                    </td>
                    <td style={tdStyle}>
                      {(() => {
                        const chip = documentsEstimateStatusChip(r.status)
                        return (
                          <span style={{ ...ledgerStatusChipStyle, background: chip.background, color: chip.color }}>
                            {chip.label}
                          </span>
                        )
                      })()}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <MoneyText text={formatMoney(r.total_cents ?? 0)} />
                    </td>
                  </tr>
                ), ]
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

type LedgerJobRow = Pick<
  Tables<'jobs_ledger'>,
  | 'id'
  | 'hcp_number'
  | 'click_number'
  | 'service_type_id'
  | 'job_name'
  | 'job_address'
  | 'status'
  | 'revenue'
  | 'google_drive_link'
  | 'updated_at'
  | 'customer_name'
  | 'customer_email'
> & {
  customers: { name: string | null; address: string | null } | null
  service_type?: { name: string | null } | null
}

type DocumentsJobLedgerInvoiceRow = Tables<'jobs_ledger_invoices'>

function jobLedgerCustomerLines(r: LedgerJobRow): { primary: string; secondary: string | null } {
  const cust = r.customers
  if (cust) {
    const name = (cust.name ?? '').trim()
    const address = (cust.address ?? '').trim()
    if (name && address) return { primary: name, secondary: address }
    if (name) return { primary: name, secondary: null }
    if (address) return { primary: address, secondary: null }
  }
  const cn = (r.customer_name ?? '').trim()
  if (cn) return { primary: cn, secondary: null }
  const em = (r.customer_email ?? '').trim()
  if (em) return { primary: em, secondary: null }
  return { primary: '—', secondary: null }
}

function documentsJobLedgerStatusLabel(status: string | null | undefined): string {
  const n = normalizeJobsLedgerStatus(status)
  if (n) return labelJobsLedgerStatus(n)
  const raw = (status ?? '').trim().replace(/_/g, ' ')
  return raw || '—'
}

function formatJobRevenueUsd(n: number | null | undefined): string {
  if (n == null || Number.isNaN(Number(n))) return '—'
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(Number(n))
}

type SupplyHouseInvoiceLedgerAllocation = {
  job_id: string
  pct: number
  jobs_ledger: {
    id: string
    hcp_number: string | null
    click_number: string | null
    job_name: string | null
    job_address: string | null
    service_type_id: string | null
  } | null
}

type SupplyHouseInvoiceLedgerRow = Tables<'supply_house_invoices'> & {
  supply_houses: { name: string } | { name: string }[] | null
  supply_house_invoice_job_allocations?: SupplyHouseInvoiceLedgerAllocation[] | null
}

function supplyHouseInvoiceLedgerHouseName(r: SupplyHouseInvoiceLedgerRow): string {
  const sh = r.supply_houses
  if (Array.isArray(sh)) return (sh[0]?.name ?? '').trim() || '—'
  return (sh?.name ?? '').trim() || '—'
}

function supplyHouseInvoiceLedgerAllocations(r: SupplyHouseInvoiceLedgerRow): SupplyHouseInvoiceLedgerAllocation[] {
  const raw = r.supply_house_invoice_job_allocations
  if (!raw || !Array.isArray(raw)) return []
  return [...raw].sort((a, b) => Number(b.pct) - Number(a.pct))
}

function formatSupplyInvoiceDateYmd(ymd: string): string {
  const t = ymd.trim()
  if (!t) return '—'
  const d = new Date(`${t}T12:00:00`)
  return Number.isNaN(d.getTime()) ? t : d.toLocaleDateString(undefined, { dateStyle: 'medium' })
}

function documentsSupplyInvoiceRowMatchesSearch(r: SupplyHouseInvoiceLedgerRow, query: string): boolean {
  const t = query.trim().toLowerCase()
  if (!t) return true
  if ((r.invoice_number ?? '').toLowerCase().includes(t)) return true
  if ((r.purchase_order_number ?? '').toLowerCase().includes(t)) return true
  if (supplyHouseInvoiceLedgerHouseName(r).toLowerCase().includes(t)) return true
  if (formatSupplyInvoiceDateYmd(r.invoice_date).toLowerCase().includes(t)) return true
  if (formatJobRevenueUsd(Number(r.amount)).toLowerCase().includes(t)) return true
  if (String(r.amount ?? '').toLowerCase().includes(t)) return true
  if (supplyInvoicePaidWordMatches(t, r.is_paid)) return true
  for (const a of supplyHouseInvoiceLedgerAllocations(r)) {
    const jl = a.jobs_ledger
    const hcp = (jl?.hcp_number ?? '').trim()
    const jn = (jl?.job_name ?? '').trim()
    const ja = (jl?.job_address ?? '').trim()
    if (hcp.toLowerCase().includes(t)) return true
    if (jn.toLowerCase().includes(t)) return true
    if (ja.toLowerCase().includes(t)) return true
    if (a.job_id.toLowerCase().includes(t)) return true
  }
  return false
}

function documentsJobInvoiceMatchesSearch(inv: DocumentsJobLedgerInvoiceRow, query: string): boolean {
  const t = query.trim().toLowerCase()
  if (!t) return true
  if (String(inv.sequence_order).includes(t)) return true
  if (billingTypeLabel(inv).toLowerCase().includes(t)) return true
  if (String(inv.amount ?? '').includes(t)) return true
  if (formatJobRevenueUsd(inv.amount).toLowerCase().includes(t)) return true
  const sent = (inv.sent_to_customer_at ?? '').trim().toLowerCase()
  if (sent && sent.includes(t)) return true
  const billed = (inv.billed_at ?? '').trim().toLowerCase()
  if (billed && billed.includes(t)) return true
  const ch = (inv.external_send_channel ?? '').trim().toLowerCase()
  if (ch && ch.includes(t)) return true
  return false
}

function documentsJobsRowMatchesSearch(
  r: LedgerJobRow,
  query: string,
  billedInvoices: DocumentsJobLedgerInvoiceRow[],
  testReports: TestReportDocumentRow[] = [],
): boolean {
  const t = query.trim().toLowerCase()
  if (!t) return true
  if (testReports.some((tr) => tr.searchText.includes(t))) return true
  if ((r.hcp_number ?? '').toLowerCase().includes(t)) return true
  if ((r.job_name ?? '').toLowerCase().includes(t)) return true
  if ((r.job_address ?? '').toLowerCase().includes(t)) return true
  const cx = jobLedgerCustomerLines(r)
  if (cx.primary.toLowerCase().includes(t)) return true
  if (cx.secondary && cx.secondary.toLowerCase().includes(t)) return true
  if (documentsJobLedgerStatusLabel(r.status).toLowerCase().includes(t)) return true
  if ((jobPickerStatusChip(r.status)?.label ?? '').toLowerCase().includes(t)) return true
  if (String(r.status ?? '').toLowerCase().includes(t)) return true
  if (formatJobRevenueUsd(r.revenue).toLowerCase().includes(t)) return true
  for (const inv of billedInvoices) {
    if (documentsJobInvoiceMatchesSearch(inv, query)) return true
  }
  return false
}

function DocumentsJobsLedger({ embedSearch, onClearEmbedSearch }: DocumentsLedgerEmbedProps = {}) {
  const embedded = embedSearch !== undefined
  const { user, role } = useAuth()
  const { showToast } = useToastContext()
  const [rows, setRows] = useState<LedgerJobRow[]>([])
  const [invoicesByJobId, setInvoicesByJobId] = useState<Map<string, DocumentsJobLedgerInvoiceRow[]>>(() => new Map())
  // Minted lien releases as document child rows (v2.2620) — drafts stay off
  // the page (not yet documents); voided ones stay listed, chipped.
  const [lienReleasesByJobId, setLienReleasesByJobId] = useState<Map<string, JobLienReleaseRow[]>>(() => new Map())
  const [contractsByJobId, setContractsByJobId] = useState<Map<string, JobContractRow[]>>(() => new Map())
  // Test reports (v2.3331): sent ones are documents (the exact PDF the GC got); drafts open the modal.
  const [testReportsByJobId, setTestReportsByJobId] = useState<Map<string, TestReportDocumentRow[]>>(() => new Map())
  const testReportModal = useTestReportModalOptional()
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [addDriveLinkJob, setAddDriveLinkJob] = useState<{ id: string; title: string } | null>(null)
  const [billedInvoiceModal, setBilledInvoiceModal] = useState<DocumentsJobLedgerInvoiceRow | null>(null)
  /** v2.4183: a signed contract opens the Contract window on that record (the Signed agreement view folded into it). */
  const [contractWindow, setContractWindow] = useState<{ job: JobWithDetails; recordId: string } | null>(null)

  const effectiveSearch = embedded ? embedSearch : search
  const filteredRows = useMemo(() => {
    if (!effectiveSearch.trim()) {
      if (embedded) return []
      return rows
    }
    return rows.filter((r) =>
      documentsJobsRowMatchesSearch(r, effectiveSearch, invoicesByJobId.get(r.id) ?? [], testReportsByJobId.get(r.id) ?? []),
    )
  }, [rows, effectiveSearch, embedded, invoicesByJobId, testReportsByJobId])
  // Sort by address (punch list #456, step 8): the jobs under their addresses, the ones with no address last.
  const addressSort = useAddressSort({ rows: filteredRows, addressesOf: jobRowAddresses, idOf: ledgerRowId, noun: 'job', cap: { read: rows.length, max: DOCUMENTS_LEDGER_CAP } })

  const load = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    try {
      const data = await withSupabaseRetry(
        async () =>
          await supabase
            .from('jobs_ledger')
            .select(
              // jobs_ledger now has TWO customers FKs (customer_id + gc_customer_id, v2.1175) — the embed must name its FK.
              'id, hcp_number, click_number, service_type_id, job_name, job_address, status, revenue, google_drive_link, updated_at, customer_name, customer_email, customers!jobs_ledger_customer_id_fkey(name, address), service_type:service_types(name)',
            )
            // (v2.2181: the `.is('adopted_into_bid_id', null)` that #1840 added here by mistake —
            // jobs_ledger has no such column — made this tab silently empty for everyone since v2.2137.)
            // Primary scoping (v2.2177): a primary's Documents → Jobs is the jobs they are
            // Account Man for (RLS enforces it; stated here so the page filters on purpose).
            .match(role === 'primary' ? { account_manager_user_id: user.id } : {})
            .order('updated_at', { ascending: false, nullsFirst: false })
            .limit(DOCUMENTS_LEDGER_CAP),
        'load documents jobs ledger',
      )
      const jobList = (data ?? []) as LedgerJobRow[]
      setRows(jobList)

      const jobIds = jobList.map((r) => r.id)
      if (jobIds.length === 0) {
        setInvoicesByJobId(new Map())
        return
      }

      try {
        const invData = await withSupabaseRetry(
          async () =>
            await supabase
              .from('jobs_ledger_invoices')
              .select(
                'id, job_id, amount, sequence_order, external_send_channel, sent_to_customer_at, billed_at, estimated_bill_date, external_send_note, stripe_invoice_id, hosted_invoice_url, stripe_invoice_memo, stripe_invoice_footer, stripe_invoice_status, status, created_at',
              )
              .in('job_id', jobIds)
              .eq('status', 'billed')
              .order('sequence_order', { ascending: true })
              .order('created_at', { ascending: true }),
          'load documents jobs ledger invoices',
        )

        const byJob = new Map<string, DocumentsJobLedgerInvoiceRow[]>()
        for (const row of invData ?? []) {
          const inv = row as DocumentsJobLedgerInvoiceRow
          const jid = inv.job_id
          const arr = byJob.get(jid) ?? []
          arr.push(inv)
          byJob.set(jid, arr)
        }
        for (const arr of byJob.values()) {
          arr.sort((a, b) => {
            if (a.sequence_order !== b.sequence_order) return a.sequence_order - b.sequence_order
            return String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''))
          })
        }
        setInvoicesByJobId(byJob)
      } catch (invErr) {
        showToast(formatErrorMessage(invErr, 'Could not load job invoices'), 'error')
        setInvoicesByJobId(new Map())
      }

      // Lien releases (v2.2620) — fail-soft; RLS scopes them to office roles,
      // so other roles simply see none.
      try {
        const relData = await withSupabaseRetry(
          async () =>
            await supabase
              .from('job_lien_releases')
              .select('*')
              .in('job_id', jobIds)
              .neq('status', 'draft')
              .order('created_at', { ascending: true }),
          'load documents lien releases',
        )
        const relByJob = new Map<string, JobLienReleaseRow[]>()
        // Asked by job, so a waiver kept on a bid (v2.5958) never answers; the guard says so in the type.
        for (const row of lienReleasesOnJobs((relData ?? []) as JobLienReleaseRow[])) {
          const arr = relByJob.get(row.job_id) ?? []
          arr.push(row)
          relByJob.set(row.job_id, arr)
        }
        setLienReleasesByJobId(relByJob)
      } catch {
        setLienReleasesByJobId(new Map())
      }

      // Job contracts (Contract Desk PR 3) — sent, signed, voided; drafts stay in the modal.
      try {
        const conData = await withSupabaseRetry(
          async () =>
            await supabase
              .from('job_contracts')
              .select('*')
              .in('job_id', jobIds)
              .neq('status', 'draft')
              .order('created_at', { ascending: true }),
          'load documents job contracts',
        )
        const conByJob = new Map<string, JobContractRow[]>()
        for (const row of (conData ?? []) as JobContractRow[]) {
          const arr = conByJob.get(row.job_id) ?? []
          arr.push(row)
          conByJob.set(row.job_id, arr)
        }
        setContractsByJobId(conByJob)
      } catch {
        setContractsByJobId(new Map())
      }

      // Test reports (v2.3331) — sent and draft; RLS scopes them to the office set.
      try {
        const trData = await withSupabaseRetry(
          async () =>
            await supabase
              .from('job_test_reports')
              .select('id, job_id, test_type, system, result, test_date, status, sent_at, pdf_path, pdf_version')
              .in('job_id', jobIds)
              .order('test_date', { ascending: true })
              .order('created_at', { ascending: true }),
          'load documents test reports',
        )
        const trByJob = new Map<string, TestReportDocumentRow[]>()
        for (const row of (trData ?? []) as Array<TestReportDocumentRowSource & { job_id: string }>) {
          const arr = trByJob.get(row.job_id) ?? []
          arr.push(testReportDocumentRow(row))
          trByJob.set(row.job_id, arr)
        }
        setTestReportsByJobId(trByJob)
      } catch {
        setTestReportsByJobId(new Map())
      }
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not load jobs'), 'error')
      setRows([])
      setInvoicesByJobId(new Map())
      setLienReleasesByJobId(new Map())
    } finally {
      setLoading(false)
    }
  }, [user?.id, role, showToast])

  useEffect(() => {
    void load()
  }, [load])

  const openTestReportDocument = async (jobId: string, tr: TestReportDocumentRow) => {
    if (tr.door.kind === 'pdf') {
      try {
        openInExternalBrowser(await testReportPdfSignedUrl(tr.door.path))
      } catch (e) {
        showToast(formatErrorMessage(e, 'Could not open the report PDF'), 'error')
      }
      return
    }
    if (!testReportModal) return
    const job = await fetchJobWithDetailsById(jobId)
    if (!job) {
      showToast('Could not load the job for this report', 'error')
      return
    }
    testReportModal.openTestReport({ job, reportId: tr.id, onChanged: () => void load() })
  }

  const openContractWindow = async (jobId: string, recordId: string) => {
    const job = await fetchJobWithDetailsById(jobId)
    if (!job) {
      showToast('Could not load the job for this contract', 'error')
      return
    }
    setContractWindow({ job, recordId })
  }

  if (!user?.id) {
    return <p style={{ color: 'var(--text-muted)' }}>Sign in to view the ledger.</p>
  }

  return (
    <div>
      <DocumentsJobBilledInvoiceModal
        open={billedInvoiceModal != null}
        invoice={billedInvoiceModal}
        onClose={() => setBilledInvoiceModal(null)}
      />
      <JobContractModal
        open={contractWindow != null}
        onClose={() => setContractWindow(null)}
        job={contractWindow?.job ?? null}
        initialRecordId={contractWindow?.recordId ?? null}
        onChanged={() => void load()}
      />
      <DocumentsAddDriveLinkModal
        open={addDriveLinkJob != null}
        onClose={() => setAddDriveLinkJob(null)}
        title="Add customer files link"
        description={addDriveLinkJob?.title ?? null}
        bidSaveColumn={null}
        bidNeedsTargetChoice={false}
        onSave={async (normalizedUrl) => {
          if (!addDriveLinkJob) return
          await withSupabaseRetry(
            async () =>
              await supabase
                .from('jobs_ledger')
                .update({ google_drive_link: normalizedUrl })
                .eq('id', addDriveLinkJob.id),
            'documents save job google_drive_link',
          )
          showToast('Link saved', 'success')
          await load()
        }}
      />
      {!embedded && !loading && rows.length > 0 ? (
        <div style={{ marginBottom: '0.75rem', display: 'grid', gap: '0.6rem' }}>
          <input
            id="documents-jobs-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="HCP, job, invoices, amount, channel…"
            autoComplete="off"
            aria-label="Search jobs in ledger"
            style={documentsLedgerSearchInputStyle}
          />
          <AddressSortControl on={addressSort.on} onChange={addressSort.setOn} />
          <AddressSortSentence text={addressSort.sentence} />
        </div>
      ) : null}
      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>Loading…</p>
      ) : rows.length === 0 ? (
        <EmptyState {...documentsLedgerEmptyWords('jobs', { total: 0, query: effectiveSearch, clearSearch: null })} />
      ) : embedded && !embedSearch.trim() ? (
        <p style={documentsLedgerEmbedHintStyle}>Results appear when you type a search above.</p>
      ) : filteredRows.length === 0 ? (
        <EmptyState {...documentsLedgerEmptyWords('jobs', { total: rows.length, query: effectiveSearch, clearSearch: embedded ? onClearEmbedSearch ?? null : () => setSearch('') })} />
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={tableStyle}>
            <thead>
              <tr>
                <th style={{ ...thStyle, width: '3rem' }}>Docs</th>
                <th style={thStyle}>Job</th>
                <th style={{ ...thStyle, minWidth: '9rem' }}>Customer</th>
                <th style={{ ...thStyle, width: '5.5rem' }}>Status</th>
                <th style={{ ...thStyle, textAlign: 'right', width: '6rem' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {addressSort.lines.map(({ row: r, id: lineId, band }) => {
                const cx = jobLedgerCustomerLines(r)
                const hcp = (r.hcp_number ?? '').trim()
                const jn = (r.job_name ?? '').trim()
                const jobNum = effectiveJobLedgerNumber(hcp, r.click_number)
                const titleText = jobNum ? `J${jobNum} · ${jn || '—'}` : jn || '—'
                const jobTag = getBidServiceTypeTag(r.service_type?.name)
                const addr = (r.job_address ?? '').trim()
                const filesLink = (r.google_drive_link ?? '').trim()
                const hasJobFiles = !!filesLink
                const jobInvoices = invoicesByJobId.get(r.id) ?? []
                const jobLienReleases = lienReleasesByJobId.get(r.id) ?? []
                const jobContracts = contractsByJobId.get(r.id) ?? []
                const jobTestReports = testReportsByJobId.get(r.id) ?? []
                return (
                  <Fragment key={lineId}>
                    {band ? <AddressBandRow group={band} noun="job" colSpan={5} /> : null}
                    <tr>
                      <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                          {hasJobFiles ? (
                            <button
                              type="button"
                              aria-label="Open customer files (Google Drive)"
                              style={docsIconButtonStyle}
                              onClick={() => openInExternalBrowser(filesLink)}
                            >
                              <LedgerBidProjectFolderIcon />
                            </button>
                          ) : null}
                          {!hasJobFiles ? (
                            <button
                              type="button"
                              aria-label="Add customer files link"
                              title="Add customer files link"
                              style={docsAddLinkButtonStyle}
                              onClick={() =>
                                setAddDriveLinkJob({
                                  id: r.id,
                                  title: titleText,
                                })
                              }
                            >
                              +
                            </button>
                          ) : null}
                        </div>
                      </td>
                      <td style={tdStyle}>
                        <Link to={`/jobs?edit=${encodeURIComponent(r.id)}`} style={{ color: 'var(--text-link)', fontWeight: 500 }}>
                          {jobTag ? <span style={{ ...ledgerServiceTagStyle, background: jobTag.color }}>{jobTag.tag}</span> : null}
                          {titleText}
                        </Link>
                        {addr ? <div style={ledgerTitleSubLineStyle}>{addr}</div> : null}
                      </td>
                      <td style={tdStyle} title={cx.secondary ?? undefined}>
                        {cx.primary}
                      </td>
                      <td style={tdStyle}>
                        {(() => {
                          const chip = jobPickerStatusChip(r.status)
                          return chip ? (
                            <span style={{ ...ledgerStatusChipStyle, background: chip.background, color: chip.color }}>
                              {chip.label}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>{documentsJobLedgerStatusLabel(r.status)}</span>
                          )
                        })()}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap' }}><MoneyText text={formatJobRevenueUsd(r.revenue)} /></td>
                    </tr>
                    {jobInvoices.map((inv) => {
                      const sent = calendarYmdInAppTzFromIso((inv.sent_to_customer_at ?? '').trim())
                      return (
                        <tr key={inv.id}>
                          <td colSpan={5} style={{ ...tdStyle, paddingLeft: '1.75rem', background: 'var(--bg-page)' }}>
                            <button
                              type="button"
                              onClick={() => setBilledInvoiceModal(inv)}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                padding: 0,
                                cursor: 'pointer',
                                textAlign: 'left',
                                font: 'inherit',
                                color: 'var(--text-blue-700)',
                                textDecoration: 'underline',
                              }}
                            >
                              Invoice #{inv.sequence_order}
                            </button>
                            <span style={{ color: 'var(--text-muted)', marginLeft: '0.5rem' }}>{billingTypeLabel(inv)}</span>
                            <span style={{ marginLeft: '0.5rem' }}><MoneyText text={formatJobRevenueUsd(inv.amount)} /></span>
                            {sent ? (
                              <span style={{ color: 'var(--text-muted)', marginLeft: '0.5rem', fontSize: '0.85rem' }}>Sent {sent}</span>
                            ) : null}
                          </td>
                        </tr>
                      )
                    })}
                    {jobContracts.map((con) => (
                      <tr key={con.id}>
                        <td colSpan={5} style={{ ...tdStyle, paddingLeft: '1.75rem', background: 'var(--bg-page)' }}>
                          <button
                            type="button"
                            onClick={() => {
                              if (con.signed_at) void openContractWindow(r.id, con.id)
                              else if (!openHtmlPreviewWindow(buildJobContractRecordHtml(con, r, null))) showToast('Popup blocked — allow popups to view the contract.', 'error')
                            }}
                            style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left', font: 'inherit', color: 'var(--text-blue-700)', textDecoration: 'underline' }}
                          >
                            {con.template_name ?? 'Contract'}
                          </button>
                          <span style={{ color: 'var(--text-muted)', marginLeft: '0.5rem' }}>rev {con.revision}</span>
                          {jobContractChips(con).map((c) => {
                            const colors = jobContractChipColors(c.tone)
                            return (
                              <span key={c.label} style={{ marginLeft: '0.5rem', fontSize: '0.68rem', fontWeight: 700, padding: '0.05rem 0.4rem', borderRadius: 9999, whiteSpace: 'nowrap', background: colors.background, color: colors.color, border: colors.border }}>
                                {c.label}
                              </span>
                            )
                          })}
                          {con.signed_at ? (
                            <span style={{ color: 'var(--text-muted)', marginLeft: '0.5rem', fontSize: '0.85rem' }}>{jobContractSignersAuditLine(con)}</span>
                          ) : con.last_sent_at ? (
                            <span style={{ color: 'var(--text-muted)', marginLeft: '0.5rem', fontSize: '0.85rem' }}>Sent {formatContractStamp(con.last_sent_at)}</span>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                    {jobTestReports.map((tr) => (
                      <tr key={tr.id}>
                        <td colSpan={5} style={{ ...tdStyle, paddingLeft: '1.75rem', background: 'var(--bg-page)' }}>
                          <button
                            type="button"
                            onClick={() => void openTestReportDocument(r.id, tr)}
                            title={tr.door.kind === 'pdf' ? 'Open the PDF the GC received' : 'Open in the Test report modal'}
                            style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left', font: 'inherit', color: 'var(--text-blue-700)', textDecoration: 'underline' }}
                          >
                            {tr.title}
                          </button>
                          <span style={{ color: 'var(--text-muted)', marginLeft: '0.5rem' }}>{tr.detail}</span>
                          {tr.chips.map((c) => {
                            const colors = testReportDocumentChipColors(c.tone)
                            return (
                              <span
                                key={c.label}
                                style={{ marginLeft: '0.5rem', fontSize: '0.68rem', fontWeight: 700, padding: '0.05rem 0.4rem', borderRadius: 9999, whiteSpace: 'nowrap', background: colors.background, color: colors.color }}
                              >
                                {c.label}
                              </span>
                            )
                          })}
                        </td>
                      </tr>
                    ))}
                    {jobLienReleases.map((rel) => {
                      const relForm = isLienWaiverFormType(rel.form_type) ? rel.form_type : 'conditional_progress'
                      return (
                        <tr key={rel.id}>
                          <td colSpan={5} style={{ ...tdStyle, paddingLeft: '1.75rem', background: 'var(--bg-page)' }}>
                            <button
                              type="button"
                              onClick={() => {
                                // v2.4335: the page as signed, with the ink stored at signing.
                                void openHtmlWindowWhenReady(async () => {
                                  const signature: LienWaiverSignature | null = await lienReleaseRowSignatureWithInk(rel)
                                  return buildLienWaiverPrintHtml(relForm, lienReleaseSnapshotToWaiverFields(rel), jobNum || '—', signature)
                                }).then((ok) => {
                                  if (!ok) showToast('Popup blocked — allow popups to view the release.', 'error')
                                })
                              }}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                padding: 0,
                                cursor: 'pointer',
                                textAlign: 'left',
                                font: 'inherit',
                                color: 'var(--text-blue-700)',
                                textDecoration: 'underline',
                              }}
                            >
                              Release of lien
                            </button>
                            <span style={{ color: 'var(--text-muted)', marginLeft: '0.5rem' }}>{lienReleaseFormLabel(rel.form_type)}</span>
                            <span style={{ marginLeft: '0.5rem' }}><MoneyText text={formatJobRevenueUsd(rel.amount)} /></span>
                            {lienReleaseChips(rel).map((c) => {
                              const colors = lienReleaseChipColors(c.tone)
                              return (
                                <span
                                  key={c.label}
                                  style={{
                                    marginLeft: '0.5rem',
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    padding: '0.05rem 0.4rem',
                                    borderRadius: 9999,
                                    whiteSpace: 'nowrap',
                                    background: colors.background,
                                    color: colors.color,
                                    border: colors.border,
                                  }}
                                >
                                  {c.label}
                                </span>
                              )
                            })}
                          </td>
                        </tr>
                      )
                    })}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const COVER_LETTER_TAB = 'cover-letter' as const

function DocumentsBidProposalsLedger({ embedSearch, onClearEmbedSearch }: DocumentsLedgerEmbedProps = {}) {
  const embedded = embedSearch !== undefined
  const { user } = useAuth()
  const { showToast } = useToastContext()
  const [rows, setRows] = useState<LedgerBidRow[]>([])
  const [countRowsByBidId, setCountRowsByBidId] = useState<Map<string, Array<{ fixture: string; count: number }>>>(
    () => new Map(),
  )
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [addDriveLinkBid, setAddDriveLinkBid] = useState<{
    id: string
    title: string
    column: DocumentsBidLinkColumn | 'choose'
  } | null>(null)

  const load = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    try {
      const bidList = await withSupabaseRetry(
        async () =>
          await supabase
            .from('bids')
            .select(
              'id, project_name, address, bid_number, service_type_id, bid_value, bid_date_sent, outcome, updated_at, bid_submission_link, selected_bid_version_id, drive_link, customers(name, address), service_type:service_types(name)',
            )
            .order('updated_at', { ascending: false, nullsFirst: false })
            .limit(DOCUMENTS_LEDGER_CAP),
        'load documents bid proposals',
      )
      const list = (bidList ?? []) as LedgerBidRow[]
      setRows(list)

      const ids = list.map((b) => b.id)
      if (ids.length === 0) {
        setCountRowsByBidId(new Map())
        return
      }
      const { countRows, versions } = await withRetry(() => loadDocumentsBidCountRows(supabase, ids))
      setCountRowsByBidId(documentsBidCountLinesByBid(list, versions, countRows))
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not load bid proposals'), 'error')
      setRows([])
      setCountRowsByBidId(new Map())
    } finally {
      setLoading(false)
    }
  }, [user?.id, showToast])

  useEffect(() => {
    void load()
  }, [load])

  const effectiveSearch = embedded ? embedSearch : search
  const filteredRows = useMemo(() => {
    if (!effectiveSearch.trim()) {
      if (embedded) return []
      return rows
    }
    return rows.filter((r) => {
      const lines = countRowsByBidId.get(r.id) ?? []
      return documentsBidProposalsRowMatchesSearch(r, lines, effectiveSearch)
    })
  }, [rows, effectiveSearch, embedded, countRowsByBidId])

  const tableRows = useMemo(() => {
    if (effectiveSearch.trim()) return filteredRows
    return filteredRows.filter((r) => r.outcome !== 'lost')
  }, [filteredRows, effectiveSearch])
  // Sort by address (punch list #456, step 8).
  const addressSort = useAddressSort({ rows: tableRows, addressesOf: bidRowAddresses, idOf: ledgerRowId, noun: 'bid', cap: { read: rows.length, max: DOCUMENTS_LEDGER_CAP } })

  if (!user?.id) {
    return <p style={{ color: 'var(--text-muted)' }}>Sign in to view the ledger.</p>
  }

  return (
    <div>
      <DocumentsAddDriveLinkModal
        open={addDriveLinkBid != null}
        onClose={() => setAddDriveLinkBid(null)}
        title={
          addDriveLinkBid?.column === 'folder' ? 'Add bid project folder link'
          : addDriveLinkBid?.column === 'submission' ? 'Add bid submission document link'
          : 'Add bid link'
        }
        description={addDriveLinkBid?.title ?? null}
        bidSaveColumn={addDriveLinkBid?.column === 'choose' ? null : addDriveLinkBid?.column ?? null}
        bidNeedsTargetChoice={addDriveLinkBid?.column === 'choose'}
        onSave={async (normalizedUrl, bidTarget) => {
          if (!addDriveLinkBid) return
          const col = bidTarget
          if (!col) {
            showToast('Choose submission document or project folder.', 'error')
            return
          }
          const patch =
            col === 'submission' ? { bid_submission_link: normalizedUrl } : { drive_link: normalizedUrl }
          const rows = await withSupabaseRetry(
            async () => await supabase.from('bids').update(patch).eq('id', addDriveLinkBid.id).select('id'),
            'documents save bid link',
          )
          if (bidUpdateRefused(rows)) {
            showToast(BID_UPDATE_NOT_APPLIED_MESSAGE, 'error')
            return
          }
          showToast('Link saved', 'success')
          await load()
        }}
      />
      {!embedded && !loading && rows.length > 0 ? (
        <div style={{ marginBottom: '0.75rem', display: 'grid', gap: '0.6rem' }}>
          <input
            id="documents-bid-proposals-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Title, site, customer, counts, status…"
            autoComplete="off"
            aria-label="Search bid proposals"
            style={documentsLedgerSearchInputStyle}
          />
          <AddressSortControl on={addressSort.on} onChange={addressSort.setOn} />
          <AddressSortSentence text={addressSort.sentence} />
        </div>
      ) : null}
      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>Loading…</p>
      ) : rows.length === 0 ? (
        <EmptyState {...documentsLedgerEmptyWords('bid-proposals', { total: 0, query: effectiveSearch, clearSearch: null })} />
      ) : embedded && !embedSearch.trim() ? (
        <p style={documentsLedgerEmbedHintStyle}>Results appear when you type a search above.</p>
      ) : filteredRows.length === 0 ? (
        <EmptyState {...documentsLedgerEmptyWords('bid-proposals', { total: rows.length, query: effectiveSearch, clearSearch: embedded ? onClearEmbedSearch ?? null : () => setSearch('') })} />
      ) : tableRows.length === 0 ? (
        <p style={{ color: 'var(--text-muted)' }}>
          No bid proposals to show here. Lost bids are hidden unless you search.
        </p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={tableStyle}>
            <thead>
              <tr>
                <th style={{ ...thStyle, width: '4.5rem' }}>Docs</th>
                <th style={thStyle}>Bid</th>
                <th style={{ ...thStyle, minWidth: '9rem' }}>Customer</th>
                <th style={{ ...thStyle, width: '5.5rem' }}>Status</th>
                <th style={{ ...thStyle, textAlign: 'right', width: '6.5rem' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {addressSort.lines.flatMap(({ row: r, id: lineId, band }) => {
                const cx = bidProposalCustomerLines(r)
                const coverHref = `/bids?bidId=${encodeURIComponent(r.id)}&tab=${COVER_LETTER_TAB}`
                const submissionLink = (r.bid_submission_link ?? '').trim()
                const hasBidSubmissionLink = !!submissionLink
                const folderLink = (r.drive_link ?? '').trim()
                const hasProjectFolderLink = !!folderLink
                const showBidAddSubmission = !hasBidSubmissionLink
                const showBidAddFolder = !hasProjectFolderLink
                const showBidAddChoose = showBidAddSubmission && showBidAddFolder
                const addr = (r.address ?? '').trim()
                const bidNum = r.bid_number != null && String(r.bid_number).trim() !== '' ? String(r.bid_number).trim() : null
                const titleBase = (r.project_name ?? '').trim() || 'Untitled'
                const titleText = bidNum ? `B${bidNum} · ${titleBase}` : titleBase
                const serviceTag = getBidServiceTypeTag(r.service_type?.name)
                return [band ? <AddressBandRow key={`band:${lineId}`} group={band} noun='bid' colSpan={5} /> : null, (
                  <tr key={lineId}>
                    <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        {hasBidSubmissionLink ? (
                          <button
                            type="button"
                            aria-label="Open bid submission document"
                            style={docsIconButtonStyle}
                            onClick={() => openInExternalBrowser(submissionLink)}
                          >
                            <LedgerDocIconFilled />
                          </button>
                        ) : null}
                        {hasProjectFolderLink ? (
                          <button
                            type="button"
                            aria-label="Open bid project folder"
                            style={docsIconButtonStyle}
                            onClick={() => openInExternalBrowser(folderLink)}
                          >
                            <LedgerBidProjectFolderIcon />
                          </button>
                        ) : null}
                        {showBidAddChoose ? (
                          <button
                            type="button"
                            aria-label="Add bid submission document or project folder link"
                            title="Add link"
                            style={docsAddLinkButtonStyle}
                            onClick={() => setAddDriveLinkBid({ id: r.id, title: titleText, column: 'choose' })}
                          >
                            +
                          </button>
                        ) : null}
                        {!showBidAddChoose && showBidAddSubmission ? (
                          <button
                            type="button"
                            aria-label="Add bid submission document link"
                            title="Add submission link"
                            style={docsAddLinkButtonStyle}
                            onClick={() => setAddDriveLinkBid({ id: r.id, title: titleText, column: 'submission' })}
                          >
                            +
                          </button>
                        ) : null}
                        {!showBidAddChoose && showBidAddFolder ? (
                          <button
                            type="button"
                            aria-label="Add bid project folder link"
                            title="Add folder link"
                            style={docsAddLinkButtonStyle}
                            onClick={() => setAddDriveLinkBid({ id: r.id, title: titleText, column: 'folder' })}
                          >
                            +
                          </button>
                        ) : null}
                      </div>
                    </td>
                    <td style={tdStyle}>
                      <Link to={coverHref} style={{ color: 'var(--text-link)', fontWeight: 500 }}>
                        {serviceTag ? (
                          <span style={{ ...ledgerServiceTagStyle, background: serviceTag.color }}>{serviceTag.tag}</span>
                        ) : null}
                        {titleText}
                      </Link>
                      {addr ? <div style={ledgerTitleSubLineStyle}>{addr}</div> : null}
                    </td>
                    <td style={tdStyle} title={cx.secondary ?? undefined}>
                      {cx.primary}
                    </td>
                    <td style={tdStyle}>
                      {(() => {
                        const chip = bidSearchStatusChip(r.outcome, r.bid_date_sent)
                        return (
                          <span style={{ ...ledgerStatusChipStyle, background: chip.background, color: chip.color }}>
                            {chip.label}
                          </span>
                        )
                      })()}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                      {r.bid_value != null ? `$${Math.round(Number(r.bid_value)).toLocaleString('en-US')}` : '—'}
                    </td>
                  </tr>
                ), ]
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function DocumentsSupplyHouseInvoicesLedger({ embedSearch, onClearEmbedSearch }: DocumentsLedgerEmbedProps = {}) {
  const embedded = embedSearch !== undefined
  const { user } = useAuth()
  const { showToast } = useToastContext()
  const prefixMap = useLedgerPrefixMap()
  const [rows, setRows] = useState<SupplyHouseInvoiceLedgerRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [addDriveLinkInvoice, setAddDriveLinkInvoice] = useState<{
    id: string
    invoiceNumber: string
    supplyHouseName: string
  } | null>(null)

  const effectiveSearch = embedded ? embedSearch : search
  const filteredRows = useMemo(() => {
    if (!effectiveSearch.trim()) {
      if (embedded) return []
      return rows
    }
    return rows.filter((r) => documentsSupplyInvoiceRowMatchesSearch(r, effectiveSearch))
  }, [rows, effectiveSearch, embedded])
  // Sort by address (punch list #456, step 8).
  const addressSort = useAddressSort({ rows: filteredRows, addressesOf: supplyInvoiceRowAddresses, idOf: ledgerRowId, noun: 'supply invoice', cap: { read: rows.length, max: DOCUMENTS_LEDGER_CAP } })

  const load = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    try {
      const data = await withSupabaseRetry(
        async () =>
          await supabase
            .from('supply_house_invoices')
            .select(
              `*,
              supply_houses(name),
              supply_house_invoice_job_allocations(
                job_id,
                pct,
                jobs_ledger(id, hcp_number, click_number, job_name, job_address, service_type_id)
              )`,
            )
            .order('invoice_date', { ascending: false })
            .limit(DOCUMENTS_LEDGER_CAP),
        'load documents supply house invoices',
      )
      setRows((data ?? []) as SupplyHouseInvoiceLedgerRow[])
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not load supply house invoices'), 'error')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [user?.id, showToast])

  useEffect(() => {
    void load()
  }, [load])

  if (!user?.id) {
    return <p style={{ color: 'var(--text-muted)' }}>Sign in to view the ledger.</p>
  }

  return (
    <div>
      <DocumentsAddDriveLinkModal
        open={addDriveLinkInvoice != null}
        onClose={() => setAddDriveLinkInvoice(null)}
        title="Add supply house invoice document link"
        description={
          addDriveLinkInvoice
            ? `${addDriveLinkInvoice.supplyHouseName} · Invoice #${addDriveLinkInvoice.invoiceNumber}`
            : null
        }
        bidSaveColumn={null}
        bidNeedsTargetChoice={false}
        onSave={async (normalizedUrl, _bidTarget: DocumentsBidLinkColumn | null) => {
          if (!addDriveLinkInvoice) return
          await withSupabaseRetry(
            async () =>
              await supabase
                .from('supply_house_invoices')
                .update({ link: normalizedUrl })
                .eq('id', addDriveLinkInvoice.id),
            'documents save supply house invoice link',
          )
          showToast('Link saved', 'success')
          await load()
        }}
      />
      {!embedded && !loading && rows.length > 0 ? (
        <div style={{ marginBottom: '0.75rem', display: 'grid', gap: '0.6rem' }}>
          <input
            id="documents-supply-invoices-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Invoice #, PO, supply house, job, amount…"
            autoComplete="off"
            aria-label="Search supply house invoices"
            style={documentsLedgerSearchInputStyle}
          />
          <AddressSortControl on={addressSort.on} onChange={addressSort.setOn} />
          <AddressSortSentence text={addressSort.sentence} />
        </div>
      ) : null}
      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>Loading…</p>
      ) : rows.length === 0 ? (
        <EmptyState {...documentsLedgerEmptyWords('supply-invoices', { total: 0, query: effectiveSearch, clearSearch: null })} />
      ) : embedded && !embedSearch.trim() ? (
        <p style={documentsLedgerEmbedHintStyle}>Results appear when you type a search above.</p>
      ) : filteredRows.length === 0 ? (
        <EmptyState {...documentsLedgerEmptyWords('supply-invoices', { total: rows.length, query: effectiveSearch, clearSearch: embedded ? onClearEmbedSearch ?? null : () => setSearch('') })} />
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={tableStyle}>
            <thead>
              <tr>
                <th style={{ ...thStyle, width: '3rem' }}>Docs</th>
                <th style={thStyle}>Job</th>
                <th style={{ ...thStyle, minWidth: '9rem' }}>
                  <span style={{ display: 'block' }}>Supply house</span>
                  <span
                    style={{
                      display: 'block',
                      marginTop: '0.15rem',
                      fontSize: '0.8rem',
                      fontWeight: 400,
                      color: 'var(--text-muted)',
                    }}
                  >
                    Invoice #
                  </span>
                </th>
                <th style={thStyle}>Purchase order</th>
                <th style={{ ...thStyle, whiteSpace: 'nowrap' }}>Date</th>
                <th style={{ ...thStyle, textAlign: 'right', width: '6rem' }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {addressSort.lines.flatMap(({ row: r, id: lineId, band }) => {
                const docLink = (r.link ?? '').trim()
                const hasDocLink = !!docLink
                const house = supplyHouseInvoiceLedgerHouseName(r)
                const allocs = supplyHouseInvoiceLedgerAllocations(r)
                /** Spike candidate: the share is drawn only when the invoice is split across jobs. */
                const showShare = allocs.length > 1
                const allocTitle = allocs
                  .map((a) => {
                    const jl = a.jobs_ledger
                    const hcp = (jl?.hcp_number ?? '').trim()
                    const jn = (jl?.job_name ?? '').trim()
                    const ja = (jl?.job_address ?? '').trim()
                    const pct = Number(a.pct)
                    const pctStr = showShare && Number.isFinite(pct) && pct > 0 ? ` · ${pct}%` : ''
                    const line1 =
                      (hcp
                        ? formatJobLedgerDocTitle(prefixMap, jl?.service_type_id ?? null, hcp, jn, jl?.click_number ?? null)
                        : jn || '—') + pctStr
                    return ja ? `${line1} — ${ja}` : line1
                  })
                  .join('; ')
                return [band ? <AddressBandRow key={`band:${lineId}`} group={band} noun='supply invoice' colSpan={6} /> : null, (
                  <tr key={lineId}>
                    <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        {hasDocLink ? (
                          <button
                            type="button"
                            aria-label="Open invoice document"
                            style={docsIconButtonStyle}
                            onClick={() => openInExternalBrowser(docLink)}
                          >
                            <LedgerDocIconFilled />
                          </button>
                        ) : null}
                        {!hasDocLink ? (
                          <button
                            type="button"
                            aria-label="Add invoice document link"
                            title="Add document link"
                            style={docsAddLinkButtonStyle}
                            onClick={() =>
                              setAddDriveLinkInvoice({
                                id: r.id,
                                invoiceNumber: (r.invoice_number ?? '').trim() || '—',
                                supplyHouseName: house,
                              })
                            }
                          >
                            +
                          </button>
                        ) : null}
                      </div>
                    </td>
                    <td style={tdStyle} title={allocTitle || undefined}>
                      {allocs.length === 0 ? (
                        <span style={{ color: 'var(--text-muted)' }}>—</span>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                          {allocs.map((a) => {
                            const jl = a.jobs_ledger
                            const jid = jl?.id ?? a.job_id
                            const hcp = (jl?.hcp_number ?? '').trim()
                            const jn = (jl?.job_name ?? '').trim()
                            const ja = (jl?.job_address ?? '').trim()
                            const pct = Number(a.pct)
                            const pctStr = showShare && Number.isFinite(pct) && pct > 0 ? ` · ${pct}%` : ''
                            const line1 =
                              (hcp
                                ? formatJobLedgerDocTitle(prefixMap, jl?.service_type_id ?? null, hcp, jn, jl?.click_number ?? null)
                                : jn || '—') + pctStr
                            return (
                              <Link
                                key={`${r.id}-${a.job_id}-${a.pct}`}
                                to={`/jobs?edit=${encodeURIComponent(jid)}`}
                                style={{
                                  display: 'block',
                                  fontWeight: 500,
                                  color: 'var(--text-green-700)',
                                  textDecoration: 'none',
                                }}
                              >
                                <span style={{ display: 'block' }}>{line1}</span>
                                {ja ? <span style={{ ...ledgerTitleSubLineStyle, display: 'block', fontWeight: 400 }}>{ja}</span> : null}
                              </Link>
                            )
                          })}
                        </div>
                      )}
                    </td>
                    <td style={tdStyle}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <span>{house}</span>
                        <span>
                          <span style={{ fontWeight: 500 }}>{(r.invoice_number ?? '').trim() || '—'}</span>
                          {r.is_paid ? (
                            <span style={{ marginLeft: '0.35rem', fontSize: '0.75rem', color: 'var(--text-green-700)' }}>(Paid)</span>
                          ) : null}
                        </span>
                      </div>
                    </td>
                    <td style={tdStyle}>
                      {(r.purchase_order_number ?? '').trim() ? (
                        <span>{(r.purchase_order_number ?? '').trim()}</span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                    <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>{formatSupplyInvoiceDateYmd(r.invoice_date)}</td>
                    <td style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <MoneyText text={formatJobRevenueUsd(Number(r.amount))} />
                    </td>
                  </tr>
                ), ]
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const documentsUnifiedSectionHeadingStyle: CSSProperties = {
  fontSize: '1rem',
  fontWeight: 600,
  margin: '1.25rem 0 0.35rem',
}

function DocumentsUnifiedSearchTab() {
  const { user, role } = useAuth()
  /** The Agreements section (punch list #376): the same list the Agreements tab draws, fed this box's words. The office's, and an estimator's to read (punch list #403). */
  const agreementsVisible = canSeeAgreements(role)
  const [query, setQuery] = useState('')
  const q = query.trim()
  const filterQuery = q.length >= 2 ? query : ''

  if (!user?.id) {
    return <p style={{ color: 'var(--text-muted)', margin: 0 }}>Sign in to search documents.</p>
  }
  return (
    <div>
      <div style={{ marginBottom: '0.75rem' }}>
        <input
          id="documents-unified-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={agreementsVisible ? 'Type at least 2 characters — estimates, bids, jobs, agreements, supply invoices…' : 'Type at least 2 characters — estimates, bids, jobs, supply invoices…'}
          autoComplete="off"
          aria-label="Search across document ledgers"
          style={documentsLedgerSearchInputStyle}
        />
        {q.length === 1 ? (
          <p style={{ color: 'var(--text-muted)', margin: '0.35rem 0 0', fontSize: '0.875rem' }}>
            Enter at least 2 characters to search.
          </p>
        ) : null}
      </div>
      <div>
        <h2 style={{ ...documentsUnifiedSectionHeadingStyle, marginTop: '0.35rem' }}>Estimates</h2>
        <DocumentsEstimatesLedger embedSearch={filterQuery} onClearEmbedSearch={() => setQuery('')} />
      </div>
      <div>
        <h2 style={documentsUnifiedSectionHeadingStyle}>Bids</h2>
        <DocumentsBidProposalsLedger embedSearch={filterQuery} onClearEmbedSearch={() => setQuery('')} />
      </div>
      <div>
        <h2 style={documentsUnifiedSectionHeadingStyle}>Jobs</h2>
        <DocumentsJobsLedger embedSearch={filterQuery} onClearEmbedSearch={() => setQuery('')} />
      </div>
      {agreementsVisible ? (
        <div>
          <h2 style={documentsUnifiedSectionHeadingStyle}>Agreements</h2>
          <DocumentsAgreementsTab embedSearch={filterQuery} onClearEmbedSearch={() => setQuery('')} />
        </div>
      ) : null}
      <div>
        <h2 style={documentsUnifiedSectionHeadingStyle}>Supply invoices</h2>
        <DocumentsSupplyHouseInvoicesLedger embedSearch={filterQuery} onClearEmbedSearch={() => setQuery('')} />
      </div>
    </div>
  )
}

/** The Document builder (punch list #404) is a dev's and rarely opened, so its flow and its made-up paper ride in their own chunk. */
const DocumentsBuilderTab = lazy(() => import('../components/documents/DocumentsBuilderTab'))

export default function Documents() {
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { role: documentsAuthRole, loading: documentsAuthLoading } = useAuth()
  /** Agreements (punch list #376) is the office's, and since punch list #403 an estimator's to read: each table's own row security decides the lines. Hide the tab for other roles. */
  const agreementsTabVisible = canSeeAgreements(documentsAuthRole)
  /** The Document builder (punch list #404) is a dev's for now: hide the tab for every other role. */
  const builderTabVisible = canUseDocumentBuilder(documentsAuthRole)
  // On a phone each of the page's tabs stands a thumb's 44 px (finding 463: Agreements was 126 by 42 at 375 px).
  const phoneTabs = useNarrowViewport640()
  const documentsTab = shownDocumentsPageTab(parseDocumentsPageTabFromSearch(location.search), { agreements: agreementsTabVisible, builder: builderTabVisible })
  // On the Agreements tab Find by address… stands in the tab's own header (v2.9296): an icon on its bar at a desk,
  // a line under its More on a phone. Both open the page's own picker.
  const findInAgreements = documentsTab === 'agreements' && agreementsTabVisible
  const [findByAddressKey, setFindByAddressKey] = useState(0)
  /** Company docs are office-only (matches company_documents RLS) — hide the tab for other roles. */
  const companyTabVisible =
    documentsAuthRole === 'dev' ||
    documentsAuthRole === 'master_technician' ||
    documentsAuthRole === 'assistant' ||
    documentsAuthRole === 'controller' ||
    documentsAuthRole === 'estimator'

  /** Sent copies are the office's to read (matches sent_documents RLS) — hide the tab for other roles. */
  const sentTabVisible = canReadSentCopies(documentsAuthRole)
  /** Where files go (punch list #211) is the office's to set: the four office roles, never the estimator. */
  const whereFilesGoVisible = canSetWhereFilesGo(documentsAuthRole)

  /** Find by address… (punch list #456, step 8): while an address is picked, what is filed there stands in the lists' place. */
  const [addressSite, setAddressSite] = useState<Extract<PaperSite, { kind: 'address' }> | null>(null)

  function setDocumentsTab(next: DocumentsPageTab) {
    // A press on a tab or a pill goes back to that list.
    setAddressSite(null)
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('tab', next)
    nextParams.delete('ledger')
    // A link's pick of chips belongs to the Agreements tab it opened (finding 886).
    nextParams.delete(AGREEMENTS_KIND_PARAM)
    nextParams.delete(AGREEMENTS_STATE_PARAM)
    // So does a site's link (punch list #439): the id leaves the address with the tab.
    nextParams.delete(SITE_LINK_PARAM)
    // A builder left open belongs to the Document builder tab alone.
    nextParams.delete(BUILDER_PARAM)
    setSearchParams(nextParams, { replace: true })
  }

  // A site's link opened by a login without the Agreements tab (punch list #439): one page of words in place of the
  // tabs, the same for every id. Before this such a login was shown Estimates with no word.
  if (!documentsAuthLoading && siteLinkRefusedHere(location.search, agreementsTabVisible)) {
    return (
      <div style={{ padding: '0.35rem 1.25rem 1rem', maxWidth: 1200, margin: '0 auto', width: '100%', minWidth: 0, boxSizing: 'border-box' }}>
        <h1 style={documentsPageVisuallyHiddenH1Style}>Documents</h1>
        <SiteLinkNotice
          words={SITE_LINK_WORDS.notYours}
          testId="site-link-not-yours"
          press={
            <Link to="/dashboard" style={siteLinkPressStyle('grey')}>
              {SITE_LINK_WORDS.notYours.press}
            </Link>
          }
        />
      </div>
    )
  }

  return (
    // v2.6131: a flex item in Layout's column with auto side margins is sized by its content, so the page drew
    // narrower than the screen when its lines were short and moved as each load landed (v2.6117, Job Parts
    // Tally). Pin it to its container like `.pageWrap` (v2.1003); border-box is global, so the max width
    // is already the outer width and stays.
    <div style={{ position: 'relative', padding: '0.35rem 1.25rem 1rem', maxWidth: 1200, margin: '0 auto', width: '100%', minWidth: 0, boxSizing: 'border-box' }}>
      <h1 style={documentsPageVisuallyHiddenH1Style}>Documents</h1>

      {/* Four tabs, each with its pills (the person's pick of 2026-11-30, design C): twelve tabs in one row read as
          twelve pages. Every pill draws exactly what its old tab drew, and the ids in the address are unchanged, so
          old links still land. The role gates are the page's own, read here and not moved. */}
      <DocumentsTabRows
        groups={documentsTabGroupsFor((id) =>
          id === 'sent' ? sentTabVisible : id === 'agreements' ? agreementsTabVisible : id === 'company' ? companyTabVisible : id === 'where-files-go' ? whereFilesGoVisible : id === 'builder' ? builderTabVisible : true,
        )}
        tab={documentsTab}
        phone={phoneTabs}
        onPick={setDocumentsTab}
      />
      {/* On the Agreements tab this press stands in the tab's own header, which opens the same picker. */}
      <FindByAddressPress hidden={findInAgreements} openKey={findByAddressKey} onPick={(site) => setAddressSite(site?.kind === 'address' ? site : null)} />

      {addressSite ? <DocumentsAddressGather site={addressSite} onClear={() => setAddressSite(null)} /> : (<>
      {documentsTab === 'company' && companyTabVisible ? (
        <>
          <DocumentsCompanyFolder />
          <SettingsCompanyDocumentsSection canManage={isOwnerOrDev(documentsAuthRole)} showManage />
        </>
      ) : null}
      {documentsTab === 'search' ? (
        <Fragment>
          <DocumentsUnifiedSearchTab />
          {/* Find a file (v2.6305): every job's Drive files by their words, under the job and bid search. */}
          {/* Punch list #377: a hit that is a signed contract's Drive copy opens the Contract window, for a role that reads the record. */}
          <FindAFileSection />
        </Fragment>
      ) : null}
      {documentsTab === 'estimates' ? <DocumentsEstimatesLedger /> : null}
      {documentsTab === 'bid-proposals' ? <DocumentsBidProposalsLedger /> : null}
      {documentsTab === 'jobs' ? <DocumentsJobsLedger /> : null}
      {documentsTab === 'supply-invoices' ? <DocumentsSupplyHouseInvoicesLedger /> : null}
      {documentsTab === 'sent' && sentTabVisible ? <DocumentsSentLedger /> : null}
      {documentsTab === 'agreements' && agreementsTabVisible ? <DocumentsAgreementsTab onFindByAddress={() => setFindByAddressKey((n) => n + 1)} /> : null}
      {documentsTab === 'where-files-go' && whereFilesGoVisible ? <DocumentsWhereFilesGo /> : null}
      {documentsTab === 'photos' ? <DocumentsPhotosTab /> : null}
      {documentsTab === 'painted-maps' ? <DocumentsPaintedMapsTab /> : null}
      {documentsTab === 'builder' && builderTabVisible ? (
        <Suspense fallback={null}>
          <DocumentsBuilderTab />
        </Suspense>
      ) : null}
      </>)}
    </div>
  )
}
