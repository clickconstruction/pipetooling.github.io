import type { CSSProperties, ReactNode } from 'react'
import { PersonNameDoor } from '../personDesk/PersonNameDoor'
import { EmptyState, type EmptyStateWords } from '../EmptyState'
import { Fragment, useMemo, useState } from 'react'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import { formatClockSessionJobOrBidLabel, type ClockSessionRow } from '../../types/clockSessions'
import type { LedgerPrefixMap } from '../../lib/ledgerDisplayPrefixes'
import { ClockSessionLocationCell } from './ClockSessionLocationCell'
import { SessionBidLabels } from './SessionBidLabels'
import type { SessionBidDay } from '../../hooks/useSessionsBidDay'
import { gapLine, gapPlaces, type GapPlace, type SessionGap } from '../../lib/clock/sessionGaps'
import { ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { APP_CALENDAR_TZ, formatDenverTimeOnly } from '../../utils/dateUtils'

const thStyle = { padding: '0.35rem 0.5rem', textAlign: 'left' as const, borderBottom: '1px solid var(--border)' }
const tdStyle = { padding: '0.35rem 0.5rem' }

type ClockSessionsTableProps = {
  sessions: ClockSessionRow[]
  showActionsColumn?: boolean
  renderActions?: (session: ClockSessionRow) => ReactNode
  renderJob?: (session: ClockSessionRow) => ReactNode
  renderNotesSecondary?: (session: ClockSessionRow) => ReactNode
  renderDuration?: (session: ClockSessionRow) => ReactNode
  locationVariant?: 'compact' | 'full'
  /** What the empty table says, as an `EmptyState` (the words, the press, the tail). */
  empty: EmptyStateWords
  /** People Hours: click Time & location header (or narrow toolbar) to sort by duration, longest first. */
  enableDurationColumnSort?: boolean
  /** People Hours: click bold duration to open My Time day editor for that user/day. */
  onDurationClick?: (session: ClockSessionRow) => void
  /** The bids of the session's day as labels (punch list #469). Where it answers, they stand in place of the raw note. */
  bidDayOf?: (sessionId: string) => SessionBidDay | undefined
  /**
   * Every session the gaps of a day are measured in (punch list #473, step 2). Hours draws a day in lists by status,
   * so one list alone would read a session in another list as time off the clock. Left out, no gap line is drawn.
   */
  gapsAmong?: readonly ClockSessionRow[]
  /**
   * Where the clock in was pressed against the job (punch list #504, PR 3): a green word or an amber line under the
   * pins. The page says which rows get one, and returns nothing for a row that says nothing.
   */
  renderPressPlace?: (session: ClockSessionRow) => ReactNode
}

const NO_GAPS: ReadonlyMap<string, GapPlace> = new Map()

/**
 * The quiet line between two sessions of a person's day: *off the clock 12:00 PM to 12:30 PM · 30 min*. It leads with
 * the person's name where the row on its other side is not the session the gap began at.
 */
/** A time or a length stays on one line, so a narrow card never breaks *1 hr 10 min* in two. */
const gapValue = (text: string) => (
  <WorkedOutValue>
    <span style={{ whiteSpace: 'nowrap' }}>{text}</span>
  </WorkedOutValue>
)
const GAP_VALUES = { from: gapValue, to: gapValue, length: gapValue }

function GapLineWords({ gap, who }: { gap: SessionGap; who?: string }) {
  return (
    <span data-testid="clock-gap-line" style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
      <ValueSentence text={gapLine(gap, who)} values={GAP_VALUES} />
    </span>
  )
}

const gapCardStyle: CSSProperties = { padding: '0.15rem 0.6rem 0.5rem', textAlign: 'center' }

const durationLinkButtonStyle: CSSProperties = {
  margin: 0,
  padding: 0,
  border: 'none',
  background: 'none',
  font: 'inherit',
  fontWeight: 600,
  color: 'var(--text-link)',
  cursor: 'pointer',
  textDecoration: 'underline',
}

/**
 * A session's clock in and clock out, in the company's time zone (finding 884). The gap line beside the row, the
 * presses on it and the clock bar all read the company's clock, so the row does too: on a device in another zone the
 * row's times and the gap line's would read an hour or more apart.
 */
const sessionClockTime = (d: Date): string => formatDenverTimeOnly(d.getTime())

/** Short date + time without seconds, in the company's time zone like the session's own times. */
const accountabilityDateTime = new Intl.DateTimeFormat('en-US', {
  timeZone: APP_CALENDAR_TZ,
  dateStyle: 'short',
  timeStyle: 'short',
})

function formatAccountabilityTimestamp(d: Date): string {
  return accountabilityDateTime.format(d)
}

/** Weekday + MM/DD (en-US), e.g. "Monday 02/22" — for Clock activity / My Team tables. */
export function formatClockActivityWorkDayLabel(workDate: string): string {
  const d = new Date(workDate + 'T12:00:00')
  const weekday = d.toLocaleDateString('en-US', { weekday: 'long' })
  const md = d.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit' })
  return `${weekday} ${md}`
}

/** Elapsed hours from clock-in to clock-out, or to now if still clocked in (same as duration cells). */
export function sessionDecimalHours(s: ClockSessionRow): number {
  const inDate = new Date(s.clocked_in_at)
  const outDate = s.clocked_out_at ? new Date(s.clocked_out_at) : new Date()
  return (outDate.getTime() - inDate.getTime()) / (1000 * 3600)
}

function compareSessionsByDurationDescThenClockInThenId(a: ClockSessionRow, b: ClockSessionRow): number {
  const d = sessionDecimalHours(b) - sessionDecimalHours(a)
  if (d !== 0) return d
  const ta = new Date(b.clocked_in_at).getTime() - new Date(a.clocked_in_at).getTime()
  if (ta !== 0) return ta
  return a.id.localeCompare(b.id)
}

function renderDurationBoldSegment(
  s: ClockSessionRow,
  durationStr: string,
  onDurationClick?: (session: ClockSessionRow) => void,
): ReactNode {
  if (onDurationClick && s.user_id?.trim()) {
    return (
      <button
        type="button"
        style={durationLinkButtonStyle}
        aria-label={`Open My Time editor for ${s.work_date}`}
        onClick={(e) => {
          e.stopPropagation()
          onDurationClick(s)
        }}
      >
        {durationStr}
      </button>
    )
  }
  return <span style={{ fontWeight: 600 }}>{durationStr}</span>
}

function renderDefaultDuration(s: ClockSessionRow, onDurationClick?: (session: ClockSessionRow) => void): ReactNode {
  const hrs = sessionDecimalHours(s)
  const isActive = s.clocked_out_at == null
  const inDate = new Date(s.clocked_in_at)
  const outDate = s.clocked_out_at ? new Date(s.clocked_out_at) : new Date()
  const inStr = sessionClockTime(inDate)
  const outStr = isActive ? '—' : sessionClockTime(outDate)
  const durationStr = `${hrs.toFixed(2)}h`
  return (
    <>
      {inStr} | {outStr} | {renderDurationBoldSegment(s, durationStr, onDurationClick)}
    </>
  )
}

function renderDurationDurationFirstImpl(
  s: ClockSessionRow,
  onDurationClick?: (session: ClockSessionRow) => void,
): ReactNode {
  const hrs = sessionDecimalHours(s)
  const isActive = s.clocked_out_at == null
  const inDate = new Date(s.clocked_in_at)
  const outDate = s.clocked_out_at ? new Date(s.clocked_out_at) : new Date()
  const inStr = sessionClockTime(inDate)
  const outStr = isActive ? '—' : sessionClockTime(outDate)
  const durationStr = `${hrs.toFixed(2)}h`
  return (
    <>
      {renderDurationBoldSegment(s, durationStr, onDurationClick)} | {inStr} | {outStr}
    </>
  )
}

/** Same math as table default; order: duration | clock-in | clock-out (My Team Clock activity). */
export function renderDurationDurationFirst(s: ClockSessionRow): ReactNode {
  return renderDurationDurationFirstImpl(s, undefined)
}

function formatAccountability(s: ClockSessionRow): string {
  if (s.approved_at && s.approved_by_user?.name) {
    const d = new Date(s.approved_at)
    return `Approved by ${s.approved_by_user.name.trim()} at\n${formatAccountabilityTimestamp(d)}`
  }
  if (s.rejected_at && s.rejected_by_user?.name) {
    const d = new Date(s.rejected_at)
    return `Rejected by ${s.rejected_by_user.name.trim()} at\n${formatAccountabilityTimestamp(d)}`
  }
  if (s.revoked_at && s.revoked_by_user?.name) {
    const d = new Date(s.revoked_at)
    return `Revoked by ${s.revoked_by_user.name.trim()} at\n${formatAccountabilityTimestamp(d)}`
  }
  return '—'
}

function hasAccountabilityStatus(s: ClockSessionRow): boolean {
  return (
    !!(s.approved_at && s.approved_by_user?.name) ||
    !!(s.rejected_at && s.rejected_by_user?.name) ||
    !!(s.revoked_at && s.revoked_by_user?.name)
  )
}

/** Notes + optional inline job + secondary line (shared by table cell and mobile card). */
function ClockSessionNotesJobContent({
  s,
  prefixMap,
  renderJob,
  renderNotesSecondary,
  bidDayOf,
}: {
  s: ClockSessionRow
  prefixMap: LedgerPrefixMap
  renderJob?: (session: ClockSessionRow) => ReactNode
  renderNotesSecondary?: (session: ClockSessionRow) => ReactNode
  bidDayOf?: (sessionId: string) => SessionBidDay | undefined
}) {
  const bidDay = bidDayOf?.(s.id)
  const jobLabel = formatClockSessionJobOrBidLabel(s, prefixMap)
  const jobTitle = jobLabel ?? undefined
  // On the office job a day of bids says Bids in the job's place. The job itself stays a hover away.
  const jobDisplay = bidDay?.jobWords ?? jobLabel ?? '—'
  const jobFromRender = renderJob?.(s)
  const jobCellContent = renderJob ? jobFromRender : jobDisplay
  const showInlineJobColumn = !renderJob || jobFromRender != null
  const notesSecondary = renderNotesSecondary?.(s)
  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        {bidDay ? (
          <div style={{ flex: 1, minWidth: 0 }}>
            <SessionBidLabels day={bidDay} personName={s.users?.name ?? null} />
          </div>
        ) : (
          <div style={{ flex: 1, minWidth: 0 }} title={s.notes || undefined}>
            {s.notes || '—'}
          </div>
        )}
        {showInlineJobColumn ? (
          <div
            style={{
              flexShrink: 0,
              ...(renderJob
                ? {}
                : {
                    maxWidth: 220,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap' as const,
                  }),
            }}
            title={renderJob ? undefined : jobTitle}
          >
            {jobCellContent}
          </div>
        ) : null}
      </div>
      {notesSecondary ? (
        <div
          style={{
            marginTop: '0.25rem',
            width: '100%',
            fontSize: '0.8125rem',
            color: 'var(--text-muted)',
            overflowWrap: 'break-word',
            wordBreak: 'break-word',
          }}
        >
          {notesSecondary}
        </div>
      ) : null}
    </>
  )
}

function SessionTimeLocationBlock({
  s,
  renderDuration,
  locationVariant,
  timeWhiteSpace,
  tightGap,
  alignEnd,
  renderPressPlace,
}: {
  s: ClockSessionRow
  renderDuration: (session: ClockSessionRow) => ReactNode
  locationVariant: 'compact' | 'full'
  renderPressPlace?: (session: ClockSessionRow) => ReactNode
  timeWhiteSpace: 'nowrap' | 'normal'
  /** Narrow mobile card only — tighter gap between duration and location lines. */
  tightGap?: boolean
  /** Mobile card header right column — full width + right-align wrapped lines. */
  alignEnd?: boolean
}) {
  const locationGap = tightGap ? '0.15rem' : '0.25rem'
  const endAlign = alignEnd ? { width: '100%', textAlign: 'right' as const } : {}
  const pressPlace = renderPressPlace?.(s)
  return (
    <>
      <div style={{ whiteSpace: timeWhiteSpace, ...endAlign }}>{renderDuration(s)}</div>
      <div
        style={{
          marginTop: locationGap,
          fontSize: '0.8125rem',
          whiteSpace: timeWhiteSpace === 'nowrap' ? 'nowrap' : 'normal',
          ...endAlign,
        }}
      >
        <ClockSessionLocationCell
          clockInLat={s.clock_in_lat}
          clockInLng={s.clock_in_lng}
          clockOutLat={s.clock_out_lat}
          clockOutLng={s.clock_out_lng}
          clockInLocationSource={s.clock_in_location_source}
          clockOutLocationSource={s.clock_out_location_source}
          variant={locationVariant}
        />
      </div>
      {pressPlace ? <div style={{ marginTop: locationGap, fontSize: '0.8125rem', ...endAlign }}>{pressPlace}</div> : null}
    </>
  )
}

function ClockSessionCard({
  s,
  prefixMap,
  renderDuration,
  locationVariant,
  renderJob,
  renderNotesSecondary,
  bidDayOf,
  showActionsColumn,
  renderActions,
  renderPressPlace,
}: {
  s: ClockSessionRow
  prefixMap: LedgerPrefixMap
  renderDuration: (session: ClockSessionRow) => ReactNode
  locationVariant: 'compact' | 'full'
  renderPressPlace?: (session: ClockSessionRow) => ReactNode
  renderJob?: (session: ClockSessionRow) => ReactNode
  renderNotesSecondary?: (session: ClockSessionRow) => ReactNode
  bidDayOf?: (sessionId: string) => SessionBidDay | undefined
  showActionsColumn: boolean
  renderActions?: (session: ClockSessionRow) => ReactNode
}) {
  const personName = s.users?.name?.trim() ?? 'Unknown'
  const showStatusBlock = hasAccountabilityStatus(s)
  return (
    <div
      style={{
        marginBottom: '0.5rem',
        border: '1px solid var(--border)',
        borderRadius: 6,
        overflow: 'hidden',
        background: 'var(--surface)',
      }}
    >
      <div style={{ padding: '0.4rem 0.5rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '0.5rem',
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}><PersonNameDoor name={personName} userId={s.user_id} /></div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--text-700)', marginTop: '0.25rem' }}>
              {formatClockActivityWorkDayLabel(s.work_date)}
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              flex: '0 1 58%',
              maxWidth: '58%',
              minWidth: 0,
              textAlign: 'right',
            }}
          >
            <SessionTimeLocationBlock
              s={s}
              renderDuration={renderDuration}
              locationVariant={locationVariant}
              timeWhiteSpace="normal"
              tightGap
              alignEnd
              renderPressPlace={renderPressPlace}
            />
          </div>
        </div>
      </div>
      <div
        style={{
          padding: '0.5rem',
          borderTop: '1px solid var(--border)',
          background: 'var(--bg-subtle)',
          maxWidth: '100%',
          overflowWrap: 'break-word',
          wordBreak: 'break-word',
        }}
      >
        <ClockSessionNotesJobContent
          s={s}
          prefixMap={prefixMap}
          renderJob={renderJob}
          renderNotesSecondary={renderNotesSecondary}
          bidDayOf={bidDayOf}
        />
        {showStatusBlock ? (
          <div
            style={{
              marginTop: '0.5rem',
              paddingTop: '0.5rem',
              borderTop: '1px solid var(--border)',
              fontSize: '0.8125rem',
              whiteSpace: 'pre-line',
              color: 'var(--text-muted)',
            }}
          >
            {formatAccountability(s)}
          </div>
        ) : null}
        {showActionsColumn ? (
          <div
            style={{
              marginTop: '0.5rem',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'flex-end',
              gap: '0.35rem',
              width: '100%',
              ...(showStatusBlock
                ? {}
                : {
                    paddingTop: '0.5rem',
                    borderTop: '1px solid var(--border)',
                  }),
            }}
          >
            {renderActions?.(s)}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function ClockSessionsTable({
  sessions,
  showActionsColumn = false,
  renderActions,
  renderJob,
  renderNotesSecondary,
  bidDayOf,
  renderDuration: renderDurationProp,
  locationVariant = 'compact',
  empty,
  enableDurationColumnSort = false,
  onDurationClick,
  gapsAmong,
  renderPressPlace,
}: ClockSessionsTableProps) {
  const prefixMap = useLedgerPrefixMap()
  const [durationSortActive, setDurationSortActive] = useState(false)

  const displaySessions = useMemo(() => {
    if (!enableDurationColumnSort || !durationSortActive) return sessions
    return [...sessions].sort(compareSessionsByDurationDescThenClockInThenId)
  }, [sessions, enableDurationColumnSort, durationSortActive])

  // A list sorted by length is in no order of the day, so it draws no gap line.
  const gapAt = useMemo(
    () => (gapsAmong == null || displaySessions !== sessions ? NO_GAPS : gapPlaces(displaySessions, gapsAmong)),
    [gapsAmong, displaySessions, sessions],
  )

  const renderDurationForTable = useMemo(() => {
    if (renderDurationProp != null) return renderDurationProp
    return (s: ClockSessionRow) => renderDefaultDuration(s, onDurationClick)
  }, [renderDurationProp, onDurationClick])

  const renderDurationForNarrow = useMemo(() => {
    if (renderDurationProp != null) return renderDurationProp
    return (s: ClockSessionRow) => renderDurationDurationFirstImpl(s, onDurationClick)
  }, [renderDurationProp, onDurationClick])

  const isNarrow = useNarrowViewport640()

  if (isNarrow) {
    return (
      <div style={{ fontSize: '0.875rem' }}>
        {enableDurationColumnSort && sessions.length > 0 ? (
          <div style={{ marginBottom: '0.5rem' }}>
            <button
              type="button"
              onClick={() => setDurationSortActive((p) => !p)}
              style={{
                padding: '0.25rem 0.5rem',
                fontSize: '0.8125rem',
                border: '1px solid var(--border-strong)',
                borderRadius: 4,
                background: durationSortActive ? 'var(--bg-blue-tint)' : 'var(--surface)',
                cursor: 'pointer',
                color: 'var(--text-700)',
              }}
            >
              {durationSortActive ? 'Default order' : 'Sort by duration (longest first)'}
            </button>
          </div>
        ) : null}
        {sessions.length === 0 ? (
          <div style={{ border: '1px solid var(--border)', borderRadius: 4 }}>
            <EmptyState compact {...empty} />
          </div>
        ) : (
          displaySessions.map((s) => {
            const place = gapAt.get(s.id)
            const line = place ? (
              <div style={gapCardStyle}>
                <GapLineWords gap={place.gap} who={place.between ? undefined : s.users?.name?.trim()} />
              </div>
            ) : null
            return (
              <Fragment key={s.id}>
                {place?.side === 'above' ? line : null}
                <ClockSessionCard
                  s={s}
                  prefixMap={prefixMap}
                  renderDuration={renderDurationForNarrow}
                  locationVariant={locationVariant}
                  renderJob={renderJob}
                  renderNotesSecondary={renderNotesSecondary}
                  bidDayOf={bidDayOf}
                  showActionsColumn={showActionsColumn}
                  renderActions={renderActions}
                  renderPressPlace={renderPressPlace}
                />
                {place?.side === 'below' ? line : null}
              </Fragment>
            )
          })
        )}
      </div>
    )
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: 'max-content', maxWidth: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
        <thead style={{ background: 'var(--bg-muted)' }}>
          <tr>
            <th style={thStyle}>Person</th>
            <th style={thStyle}>Work day</th>
            <th
              style={thStyle}
              aria-sort={enableDurationColumnSort && durationSortActive ? 'descending' : undefined}
            >
              {enableDurationColumnSort ? (
                <button
                  type="button"
                  onClick={() => setDurationSortActive((p) => !p)}
                  title="Toggle sort by session duration (longest first)"
                  style={{
                    margin: 0,
                    padding: 0,
                    border: 'none',
                    background: 'none',
                    font: 'inherit',
                    color: 'inherit',
                    cursor: 'pointer',
                    textAlign: 'left',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                  }}
                >
                  Time & location
                  {durationSortActive ? <span aria-hidden="true">{'\u25bc'}</span> : null}
                </button>
              ) : (
                'Time & location'
              )}
            </th>
            <th style={thStyle} colSpan={2} title="Notes and job or bid assignment">
              Notes &amp; job
            </th>
            <th style={thStyle}>Status</th>
            {showActionsColumn && <th style={thStyle}>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {sessions.length === 0 ? (
            <tr>
              <td colSpan={showActionsColumn ? 7 : 6} style={{ ...tdStyle, padding: 0 }}>
                <EmptyState compact {...empty} />
              </td>
            </tr>
          ) : (
            displaySessions.map((s) => {
              const personName = s.users?.name?.trim() ?? 'Unknown'
              const place = gapAt.get(s.id)
              const line = place ? (
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  <td colSpan={showActionsColumn ? 7 : 6} style={{ ...tdStyle, textAlign: 'center', background: 'var(--bg-subtle)' }}>
                    <GapLineWords gap={place.gap} who={place.between ? undefined : personName} />
                  </td>
                </tr>
              ) : null
              return (
                <Fragment key={s.id}>
                {place?.side === 'above' ? line : null}
                <tr style={{ borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>
                  <td style={tdStyle}><PersonNameDoor name={personName} userId={s.user_id} /></td>
                  <td style={tdStyle}>{formatClockActivityWorkDayLabel(s.work_date)}</td>
                  <td style={tdStyle}>
                    <SessionTimeLocationBlock
                      s={s}
                      renderDuration={renderDurationForTable}
                      locationVariant={locationVariant}
                      timeWhiteSpace="nowrap"
                      renderPressPlace={renderPressPlace}
                    />
                  </td>
                  <td
                    colSpan={2}
                    style={{
                      ...tdStyle,
                      maxWidth: 480,
                      overflowWrap: 'break-word',
                      wordBreak: 'break-word',
                    }}
                  >
                    <ClockSessionNotesJobContent
                      s={s}
                      prefixMap={prefixMap}
                      renderJob={renderJob}
                      renderNotesSecondary={renderNotesSecondary}
                      bidDayOf={bidDayOf}
                    />
                  </td>
                  <td style={{ ...tdStyle, fontSize: '0.8125rem', whiteSpace: 'pre-line', color: 'var(--text-muted)' }}>
                    {formatAccountability(s)}
                  </td>
                  {showActionsColumn && (
                    <td style={tdStyle}>
                      {renderActions?.(s)}
                    </td>
                  )}
                </tr>
                {place?.side === 'below' ? line : null}
                </Fragment>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
