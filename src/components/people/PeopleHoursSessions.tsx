import { useCallback, useState, useMemo } from 'react'
import {
  AssignSessionJobPopover,
  ClockSessionsTable,
  ClockSessionsSection,
  formatClockSessionJobOrBidLabel,
  RejectedClockSessionsSection,
} from '../clock-sessions'
import { CollapsibleSection } from '../CollapsibleSection'
import { approveClockSessions, heldFromApproveResult } from '../../lib/approveClockSessions'
import { describeHeld, typedStampsVersion } from '../../lib/clock/typedHours'
import { useTypedStamps } from '../../hooks/useTypedStamps'
import { useSessionsBidDay, type SessionBidDay } from '../../hooks/useSessionsBidDay'
import { usePressLines } from '../../hooks/usePressLines'
import { PressPlaceLine } from '../clock/PressPlaceLine'
import { bidLabelsSearchText } from '../../lib/clock/bidDayLabels'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { EmptyState, type EmptyStateWords } from '../EmptyState'
import { TypedHoldNote, TypedHoursStamp } from '../clock/TypedHoursStamp'
import { recordHoursApproved } from '../../lib/hoursApprovedTelemetry'
import { useAuth } from '../../hooks/useAuth'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { supabase } from '../../lib/supabase'
import { useToastContext } from '../../contexts/ToastContext'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import type { ClockSessionRow } from '../../types/clockSessions'
import type { LedgerPrefixMap } from '../../lib/ledgerDisplayPrefixes'
import { clockSessionMatchesSearch } from '../../lib/clockSessionSearch'
import { rejectSessionConfirm, sessionPressName } from '../../lib/clock/clockSessionConfirm'
import {
  HOURS_TAB_SECTION_CHEVRON,
  HOURS_TAB_SECTION_SHELL,
  HOURS_TAB_SECTION_TOGGLE_BTN,
  hoursTabSectionHeaderGap,
} from './peopleHoursTabShared'

export interface PeopleHoursSessionsProps {
  open: boolean
  onToggle: () => void
  canAccessPay: boolean
  authUserId: string | undefined
  activeClockSessions: ClockSessionRow[]
  pendingApprovalClockSessions: ClockSessionRow[]
  approvedClockSessions: ClockSessionRow[]
  rejectedClockSessions: ClockSessionRow[]
  /** The search text, owned by the page (`usePeopleHoursData`) so it survives the tab's loading swap. */
  hoursClockSessionsSearch: string
  setHoursClockSessionsSearch: (value: string) => void
  showSalariedWorkdaysHoursButton: boolean
  onOpenSalariedWorkdays: () => void
  prefixMap: LedgerPrefixMap
  openHoursMyTimeFromSession: (session: ClockSessionRow) => void
  setEditClockSession: (session: ClockSessionRow | null) => void
  setError: (message: string | null) => void
  reloadSessions: () => void
  reloadHours: () => void
  rejectedSectionOpen: boolean
  onToggleRejected: () => void
  /**
   * The bids of each day, read by the page (punch list #488): People → Hours reads them once for this list and for
   * the Pending window together. Left out, the list makes the read itself.
   */
  bidDayOf?: (sessionId: string) => SessionBidDay | undefined
}

/** Handed to the hook in place of the lists when the page has made the read: no session, so no read. */
const NO_SESSIONS: ClockSessionRow[] = []

// Empty words (punch list #184, sweep C): each list's own state when nothing is in it.
/** Nobody clocked in is a fact, not a gap: the next lists sit right under it. */
const ON_THE_CLOCK_EMPTY: EmptyStateWords = { main: 'Nobody is on the clock right now.' }
/** Empty is the good state for the approver. */
const PENDING_EMPTY: EmptyStateWords = { main: emptyWords({ kind: 'waiting', who: 'you' }).main }
const APPROVED_EMPTY: EmptyStateWords = { main: 'Nothing is approved yet. Approved sessions land here from Pending sessions.' }

export function PeopleHoursSessions({
  open,
  onToggle,
  canAccessPay,
  authUserId,
  activeClockSessions,
  pendingApprovalClockSessions,
  approvedClockSessions,
  rejectedClockSessions,
  hoursClockSessionsSearch,
  setHoursClockSessionsSearch,
  showSalariedWorkdaysHoursButton,
  onOpenSalariedWorkdays,
  prefixMap,
  openHoursMyTimeFromSession,
  setEditClockSession,
  setError,
  reloadSessions,
  reloadHours,
  rejectedSectionOpen,
  onToggleRejected,
  bidDayOf: bidDayOfPage,
}: PeopleHoursSessionsProps) {
  // The bids of each day as labels (punch list #469): one read for the three lists together, before any search, since
  // a person's whole day says which bid fell in which session. A rejected session keeps its note as it was written.
  // The gap line (punch list #473) reads the same three lists: a day's sessions sit in lists by status.
  const bidDaySessions = useMemo(
    () => [...activeClockSessions, ...pendingApprovalClockSessions, ...approvedClockSessions],
    [activeClockSessions, pendingApprovalClockSessions, approvedClockSessions],
  )
  const bidDayOfOwn = useSessionsBidDay(bidDayOfPage ? NO_SESSIONS : bidDaySessions, prefixMap)
  const bidDayOf = bidDayOfPage ?? bidDayOfOwn
  // Where each clock in was pressed against its job (punch list #504, PR 3): one read for the three lists, drawn
  // under the pins. Nothing is drawn on the viewer's own rows, and a rejected session keeps its row as it was.
  const pressLineOf = usePressLines(bidDaySessions, authUserId, open)
  const renderPressPlace = useCallback(
    (s: ClockSessionRow) => {
      const view = pressLineOf(s.id)
      return view ? <PressPlaceLine line={view.line} phone={view.phone} personName={s.users?.name} /> : null
    },
    [pressLineOf],
  )
  const activeClockSessionsFiltered = useMemo(
    () => activeClockSessions.filter((s) => clockSessionMatchesSearch(s, hoursClockSessionsSearch, prefixMap, bidLabelsSearchText(bidDayOf(s.id)?.labels))),
    [activeClockSessions, hoursClockSessionsSearch, prefixMap, bidDayOf],
  )
  const pendingApprovalClockSessionsFiltered = useMemo(
    () =>
      pendingApprovalClockSessions.filter((s) => clockSessionMatchesSearch(s, hoursClockSessionsSearch, prefixMap, bidLabelsSearchText(bidDayOf(s.id)?.labels))),
    [pendingApprovalClockSessions, hoursClockSessionsSearch, prefixMap, bidDayOf],
  )
  const approvedClockSessionsFiltered = useMemo(
    () => approvedClockSessions.filter((s) => clockSessionMatchesSearch(s, hoursClockSessionsSearch, prefixMap, bidLabelsSearchText(bidDayOf(s.id)?.labels))),
    [approvedClockSessions, hoursClockSessionsSearch, prefixMap, bidDayOf],
  )
  const rejectedClockSessionsFiltered = useMemo(
    () => rejectedClockSessions.filter((s) => clockSessionMatchesSearch(s, hoursClockSessionsSearch, prefixMap)),
    [rejectedClockSessions, hoursClockSessionsSearch, prefixMap],
  )
  const hoursClockSessionsSearching = hoursClockSessionsSearch.trim().length > 0
  const noClockSessionsMatchSearch =
    hoursClockSessionsSearching &&
    activeClockSessionsFiltered.length === 0 &&
    pendingApprovalClockSessionsFiltered.length === 0 &&
    approvedClockSessionsFiltered.length === 0 &&
    rejectedClockSessionsFiltered.length === 0
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  const { role: viewerRole } = useAuth()
  // A phone (punch list #523) has no hover: a day of bids says the job behind it under its words.
  const phone = useNarrowViewport640()
  const jobBehind = (job: string | null | undefined, label: string) =>
    phone && job && job !== label ? (
      <span data-job-behind style={{ display: 'block', color: 'var(--text-muted)', whiteSpace: 'pre-line' }}>{job}</span>
    ) : null
  // v2.1654: collapsed by default (the list runs 30+ rows and pushed the grid
  // below the fold); an active session search forces it open so matches are
  // never hidden — same convention as the Users-tab roster search.
  const [pendingSectionOpen, setPendingSectionOpen] = useState(false)
  const pendingSectionEffectiveOpen = pendingSectionOpen || hoursClockSessionsSearching
  // A search with no match offers Clear the search, on every one of the four lists.
  const searchEmpty = emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'sessions', query: hoursClockSessionsSearch }), { onPress: () => setHoursClockSessionsSearch('') })
  // Typed hours (v2.4247): the stamp on each pending row; whoever typed the hours gets no Approve.
  const pendingIds = useMemo(() => pendingApprovalClockSessionsFiltered.map((s) => s.id), [pendingApprovalClockSessionsFiltered])
  const pendingVersion = useMemo(() => typedStampsVersion(pendingApprovalClockSessionsFiltered), [pendingApprovalClockSessionsFiltered])
  const { stamps: typedStamps, reload: reloadTypedStamps } = useTypedStamps(pendingIds, pendingVersion)

  return (
    <section id="people-hours-sessions" data-pay-window style={HOURS_TAB_SECTION_SHELL}>
      {/* The rule makes a press 44 px tall. A short word such as Edit is still 41 px wide, in whichever list draws it. */}
      {phone ? <style>{'#people-hours-sessions button { min-width: 44px; }'}</style> : null}
      <div style={hoursTabSectionHeaderGap(open)}>
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          style={HOURS_TAB_SECTION_TOGGLE_BTN}
        >
          <span aria-hidden style={HOURS_TAB_SECTION_CHEVRON}>{open ? '▼' : '▶'}</span>
          Clock sessions
        </button>
      </div>
      {open ? (
        <>
          <div style={{ marginBottom: '0.75rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
            <input
              type="search"
              value={hoursClockSessionsSearch}
              onChange={(e) => setHoursClockSessionsSearch(e.target.value)}
              placeholder="Search name, notes, job/bid, date…"
              aria-label="Search clock sessions"
              style={{
                flex: '1 1 220px',
                minWidth: 160,
                padding: '0.35rem 0.5rem',
                border: '1px solid var(--border-strong)',
                borderRadius: 4,
                fontSize: '0.875rem',
              }}
            />
            {hoursClockSessionsSearching ? (
              <button
                type="button"
                onClick={() => setHoursClockSessionsSearch('')}
                style={{
                  padding: '0.35rem 0.5rem',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 4,
                  background: 'var(--surface)',
                  cursor: 'pointer',
                  fontSize: '0.875rem',
                }}
              >
                Clear
              </button>
            ) : null}
            {showSalariedWorkdaysHoursButton ? (
              <button
                type="button"
                onClick={onOpenSalariedWorkdays}
                style={{
                  marginLeft: 'auto',
                  padding: '0.35rem 0.65rem',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 4,
                  background: 'var(--bg-subtle)',
                  cursor: 'pointer',
                  fontSize: '0.875rem',
                  fontWeight: 500,
                  color: 'var(--text-700)',
                  flexShrink: 0,
                }}
              >
                Salaried workdays
              </button>
            ) : null}
          </div>
          {noClockSessionsMatchSearch ? (
            <div style={{ marginBottom: '0.75rem' }}>
              <EmptyState compact {...searchEmpty} />
            </div>
          ) : null}
          <div style={{ marginBottom: '0.75rem', border: '1px solid var(--border)', borderRadius: 4, overflow: 'hidden' }}>
            <div style={{ padding: '0.5rem 0.75rem', background: 'var(--bg-subtle)', fontWeight: 600, fontSize: '0.875rem' }}>
              {hoursClockSessionsSearching
                ? `Active clock sessions (${activeClockSessionsFiltered.length} of ${activeClockSessions.length} matching)`
                : `Active clock sessions (${activeClockSessions.length})`}
            </div>
            <ClockSessionsTable
              sessions={activeClockSessionsFiltered}
              showActionsColumn
              locationVariant="full"
              enableDurationColumnSort
              onDurationClick={openHoursMyTimeFromSession}
              empty={hoursClockSessionsSearching ? searchEmpty : ON_THE_CLOCK_EMPTY}
              bidDayOf={bidDayOf}
              gapsAmong={bidDaySessions}
              renderPressPlace={renderPressPlace}
              renderNotesSecondary={(s) => {
                const job = formatClockSessionJobOrBidLabel(s, prefixMap)
                // On the office job a day of bids says Bids in the job's place; the job stays a hover away.
                const label = bidDayOf(s.id)?.jobWords ?? job
                const typedStamp = typedStamps.get(s.id)
                if (!label && !typedStamp) return null
                return (
                  <>
                    {label ? (
                      <span title={(job ?? label).replace(/\n/g, ' ')} style={{ whiteSpace: 'pre-line' }}>
                        {label}
                      </span>
                    ) : null}
                    {label ? jobBehind(job, label) : null}
                    <TypedHoursStamp stamp={typedStamp} size="full" workDate={s.work_date} style={{ display: 'flex', marginTop: label ? '0.2rem' : 0 }} />
                  </>
                )
              }}
              renderJob={() => (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'nowrap', minWidth: 0 }} />
              )}
              renderActions={(s) => {
                const personName = s.users?.name?.trim() ?? 'Unknown'
                return (
                  <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      aria-label={sessionPressName('Edit', s)}
                      onClick={() => {
                        setEditClockSession(s)
                        setError(null)
                      }}
                      style={{ padding: '0.2rem 0.5rem', fontSize: '0.8125rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', cursor: 'pointer' }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      aria-label={sessionPressName('Force clock out', s)}
                      onClick={async () => {
                        if (!(await confirmDialog({ message: `Force clock out ${personName}?`, confirmLabel: 'Force clock out' }))) return
                        const now = new Date().toISOString()
                        const { error } = await supabase.from('clock_sessions').update({ clocked_out_at: now }).eq('id', s.id)
                        if (error) setError(error.message)
                        else {
                          showToast?.('Session clocked out', 'success')
                          reloadSessions()
                        }
                      }}
                      style={{ padding: '0.2rem 0.5rem', fontSize: '0.8125rem', border: '1px solid #dc2626', borderRadius: 4, background: 'var(--bg-red-tint)', color: 'var(--text-red-600)', cursor: 'pointer' }}
                    >
                      Force clock out
                    </button>
                  </div>
                )
              }}
            />
          </div>
          <CollapsibleSection
            title="Pending sessions"
            count={pendingApprovalClockSessions.length}
            headerCountLabel={
              hoursClockSessionsSearching
                ? `${pendingApprovalClockSessionsFiltered.length} of ${pendingApprovalClockSessions.length} matching`
                : undefined
            }
            open={pendingSectionEffectiveOpen}
            onToggle={() => setPendingSectionOpen((v) => !v)}
          >
            <ClockSessionsTable
              sessions={pendingApprovalClockSessionsFiltered}
              showActionsColumn
              locationVariant="full"
              enableDurationColumnSort
              onDurationClick={openHoursMyTimeFromSession}
              empty={hoursClockSessionsSearching ? searchEmpty : PENDING_EMPTY}
              bidDayOf={bidDayOf}
              gapsAmong={bidDaySessions}
              renderPressPlace={renderPressPlace}
              renderNotesSecondary={(s) => {
                const job = formatClockSessionJobOrBidLabel(s, prefixMap)
                const label = bidDayOf(s.id)?.jobWords ?? job
                return label ? (
                  <>
                    <span title={(job ?? label).replace(/\n/g, ' ')} style={{ whiteSpace: 'pre-line' }}>
                      {label}
                    </span>
                    {jobBehind(job, label)}
                  </>
                ) : null
              }}
              renderJob={(s) => (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'nowrap', minWidth: 0 }}>
                  <span style={{ flexShrink: 0 }}>
                    <AssignSessionJobPopover
                      session={s}
                      // Finding 563: the row's other presses say whose session; Assign read alike on every row.
                      triggerName={(words) => sessionPressName(words, s)}
                      onSaved={() => {
                        showToast?.('Job assigned', 'success')
                        reloadSessions()
                      }}
                      onError={(msg) => setError(msg)}
                      dispatchScheduleAssigneeUserId={s.user_id}
                      dispatchScheduleWorkDateYmd={s.work_date}
                    />
                  </span>
                </div>
              )}
              renderActions={(s) => (
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  {typedStamps.get(s.id)?.hold ? (
                    <TypedHoldNote hold={typedStamps.get(s.id)?.hold ?? 'typed'} style={{ maxWidth: '12rem' }} />
                  ) : (
                  <button
                    type="button"
                    aria-label={sessionPressName('Approve', s)}
                    onClick={async () => {
                      const { data, error } = await approveClockSessions([s.id])
                      if (error) { setError(error.message); return }
                      const row = data?.[0]
                      if (row?.error_message) { setError(row.error_message); return }
                      const { heldOwn, heldTyped } = heldFromApproveResult(data)
                      const held = describeHeld(heldOwn, heldTyped)
                      if ((row?.approved_count ?? 0) > 0) recordHoursApproved(authUserId, viewerRole, 'sessions-list', row?.approved_count ?? 0)
                      showToast?.(`Approved ${row?.approved_count ?? 0} session(s)${held ? `. ${held}` : ''}`, held ? 'warning' : 'success')
                      reloadTypedStamps()
                      reloadSessions()
                      reloadHours()
                    }}
                    style={{ padding: '0.2rem 0.5rem', fontSize: '0.8125rem', border: '1px solid #22c55e', borderRadius: 4, background: 'var(--bg-green-tint)', color: 'var(--text-green-800)', cursor: 'pointer' }}
                  >
                    Approve
                  </button>
                  )}
                  <button
                    type="button"
                    aria-label={sessionPressName('Reject', s)}
                    onClick={async () => {
                      if (!(await confirmDialog(rejectSessionConfirm(s)))) return
                      const { error } = await supabase.from('clock_sessions').update({ rejected_at: new Date().toISOString(), rejected_by: authUserId ?? null }).eq('id', s.id)
                      if (error) setError(error.message)
                      else { showToast?.('Session rejected', 'success'); reloadSessions() }
                    }}
                    style={{ padding: '0.2rem 0.5rem', fontSize: '0.8125rem', border: '1px solid #dc2626', borderRadius: 4, background: 'var(--bg-red-tint)', color: 'var(--text-red-600)', cursor: 'pointer' }}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    aria-label={sessionPressName('Edit', s)}
                    onClick={() => {
                      setEditClockSession(s)
                    }}
                    style={{ padding: '0.2rem 0.5rem', fontSize: '0.8125rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', cursor: 'pointer' }}
                  >
                    Edit
                  </button>
                </div>
              )}
            />
          </CollapsibleSection>
          <ClockSessionsSection
            title="Approved Sessions"
            sessions={approvedClockSessionsFiltered}
            enableDurationColumnSort
            onDurationClick={openHoursMyTimeFromSession}
            bidDayOf={bidDayOf}
            gapsAmong={bidDaySessions}
            renderPressPlace={renderPressPlace}
            headerCountLabel={
              hoursClockSessionsSearching
                ? `${approvedClockSessionsFiltered.length} of ${approvedClockSessions.length} matching`
                : undefined
            }
            headerCount={hoursClockSessionsSearching ? undefined : approvedClockSessions.length}
            empty={hoursClockSessionsSearching ? searchEmpty : APPROVED_EMPTY}
            collapsedByDefault
            showActionsColumn
            renderActions={(s) => (
              <button
                type="button"
                aria-label={sessionPressName('Revoke', s)}
                onClick={async () => {
                  if (
                    !(await confirmDialog({
                      message: 'Revoke this session? It will move back to Pending and remove its hours from Hours.',
                      confirmLabel: 'Revoke',
                    }))
                  )
                    return
                  const { data, error } = await supabase.rpc('revoke_clock_sessions', { p_session_ids: [s.id] })
                  if (error) { setError(error.message); return }
                  const result = (data ?? []) as Array<{ revoked_count: number; error_message: string | null }>
                  const row = result[0]
                  if (row?.error_message) { setError(row.error_message); return }
                  showToast?.(`Revoked ${row?.revoked_count ?? 0} session(s)`, 'success')
                  reloadSessions()
                  reloadHours()
                }}
                style={{ padding: '0.2rem 0.5rem', fontSize: '0.8125rem', border: '1px solid #f59e0b', borderRadius: 4, background: 'var(--bg-amber-tint)', color: '#d97706', cursor: 'pointer' }}
              >
                Revoke
              </button>
            )}
          />
          <div id="people-hours-rejected">
            <RejectedClockSessionsSection
              sessions={rejectedClockSessionsFiltered}
              headerCountLabel={
                hoursClockSessionsSearching
                  ? `${rejectedClockSessionsFiltered.length} of ${rejectedClockSessions.length} matching`
                  : undefined
              }
              headerCount={hoursClockSessionsSearching ? undefined : rejectedClockSessions.length}
              empty={hoursClockSessionsSearching ? searchEmpty : undefined}
              onDeleted={() => reloadSessions()}
              onError={(message) => setError(message)}
              canDeleteRejectedSessions={canAccessPay}
              open={rejectedSectionOpen}
              onToggle={onToggleRejected}
              onEdit={(s) => {
                setEditClockSession(s)
              }}
            />
          </div>
        </>
      ) : null}
    </section>
  )
}
