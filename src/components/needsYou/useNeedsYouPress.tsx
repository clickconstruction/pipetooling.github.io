/* eslint-disable react-refresh/only-export-components -- a hook file that lazy-loads one window */
import { lazy, Suspense, useCallback, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { NeedsYouItem } from '../../lib/dashboardNeedsYou'
import { needsYouDoor, needsYouSecondaryDoor, type NeedsYouDoor, type NeedsYouDoorData } from '../../lib/needsYouDoors'
import type { NeedsYouHost } from '../../lib/needsYouSources'
import type { NeedsYouHandles } from '../../hooks/useNeedsYouInputs'
import { TALLY_STALE_MIN_AGE_DAYS } from '../../lib/tallyStaleMinAgeDays'
import { useTestReportModalOptional } from '../../contexts/TestReportModalContext'
import { fetchJobWithDetailsById } from '../../lib/fetchJobWithDetailsById'
import { DashboardStaleTallyStaffFollowUpModal } from '../DashboardStaleTallyStaffFollowUpModal'
import { DashboardLienReleaseQueueModal } from '../dashboard/DashboardLienReleaseQueueModal'
import { DashboardLienWaiversToSignModal } from '../dashboard/DashboardLienWaiversToSignModal'
import { DashboardArDepositsModal } from '../dashboard/DashboardArDepositsModal'
import { useHeldCheckPresses } from '../dashboard/useHeldCheckPresses'
import { LIEN_DESK_PATH } from '../../lib/lien/lienDeskRoute'
import type { HeldCheckDoorAct } from '../../lib/jobs/heldCheck'

// Today's sends (v2.5595): the window behind the Needs you line, loaded when it opens so the hosts' chunks stay as they were.
const JobPapersWaitingWindow = lazy(() => import('../jobs/JobPapersWaitingWindow').then((m) => ({ default: m.JobPapersWaitingWindow })))
const TaggedJobNotesWindow = lazy(() => import('../dashboard/TaggedJobNotesWindow').then((m) => ({ default: m.TaggedJobNotesWindow })))
const TodaysSendsWindow = lazy(() => import('../dashboard/TodaysSendsWindow').then((m) => ({ default: m.TodaysSendsWindow })))
// The statement round (v2.6096, punch list #178): GC Review over the card, loaded when it opens for the same reason.
const GcReviewWindow = lazy(() => import('../dashboard/GcReviewWindow').then((m) => ({ default: m.GcReviewWindow })))
// The owner's weekly review of the assumed line budgets (punch list #234, PR 1c), loaded when it opens.
const LineBudgetsReviewWindow = lazy(() => import('../dashboard/LineBudgetsReviewWindow').then((m) => ({ default: m.LineBudgetsReviewWindow })))
// The Checks card as a window (punch list #437, piece 3), for a line that speaks for more than one check.
const HeldChecksWindow = lazy(() => import('../dashboard/HeldChecksWindow'))

type WindowDoor = Extract<NeedsYouDoor, { kind: 'window' }>

/**
 * One press for both Needs You hosts (v2.5771, punch list #146): `needsYouDoor` says where a
 * line goes, this hook takes it there. An `href` navigates; a `window` opens one of the seven
 * windows this hook mounts over the card (since v2.6096 the statement round's GC Review and a
 * returned check's case in the Accounts receivable window); a `test-report` opens the Test report modal when
 * the host sits under its provider; a `station` is handed to the host (`onStation`), which
 * expands a station on the Quickfill page or scrolls to the Teams Inbox card on the
 * Dashboard, and navigates to the door's `href` when it answers false.
 */
export function useNeedsYouPress({
  host,
  doorData,
  handles,
  renderWindows = true,
  officeEligible,
  onStation,
}: {
  host: NeedsYouHost
  doorData: NeedsYouDoorData
  handles: NeedsYouHandles
  /** False mounts no window (a host that renders twice on one page mounts them once). */
  renderWindows?: boolean
  /** The team-purchases window is the office set's. */
  officeEligible: boolean
  onStation?: (station: Extract<NeedsYouDoor, { kind: 'station' }>['station']) => boolean
}): { onAction: (item: NeedsYouItem) => void; onSecondary: (item: NeedsYouItem, key: string) => void; windows: ReactNode } {
  const navigate = useNavigate()
  const testReportModal = useTestReportModalOptional()
  const [open, setOpen] = useState<WindowDoor | null>(null)
  // A held check (punch list #437, piece 3): the line's presses are the Checks card's own, one copy for both doors.
  const held = handles.heldChecks
  const heldPresses = useHeldCheckPresses({ facts: held.facts })
  const heldCheckPress = useCallback(
    (act: HeldCheckDoorAct) => {
      const line = held.line
      const offer = line?.checkId ? held.view?.offers.find((o) => o.check.id === line.checkId) : undefined
      const said = line?.holdId ? held.view?.said.find((s) => s.hold.id === line.holdId) : undefined
      if (act === 'release') navigate(`${LIEN_DESK_PATH}?payoffs=1`)
      else if (offer && act === 'hold') heldPresses.holdFit(offer)
      else if (offer && (act === 'see' || act === 'choose')) heldPresses.openHold(offer)
      else if (offer && act === 'else') heldPresses.openElse(offer)
      else if (offer && act === 'pair') heldPresses.pairOffer(offer)
      else if (said && act === 'let_go') heldPresses.letGoSaid(said)
      else if (said && act === 'open') heldPresses.openSaid(said)
      else if (said?.hold.mercury_transaction_id && act === 'case') setOpen({ kind: 'window', window: 'returned-check', depositId: said.hold.mercury_transaction_id })
      // Several checks, or a line whose check has gone since it was drawn: the card, where each check has its own presses.
      else setOpen({ kind: 'window', window: 'held-checks' })
    },
    [held, heldPresses, navigate],
  )

  const onAction = useCallback(
    (item: NeedsYouItem) => {
      const door = needsYouDoor(item, doorData, host)
      if (door.kind === 'href') {
        navigate(door.href)
      } else if (door.kind === 'window') {
        setOpen(door)
      } else if (door.kind === 'test-report') {
        if (door.first && testReportModal) {
          const first = door.first
          void (async () => {
            const job = await fetchJobWithDetailsById(first.jobId)
            if (job) testReportModal.openTestReport({ job, reportId: first.reportId, onChanged: () => handles.reloadTestReports() })
            else navigate(door.href)
          })()
        } else {
          navigate(door.href)
        }
      } else if (door.kind === 'station') {
        if (!onStation?.(door.station)) navigate(door.href)
      } else if (door.kind === 'held-check') {
        heldCheckPress(door.act)
      }
    },
    [doorData, handles, heldCheckPress, host, navigate, onStation, testReportModal],
  )

  const onSecondary = useCallback(
    (item: NeedsYouItem, key: string) => {
      const door = needsYouSecondaryDoor(item, key)
      if (!door) return
      if (door.kind === 'href') {
        navigate(door.href)
        return
      }
      if (door.kind === 'held-check') {
        heldCheckPress(door.act)
        return
      }
      const { bulkDelete, bulkHours, claimDev, robotBacklogNudge, robotSilenceNudge } = handles
      const snooze = door.action === 'snooze'
      const nudges = {
        'bulk-delete': () => (snooze ? bulkDelete.snooze24h() : bulkDelete.dismissUntilCountIncreases()),
        'bulk-hours': () => (snooze ? bulkHours.snooze24h() : bulkHours.dismissUntilCountIncreases()),
        'claim-dev': () => (snooze ? claimDev.snooze24h() : claimDev.dismissUntilItHappensAgain()),
        'robot-backlog': () => (snooze ? robotBacklogNudge.snooze24h() : robotBacklogNudge.dismissUntilCountIncreases()),
        'robot-asleep': () => (snooze ? robotSilenceNudge.snooze24h() : robotSilenceNudge.dismissUntilNextRound()),
      } as const
      nudges[door.nudge]()
    },
    [handles, heldCheckPress, navigate],
  )

  const close = () => setOpen(null)
  const windows = renderWindows ? (
    <>
      <DashboardLienReleaseQueueModal open={open?.window === 'lien-unconditional'} onClose={close} rows={handles.lienReleaseQueue} onChanged={handles.refetchLienReleasesOwed} />
      <DashboardLienWaiversToSignModal open={open?.window === 'lien-waivers-to-sign'} onClose={close} rows={handles.lienWaiversToSignRows} onChanged={handles.refetchLienSignatureLanes} />
      {/* The deposits window, and since v2.6096 a returned check's case in it (`initialDepositId`, the page's `?check=`). */}
      <DashboardArDepositsModal
        open={open?.window === 'ar-deposits' || open?.window === 'returned-check'}
        initialDepositId={open?.window === 'returned-check' ? (open.depositId ?? null) : null}
        onClose={() => {
          const was = open?.window
          close()
          void handles.refetchArBankUnallocatedCount()
          if (was === 'returned-check') handles.reloadBankReturned()
        }}
      />
      {open?.window === 'todays-sends' ? (
        <Suspense fallback={null}>
          <TodaysSendsWindow onClose={close} onChanged={() => handles.reloadTodaysSends()} />
        </Suspense>
      ) : null}
      {open?.window === 'job-papers' ? (
        <Suspense fallback={null}>
          <JobPapersWaitingWindow onClose={close} />
        </Suspense>
      ) : null}
      {open?.window === 'tagged-notes' ? (
        <Suspense fallback={null}>
          <TaggedJobNotesWindow onClose={close} />
        </Suspense>
      ) : null}
      {open?.window === 'statement-round' ? (
        <Suspense fallback={null}>
          <GcReviewWindow
            onClose={() => {
              close()
              handles.reloadStatementRound()
            }}
            onChanged={() => handles.reloadStatementRound()}
          />
        </Suspense>
      ) : null}
      {open?.window === 'line-budgets-review' && handles.lineBudgetsReviewRows ? (
        <Suspense fallback={null}>
          <LineBudgetsReviewWindow review={handles.lineBudgetsReviewRows} onClose={close} onChanged={() => handles.reloadLineBudgetsReview()} />
        </Suspense>
      ) : null}
      {heldPresses.window}
      {open?.window === 'held-checks' ? (
        <Suspense fallback={null}>
          <HeldChecksWindow
            todayYmd={held.todayYmd}
            role={doorData.role}
            onClose={close}
            onOpenCase={(depositId) => setOpen({ kind: 'window', window: 'returned-check', depositId })}
            onOpenPayoffs={() => {
              close()
              navigate(`${LIEN_DESK_PATH}?payoffs=1`)
            }}
          />
        </Suspense>
      ) : null}
      {officeEligible ? (
        <DashboardStaleTallyStaffFollowUpModal open={open?.window === 'tally-team'} onClose={close} minAgeDays={TALLY_STALE_MIN_AGE_DAYS} onDataChanged={() => void handles.refetchStaleTallyStaffFollowUp()} />
      ) : null}
    </>
  ) : null

  return { onAction, onSecondary, windows }
}
