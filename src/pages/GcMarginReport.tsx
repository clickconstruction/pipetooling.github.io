/**
 * A GC's margin report (punch list #485, steps 2 to 4): `/customers/:id/margin-report`. Pick a general contractor,
 * pick the day jobs count from, print what we made on their work. The owner's and a dev's alone (the card's call
 * 6): the page reads only what the Job window's profit band already shows those two.
 *
 * It reads the company's jobs (`fetchGcMarginJobs`), their costs (`useSiteCosts`, the Job window's own figures)
 * what partners gave in kind on them (`fetchInKindCostByJob`) and our own crew's wages on them (`fetchGcMarginCrew`,
 * step 5: pay, read only for a reader whose account reads pay), hands them to the kernel and draws the view. The day and the aim live in the address, so a link opens the same
 * report. Nothing is written anywhere, and the print goes to a printer or a PDF and to nobody.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import OfflineRetryPanel from '../components/OfflineRetryPanel'
import { GC_MARGIN_PRINT_CSS, GcMarginReportView } from '../components/gcMargin/GcMarginReportView'
import { useAuth } from '../hooks/useAuth'
import { useSiteCosts } from '../hooks/useSiteCosts'
import { SITE_COSTS_FAILED_WORDS, siteCostsFailure } from '../lib/developments/siteCosts'
import { fetchGcMarginBids, fetchGcMarginCrew, type GcMarginBidsRead, type GcMarginCrewRead } from '../lib/gcMargin/fetchGcMarginCrew'
import { marginBidRows, marginBidsWithoutZz } from '../lib/gcMargin/gcMarginBids'
import { fetchGcChoices, fetchGcMarginJobs, fetchInKindCostByJob, type GcChoice, type GcMarginRead } from '../lib/gcMargin/fetchGcMarginJobs'
import { MARGIN_AIM_DEFAULT_PCT, MARGIN_FROM_DEFAULT_YMD, buildGcMarginReport } from '../lib/gcMargin/gcMarginReport'
import { canOpenMarginReport } from '../lib/gcMargin/marginReportAccess'
import { marginJobRows, marginJobsWithoutZz, marginReportParams, marginReportPath } from '../lib/gcMargin/gcMarginRows'
import { useZzTestJobsHidden } from '../lib/jobs/zzTestJobSwitch'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { pageGate } from '../lib/roleGate'
import { formatWorkDateYmdFriendly, todayYmdInAppTz } from '../utils/dateUtils'

const CREW_WAGES_FAILED_WORDS = 'Our crew’s wages on these jobs did not read.'
const BIDDING_FAILED_WORDS = 'The cost of bidding their work did not read.'
const DEFAULTS = { fromYmd: MARGIN_FROM_DEFAULT_YMD, aimPct: MARGIN_AIM_DEFAULT_PCT }

export default function GcMarginReport() {
  const { id: companyId = '' } = useParams<{ id: string }>()
  const { user, role, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const hideZz = useZzTestJobsHidden(role)
  const gate = pageGate({ loading: authLoading, user, role }, (r) => canOpenMarginReport(r))
  const allowed = gate === 'open'

  const [read, setRead] = useState<{ companyId: string; data: GcMarginRead } | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [companies, setCompanies] = useState<GcChoice[] | null>(null)

  const load = useCallback(async () => {
    setFailure(null)
    try {
      const data = await fetchGcMarginJobs(companyId)
      setRead({ companyId, data })
    } catch (e) {
      setFailure(recoveryFailureFromError(e, 'The margin report did not read.'))
    }
  }, [companyId])

  useEffect(() => {
    if (allowed) void load()
  }, [allowed, load])

  useEffect(() => {
    if (!allowed) return
    let cancelled = false
    // The picker is a convenience: when its list will not read, the bar names this company alone.
    fetchGcChoices()
      .then((list) => {
        if (!cancelled) setCompanies(list)
      })
      .catch(() => {
        if (!cancelled) setCompanies(null)
      })
    return () => {
      cancelled = true
    }
  }, [allowed])

  const data = read && read.companyId === companyId ? read.data : null
  const jobs = useMemo(() => (data ? marginJobsWithoutZz(data.jobs, data.company.name, hideZz) : []), [data, hideZz])
  const jobIds = useMemo(() => jobs.map((j) => j.id), [jobs])
  // Each Retry press on a cost that did not read counts up, and both cost reads run again (finding 951).
  const [costReads, setCostReads] = useState(0)
  const costs = useSiteCosts(jobIds, allowed && jobIds.length > 0, costReads)
  // What partners gave in kind on these jobs: the Job window counts it with a job's parts, and so does this page.
  const jobKey = jobIds.join(',')
  const [inKind, setInKind] = useState<{ key: string; byJob: Map<string, number> } | { key: string; failed: OfflineRecoveryLastError } | null>(null)
  useEffect(() => {
    if (!allowed || jobIds.length === 0) return
    let cancelled = false
    fetchInKindCostByJob(jobIds)
      .then((byJob) => {
        if (!cancelled) setInKind({ key: jobKey, byJob })
      })
      .catch((e) => {
        if (!cancelled) setInKind({ key: jobKey, failed: recoveryFailureFromError(e, SITE_COSTS_FAILED_WORDS) })
      })
    return () => {
      cancelled = true
    }
  }, [allowed, jobIds, jobKey, costReads])
  // Our own crew's wages on these jobs (step 5, the card's call 3). A reader whose account does not read pay gets
  // `payAccess: false`, and the report then counts no wage and says so.
  const [crew, setCrew] = useState<{ key: string; read: GcMarginCrewRead } | { key: string; failed: OfflineRecoveryLastError } | null>(null)
  useEffect(() => {
    if (!allowed || jobIds.length === 0) return
    let cancelled = false
    fetchGcMarginCrew(jobIds)
      .then((read) => {
        if (!cancelled) setCrew({ key: jobKey, read })
      })
      .catch((e) => {
        if (!cancelled) setCrew({ key: jobKey, failed: recoveryFailureFromError(e, CREW_WAGES_FAILED_WORDS) })
      })
    return () => {
      cancelled = true
    }
  }, [allowed, jobIds, jobKey, costReads])
  // The cost of bidding their work (step 5, the card's call 4): the GC's bids with the hours clocked on each. Pay too.
  const [bidsRead, setBidsRead] = useState<{ key: string; read: GcMarginBidsRead } | { key: string; failed: OfflineRecoveryLastError } | null>(null)
  const bidsKey = data ? data.company.id : ''
  const bidsCompanyName = data ? data.company.name : null
  useEffect(() => {
    if (!allowed || !bidsKey) return
    let cancelled = false
    fetchGcMarginBids({ id: bidsKey, name: bidsCompanyName })
      .then((read) => {
        if (!cancelled) setBidsRead({ key: bidsKey, read })
      })
      .catch((e) => {
        if (!cancelled) setBidsRead({ key: bidsKey, failed: recoveryFailureFromError(e, BIDDING_FAILED_WORDS) })
      })
    return () => {
      cancelled = true
    }
  }, [allowed, bidsKey, bidsCompanyName, costReads])
  const bidsNow = bidsRead && bidsRead.key === bidsKey ? bidsRead : null
  const readCostsAgain = useCallback(() => {
    setInKind(null)
    setCrew(null)
    setBidsRead(null)
    setCostReads((n) => n + 1)
  }, [])
  const inKindNow = inKind && inKind.key === jobKey ? inKind : null
  const crewNow = crew && crew.key === jobKey ? crew : null
  const todayYmd = todayYmdInAppTz()
  const { fromYmd, aimPct } = marginReportParams(searchParams, DEFAULTS)

  const report = useMemo(() => {
    if (!data) return null
    if (!bidsNow || 'failed' in bidsNow) return null
    // No job: nothing to cost. Otherwise wait for the costs, and never draw a margin from a cost that did not read.
    if (jobIds.length > 0 && (costs?.state !== 'read' || !inKindNow || 'failed' in inKindNow || !crewNow || 'failed' in crewNow)) return null
    const byJob = costs?.state === 'read' ? costs.byJobId : new Map()
    const given = inKindNow && 'byJob' in inKindNow ? inKindNow.byJob : new Map<string, number>()
    const wages = crewNow && 'read' in crewNow && crewNow.read.payAccess ? crewNow.read.byJob : null
    const bids = bidsNow.read.payAccess ? marginBidRows(marginBidsWithoutZz(bidsNow.read.bids, data.company.name, hideZz), bidsNow.read.byBid, fromYmd) : null
    return buildGcMarginReport({ jobs: marginJobRows(jobs, data.company.id, byJob, todayYmd, given, wages), bids, fromYmd, aimPct })
  }, [data, jobs, jobIds.length, costs, inKindNow, crewNow, bidsNow, hideZz, todayYmd, fromYmd, aimPct])

  const setParam = useCallback(
    (key: 'from' | 'aim', value: string | null) =>
      setSearchParams(
        (p) => {
          const n = new URLSearchParams(p)
          if (value == null) n.delete(key)
          else n.set(key, value)
          return n
        },
        { replace: true },
      ),
    [setSearchParams],
  )

  if (gate === 'wait') return null
  if (gate === 'away') return <Navigate to="/dashboard" replace />

  const companyName = (data?.company.name ?? '').trim() || 'This company'
  // A cost that did not read says its reason on the retry panel, with Retry where one helps (finding 951).
  const costsFailure = siteCostsFailure(costs) ?? (inKindNow && 'failed' in inKindNow ? inKindNow.failed : null) ?? (crewNow && 'failed' in crewNow ? crewNow.failed : null) ?? (bidsNow && 'failed' in bidsNow ? bidsNow.failed : null)

  if (!report || !data) {
    return (
      <div className="gmr-root" data-theme="light" data-testid="gc-margin-report-wait">
        <style>{GC_MARGIN_PRINT_CSS}</style>
        {/* The way back while the report reads or after it did not: the report's own bar draws only with the report. */}
        <div className="gmr-bar">
          <Link data-testid="gmr-wait-back" to={`/customers/${companyId}`} style={{ fontSize: 13, color: 'var(--text-link)', textDecoration: 'none', alignSelf: 'center' }}>
            ← {data ? companyName : 'Back to the customer'}
          </Link>
        </div>
        <div className="gmr-sheet">
          <h1>{data ? `${companyName}: our margin on their work` : 'Margin report'}</h1>
          <div style={{ marginTop: 12 }}>
            <OfflineRetryPanel surface="gc-margin-report" failure={failure} onRetry={load} idempotent />
            {failure ? null : costsFailure ? (
              <div data-testid="gmr-costs-failed">
                <OfflineRetryPanel surface="gc-margin-report-costs" failure={costsFailure} onRetry={readCostsAgain} idempotent />
                <p className="gmr-sub">A margin is never drawn from a cost that did not read.</p>
              </div>
            ) : (
              <p className="gmr-sub">Reading their jobs and what each one cost…</p>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <GcMarginReportView
      companyId={data.company.id}
      companyName={companyName}
      report={report}
      day={formatWorkDateYmdFriendly}
      readOn={formatWorkDateYmdFriendly(todayYmd)}
      companies={companies}
      onCompany={(id) => navigate(marginReportPath(id, { fromYmd: searchParams.get('from'), aimPct: searchParams.get('aim') != null ? aimPct : null }))}
      onFrom={(ymd) => setParam('from', ymd === '' ? 'all' : ymd === MARGIN_FROM_DEFAULT_YMD ? null : ymd)}
      onAim={(pct) => setParam('aim', pct === MARGIN_AIM_DEFAULT_PCT ? null : String(pct))}
      onPrint={() => window.print()}
      payAccess={!(crewNow && 'read' in crewNow && !crewNow.read.payAccess) && !(bidsNow && 'read' in bidsNow && !bidsNow.read.payAccess)}
    />
  )
}
