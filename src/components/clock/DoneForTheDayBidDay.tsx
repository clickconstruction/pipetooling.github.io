/**
 * The day's list of bids at *Done for the day* (punch list #473, step 4). The break is already over when this is
 * asked: the bar ends it first. This reads the person's day and, where the day holds a bid, draws the clock out's
 * list in a window with one press that keeps it. A day with no bid (an estimator's too, finding 866), a read that
 * fails and a window closed unkept all end the ask with nothing drawn. The rule and the words are
 * `lib/clock/doneForTheDay.ts`; the list itself is the clock out's own (`ClockOutBidDay`, `useClockOutBidDay`).
 */
import { useEffect, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import ClockOutBidDay from './ClockOutBidDay'
import { useClockOutBidDay, type BidDayPick, type ClockOutBidDay as BidDay } from '../../hooks/useClockOutBidDay'
import { useToastContext } from '../../contexts/ToastContext'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { saveMyBidDay } from '../../lib/clock/bidDayIo'
import {
  DONE_LIST_CLOSE_LABEL,
  DONE_LIST_KEEPING_LABEL,
  DONE_LIST_LEAD,
  DONE_LIST_NOT_KEPT_LEAD,
  DONE_LIST_OFFICE_WORDS,
  DONE_LIST_TITLE,
  doneListKeepLabel,
  doneListKeptToast,
  doneListLaterWords,
  doneListStep,
} from '../../lib/clock/doneForTheDay'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { fetchWorkingBoardClockBidPicks } from '../../lib/fetchWorkingBoardClockBidPicks'
import type { LedgerPrefixMap } from '../../lib/ledgerDisplayPrefixes'
import { formatErrorMessage } from '../../utils/errorHandling'

const GREEN = '#15803d'
const btn: CSSProperties = {
  minHeight: 40,
  padding: '0 0.85rem',
  borderRadius: 8,
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'var(--border-strong)',
  background: 'var(--surface)',
  color: 'var(--text-strong)',
  fontFamily: 'inherit',
  fontSize: '0.875rem',
  fontWeight: 600,
  cursor: 'pointer',
}
const muted: CSSProperties = { margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }

type Props = {
  userId: string
  role: string | null | undefined
  /** The clock bar's own, so the list names a bid as the bar does. */
  prefixMap: LedgerPrefixMap
  /** *Done for the day* was pressed. The day is read while this is true. */
  asked: boolean
  /** The ask is over: the list was kept, the window was closed, or there was nothing to draw. */
  onClose: () => void
}

export function DoneForTheDayBidDay({ userId, role, prefixMap, asked, onClose }: Props) {
  const [boardPicks, setBoardPicks] = useState<BidDayPick[]>([])
  const bidDay = useClockOutBidDay({ open: asked, userId: asked ? userId : null, role, prefixMap, boardPicks })

  useEffect(() => {
    if (!asked) return
    let stale = false
    void fetchWorkingBoardClockBidPicks(userId)
      .then((picks) => {
        if (!stale) setBoardPicks(picks)
      })
      .catch(() => {
        /* no chips from the board: the list itself still draws */
      })
    return () => {
      stale = true
    }
  }, [asked, userId])

  const step = doneListStep({ asked, failed: bidDay.failed, read: bidDay.workDate !== '', empty: bidDay.list.empty })

  // Nothing to draw: the day could not be read, or it holds no bid. The day is ended already, so the ask just ends.
  useEffect(() => {
    if (step === 'none') onClose()
  }, [step, onClose])

  if (step !== 'list') return null
  return <DoneListWindow bidDay={bidDay} boardPicks={boardPicks} role={role} onClose={onClose} />
}

function DoneListWindow({ bidDay, boardPicks, role, onClose }: { bidDay: BidDay; boardPicks: BidDayPick[]; role: string | null | undefined; onClose: () => void }) {
  const { showToast } = useToastContext()
  const [saving, setSaving] = useState(false)
  const canKeep = bidDay.list.worked.length > 0 && !saving
  const later = doneListLaterWords(role)

  // Escape closes the window; a window opened over it keeps the press for itself.
  const isTopmost = useModalStackEntry()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !isTopmost()) return
      e.preventDefault()
      e.stopPropagation()
      if (!saving) onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, isTopmost, saving])

  const keep = async () => {
    if (!canKeep) return
    setSaving(true)
    try {
      const kept = await saveMyBidDay(bidDay.workDate, bidDay.entries())
      showToast(doneListKeptToast(kept), 'success')
      onClose()
    } catch (e) {
      // The window stays: the person can press again, or close it and keep the list later.
      showToast(`${DONE_LIST_NOT_KEPT_LEAD}: ${formatErrorMessage(e, 'the save did not go through')}`, 'error')
      setSaving(false)
    }
  }

  return createPortal(
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 720, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: 'calc(4vh + var(--app-top-chrome, 0px)) 0.75rem 4vh', overflowY: 'auto' }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={DONE_LIST_TITLE}
        data-testid="done-for-the-day-bids"
        style={{ width: 'min(560px, 100%)', background: 'var(--surface)', color: 'var(--text-strong)', border: '1px solid var(--border)', borderRadius: 12, padding: '1rem', display: 'grid', gap: '0.6rem', boxShadow: '0 12px 32px rgba(0,0,0,0.25)' }}
      >
        <h2 style={{ margin: 0, fontSize: '1.05rem' }}>{DONE_LIST_TITLE}</h2>
        <p style={{ margin: 0, fontSize: '0.875rem' }}>{DONE_LIST_LEAD}</p>
        <ClockOutBidDay
          list={bidDay.list}
          board={bidDay.board}
          disabled={saving}
          onToggle={bidDay.toggle}
          onAddFromBoard={(bidId) => {
            const pick = boardPicks.find((b) => b.id === bidId)
            if (pick) bidDay.add(pick)
          }}
        />
        <p style={muted}>{DONE_LIST_OFFICE_WORDS}</p>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            disabled={!canKeep}
            onClick={() => void keep()}
            style={{ ...btn, background: canKeep ? GREEN : DEAD_PRESS_FILL, borderColor: canKeep ? GREEN : DEAD_PRESS_FILL, color: canKeep ? '#ffffff' : DEAD_PRESS_TEXT, cursor: canKeep ? 'pointer' : 'default' }}
            data-testid="done-for-the-day-keep"
          >
            {saving ? DONE_LIST_KEEPING_LABEL : doneListKeepLabel(bidDay.list.keptCount)}
          </button>
          <button type="button" disabled={saving} onClick={onClose} style={btn} data-testid="done-for-the-day-close">
            {DONE_LIST_CLOSE_LABEL}
          </button>
        </div>
        {later ? <p style={muted}>{later}</p> : null}
      </div>
    </div>,
    document.body,
  )
}
