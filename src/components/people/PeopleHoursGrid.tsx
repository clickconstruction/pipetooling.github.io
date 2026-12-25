import { type Dispatch, type RefObject, type SetStateAction, useEffect, useMemo, useRef, useState } from 'react'
import { PersonNameDoor } from '../personDesk/PersonNameDoor'
import type { UserRow } from '../../hooks/usePeopleRoster'
import { HOURS_GRID_FIRST_COL_LABEL } from '../../constants/hoursGridFirstCol'
import { decimalToHm, decimalToHms, hmsToDecimal } from '../../lib/people/hoursGridTime'
import { shouldOfferManualHoursSession } from '../../lib/people/shouldOfferManualHoursSession'
import { formatDaySheetDayLabel, hoursGridCellStatus } from '../../lib/people/hoursGridDaySheet'
import {
  type HoursGridLiveByCell,
  hoursGridLiveCellKey,
  hoursGridLiveCellView,
  leftOpenDayChipLabel,
  leftOpenDayChipTitle,
  liveCellAddedHours,
  liveDayChipLabel,
  liveDayChipTitle,
  liveTotalSubLabel,
  liveTotalTitle,
  summarizeHoursGridLiveDays,
} from '../../lib/people/hoursGridLiveByCell'
import { pendingCellChipAriaLabel, pendingCellChipTitle } from '../../lib/people/hoursGridPendingChipCopy'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { useIntervalNowMs } from '../../hooks/useIntervalNowMs'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { PeopleHoursGridLiveBox } from './PeopleHoursGridLiveBox'
import { TYPED_PENCIL } from '../clock/TypedHoursStamp'
import { PeopleHoursGridBidStrip } from './PeopleHoursGridBidStrip'
import { bidWeekCount, bidWeekTitle, bidWeekWords, type BidDayStrip } from '../../lib/clock/bidDayStrip'
import {
  type PeopleHoursPendingByCellMap,
  type PeopleHoursPendingCellEntry,
  pendingByCellKey,
  personPendingExcessHours,
  workDateHasAnyPendingExcess,
} from '../../lib/peopleHoursPendingByCell'

type PendingCellPopover = { anchorEl: HTMLElement; entry: PeopleHoursPendingCellEntry } | null

/** How often a green box and the totals it feeds read the clock again. They show whole minutes. */
const LIVE_TICK_MS = 30_000
/** A total with running time in it: green, to the minute, so it reads apart from a settled one. */
const RUNNING_TOTAL_STYLE = { color: 'var(--text-green-700)', fontVariantNumeric: 'tabular-nums' } as const

export interface PeopleHoursGridProps {
  hoursTableScrollRef: RefObject<HTMLDivElement>
  hoursGridFirstColW: number
  hoursDays: string[]
  showPeopleForHours: string[]
  peopleHoursPendingByCellMap: PeopleHoursPendingByCellMap
  /** Pending sessions someone typed hours onto, still waiting on a second look (v2.4247): the cell's badge wears a pencil. */
  typedPendingSessionIds?: ReadonlySet<string>
  /** Approved clock hours on a cell (v2.4263): a typed 0 there is a stop, not a write. */
  approvedClockHoursForCell?: (personName: string, workDate: string) => number
  /** The stop: the day has clocked hours a typed 0 would take out of pay without touching the clock. */
  onTypedOverClockHours?: (personName: string, workDate: string, clockHours: number) => void
  /** Who is on the clock, cell by cell (punch list #446): that cell is a green press that opens My Time, never a field, and the head says "+N on the clock". */
  liveByCell: HoursGridLiveByCell
  /** My Time is open over the grid. When it closes, focus goes back to the green box that opened it. */
  myTimeOpen?: boolean
  jobHighlightPeople: Set<string>
  jobHighlightCells: Set<string>
  hoursFlashWorkDate: string | null
  hoursFlashPersonName: string | null
  hoursDaysCorrect: Set<string>
  users: UserRow[]
  canEditCrewJobs: boolean
  canAccessHours: boolean
  canAccessPay: boolean
  hasUnassignedCorrectDays: (personName: string) => boolean
  canEditHours: (personName: string) => boolean
  isCorrectDayMissingJob: (personName: string, workDate: string) => boolean
  getHoursGridDisplayHours: (personName: string, workDate: string) => number
  moveHoursRow: (personName: string, direction: 'up' | 'down') => void
  setHoursUnassignedModal: (value: { personName: string }) => void
  setHoursDayAuditModal: (value: { personName: string; workDate: string }) => void
  openHoursMyTimeForGridCell: (personName: string, workDate: string) => void
  setPendingCellPopover: Dispatch<SetStateAction<PendingCellPopover>>
  toggleHoursDayCorrect: (workDate: string) => void
  saveHours: (personName: string, workDate: string, hours: number) => void | Promise<void>
  openManualHoursDraftFromBlur: (personName: string, workDate: string, hoursDecimal: number) => void
  /**
   * A day's bids as a strip in its cell (punch list #488): one block a kept bid, and a muted count in the week's
   * total. Undefined for a day whose list was not kept, which draws as it always has. Left out, no cell has a strip.
   */
  bidStripForCell?: (personName: string, workDate: string) => BidDayStrip | undefined
}

/** Hours grid table: per-person daily-hours matrix with inline cell editing, pending badges, job
 * highlighting, flash, and the totals/Correct footer. Owns the local cell-edit state; reads shared
 * hours/cost data and helpers via props. */
export function PeopleHoursGrid({
  hoursTableScrollRef,
  hoursGridFirstColW,
  hoursDays,
  showPeopleForHours,
  peopleHoursPendingByCellMap,
  liveByCell,
  myTimeOpen,
  jobHighlightPeople,
  jobHighlightCells,
  hoursFlashWorkDate,
  hoursFlashPersonName,
  hoursDaysCorrect,
  typedPendingSessionIds,
  approvedClockHoursForCell,
  onTypedOverClockHours,
  users,
  canEditCrewJobs,
  canAccessHours,
  canAccessPay,
  hasUnassignedCorrectDays,
  canEditHours,
  isCorrectDayMissingJob,
  getHoursGridDisplayHours,
  moveHoursRow,
  setHoursUnassignedModal,
  setHoursDayAuditModal,
  openHoursMyTimeForGridCell,
  setPendingCellPopover,
  toggleHoursDayCorrect,
  saveHours,
  openManualHoursDraftFromBlur,
  bidStripForCell,
}: PeopleHoursGridProps) {
  // The strip whose words are showing, by person and day. One at a time.
  const [bidWordsCell, setBidWordsCell] = useState<string | null>(null)
  const [editingHoursCell, setEditingHoursCell] = useState<{ personName: string; workDate: string } | null>(null)
  const [editingHoursValue, setEditingHoursValue] = useState('')
  // Escape routes through blur (the single commit path) but must not commit; a ref, not
  // state, because blur fires synchronously after the keydown that sets it.
  const cancelNextCommitRef = useRef(false)
  // v2.1655 mobile day sheet: below 640px the cell is ONE tap target and its
  // actions (hours edit, pending approve, My Time, day audit) live in a bottom
  // sheet — the 72px input, !N badge, and 24px corner are unhittable on phones.
  const isNarrow = useNarrowViewport640()
  const [daySheetCell, setDaySheetCell] = useState<{ personName: string; workDate: string } | null>(null)
  const [daySheetHoursValue, setDaySheetHoursValue] = useState('')
  // Punch list #446: a person still on the clock. The clock is read again on a slow tick, since
  // the boxes and the totals show whole minutes.
  const nowMs = useIntervalNowMs(LIVE_TICK_MS)
  const todayYmd = todayYmdInAppTz(new Date(nowMs))
  const liveByWorkDate = useMemo(() => summarizeHoursGridLiveDays(liveByCell, nowMs, todayYmd), [liveByCell, nowMs, todayYmd])
  /** Running time a cell adds to the totals: none for a salaried day or a session left open. */
  const liveAddedHours = (personName: string, workDate: string) =>
    liveByCell.size === 0
      ? 0
      : liveCellAddedHours(liveByCell.get(hoursGridLiveCellKey(personName, workDate)), { nowMs, todayYmd, salaryOnly: !canEditHours(personName) })
  // The keyboard carries on from the box that was pressed once My Time closes.
  const lastLivePressRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (myTimeOpen) return
    const el = lastLivePressRef.current
    lastLivePressRef.current = null
    if (el && document.contains(el)) el.focus()
  }, [myTimeOpen])

  return (
    <div ref={hoursTableScrollRef} data-pay-window style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 4 }}>
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem', tableLayout: 'fixed' }}>
      <colgroup>
        <col style={{ width: hoursGridFirstColW }} />
        {/* 88 = the 72px cell input + 0.5rem td padding per side; narrower and the input
            overflows the fixed-layout cell, so highlight rings render offset to the left. */}
        {hoursDays.map((d) => (
          <col key={d} style={{ width: 88 }} />
        ))}
        <col style={{ width: 90 }} />
        <col style={{ width: 90 }} />
      </colgroup>
      <thead style={{ background: 'var(--bg-subtle)' }}>
        <tr>
          <th
            style={{
              padding: '0.5rem 0.75rem',
              textAlign: 'left',
              borderBottom: '1px solid var(--border)',
              position: 'sticky',
              left: 0,
              zIndex: 3,
              background: 'var(--bg-subtle)',
              boxShadow: '4px 0 8px -4px rgba(0, 0, 0, 0.08)',
              maxWidth: hoursGridFirstColW,
              minWidth: 0,
              whiteSpace: 'normal',
              wordBreak: 'break-word',
            }}
          >
            Person
          </th>
          {hoursDays.map((d) => {
            const dayHasPending = workDateHasAnyPendingExcess(peopleHoursPendingByCellMap, d)
            const liveDay = liveByWorkDate.get(d)
            return (
              <th
                key={d}
                id={`people-hours-col-${d}`}
                style={{
                  padding: '0.5rem 0.5rem',
                  textAlign: 'right',
                  borderBottom: '1px solid var(--border)',
                  ...(hoursFlashWorkDate === d
                    ? { backgroundColor: 'var(--bg-amber-100)', boxShadow: 'inset 0 0 0 2px rgba(245, 158, 11, 0.65)' }
                    : {}),
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    justifyContent: 'flex-end',
                  }}
                >
                  {new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'numeric', day: 'numeric' })}
                  {dayHasPending ? (
                    <span
                      aria-label="Some people have pending hours on this day not yet in payroll"
                      title="Some people have pending hours on this day not yet in payroll"
                      style={{
                        display: 'inline-block',
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        background: '#f59e0b',
                        boxShadow: '0 0 0 1px rgba(146,64,14,0.35)',
                      }}
                    />
                  ) : null}
                </span>
                {liveDay && liveDay.leftOpen > 0 ? (
                  <span
                    title={leftOpenDayChipTitle(liveDay)}
                    aria-label={leftOpenDayChipTitle(liveDay)}
                    style={{
                      display: 'block',
                      marginTop: 2,
                      fontSize: '0.65rem',
                      fontWeight: 600,
                      lineHeight: 1.2,
                      color: 'var(--text-amber-800)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {leftOpenDayChipLabel(liveDay)}
                  </span>
                ) : null}
                {liveDay && liveDay.people > 0 ? (
                  <span
                    title={liveDayChipTitle(liveDay)}
                    aria-label={liveDayChipTitle(liveDay)}
                    style={{
                      display: 'block',
                      marginTop: 2,
                      fontSize: '0.65rem',
                      fontWeight: 600,
                      lineHeight: 1.2,
                      color: 'var(--text-green-700)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {liveDayChipLabel(liveDay)}
                  </span>
                ) : null}
              </th>
            )
          })}
          <th style={{ padding: '0.5rem 0.5rem', textAlign: 'right', borderBottom: '1px solid var(--border)' }}>HH:MM:SS</th>
          <th style={{ padding: '0.5rem 0.5rem', textAlign: 'right', borderBottom: '1px solid var(--border)' }}>Decimal</th>
        </tr>
      </thead>
      <tbody>
        {showPeopleForHours.map((personName, idx) => {
          const isUnassigned = hasUnassignedCorrectDays(personName)
          const isClickable = isUnassigned && canEditCrewJobs
          return (
            <tr
              key={personName}
              data-hours-person={personName}
              style={{
                borderBottom: '1px solid var(--border)',
                ...(isClickable && { cursor: 'pointer' }),
                ...(jobHighlightPeople.has(personName)
                  ? { backgroundColor: 'var(--bg-blue-tint)' }
                  : {}),
                ...(hoursFlashPersonName === personName
                  ? {
                      backgroundColor: 'var(--bg-amber-tint)',
                      boxShadow: 'inset 0 0 0 1px rgba(245, 158, 11, 0.45)',
                    }
                  : {}),
              }}
              onClick={isClickable ? () => setHoursUnassignedModal({ personName }) : undefined}
              role={isClickable ? 'button' : undefined}
              tabIndex={isClickable ? 0 : undefined}
              onKeyDown={isClickable ? (e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  setHoursUnassignedModal({ personName })
                }
              } : undefined}
            >
              <td
                style={{
                  padding: '0.5rem 0.75rem',
                  position: 'sticky',
                  left: 0,
                  zIndex: 2,
                  // Opaque theme tokens: the cell is sticky, so translucent washes let scrolled
                  // columns bleed through, and literal white hid names entirely in dark mode.
                  background:
                    hoursFlashPersonName === personName
                      ? 'var(--bg-amber-100)'
                      : jobHighlightPeople.has(personName)
                        ? 'var(--bg-blue-200)'
                        : 'var(--surface)',
                  boxShadow: '4px 0 8px -4px rgba(0, 0, 0, 0.08)',
                  maxWidth: hoursGridFirstColW,
                  minWidth: 0,
                  whiteSpace: 'normal',
                  wordBreak: 'break-word',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0 }}>
                  <span style={{ display: 'flex', flexDirection: 'row', gap: 0, marginRight: '0.25rem', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); moveHoursRow(personName, 'up') }}
                      disabled={idx === 0}
                      title="Move up"
                      style={{ padding: '2px 1px', border: 'none', background: 'none', cursor: idx === 0 ? 'not-allowed' : 'pointer', color: idx === 0 ? 'var(--text-faint-300)' : 'var(--text-muted)', lineHeight: 1 }}
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); moveHoursRow(personName, 'down') }}
                      disabled={idx === showPeopleForHours.length - 1}
                      title="Move down"
                      style={{ padding: '2px 1px', border: 'none', background: 'none', cursor: idx === showPeopleForHours.length - 1 ? 'not-allowed' : 'pointer', color: idx === showPeopleForHours.length - 1 ? 'var(--text-faint-300)' : 'var(--text-muted)', lineHeight: 1 }}
                    >
                      ▼
                    </button>
                  </span>
                  <PersonNameDoor name={personName} payName={personName} userId={users.find((x) => (x.name ?? '').trim() === personName.trim())?.id ?? null} style={{ minWidth: 0 }} />
                </div>
              </td>
              {hoursDays.map((d) => {
                const dayLocked = hoursDaysCorrect.has(d)
                const canEdit = canEditHours(personName)
                const missingJob = isCorrectDayMissingJob(personName, d)
                const missingJobTitle = 'Correct day with hours but no job assignment — assign in Crew Jobs / Bids'
                const gridDisplayHrs = getHoursGridDisplayHours(personName, d)
                const hoursRowUser = users.find((x) => (x.name ?? '').trim() === personName.trim())
                // Still on the clock: the whole cell is one press to My Time, so it needs no corner of its own.
                const liveCell = liveByCell.get(hoursGridLiveCellKey(personName, d))
                const showMyTimeCorner = gridDisplayHrs > 0 && !!hoursRowUser?.id && !liveCell
                const pendingEntry = peopleHoursPendingByCellMap.get(pendingByCellKey(personName, d))
                const showPendingBadge = !!pendingEntry && (canAccessHours || canAccessPay)
                const pendingHasTyped = !!pendingEntry && !!typedPendingSessionIds && pendingEntry.sessionIds.some((id) => typedPendingSessionIds.has(id))
                const bidStrip = bidStripForCell?.(personName, d)
                const bidStripKey = `${personName}|${d}`
                return (
                  <td
                    key={d}
                    title={missingJob ? missingJobTitle : undefined}
                    style={{
                      padding: '0.35rem 0.5rem',
                      textAlign: canEdit ? 'right' : 'center',
                      ...(showMyTimeCorner || showPendingBadge || bidStrip ? { position: 'relative' } : {}),
                      ...(missingJob && {
                        background: 'var(--bg-red-tint)',
                        boxShadow: 'inset 0 0 0 1px rgba(252, 165, 165, 0.45)',
                        borderRadius: 8,
                      }),
                      ...(jobHighlightCells.has(`${personName}:${d}`) && !missingJob
                        ? {
                            backgroundColor: 'var(--bg-blue-tint)',
                            boxShadow: 'inset 0 0 0 2px rgba(59, 130, 246, 0.25)',
                          }
                        : {}),
                      ...(showPendingBadge && !missingJob
                        ? {
                            backgroundColor: 'var(--bg-amber-tint)',
                            boxShadow: 'inset 0 0 0 1px rgba(245, 158, 11, 0.55)',
                            borderRadius: 8,
                          }
                        : {}),
                      ...(hoursFlashWorkDate === d
                        ? { backgroundColor: 'var(--bg-amber-100)', boxShadow: 'inset 0 0 0 2px rgba(245, 158, 11, 0.65)' }
                        : {}),
                    }}
                  >
                    {liveCell ? (
                      <PeopleHoursGridLiveBox
                        view={hoursGridLiveCellView({ cell: liveCell, settledHours: gridDisplayHrs, salaryOnly: !canEdit, nowMs, todayYmd })}
                        cellKey={hoursGridLiveCellKey(personName, d)}
                        narrow={isNarrow}
                        besideBadge={!isNarrow && showPendingBadge}
                        onOpen={(e) => {
                          lastLivePressRef.current = e.currentTarget
                          openHoursMyTimeForGridCell(personName, d)
                        }}
                      />
                    ) : isNarrow ? (
                      (() => {
                        const status = hoursGridCellStatus({
                          pendingCount: showPendingBadge && pendingEntry ? pendingEntry.count : 0,
                          missingJob,
                        })
                        return (
                          <button
                            type="button"
                            aria-label={`Open day actions for ${personName} on ${d}${bidStrip ? `, ${bidStrip.words}` : ''}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              setDaySheetCell({ personName, workDate: d })
                              setDaySheetHoursValue(decimalToHms(gridDisplayHrs) || '')
                            }}
                            style={{
                              width: '100%',
                              minHeight: 44,
                              padding: '0.2rem 0.1rem',
                              border: 'none',
                              background: 'none',
                              font: 'inherit',
                              cursor: 'pointer',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 1,
                              position: 'relative',
                            }}
                          >
                            <span style={{ color: dayLocked ? 'var(--text-600)' : undefined }}>
                              {decimalToHms(gridDisplayHrs) || '-'}
                            </span>
                            {status.word ? (
                              <span
                                style={{
                                  fontSize: '0.65rem',
                                  fontWeight: 600,
                                  lineHeight: 1,
                                  color: status.tone === 'missing' ? 'var(--text-red-700)' : 'var(--text-amber-800)',
                                }}
                              >
                                {status.word}
                              </span>
                            ) : null}
                            {showMyTimeCorner ? (
                              <span
                                aria-hidden
                                style={{
                                  position: 'absolute',
                                  left: 3,
                                  bottom: 3,
                                  width: 7,
                                  height: 7,
                                  borderRadius: '50%',
                                  background: '#0f766e',
                                }}
                              />
                            ) : null}
                          </button>
                        )
                      })()
                    ) : !canEdit ? (
                      <span style={{ color: 'var(--text-muted)' }}>{decimalToHms(gridDisplayHrs) || '-'}</span>
                    ) : dayLocked ? (
                      canEdit ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setHoursDayAuditModal({ personName, workDate: d })
                          }}
                          title="Day marked Correct — click to view clock sessions and job assignments"
                          style={{
                            // --text-600, not --text-muted: locked values must stay readable in
                            // dark mode while still reading as grayed-out next to editable cells.
                            color: 'var(--text-600)',
                            cursor: 'pointer',
                            width: '100%',
                            textAlign: 'right',
                            padding: '0.15rem 0',
                            border: 'none',
                            background: 'none',
                            font: 'inherit',
                          }}
                        >
                          {decimalToHms(gridDisplayHrs) || '-'}
                        </button>
                      ) : (
                        <span style={{ color: 'var(--text-600)' }} title="Day marked Correct — locked">
                          {decimalToHms(gridDisplayHrs) || '-'}
                        </span>
                      )
                    ) : (
                      <input
                        type="text"
                        inputMode="numeric"
                        value={editingHoursCell?.personName === personName && editingHoursCell?.workDate === d ? editingHoursValue : decimalToHms(gridDisplayHrs)}
                        placeholder="-"
                        onClick={(e) => e.stopPropagation()}
                        onFocus={(e) => {
                          setEditingHoursCell({ personName, workDate: d })
                          setEditingHoursValue(decimalToHms(gridDisplayHrs) || '')
                          e.target.select()
                        }}
                        onChange={(e) => setEditingHoursValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            // Commit via blur so Enter and click-away share one commit path
                            // (session-offer check → My Time modal, or plain save).
                            e.preventDefault()
                            e.currentTarget.blur()
                          } else if (e.key === 'Escape') {
                            e.preventDefault()
                            cancelNextCommitRef.current = true
                            e.currentTarget.blur()
                          }
                        }}
                        onBlur={(e) => {
                          if (cancelNextCommitRef.current) {
                            cancelNextCommitRef.current = false
                            setEditingHoursCell(null)
                            return
                          }
                          // v2.839: commit what is visibly in the box, not the
                          // editingHoursValue state — any staleness there made
                          // the first entry silently save the wrong value.
                          const v = hmsToDecimal(e.currentTarget.value)
                          const shouldOfferManualSession = shouldOfferManualHoursSession({
                            hoursDecimal: v,
                            canAccessHours,
                            canAccessPay,
                            canEditHours: canEditHours(personName),
                            dayIsMarkedCorrect: hoursDaysCorrect.has(d),
                          })
                          const clockHrs = v === 0 && !shouldOfferManualSession ? (approvedClockHoursForCell?.(personName, d) ?? 0) : 0
                          if (shouldOfferManualSession) {
                            openManualHoursDraftFromBlur(personName, d, v)
                          } else if (clockHrs > 0 && onTypedOverClockHours) {
                            onTypedOverClockHours(personName, d, clockHrs)
                          } else {
                            void saveHours(personName, d, v)
                          }
                          setEditingHoursCell(null)
                        }}
                        style={{ width: 72, padding: '0.25rem 0.35rem', border: '1px solid var(--border-strong)', borderRadius: 4, textAlign: 'right' }}
                      />
                    )}
                    {!isNarrow && showMyTimeCorner ? (
                      <div
                        style={{
                          position: 'absolute',
                          left: 0,
                          bottom: 0,
                          width: 24,
                          height: 24,
                          zIndex: 6,
                          pointerEvents: 'none',
                        }}
                      >
                        <button
                          type="button"
                          aria-label={`Open My Time for ${personName} on ${d}`}
                          title="Open My Time for this person and day"
                          onClick={(e) => {
                            e.stopPropagation()
                            openHoursMyTimeForGridCell(personName, d)
                          }}
                          style={{
                            pointerEvents: 'auto',
                            width: '100%',
                            height: '100%',
                            padding: 0,
                            margin: 0,
                            border: 'none',
                            cursor: 'pointer',
                            clipPath: 'polygon(0 100%, 100% 100%, 0 0)',
                            background: '#0f766e',
                            color: '#fff',
                            fontSize: '0.85rem',
                            fontWeight: 700,
                            lineHeight: 1,
                            display: 'flex',
                            alignItems: 'flex-end',
                            justifyContent: 'flex-start',
                            paddingLeft: 3,
                            paddingBottom: 2,
                            fontFamily: 'inherit',
                            boxShadow: '0 0 0 1px rgba(255,255,255,0.35)',
                          }}
                        >
                          {'\u2022'}
                        </button>
                      </div>
                    ) : null}
                    {!isNarrow && showPendingBadge && pendingEntry ? (
                      <button
                        type="button"
                        aria-label={pendingCellChipAriaLabel({ personName, workDate: d, count: pendingEntry.count, diffHours: pendingEntry.diffHours })}
                        title={`${pendingCellChipTitle(pendingEntry)}${pendingHasTyped ? ' · some of it typed by hand, not punched' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          const target = e.currentTarget
                          setPendingCellPopover((prev) => {
                            if (
                              prev &&
                              prev.entry.personName === pendingEntry.personName &&
                              prev.entry.workDate === pendingEntry.workDate
                            ) {
                              return null
                            }
                            return { anchorEl: target, entry: pendingEntry }
                          })
                        }}
                        onMouseDown={(e) => e.stopPropagation()}
                        style={{
                          position: 'absolute',
                          top: 2,
                          right: 2,
                          zIndex: 7,
                          height: 16,
                          padding: '0 5px',
                          border: '1px solid rgba(217,119,6,0.55)',
                          background: '#fbbf24',
                          // Theme-invariant dark-on-amber: the pill background never changes with
                          // the theme, so --text-amber-900 went light-on-amber in dark mode.
                          color: 'var(--text-on-amber-solid)',
                          borderRadius: 9999,
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          lineHeight: 1,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 2,
                          boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                        }}
                      >
                        <span aria-hidden>!</span>
                        {pendingEntry.count}
                        {pendingHasTyped ? <span data-testid="pending-cell-typed" aria-hidden>{TYPED_PENCIL}</span> : null}
                      </button>
                    ) : null}
                    {bidStrip ? (
                      <PeopleHoursGridBidStrip
                        strip={bidStrip}
                        // Clear of the My Time corner: a 24 point triangle on a wide screen, a 7 point dot on a phone.
                        leftInset={showMyTimeCorner ? (isNarrow ? 13 : 26) : 4}
                        picture={isNarrow}
                        open={bidWordsCell === bidStripKey}
                        onToggle={() => setBidWordsCell((prev) => (prev === bidStripKey ? null : bidStripKey))}
                        onClose={() => setBidWordsCell((prev) => (prev === bidStripKey ? null : prev))}
                      />
                    ) : null}
                  </td>
                )
              })}
              {(() => {
                const personPendingHours = personPendingExcessHours(peopleHoursPendingByCellMap, personName)
                const rowSettled = hoursDays.reduce((s, d) => s + getHoursGridDisplayHours(personName, d), 0)
                const rowRunning = hoursDays.reduce((s, d) => s + liveAddedHours(personName, d), 0)
                const rowBids = bidStripForCell ? bidWeekCount(hoursDays.map((d) => bidStripForCell(personName, d))) : 0
                return (
                  <>
                    <td
                      data-hours-row-total={rowRunning > 0 ? 'running' : 'settled'}
                      title={rowRunning > 0 ? liveTotalTitle(rowSettled, rowRunning) : undefined}
                      style={{ padding: '0.35rem 0.5rem', textAlign: 'right', fontWeight: 600 }}
                    >
                      {rowRunning > 0 ? (
                        <>
                          <span style={RUNNING_TOTAL_STYLE}>{decimalToHm(rowSettled + rowRunning)}</span>
                          <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-green-700)', lineHeight: 1.1, marginTop: 1, whiteSpace: 'nowrap' }}>
                            {liveTotalSubLabel(rowRunning)}
                          </div>
                        </>
                      ) : (
                        decimalToHms(rowSettled) || '-'
                      )}
                      {personPendingHours > 0 ? (
                        <div
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            color: 'var(--text-amber-800)',
                            lineHeight: 1.1,
                            marginTop: 1,
                          }}
                          title={`${personPendingHours.toFixed(2)} h on this row are pending and not yet in payroll`}
                        >
                          +{personPendingHours.toFixed(2)} pending
                        </div>
                      ) : null}
                      {rowBids > 0 ? (
                        <div
                          data-hours-row-bids
                          title={bidWeekTitle(rowBids)}
                          style={{ fontSize: '0.7rem', fontWeight: 500, color: 'var(--text-muted)', lineHeight: 1.1, marginTop: 1, whiteSpace: 'nowrap' }}
                        >
                          {bidWeekWords(rowBids)}
                        </div>
                      ) : null}
                    </td>
                    <td style={{ padding: '0.35rem 0.5rem', textAlign: 'right', fontWeight: 600 }}>
                      {rowRunning > 0 ? <span style={RUNNING_TOTAL_STYLE}>{(rowSettled + rowRunning).toFixed(2)}</span> : rowSettled.toFixed(2)}
                    </td>
                  </>
                )
              })()}
            </tr>
          )
        })}
      </tbody>
      <tfoot style={{ background: 'var(--bg-subtle)', fontWeight: 600 }}>
        {(() => {
          const grandTotal = showPeopleForHours.reduce((s, p) => s + hoursDays.reduce((ds, d) => ds + getHoursGridDisplayHours(p, d), 0), 0)
          const dayRunning = (d: string) => showPeopleForHours.reduce((s, p) => s + liveAddedHours(p, d), 0)
          const grandRunning = hoursDays.reduce((s, d) => s + dayRunning(d), 0)
          return (
            <>
              <tr>
                <td
                  style={{
                    padding: '0.5rem 0.75rem',
                    borderTop: '1px solid var(--border)',
                    position: 'sticky',
                    left: 0,
                    zIndex: 2,
                    background: 'var(--bg-subtle)',
                    boxShadow: '4px 0 8px -4px rgba(0, 0, 0, 0.08)',
                  }}
                >
                  {HOURS_GRID_FIRST_COL_LABEL}
                </td>
                {hoursDays.map((d) => {
                  const daySum = showPeopleForHours.reduce((s, p) => s + getHoursGridDisplayHours(p, d), 0)
                  const running = dayRunning(d)
                  return (
                    <td
                      key={d}
                      title={running > 0 ? liveTotalTitle(daySum, running) : undefined}
                      style={{
                        padding: '0.5rem 0.5rem',
                        textAlign: 'center',
                        borderTop: '1px solid var(--border)',
                        ...(hoursFlashWorkDate === d
                          ? { backgroundColor: 'var(--bg-amber-100)', boxShadow: 'inset 0 0 0 2px rgba(245, 158, 11, 0.65)' }
                          : {}),
                      }}
                    >
                      {running > 0 ? <span style={RUNNING_TOTAL_STYLE}>{decimalToHm(daySum + running)}</span> : decimalToHms(daySum) || '-'}
                    </td>
                  )
                })}
                <td
                  title={grandRunning > 0 ? liveTotalTitle(grandTotal, grandRunning) : undefined}
                  style={{ padding: '0.5rem 0.5rem', textAlign: 'center', borderTop: '1px solid var(--border)' }}
                >
                  {grandRunning > 0 ? <span style={RUNNING_TOTAL_STYLE}>{decimalToHm(grandTotal + grandRunning)}</span> : decimalToHms(grandTotal) || '-'}
                </td>
                <td style={{ padding: '0.5rem 0.5rem', textAlign: 'center', borderTop: '1px solid var(--border)' }}>-</td>
              </tr>
              <tr>
                <td
                  style={{
                    padding: '0.5rem 0.75rem',
                    borderTop: '1px solid var(--border)',
                    position: 'sticky',
                    left: 0,
                    zIndex: 2,
                    background: 'var(--bg-subtle)',
                    boxShadow: '4px 0 8px -4px rgba(0, 0, 0, 0.08)',
                  }}
                >
                  Total (Decimal):
                </td>
                {hoursDays.map((d) => {
                  const daySum = showPeopleForHours.reduce((s, p) => s + getHoursGridDisplayHours(p, d), 0)
                  const running = dayRunning(d)
                  return (
                    <td
                      key={d}
                      style={{
                        padding: '0.5rem 0.5rem',
                        textAlign: 'center',
                        borderTop: '1px solid var(--border)',
                        ...(hoursFlashWorkDate === d
                          ? { backgroundColor: 'var(--bg-amber-100)', boxShadow: 'inset 0 0 0 2px rgba(245, 158, 11, 0.65)' }
                          : {}),
                      }}
                    >
                      {running > 0 ? <span style={RUNNING_TOTAL_STYLE}>{(daySum + running).toFixed(2)}</span> : daySum.toFixed(2)}
                    </td>
                  )
                })}
                <td style={{ padding: '0.5rem 0.5rem', textAlign: 'center', borderTop: '1px solid var(--border)' }}>-</td>
                <td style={{ padding: '0.5rem 0.5rem', textAlign: 'center', borderTop: '1px solid var(--border)' }}>
                  {grandRunning > 0 ? <span style={RUNNING_TOTAL_STYLE}>{(grandTotal + grandRunning).toFixed(2)}</span> : grandTotal.toFixed(2)}
                </td>
              </tr>
              <tr>
                <td
                  style={{
                    padding: '0.5rem 0.75rem',
                    borderTop: '1px solid var(--border)',
                    position: 'sticky',
                    left: 0,
                    zIndex: 2,
                    background: 'var(--bg-subtle)',
                    fontWeight: 500,
                    fontSize: '0.8125rem',
                    boxShadow: '4px 0 8px -4px rgba(0, 0, 0, 0.08)',
                  }}
                  title="Mark day as verified to lock from edits"
                >
                  Correct:
                </td>
                {hoursDays.map((d) => {
                  const checked = hoursDaysCorrect.has(d)
                  return (
                    <td
                      key={d}
                      style={{
                        padding: '0.35rem 0.5rem',
                        textAlign: 'center',
                        borderTop: '1px solid var(--border)',
                        ...(hoursFlashWorkDate === d
                          ? { backgroundColor: 'var(--bg-amber-100)', boxShadow: 'inset 0 0 0 2px rgba(245, 158, 11, 0.65)' }
                          : {}),
                      }}
                    >
                      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }} title={checked ? 'Uncheck to allow edits' : 'Check to lock this day'}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleHoursDayCorrect(d)}
                        />
                      </label>
                    </td>
                  )
                })}
                <td colSpan={2} style={{ padding: '0.5rem 0.5rem', borderTop: '1px solid var(--border)' }} />
              </tr>
            </>
          )
        })()}
      </tfoot>
    </table>
    {daySheetCell ? (() => {
      const { personName, workDate } = daySheetCell
      const pendingEntry = peopleHoursPendingByCellMap.get(pendingByCellKey(personName, workDate))
      const showPending = !!pendingEntry && (canAccessHours || canAccessPay)
      const missingJob = isCorrectDayMissingJob(personName, workDate)
      const dayLocked = hoursDaysCorrect.has(workDate)
      const canEdit = canEditHours(personName)
      const sheetUser = users.find((x) => (x.name ?? '').trim() === personName.trim())
      // The person clocked in while this sheet was open: the hours box goes, as it has on the grid.
      const sheetLiveCell = liveByCell.get(hoursGridLiveCellKey(personName, workDate))
      const sheetBidStrip = bidStripForCell?.(personName, workDate)
      const rowBtn = (tone: 'amber' | 'teal' | 'plain'): React.CSSProperties => ({
        width: '100%',
        minHeight: 52,
        textAlign: 'left',
        display: 'flex',
        alignItems: 'center',
        gap: '0.6rem',
        borderRadius: 10,
        padding: '0.5rem 0.75rem',
        marginBottom: '0.5rem',
        cursor: 'pointer',
        font: 'inherit',
        background: tone === 'amber' ? 'var(--bg-amber-tint)' : tone === 'teal' ? 'var(--bg-green-tint)' : 'var(--bg-subtle)',
        border: tone === 'amber' ? '1px solid var(--border-amber)' : tone === 'teal' ? '1px solid #5eead4' : '1px solid var(--border)',
        color: tone === 'amber' ? 'var(--text-amber-800)' : tone === 'teal' ? 'var(--text-green-800)' : 'var(--text-700)',
      })
      const commitSheetHours = () => {
        const v = hmsToDecimal(daySheetHoursValue)
        const offer = shouldOfferManualHoursSession({
          hoursDecimal: v,
          canAccessHours,
          canAccessPay,
          canEditHours: canEdit,
          dayIsMarkedCorrect: dayLocked,
        })
        setDaySheetCell(null)
        const clockHrs = v === 0 && !offer ? (approvedClockHoursForCell?.(personName, workDate) ?? 0) : 0
        if (offer) openManualHoursDraftFromBlur(personName, workDate, v)
        else if (clockHrs > 0 && onTypedOverClockHours) onTypedOverClockHours(personName, workDate, clockHrs)
        else void saveHours(personName, workDate, v)
      }
      return (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDaySheetCell(null)
          }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 740, display: 'flex', alignItems: 'flex-end', paddingTop: 'var(--app-top-chrome, 0px)' }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Day actions for ${personName} on ${workDate}`}
            style={{
              width: '100%',
              background: 'var(--surface)',
              borderRadius: '14px 14px 0 0',
              padding: '0.6rem 1rem calc(1rem + env(safe-area-inset-bottom, 0px))',
              boxShadow: '0 -8px 24px rgba(0,0,0,0.18)',
            }}
          >
            <div aria-hidden style={{ width: 36, height: 4, borderRadius: 999, background: 'var(--border-strong)', margin: '0 auto 0.6rem' }} />
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
              <span style={{ fontSize: '0.9375rem', fontWeight: 600 }}>
                {personName} · {formatDaySheetDayLabel(workDate)}
              </span>
              <button
                type="button"
                onClick={() => setDaySheetCell(null)}
                aria-label="Close"
                style={{ border: 'none', background: 'none', fontSize: '1rem', color: 'var(--text-muted)', cursor: 'pointer', padding: '0.2rem' }}
              >
                ✕
              </button>
            </div>
            {sheetLiveCell ? (
              <div data-testid="day-sheet-on-the-clock" style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-green-700)', marginBottom: '0.75rem' }}>
                {hoursGridLiveCellView({ cell: sheetLiveCell, settledHours: getHoursGridDisplayHours(personName, workDate), salaryOnly: !canEdit, nowMs, todayYmd }).title}
              </div>
            ) : canEdit && !dayLocked ? (
              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <input
                  type="text"
                  inputMode="numeric"
                  value={daySheetHoursValue}
                  onChange={(e) => setDaySheetHoursValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitSheetHours()
                  }}
                  placeholder="-"
                  style={{ flex: 1, minWidth: 0, height: 44, padding: '0 0.6rem', border: '1px solid var(--border-strong)', borderRadius: 8, textAlign: 'right', fontSize: '1rem' }}
                />
                <button
                  type="button"
                  onClick={commitSheetHours}
                  style={{ height: 44, padding: '0 1.1rem', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}
                >
                  Save
                </button>
              </div>
            ) : (
              <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '0.75rem', textAlign: 'right' }}>
                {decimalToHms(getHoursGridDisplayHours(personName, workDate)) || '-'} h
              </div>
            )}
            {sheetBidStrip ? (
              <div data-testid="day-sheet-bids" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.875rem', marginBottom: '0.75rem' }}>
                <b style={{ flex: 'none' }}>{sheetBidStrip.words}</b>
                <span aria-hidden style={{ display: 'flex', gap: 3, height: 8, flex: 1, minWidth: 0, maxWidth: 220 }}>
                  {sheetBidStrip.blocks.map((b) => (
                    <span key={b.bidId} style={{ flex: 1, minWidth: 0, borderRadius: 3, background: b.color }} />
                  ))}
                </span>
              </div>
            ) : null}
            {missingJob ? (
              <div style={{ fontSize: '0.8125rem', color: 'var(--text-red-700)', background: 'var(--bg-red-tint)', border: '1px solid var(--bg-red-200)', borderRadius: 8, padding: '0.45rem 0.7rem', marginBottom: '0.5rem' }}>
                Hours but no job assignment — assign in Crew Jobs / Bids.
              </div>
            ) : null}
            {showPending && pendingEntry ? (
              <button
                type="button"
                onClick={(e) => setPendingCellPopover({ anchorEl: e.currentTarget, entry: pendingEntry })}
                style={rowBtn('amber')}
              >
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600 }}>
                    {pendingEntry.count} pending session{pendingEntry.count === 1 ? '' : 's'} · +{pendingEntry.diffHours.toFixed(2)} h
                  </span>
                  <span style={{ display: 'block', fontSize: '0.75rem' }}>Review and approve</span>
                </span>
                <span aria-hidden>›</span>
              </button>
            ) : null}
            {sheetUser?.id ? (
              <button
                type="button"
                onClick={() => {
                  setDaySheetCell(null)
                  openHoursMyTimeForGridCell(personName, workDate)
                }}
                style={rowBtn('teal')}
              >
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600 }}>Open My Time</span>
                  <span style={{ display: 'block', fontSize: '0.75rem' }}>Sessions, jobs, and the day editor</span>
                </span>
                <span aria-hidden>›</span>
              </button>
            ) : null}
            {dayLocked && canEdit ? (
              <button
                type="button"
                onClick={() => {
                  setDaySheetCell(null)
                  setHoursDayAuditModal({ personName, workDate })
                }}
                style={rowBtn('plain')}
              >
                <span style={{ flex: 1, minWidth: 0, fontSize: '0.875rem' }}>Day marked Correct — view audit</span>
                <span aria-hidden>›</span>
              </button>
            ) : null}
          </div>
        </div>
      )
    })() : null}
    </div>
  )
}
