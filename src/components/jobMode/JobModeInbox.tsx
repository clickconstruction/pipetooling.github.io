import { useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useIsMobile } from '../../hooks/useIsMobile'
import { useDashboardBoot } from '../../hooks/useDashboardBoot'
import { getCurrentUserName as getCurrentUserNameById } from '../../lib/getCurrentUserName'
import { DashboardMyInboxCard } from '../dashboard/DashboardMyInboxCard'
import { DashboardPinnedQuickRow } from '../dashboard/DashboardPinnedQuickRow'
import JobModeMyJobs from './JobModeMyJobs'
import JobModeMyRequests from './JobModeMyRequests'

/**
 * Job Mode → Inbox tab: the tech's own inbox only — the Dashboard's My Inbox
 * card plus **My requests** (what they sent to Dispatch and what the office
 * answered; v2.2880), then **My jobs**, every job the person is on with what is
 * new on its notes (punch list #498). It used to mount the Settings push-log component
 * verbatim, which on day one said "No push notifications have been logged"
 * (J2-F4) and never showed a request's outcome.
 */
export default function JobModeInbox() {
  const { user: authUser, role } = useAuth()
  const [hasInbox, setHasInbox] = useState(false)
  const isMobile = useIsMobile()
  const {
    todayChecklist,
    setTodayChecklist,
    setUserError,
    userLoading,
    checklistLoading,
  } = useDashboardBoot({ authUserId: authUser?.id })

  return (
    <div style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h1 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-strong)' }}>
          Inbox
        </h1>
        {authUser?.id && hasInbox ? (
          <nav aria-label="Jump to inbox section" style={{ display: 'flex', gap: 8 }}>
            {(['requests', 'jobs'] as const).map((section) => (
              <button
                key={section}
                type="button"
                aria-controls={'inbox-' + section}
                onClick={() => {
                  const target = document.getElementById('inbox-' + section)
                  target?.scrollIntoView({ block: 'start' })
                  target?.focus({ preventScroll: true })
                }}
                style={{
                  color: 'var(--text-link)', background: 'var(--surface)', border: '1px solid var(--border-strong)',
                  borderRadius: 8, fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600,
                  minHeight: 44, padding: '0 0.625rem', cursor: 'pointer',
                }}
              >
                {section === 'requests' ? 'My requests' : 'My jobs'} <span aria-hidden="true">↓</span>
              </button>
            ))}
          </nav>
        ) : null}
      </header>
      {/* The Dashboard's notification banners (stale tally, AR unallocated, lost-bid
          reasons …) — hidden on the Job Mode Dashboard (hideBanners), shown here instead. */}
      <DashboardPinnedQuickRow
        authUserId={authUser?.id}
        role={role}
        visiblePins={[]}
        quickActionDefs={[]}
        quickButtonsPlacement="top"
        showDashboardQuickButtons={false}
        costMatrixTotal={null}
        billedCount={null}
        billedTotal={null}
        supplyHousesAPTotal={null}
        subLaborDueTotal={null}
        renderModals
        bannersOnly
      />
      <DashboardMyInboxCard
        authUserId={authUser?.id}
        role={role}
        isMobile={isMobile}
        todayChecklist={todayChecklist}
        setTodayChecklist={setTodayChecklist}
        checklistLoading={checklistLoading}
        userLoading={userLoading}
        setUserError={setUserError}
        getCurrentUserName={() => getCurrentUserNameById(authUser?.id)}
        onVisibleChange={setHasInbox}
        loadOnMount
      />
      {authUser?.id ? <JobModeMyRequests userId={authUser.id} /> : null}
      {authUser?.id ? <JobModeMyJobs userId={authUser.id} fieldSeat={role === 'helpers' || role === 'subcontractor'} /> : null}
    </div>
  )
}
