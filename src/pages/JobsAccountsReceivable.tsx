import { BILLS_SENT_PATH, canOpenBillsSent } from '../lib/billing/billsSent'
import { useCallback, useEffect, useMemo } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { hasInAppHistory } from '../lib/inAppHistory'
import { useAuth } from '../hooks/useAuth'
import { canRoleSeeArBankUnallocatedOrgNudge } from '../hooks/useArBankUnallocatedCount'
import { useJobsListCache } from '../contexts/JobsListCacheContext'
import BankPaymentsModal from '../components/jobs/BankPaymentsModal'
import { useJobFormModal } from '../contexts/JobFormModalContext'
import { buildJobsStagesBoardLists } from '../lib/jobsStagesBoard'

export default function JobsAccountsReceivable() {
  const { user, role: authRole, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const jobFormModal = useJobFormModal()
  // A way back (Tier-2 #17, J4-9): the page used to exit only to Jobs or the
  // Dashboard, so whoever arrived from Quickfill or a Needs You card lost their
  // place. When this tab has an in-app entry behind it, Back returns there;
  // a cold open (bookmark, pasted link) keeps the Jobs fallback.
  const canGoBack = hasInAppHistory(typeof window !== 'undefined' ? window.history.state : null, location.key)
  const goBack = useCallback(() => {
    if (canGoBack) navigate(-1)
    else navigate('/jobs?tab=stages')
  }, [canGoBack, navigate])
  const { jobs, jobsListLoading, jobsListError, runFetchJobs } = useJobsListCache()

  const onApplied = useCallback(() => {
    void runFetchJobs(null)
  }, [runFetchJobs])

  useEffect(() => {
    if (authLoading) return
    if (!user?.id) return
    void runFetchJobs(null)
  }, [authLoading, user?.id, runFetchJobs])

  /** v2.4325: `?check=<deposit id>` — the notices and the Dashboard card open a returned check's case. */
  const initialDepositId = useMemo(() => new URLSearchParams(location.search).get('check'), [location.search])

  const bankPaymentsModalBilledRows = useMemo(
    () => buildJobsStagesBoardLists(jobs, '').billedRows,
    [jobs],
  )

  if (authLoading) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>Loading…</div>
    )
  }

  if (!user) {
    return <Navigate to="/sign-in" replace />
  }

  // useAuth resolves `loading` before the users-row role fetch lands, so on a
  // cold load there's a window where user is set but role is still null —
  // bouncing then would redirect EVERY role (dev included) to the dashboard.
  // Wait for the role like ScheduleDispatch does; redirect only a known-
  // disallowed role.
  if (authRole == null) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>Loading…</div>
    )
  }

  if (!canRoleSeeArBankUnallocatedOrgNudge(authRole)) {
    return <Navigate to="/dashboard" replace />
  }

  return (
    // v2.6131: a flex item in Layout's column with auto side margins is sized by its content, so the page drew
    // narrower than the screen when its lines were short and moved as each load landed (v2.6117, Job Parts
    // Tally). Pin it to its container like `.pageWrap` (v2.1003); border-box is global, so the max width
    // is already the outer width and stays.
    <div style={{ padding: '1rem', maxWidth: 1200, margin: '0 auto', width: '100%', minWidth: 0, boxSizing: 'border-box' }}>
      <div
        style={{
          marginBottom: '1rem',
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          onClick={goBack}
          style={{
            padding: '0.35rem 0.75rem',
            fontSize: '0.875rem',
            border: '1px solid var(--border-strong)',
            background: 'var(--surface)',
            borderRadius: 4,
            cursor: 'pointer',
          }}
        >
          {canGoBack ? '← Back' : 'Back to Jobs'}
        </button>
        <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 600 }}>Accounts Receivable</h1>
        <span style={{ marginLeft: 'auto', display: 'inline-flex', flexWrap: 'wrap', gap: '0.75rem', fontSize: '0.875rem' }}>
          {canGoBack ? (
            <Link to="/jobs?tab=stages" style={{ color: 'var(--text-link)' }}>
              Jobs
            </Link>
          ) : null}
          {/* v2.6836: work paid with something other than money has its own list (punch list #301). */}
           {canOpenBillsSent(authRole) ? <Link to={BILLS_SENT_PATH} style={{ color: 'var(--text-link)' }}>Bills sent</Link> : null}
          <Link to="/in-kind" style={{ color: 'var(--text-link)' }}>
            In kind
          </Link>
          <Link to="/dashboard" style={{ color: 'var(--text-link)' }}>
            Dashboard
          </Link>
        </span>
      </div>
      {jobsListError ? <p style={{ color: 'var(--text-red-700)', marginBottom: '1rem' }}>{jobsListError}</p> : null}
      <BankPaymentsModal
        open
        onClose={goBack}
        authUserId={user.id}
        authRole={authRole}
        billedRows={bankPaymentsModalBilledRows}
        billedTargetsLoading={jobsListLoading && bankPaymentsModalBilledRows.length === 0}
        onApplied={onApplied}
        initialDepositId={initialDepositId}
        onOpenEditJob={(jobId) =>
          jobFormModal?.openEditJob(jobId, { onSaved: () => void runFetchJobs(null) })
        }
      />
    </div>
  )
}
