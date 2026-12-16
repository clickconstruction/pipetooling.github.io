import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { MessagesButton } from '../components/messages/MessagesButton'
import { useEditCustomerModal } from '../contexts/EditCustomerModalContext'
import { useCustomerProfileModal } from '../contexts/CustomerProfileModalContext'
import { useJobDetailModal } from '../contexts/JobDetailModalContext'
import { formatErrorMessage } from '../utils/errorHandling'
import { denverWorkDateToday } from '../lib/salaryScheduleSync'
import { extractContactFromCustomer } from '../lib/jobs/jobFormCustomerDisplay'
import {
  jobsLedgerStatusDotColor,
  labelJobsLedgerStatusForDashboard,
  normalizeJobsLedgerStatus,
} from '../lib/jobsLedgerStatusPipeline'
import { effectiveJobLedgerNumber } from '../lib/ledgerDisplayPrefixes'
import { estimateStatusDotColor } from '../lib/estimateStatusDotColor'
import {
  customerDaysToPay,
  customerEstimateOutcomes,
  customerMoneyStats,
} from '../lib/customers/customerProfileStats'
import { fetchCustomerProfile, type CustomerProfileData } from '../lib/customers/fetchCustomerProfile'
import { useAuth } from '../hooks/useAuth'
import { canSeeWhatCustomersSee } from '../lib/settingsGroups'
import { MarginReportPress } from '../components/gcMargin/MarginReportPress'
import { isOfficeRole } from '../lib/doorRoles'
import { canResearchPermits } from '../lib/research/permitResearch'
import { CustomerPermitsDoor, CustomerPermitsTab } from '../components/customers/CustomerPermitsTab'
import { CUSTOMER_TAB_LABELS, customerDetailTabs, parseCustomerTab, type CustomerDetailTab } from '../lib/customers/customerDetailTabs'
import { ScrollableTabStrip } from '../components/ScrollableTabStrip'
import { PHONE_PILL_FADE_SLACK_PX, PHONE_PILL_PEEK_PX } from '../lib/phoneLayout/phoneTabRows'
import CustomerInKindCard from '../components/inKind/CustomerInKindCard'
import GcDifficultyCard from '../components/customers/GcDifficultyCard'
import GcDifficultyFeedbackCard from '../components/customers/GcDifficultyFeedbackCard'
import InKindChip from '../components/inKind/InKindChip'
import { useInKindStandings } from '../hooks/useInKindStandings'
import { collectedInKindWords, openBalanceInKindChip, openIsAllInKind, paysInInKindWords } from '../lib/inKind/customerInKindStrip'
import { PersonJourneyStrips } from '../components/journeys/PersonJourneyStrips'
import PayCalendarLine from '../components/customers/PayCalendarLine'
import CustomerAgreementsCard from '../components/customers/CustomerAgreementsCard'
import { PartyPapersCard } from '../components/contracts/PartyPapers'
import {
  buildCustomerActivityFeed,
  filterActivityFeed,
  type ActivityEvent,
  type ActivityFamily,
} from '../lib/customers/customerActivityFeed'
import { fetchCustomerActivityInputs } from '../lib/customers/fetchCustomerActivity'
import { buildCustomerInvoiceRows, customerInvoiceChipTail, type CustomerInvoiceRow } from '../lib/customers/customerInvoiceRows'
import { fetchCustomerInvoices, type CustomerInvoicesData } from '../lib/customers/fetchCustomerInvoices'
import { telHrefFor } from '../lib/phoneContact'
import { calendarYmdInAppTzFromIso } from '../utils/dateUtils'
import { useZzTestJobsHidden } from '../lib/jobs/zzTestJobSwitch'
import { EmptyState } from '../components/EmptyState'
import { canCreateJobsLedgerRow } from '../lib/jobsLedgerCreateRole'
import {
  CUSTOMER_ESTIMATES_EMPTY,
  CUSTOMER_INVOICES_EMPTY,
  customerFeedEmptyWords,
  customerJobsEmptyWords,
  customerOpenJobsEmptyWords,
} from '../lib/customers/customersEmptyWords'
import { customerInvoicesWithoutZz, customerPageDataWithoutZz, customerPageZzJobs } from '../lib/customers/customerPageZzTestJobs'

/**
 * Customer Hub — the dedicated page per customer at /customers/:id.
 * Landing tab is Profile: identity header, contact band, the money strip
 * (lifetime value, open balance + aging, pays-in, estimates won), and the
 * open-jobs panel. Further tabs (Estimates / Jobs / Invoices, and Permits for
 * the people who research permits) ship on this same shell; the tab lives in
 * the URL (?tab=) so views are linkable. Which tabs a role has is
 * `customerDetailTabs`.
 *
 * The quick-peek CustomerProfileModal stays for board surfaces — both share
 * fetchCustomerProfile + customerProfileStats so the numbers can't diverge.
 */

const money = (n: number) =>
  `$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`

const capStyle: CSSProperties = {
  fontSize: '0.66rem',
  fontWeight: 700,
  letterSpacing: '0.05em',
  textTransform: 'uppercase',
  color: 'var(--text-faint)',
}

function MoneyCell({ cap, children, sub, last }: { cap: string; children: ReactNode; sub?: ReactNode; last?: boolean }) {
  return (
    <div style={{ padding: '12px 16px', borderRight: last ? 'none' : '1px solid var(--border)' }}>
      <div style={capStyle}>{cap}</div>
      <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-strong)', fontVariantNumeric: 'tabular-nums' }}>
        {children}
      </div>
      {sub ? <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>{sub}</div> : null}
    </div>
  )
}

const FEED_PAGE = 25

/** Feed event icon + tint per kind: money green, jobs blue, notes gray, estimates amber. */
function eventBadge(kind: ActivityEvent['kind']): { glyph: string; bg: string; fg: string } {
  switch (kind) {
    case 'payment':
      return { glyph: '$', bg: 'var(--bg-green-tint)', fg: 'var(--text-green-600)' }
    case 'invoice_billed':
      return { glyph: '➤', bg: 'var(--bg-green-tint)', fg: 'var(--text-green-600)' }
    case 'estimate':
      return { glyph: '✓', bg: 'var(--bg-amber-tint)', fg: 'var(--text-amber-800)' }
    case 'status':
      return { glyph: '◆', bg: 'var(--bg-blue-tint)', fg: 'var(--text-blue-800)' }
    case 'job_created':
      return { glyph: '＋', bg: 'var(--bg-blue-tint)', fg: 'var(--text-blue-800)' }
    case 'dispatch':
      return { glyph: '📌', bg: 'var(--bg-blue-tint)', fg: 'var(--text-blue-800)' }
    case 'note':
    case 'contact':
      return { glyph: '✎', bg: 'var(--bg-muted)', fg: 'var(--text-muted)' }
  }
}

function feedDateLabel(atIso: string): string {
  const d = new Date(atIso.length === 10 ? `${atIso}T12:00:00Z` : atIso)
  if (Number.isNaN(d.getTime())) return atIso
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })
}

const INVOICE_STATUS_CHIP: Record<CustomerInvoiceRow['status'], { label: string; bg: string; fg: string }> = {
  draft: { label: 'Draft', bg: 'var(--bg-muted)', fg: 'var(--text-muted)' },
  billed: { label: 'Billed', bg: 'var(--bg-amber-tint)', fg: 'var(--text-amber-800)' },
  partial: { label: 'Partial', bg: 'var(--bg-blue-tint)', fg: 'var(--text-blue-800)' },
  paid: { label: 'Paid', bg: 'var(--bg-green-tint)', fg: 'var(--text-green-600)' },
}

function estimateStatusLabel(s: string): string {
  switch (s) {
    case 'draft':
      return 'Draft'
    case 'sent':
      return 'Sent'
    case 'customer_accepted':
      return 'Accepted'
    case 'declined':
      return 'Declined'
    case 'superseded':
      return 'Superseded'
    default:
      return s
  }
}

const FEED_FILTERS: Array<{ key: ActivityFamily | 'all'; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'money', label: 'Money' },
  { key: 'jobs', label: 'Jobs' },
  { key: 'notes', label: 'Notes' },
]

function TypeChip({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        height: 20,
        padding: '0 9px',
        borderRadius: 9999,
        fontSize: '0.68rem',
        fontWeight: 700,
        background: bg,
        color: fg,
      }}
    >
      {label}
    </span>
  )
}

export default function CustomerDetail() {
  const { id: customerId } = useParams<{ id: string }>()
  const { role: myRole, user: authUser } = useAuth()
  /**
   * ZZ test jobs (punch list #61, v2.5122): for every role but a dev who shows them, a ZZ job leaves the page,
   * its money and its Invoices tab. The page knows its customer, so a job is a test job when its own name is
   * a ZZ name or the customer's is; no shared read is needed.
   */
  const hideZz = useZzTestJobsHidden(myRole)
  // The chip beside the name: this customer pays in kind, and where that stands (punch list #301).
  const inKindStandings = useInKindStandings(isOfficeRole(myRole))
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const editCustomer = useEditCustomerModal()
  const customerProfile = useCustomerProfileModal()
  const jobDetail = useJobDetailModal()

  const [dataAll, setData] = useState<CustomerProfileData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [feed, setFeed] = useState<ActivityEvent[] | null>(null)
  const [feedError, setFeedError] = useState<string | null>(null)
  const [feedFilter, setFeedFilter] = useState<ActivityFamily | 'all'>('all')
  const [feedLimit, setFeedLimit] = useState(FEED_PAGE)
  const [invoicesDataAll, setInvoicesData] = useState<CustomerInvoicesData | null>(null)
  const zzJobs = useMemo(() => (hideZz ? customerPageZzJobs(dataAll) : null), [hideZz, dataAll])
  const data = useMemo(() => customerPageDataWithoutZz(dataAll, zzJobs), [dataAll, zzJobs])
  const invoicesData = useMemo(() => customerInvoicesWithoutZz(invoicesDataAll, zzJobs), [invoicesDataAll, zzJobs])
  const [invoicesError, setInvoicesError] = useState<string | null>(null)

  const tabs = useMemo(() => customerDetailTabs(myRole), [myRole])
  const activeTab = parseCustomerTab(searchParams.get('tab'), tabs)
  const openTab = useCallback(
    (tab: CustomerDetailTab) =>
      setSearchParams((p) => {
        const n = new URLSearchParams(p)
        if (tab === 'profile') n.delete('tab')
        else n.set('tab', tab)
        return n
      }),
    [setSearchParams],
  )

  const load = useCallback(() => {
    if (!customerId) return
    fetchCustomerProfile(customerId)
      .then(setData)
      .catch((e: unknown) => setError(formatErrorMessage(e, 'Could not load customer')))
    fetchCustomerActivityInputs(customerId)
      .then((inputs) => setFeed(buildCustomerActivityFeed(inputs)))
      .catch((e: unknown) => setFeedError(formatErrorMessage(e, 'Could not load activity')))
    fetchCustomerInvoices(customerId)
      .then(setInvoicesData)
      .catch((e: unknown) => setInvoicesError(formatErrorMessage(e, 'Could not load invoices')))
  }, [customerId])

  useEffect(() => {
    setData(null)
    setError(null)
    setFeed(null)
    setFeedError(null)
    setFeedLimit(FEED_PAGE)
    setInvoicesData(null)
    setInvoicesError(null)
    load()
  }, [load])

  const todayYmd = denverWorkDateToday()
  const stats = useMemo(() => (data ? customerMoneyStats(data.jobs, todayYmd) : null), [data, todayYmd])
  const daysToPay = useMemo(() => (data ? customerDaysToPay(data.jobs, todayYmd) : null), [data, todayYmd])
  const estimateOutcomes = useMemo(() => (data ? customerEstimateOutcomes(data.estimates) : null), [data])

  const contact = data ? extractContactFromCustomer(data.customer) : { phone: '', email: '' }
  const address = (data?.customer.address ?? '').trim()

  const sinceLabel = useMemo(() => {
    // date_met is a `date`; created_at is an instant, read as its day in the company calendar.
    const dm = data?.customer.date_met ? data.customer.date_met.slice(0, 10) : calendarYmdInAppTzFromIso(data?.customer.created_at ?? '')
    if (!dm) return null
    const d = new Date(`${dm}T12:00:00Z`)
    if (Number.isNaN(d.getTime())) return null
    return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
  }, [data])

  const agingChip = useMemo(() => {
    if (!stats) return null
    // v2.6829: money an in-kind deal pays is scheduled, never late (punch list #301).
    const inKindChip = openBalanceInKindChip(stats)
    if (inKindChip) return { label: inKindChip.label, bg: 'var(--bg-green-tint)', fg: 'var(--text-green-600)' }
    if (stats.aging.count90 > 0)
      return { label: `${stats.aging.count90} · ${money(stats.aging.sum90)} at 90+ days`, bg: 'var(--bg-red-tint)', fg: 'var(--text-red-600)' }
    if (stats.aging.count30_90 > 0)
      return { label: `${stats.aging.count30_90} · ${money(stats.aging.sum30_90)} at 30–90 days`, bg: 'var(--bg-amber-tint)', fg: 'var(--text-amber-800)' }
    if (stats.openBalance > 0.005) return { label: 'none 30+ days', bg: 'var(--bg-green-tint)', fg: 'var(--text-green-600)' }
    return null
  }, [stats])

  const openJobs = useMemo(
    () => (data ? data.jobs.filter((j) => normalizeJobsLedgerStatus(j.status) !== 'paid') : []),
    [data],
  )

  const invoiceView = useMemo(
    () =>
      invoicesData
        ? buildCustomerInvoiceRows(invoicesData.invoices, invoicesData.payments, invoicesData.jobs, todayYmd)
        : null,
    [invoicesData, todayYmd],
  )

  if (!customerId) {
    return <p style={{ color: 'var(--text-red-700)' }}>No customer id in the URL.</p>
  }
  if (error) {
    return (
      <div>
        <p style={{ color: 'var(--text-red-700)' }}>{error}</p>
        <Link to="/customers">← Back to Customers</Link>
      </div>
    )
  }
  if (!data || !stats) {
    return (
      <p role="status" style={{ color: 'var(--text-muted)' }}>
        Loading customer…
      </p>
    )
  }
  // A ZZ test customer reached by a link (punch list #61, review on #5246): the whole page is a test, so for
  // every role but a dev who shows them it is not drawn at all, rather than half (its feed and bids without its jobs).
  if (zzJobs === 'all') {
    return (
      <div data-testid="customer-zz-test-hidden">
        <p style={{ color: 'var(--text-muted)' }}>This is a ZZ test customer. Only a dev who shows test jobs sees it.</p>
        <Link to="/customers">← Back to Customers</Link>
      </div>
    )
  }

  const customer = data.customer

  return (
    <div>
      <div style={{ marginBottom: '0.4rem' }}>
        <Link to="/customers" style={{ fontSize: '0.8rem', color: 'var(--text-link)', textDecoration: 'none' }}>
          ← All customers
        </Link>
      </div>

      {/* identity header */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <h1 style={{ margin: 0, fontSize: '1.45rem', color: 'var(--text-strong)' }}>{(customer.name ?? '').trim() || '—'}</h1>
        {myRole === 'estimator' && customerId && <Link to={'/estimator-jobs?customer=' + customerId}>My jobs</Link>}
        <MessagesButton customerId={customerId} customerName={customer.name} size={18} />
        {customer.customer_type === 'commercial' ? (
          <TypeChip label="Commercial" bg="var(--bg-blue-tint)" fg="var(--text-blue-800)" />
        ) : customer.customer_type === 'residential' ? (
          <TypeChip label="Residential" bg="var(--bg-blue-tint)" fg="var(--text-blue-800)" />
        ) : null}
        {customer.archived_at ? <TypeChip label="Archived" bg="var(--bg-muted)" fg="var(--text-muted)" /> : null}
        {customerId && inKindStandings.get(customerId) ? <InKindChip standing={inKindStandings.get(customerId)!} /> : null}
        {sinceLabel ? <span style={{ fontSize: '0.78rem', color: 'var(--text-faint)' }}>Customer since {sinceLabel}</span> : null}
        <div style={{ marginLeft: 'auto', display: 'inline-flex', flexWrap: 'wrap', gap: 8 }}>
          {customerProfile ? (
            <button
              type="button"
              onClick={() => customerProfile.openCustomerProfile(customerId, { view: 'timeline' })}
              title="See jobs, crew visits, bills and payments in date order"
              style={{
                minHeight: 36,
                padding: '0 0.8rem',
                border: '1px solid var(--border-indigo-soft)',
                borderRadius: 5,
                background: 'var(--surface)',
                color: 'var(--text-link)',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Jobs & payments timeline
            </button>
          ) : null}
          {/* What we made on this company's work, for the owner and a dev (punch list #485). Any company with a job of its own or a job that names it as the GC. */}
          {data.jobs.length > 0 || data.gcJobCount > 0 ? <MarginReportPress companyId={customerId} role={myRole} /> : null}
          <button
            type="button"
            onClick={() =>
              editCustomer?.openEditCustomerModal(customerId, {
                onSaved: load,
                onDeleted: () => navigate('/customers'),
                onMerged: ({ survivorId, removedId }) => {
                  if (removedId === customerId) navigate(`/customers/${survivorId}`, { replace: true })
                  else load()
                },
              })
            }
            style={{
              minHeight: 36,
              padding: '0 0.8rem',
              border: '1px solid var(--border-strong)',
              borderRadius: 5,
              background: 'var(--surface)',
              color: 'var(--text-700)',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            ✎ Edit customer
          </button>
        </div>
      </div>

      {/* contact band */}
      {(contact.phone || contact.email || address || data.extraAddresses.length > 0 || data.contactPersons.length > 0) && (
        <div
          style={{
            display: 'flex',
            gap: 14,
            flexWrap: 'wrap',
            alignItems: 'center',
            padding: '8px 0 12px',
            borderBottom: '1px solid var(--border)',
            fontSize: '0.85rem',
          }}
        >
          {contact.phone && (
            <a href={telHrefFor(contact.phone)} style={{ color: 'var(--text-link)', textDecoration: 'none' }}>
              📞 {contact.phone}
            </a>
          )}
          {contact.email && (
            <a href={`mailto:${contact.email}`} style={{ color: 'var(--text-link)', textDecoration: 'none' }}>
              ✉ {contact.email}
            </a>
          )}
          {address && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'var(--text-link)', textDecoration: 'none' }}
            >
              📍 {address}
              {/* v2.5831: the primary property's note (door codes), the same way the extras show theirs. */}
              {data.primaryAddressNote ? (
                <span style={{ color: 'var(--text-faint)', fontSize: '0.78rem' }}> ({data.primaryAddressNote})</span>
              ) : null}
            </a>
          )}
          {data.extraAddresses.map((a) => (
            <a
              key={a.id}
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a.address)}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'var(--text-link)', textDecoration: 'none' }}
            >
              📍 {a.address}
              {(a.note ?? '').trim() ? (
                <span style={{ color: 'var(--text-faint)', fontSize: '0.78rem' }}> ({a.note})</span>
              ) : null}
            </a>
          ))}
          {data.contactPersons.length > 0 && (
            <span style={{ color: 'var(--text-faint)', fontSize: '0.78rem' }}>
              · contact{data.contactPersons.length > 1 ? 's' : ''}: {data.contactPersons.map((c) => c.name).join(', ')}
            </span>
          )}
        </div>
      )}

      {/* tab strip: one row that slides once the tabs are wider than a phone (v2.8302, with the fifth tab). The rule under the tabs is the row's own, as wide as the strip or the tabs, whichever is wider, and the open tab's line sits on it as before. */}
      <div style={{ margin: '10px 0 16px', minWidth: 0 }} data-testid="customer-tabs">
        <ScrollableTabStrip activeKey={activeTab} activePeek={PHONE_PILL_PEEK_PX} fadeSlack={PHONE_PILL_FADE_SLACK_PX} edgeMarks fill gap="0" align="start" ariaLabel="Customer tabs">
        <div style={{ flex: '1 0 auto', display: 'flex', gap: 4, borderBottom: '2px solid var(--border)' }}>
        {tabs.map((tab) => {
          const on = tab === activeTab
          const count =
            tab === 'estimates'
              ? data.estimates.length
              : tab === 'jobs'
                ? data.jobs.length
                : tab === 'invoices'
                  ? (invoiceView?.totals.count ?? 0)
                  : null
          return (
            <button
              key={tab}
              type="button"
              data-tabkey={tab}
              aria-pressed={on}
              onClick={() => openTab(tab)}
              style={{
                flex: '0 0 auto',
                fontSize: '0.87rem',
                fontWeight: 600,
                padding: '6px 14px 8px',
                color: on ? 'var(--text-link)' : 'var(--text-muted)',
                border: 'none',
                borderBottom: on ? '2px solid var(--text-link)' : '2px solid transparent',
                marginBottom: -2,
                background: 'none',
                cursor: 'pointer',
              }}
            >
              {CUSTOMER_TAB_LABELS[tab]}
              {count != null && count > 0 ? (
                <span style={{ fontSize: '0.68rem', color: 'var(--text-faint)', fontWeight: 600, marginLeft: 4 }}>{count}</span>
              ) : null}
            </button>
          )
        })}
        </div>
        </ScrollableTabStrip>
      </div>

      {activeTab === 'profile' ? (
        <>
          {/* money strip */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              border: '1px solid var(--border)',
              borderRadius: 8,
              overflow: 'hidden',
              marginBottom: 16,
              background: 'var(--surface)',
            }}
          >
            <MoneyCell
              cap="Lifetime value"
              sub={`billed across ${stats.jobCount} job${stats.jobCount === 1 ? '' : 's'} · ${collectedInKindWords(stats) ?? `${money(stats.lifetimeCollected)} collected`}`}
            >
              <span style={{ color: 'var(--text-green-600)' }}>{money(stats.lifetimeBilled)}</span>
            </MoneyCell>
            <MoneyCell
              cap="Open balance"
              sub={
                agingChip ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      height: 17,
                      padding: '0 8px',
                      borderRadius: 9999,
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      background: agingChip.bg,
                      color: agingChip.fg,
                    }}
                  >
                    {agingChip.label}
                  </span>
                ) : undefined
              }
            >
              <span style={{ color: stats.openBalance > 0.005 && !openIsAllInKind(stats) ? 'var(--text-amber-800)' : 'var(--text-strong)' }}>
                {money(stats.openBalance)}
              </span>
            </MoneyCell>
            <MoneyCell
              cap="Pays in"
              sub={
                <>
                  {daysToPay ? `median, last ${daysToPay.samples} payment${daysToPay.samples === 1 ? '' : 's'}` : (paysInInKindWords(false, stats) ?? 'No payment timing data yet')}
                  {customerId ? (
                    <span style={{ display: 'block' }}>
                      <PayCalendarLine payerId={customerId} payerName={(data.customer.name ?? '').trim() || 'this customer'} />
                    </span>
                  ) : null}
                </>
              }
            >
              {daysToPay ? `~${daysToPay.medianDays} day${daysToPay.medianDays === 1 ? '' : 's'}` : '—'}
            </MoneyCell>
            <MoneyCell
              cap="Estimates won"
              sub={estimateOutcomes ? 'Accepted out of all decisions' : 'No decisions yet'}
              last
            >
              {estimateOutcomes ? `${estimateOutcomes.accepted} / ${estimateOutcomes.decided}` : '—'}
            </MoneyCell>
          </div>

          {/* v2.6829: Pays in kind — the deal, how far along it is and what is left (punch list #301). The office only. */}
          {isOfficeRole(myRole) && customerId && authUser ? (
            <CustomerInKindCard customerId={customerId} customerName={data.customer.name ?? ''} userId={authUser.id} canSetUp={stats.openBalance > 0.005} onChanged={load} />
          ) : null}

          {/* v2.7279: How they are to work with — the GC's difficulty rating (punch list #357 PR 2). The office rates, estimators read; a commercial customer, or any with a bid or a GC job. */}
          {customerId && (isOfficeRole(myRole) || myRole === 'estimator') && (data.customer.customer_type === 'commercial' || data.bids.length > 0 || data.gcJobCount > 0) ? (
            <>
              <GcDifficultyCard customerId={customerId} customerName={data.customer.name ?? ''} role={myRole} />
              {/* #357 PR 6: What the rating did. The office reads the hours on the jobs; an estimator reads the bids. */}
              <GcDifficultyFeedbackCard customerId={customerId} withHours={isOfficeRole(myRole)} />
            </>
          ) : null}

          {/* v2.4301: Agreements — the signed papers on file for their jobs and the jobs each covers. Office roles only. */}
          {canSeeWhatCustomersSee(myRole) && customerId ? <CustomerAgreementsCard customerId={customerId} customerName={data.customer.name} /> : null}
          {/* Punch list #403, step 4: an estimator has no Agreements card, so the papers that are with the customer get a card of their own. */}
          {myRole === 'estimator' && customerId ? <PartyPapersCard party={{ kind: 'customer', id: customerId }} partyName={data.customer.name} /> : null}

          {/* v2.6886, v2.8302: Names on permits stood here as a card. The names and the press that finds more are on the Permits tab now, with the jobs priced for them; this is the door to it. The people who research permits. */}
          {canResearchPermits(myRole) && customerId ? <CustomerPermitsDoor onOpen={() => openTab('permits')} /> : null}

          {/* v2.3508: Their journey — the What-customers-see strips for this customer, as it actually went. Office roles only; reads only. */}
          {canSeeWhatCustomersSee(myRole) ? (
            <div style={{ border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', marginBottom: 16 }} data-testid="their-journey">
              <div style={{ display: 'flex', alignItems: 'center', padding: '9px 13px', borderBottom: '1px solid var(--border)', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-strong)' }}>
                Their journey
                <span style={{ marginLeft: 8, fontWeight: 400, color: 'var(--text-muted)' }}>what was sent, opened, signed and paid — each card opens the page they hold</span>
                <Link
                  to={`/settings?tab=settings-what-customers-see&who=customer:${customerId}:${encodeURIComponent(data.customer.name)}`}
                  style={{ marginLeft: 'auto', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-link)', textDecoration: 'none' }}
                >
                  See it beside the sample →
                </Link>
              </div>
              <div style={{ padding: '10px 13px 0' }}>
                <PersonJourneyStrips subject={{ kind: 'customer', id: customerId ?? '', name: data.customer.name }} compact />
              </div>
            </div>
          ) : null}

          <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          {/* open jobs */}
          <div style={{ flex: '1 1 400px', minWidth: 0, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '9px 13px',
                borderBottom: '1px solid var(--border)',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--text-strong)',
              }}
            >
              Open jobs
              <Link
                to={`/jobs?customer=${customerId}`}
                style={{ marginLeft: 'auto', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-link)', textDecoration: 'none' }}
              >
                View {data.jobs.length} {data.jobs.length === 1 ? 'job' : 'jobs'} in Pipeline →
              </Link>
            </div>
            {openJobs.length === 0 ? (
              <EmptyState compact {...customerOpenJobsEmptyWords(data.jobs.length)} />
            ) : (
              openJobs.map((j, idx) => {
                const paid = Number(j.payments_made ?? 0)
                const revenue = Number(j.revenue ?? 0)
                return (
                  <div
                    key={j.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 13px',
                      borderBottom: idx === openJobs.length - 1 ? 'none' : '1px solid var(--border)',
                      fontSize: '0.84rem',
                    }}
                  >
                    <span
                      aria-hidden
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 9999,
                        flexShrink: 0,
                        background: jobsLedgerStatusDotColor(j.status ?? 'working'),
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => jobDetail?.openJobDetail({ jobId: j.id })}
                      title="Open job detail"
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        font: 'inherit',
                        fontWeight: 700,
                        color: 'var(--text-link)',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {effectiveJobLedgerNumber(j.hcp_number, j.click_number) || 'Job'}
                    </button>
                    <span
                      style={{
                        color: 'var(--text-700)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        minWidth: 0,
                        flex: 1,
                      }}
                    >
                      {(j.job_name ?? '').trim()}
                    </span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {labelJobsLedgerStatusForDashboard(j.status ?? 'working')}
                    </span>
                    <span
                      style={{
                        fontVariantNumeric: 'tabular-nums',
                        fontWeight: 600,
                        color: 'var(--text-strong)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {revenue > 0 ? money(revenue) : '—'}
                      {paid > 0 && revenue > 0 ? (
                        <span style={{ color: 'var(--text-faint)', fontWeight: 500 }}> · {money(paid)} paid</span>
                      ) : null}
                    </span>
                  </div>
                )
              })
            )}
          </div>

          {/* activity feed */}
          <div
            style={{
              flex: '1 1 320px',
              minWidth: 0,
              maxWidth: 480,
              border: '1px solid var(--border)',
              borderRadius: 8,
              background: 'var(--surface)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '9px 13px',
                borderBottom: '1px solid var(--border)',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--text-strong)',
              }}
            >
              Activity
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
                {FEED_FILTERS.map((f) => {
                  const on = feedFilter === f.key
                  return (
                    <button
                      key={f.key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setFeedFilter(f.key)
                        setFeedLimit(FEED_PAGE)
                      }}
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: 9999,
                        border: on ? '1px solid var(--text-link)' : '1px solid var(--border-strong)',
                        background: on ? 'var(--bg-blue-tint)' : 'var(--surface)',
                        color: on ? 'var(--text-link)' : 'var(--text-muted)',
                        cursor: 'pointer',
                      }}
                    >
                      {f.label}
                    </button>
                  )
                })}
              </span>
            </div>
            {feedError ? (
              <p style={{ margin: 0, padding: '10px 13px', fontSize: '0.8rem', color: 'var(--text-red-600)' }}>{feedError}</p>
            ) : feed == null ? (
              <p role="status" style={{ margin: 0, padding: '10px 13px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Loading activity…
              </p>
            ) : (
              (() => {
                const filtered = filterActivityFeed(feed, feedFilter)
                const visible = filtered.slice(0, feedLimit)
                if (filtered.length === 0) {
                  return (
                    <EmptyState
                      compact
                      {...customerFeedEmptyWords(feedFilter, () => {
                        setFeedFilter('all')
                        setFeedLimit(FEED_PAGE)
                      })}
                    />
                  )
                }
                return (
                  <div style={{ padding: '4px 0' }}>
                    {visible.map((ev) => {
                      const badge = eventBadge(ev.kind)
                      return (
                        <div key={ev.key} style={{ display: 'flex', gap: 10, padding: '6px 13px', fontSize: '0.78rem' }}>
                          <span
                            aria-hidden
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: 6,
                              flexShrink: 0,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '0.7rem',
                              background: badge.bg,
                              color: badge.fg,
                            }}
                          >
                            {badge.glyph}
                          </span>
                          <span style={{ minWidth: 0 }}>
                            <span style={{ color: 'var(--text-strong)', fontWeight: 600 }}>
                              {ev.jobId ? (
                                <button
                                  type="button"
                                  onClick={() => jobDetail?.openJobDetail({ jobId: ev.jobId! })}
                                  title="Open job detail"
                                  style={{
                                    background: 'none',
                                    border: 'none',
                                    padding: 0,
                                    font: 'inherit',
                                    color: 'var(--text-link)',
                                    cursor: 'pointer',
                                  }}
                                >
                                  {ev.title}
                                </button>
                              ) : (
                                ev.title
                              )}
                            </span>
                            {ev.detail && ev.detail !== ev.title ? (
                              <span style={{ color: 'var(--text-700)' }}> — {ev.detail}</span>
                            ) : null}
                            <span style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-faint)' }}>
                              {feedDateLabel(ev.atIso)}
                              {ev.actorName ? ` · ${ev.actorName}` : ''}
                            </span>
                          </span>
                        </div>
                      )
                    })}
                    {filtered.length > visible.length ? (
                      <button
                        type="button"
                        onClick={() => setFeedLimit((n) => n + FEED_PAGE)}
                        style={{
                          display: 'block',
                          width: '100%',
                          padding: '8px 13px',
                          border: 'none',
                          borderTop: '1px solid var(--border)',
                          background: 'var(--bg-subtle)',
                          color: 'var(--text-link)',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          textAlign: 'center',
                        }}
                      >
                        Show older ({filtered.length - visible.length} more)
                      </button>
                    ) : null}
                  </div>
                )
              })()
            )}
          </div>
          </div>
        </>
      ) : activeTab === 'estimates' ? (
        <div style={{ border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', overflowX: 'auto' }}>
          {data.estimates.length === 0 ? (
            <EmptyState compact {...CUSTOMER_ESTIMATES_EMPTY} />
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr>
                  {['#', 'Title', 'Status', 'Total', 'Sent', 'Updated'].map((h) => (
                    <th
                      key={h}
                      style={{
                        textAlign: h === 'Total' ? 'right' : 'left',
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase',
                        color: 'var(--text-faint)',
                        padding: '8px 12px',
                        borderBottom: '2px solid var(--border)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.estimates.map((est) => (
                  <tr key={est.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}>
                      <Link
                        to={`/estimates/${est.estimate_number}`}
                        style={{ fontWeight: 700, color: 'var(--text-link)', textDecoration: 'none' }}
                      >
                        #{est.estimate_number}
                      </Link>
                    </td>
                    <td style={{ padding: '8px 12px', color: 'var(--text-700)' }}>{(est.title ?? '').trim() || '—'}</td>
                    <td style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span
                          aria-hidden
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: 9999,
                            background: estimateStatusDotColor(est.status),
                          }}
                        />
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-700)' }}>{estimateStatusLabel(est.status)}</span>
                      </span>
                    </td>
                    <td
                      style={{
                        padding: '8px 12px',
                        textAlign: 'right',
                        fontVariantNumeric: 'tabular-nums',
                        fontWeight: 600,
                        color: 'var(--text-strong)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {money(est.total_cents / 100)}
                    </td>
                    <td style={{ padding: '8px 12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {est.sent_at ? feedDateLabel(est.sent_at) : '—'}
                    </td>
                    <td style={{ padding: '8px 12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {est.updated_at ? feedDateLabel(est.updated_at) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : activeTab === 'jobs' ? (
        <div style={{ border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', overflowX: 'auto' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '9px 13px',
              borderBottom: '1px solid var(--border)',
              fontSize: '0.8rem',
              fontWeight: 700,
              color: 'var(--text-strong)',
            }}
          >
            All jobs, including paid jobs
            <Link
              to={`/jobs?customer=${customerId}`}
              style={{ marginLeft: 'auto', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-link)', textDecoration: 'none' }}
            >
              Open in Pipeline →
            </Link>
          </div>
          {data.jobs.length === 0 ? (
            <EmptyState compact {...customerJobsEmptyWords(canCreateJobsLedgerRow(myRole))} />
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr>
                  {['Job', 'Name', 'Status', 'Progress & payment', 'Created'].map((h) => (
                    <th
                      key={h}
                      style={{
                        textAlign: 'left',
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase',
                        color: 'var(--text-faint)',
                        padding: '8px 12px',
                        borderBottom: '2px solid var(--border)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.jobs.map((j) => {
                  const revenue = Number(j.revenue ?? 0)
                  const paid = Number(j.payments_made ?? 0)
                  const pct = revenue > 0 ? Math.min(100, Math.round((paid / revenue) * 100)) : 0
                  const status = normalizeJobsLedgerStatus(j.status) ?? 'working'
                  return (
                    <tr key={j.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          onClick={() => jobDetail?.openJobDetail({ jobId: j.id })}
                          title="Open job detail"
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            font: 'inherit',
                            fontWeight: 700,
                            color: 'var(--text-link)',
                            cursor: 'pointer',
                          }}
                        >
                          {effectiveJobLedgerNumber(j.hcp_number, j.click_number) || 'Job'}
                        </button>
                      </td>
                      <td style={{ padding: '8px 12px', color: 'var(--text-700)', maxWidth: 320 }}>
                        <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {(j.job_name ?? '').trim() || '—'}
                        </span>
                      </td>
                      <td style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span
                            aria-hidden
                            style={{ width: 8, height: 8, borderRadius: 9999, background: jobsLedgerStatusDotColor(status) }}
                          />
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-700)' }}>
                            {labelJobsLedgerStatusForDashboard(status)}
                          </span>
                        </span>
                      </td>
                      <td style={{ padding: '8px 12px', minWidth: 190 }}>
                        {revenue > 0 ? (
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span
                              aria-hidden
                              style={{
                                flex: 1,
                                height: 6,
                                borderRadius: 3,
                                background: 'var(--bg-muted)',
                                position: 'relative',
                                minWidth: 60,
                              }}
                            >
                              <span
                                style={{
                                  position: 'absolute',
                                  top: 0,
                                  bottom: 0,
                                  left: 0,
                                  width: `${pct}%`,
                                  borderRadius: 3,
                                  background: 'var(--text-green-600)',
                                }}
                              />
                            </span>
                            <span
                              style={{
                                fontSize: '0.74rem',
                                color: 'var(--text-muted)',
                                whiteSpace: 'nowrap',
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {status === 'paid' ? money(revenue) : `${money(paid)} / ${money(revenue)}`}
                            </span>
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-faint)' }}>not billed</span>
                        )}
                      </td>
                      <td style={{ padding: '8px 12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {j.created_at ? feedDateLabel(j.created_at) : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : activeTab === 'invoices' ? (
        <div style={{ border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', overflowX: 'auto' }}>
          {invoicesError ? (
            <p style={{ margin: 0, padding: '12px 14px', fontSize: '0.85rem', color: 'var(--text-red-600)' }}>{invoicesError}</p>
          ) : invoiceView == null ? (
            <p role="status" style={{ margin: 0, padding: '12px 14px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Loading invoices…
            </p>
          ) : invoiceView.rows.length === 0 ? (
            <EmptyState compact {...CUSTOMER_INVOICES_EMPTY} />
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr>
                  {['Job', 'Channel', 'Status', 'Amount', 'Billed', 'Last paid'].map((h) => (
                    <th
                      key={h}
                      style={{
                        textAlign: h === 'Amount' ? 'right' : 'left',
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase',
                        color: 'var(--text-faint)',
                        padding: '8px 12px',
                        borderBottom: '2px solid var(--border)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {invoiceView.rows.map((row) => {
                  const chip = INVOICE_STATUS_CHIP[row.status]
                  return (
                    <tr key={row.key} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          onClick={() => jobDetail?.openJobDetail({ jobId: row.jobId })}
                          title="Open job detail"
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            font: 'inherit',
                            fontWeight: 700,
                            color: 'var(--text-link)',
                            cursor: 'pointer',
                          }}
                        >
                          {row.jobLabel}
                          {row.partLabel ? (
                            <span style={{ color: 'var(--text-faint)', fontWeight: 500 }}> {row.partLabel}</span>
                          ) : null}
                        </button>
                      </td>
                      <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', color: 'var(--text-700)' }}>
                        {row.hostedInvoiceUrl ? (
                          <a
                            href={row.hostedInvoiceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ color: 'var(--text-link)' }}
                            title="Open hosted Stripe invoice"
                          >
                            {row.channel} ↗
                          </a>
                        ) : (
                          row.channel
                        )}
                      </td>
                      <td style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            height: 20,
                            padding: '0 9px',
                            borderRadius: 9999,
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            background: chip.bg,
                            color: chip.fg,
                          }}
                        >
                          {chip.label}
                          {customerInvoiceChipTail(row)}
                        </span>
                      </td>
                      <td
                        style={{
                          padding: '8px 12px',
                          textAlign: 'right',
                          fontVariantNumeric: 'tabular-nums',
                          fontWeight: 600,
                          color: 'var(--text-strong)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {money(row.amount)}
                        {row.status === 'partial' ? (
                          <span style={{ color: 'var(--text-faint)', fontWeight: 500 }}> · {money(row.applied)} in</span>
                        ) : null}
                      </td>
                      <td style={{ padding: '8px 12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {row.billedAtIso ? feedDateLabel(row.billedAtIso) : '—'}
                      </td>
                      <td style={{ padding: '8px 12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {row.lastPaidOnIso ? feedDateLabel(row.lastPaidOnIso) : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr style={{ background: 'var(--bg-subtle)' }}>
                  <td colSpan={3} style={{ padding: '8px 12px', fontWeight: 700, color: 'var(--text-strong)' }}>
                    Lifetime
                  </td>
                  <td
                    style={{
                      padding: '8px 12px',
                      textAlign: 'right',
                      fontVariantNumeric: 'tabular-nums',
                      fontWeight: 700,
                      color: 'var(--text-strong)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {money(invoiceView.totals.billedTotal)}
                  </td>
                  <td colSpan={2} style={{ padding: '8px 12px', fontWeight: 600, color: 'var(--text-green-600)', whiteSpace: 'nowrap' }}>
                    {money(invoiceView.totals.collectedTotal)} collected
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      ) : activeTab === 'permits' ? (
        <CustomerPermitsTab customerId={customerId} customerName={(customer.name ?? '').trim()} />
      ) : null}
    </div>
  )
}
