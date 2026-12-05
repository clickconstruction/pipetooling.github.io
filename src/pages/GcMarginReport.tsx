/**
 * A GC's margin report (punch list #485, steps 2 to 4): `/customers/:id/margin-report`. Pick a general contractor,
 * pick the day jobs count from, print what we made on their work. The owner's and a dev's alone (the card's call
 * 6): the page reads only what the Job window's profit band already shows those two.
 *
 * It reads the company's jobs (`fetchGcMarginJobs`) and their costs (`useSiteCosts`, the Job window's own figures),
 * hands them to the kernel and draws the view. The day and the aim live in the address, so a link opens the same
 * report. Nothing is written anywhere, and the print goes to a printer or a PDF and to nobody.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import OfflineRetryPanel from '../components/OfflineRetryPanel'
import { GC_MARGIN_PRINT_CSS, GcMarginReportView } from '../components/gcMargin/GcMarginReportView'
import { useAuth } from '../hooks/useAuth'
import { useSiteCosts } from '../hooks/useSiteCosts'
import { fetchGcChoices, fetchGcMarginJobs, type GcChoice, type GcMarginRead } from '../lib/gcMargin/fetchGcMarginJobs'
import { MARGIN_AIM_DEFAULT_PCT, MARGIN_FROM_DEFAULT_YMD, buildGcMarginReport } from '../lib/gcMargin/gcMarginReport'
import { canOpenMarginReport } from '../lib/gcMargin/marginReportAccess'
import { marginJobRows, marginJobsWithoutZz, marginReportParams, marginReportPath } from '../lib/gcMargin/gcMarginRows'
import { useZzTestJobsHidden } from '../lib/jobs/zzTestJobSwitch'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { pageGate } from '../lib/roleGate'
import { formatWorkDateYmdFriendly, todayYmdInAppTz } from '../utils/dateUtils'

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
  const costs = useSiteCosts(jobIds, allowed && jobIds.length > 0)
  const todayYmd = todayYmdInAppTz()
  const { fromYmd, aimPct } = marginReportParams(searchParams, DEFAULTS)

  const report = useMemo(() => {
    if (!data) return null
    // No job: nothing to cost. Otherwise wait for the costs, and never draw a margin from a cost that did not read.
    if (jobIds.length > 0 && costs?.state !== 'read') return null
    const byJob = costs?.state === 'read' ? costs.byJobId : new Map()
    return buildGcMarginReport({ jobs: marginJobRows(jobs, data.company.id, byJob, todayYmd), fromYmd, aimPct })
  }, [data, jobs, jobIds.length, costs, todayYmd, fromYmd, aimPct])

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
  const costsFailed = costs?.state === 'failed'

  if (!report || !data) {
    return (
      <div className="gmr-root" data-theme="light" data-testid="gc-margin-report-wait">
        <style>{GC_MARGIN_PRINT_CSS}</style>
        <div className="gmr-sheet">
          <h1>{data ? `${companyName}: our margin on their work` : 'Margin report'}</h1>
          <div style={{ marginTop: 12 }}>
            <OfflineRetryPanel surface="gc-margin-report" failure={failure} onRetry={load} idempotent />
            {failure ? null : costsFailed ? (
              <p className="gmr-sub" data-testid="gmr-costs-failed">
                The jobs’ costs did not read{costs.reason ? `: ${costs.reason}` : ''}. No margin is drawn from a cost that did not read. Load the page again to try once more.
              </p>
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
    />
  )
}
