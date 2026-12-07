/**
 * The day's list of bids in a window, with one press that keeps it. Two doors open it: *Done for the day* after a
 * break (punch list #473, `DoneForTheDayBidDay`) and the Job Mode header's count (punch list #469,
 * `JobModeBidsPress`). Each hands in its own words and its own read of the day. The list is the clock out's own
 * (`ClockOutBidDay`), and the save is `save_my_bid_day`.
 *
 * The window takes the cursor when it opens and gives it back to where it was when it closes.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import ClockOutBidDay from './ClockOutBidDay'
import type { BidDayPick, ClockOutBidDay as BidDay } from '../../hooks/useClockOutBidDay'
import { useToastContext } from '../../contexts/ToastContext'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { bidDayHasListToKeep } from '../../lib/clock/bidDay'
import { saveMyBidDay } from '../../lib/clock/bidDayIo'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { formatErrorMessage } from '../../utils/errorHandling'

const GREEN = '#15803d'
const btn: CSSProperties = {
  minHeight: 44,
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

export type BidDayKeepWindowWords = {
  title: string
  lead: string
  officeWords: string
  closeLabel: string
  keepingLabel: string
  keepLabel: (kept: number) => string
  keptToast: (kept: number) => string
  notKeptLead: string
  /** A last quiet line, or '' for none. */
  later: string
}

type Props = {
  words: BidDayKeepWindowWords
  bidDay: BidDay
  boardPicks: readonly BidDayPick[]
  /** Words drawn in place of the list while there is no list to draw: the day being read, or not read. */
  inPlaceOfList?: string | null
  /** The window's own test id; its two presses take `-keep` and `-close` after it. */
  testId: string
  /** The list was kept, with how many bids. The window closes after it. */
  onKept?: (kept: number) => void
  onClose: () => void
}

export function BidDayKeepWindow({ words, bidDay, boardPicks, inPlaceOfList = null, testId, onKept, onClose }: Props) {
  const { showToast } = useToastContext()
  const [saving, setSaving] = useState(false)
  const hasList = !inPlaceOfList
  // A list with every bid taken off is still a list to keep (finding 1023).
  const canKeep = hasList && bidDayHasListToKeep(bidDay.list) && !saving

  // The cursor goes into the window, and back to the press that opened it.
  const windowRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    windowRef.current?.focus()
    return () => {
      if (before && before.isConnected) before.focus()
    }
  }, [])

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
      showToast(words.keptToast(kept), 'success')
      onKept?.(kept)
      onClose()
    } catch (e) {
      // The window stays: the person can press again, or close it and keep the list later.
      showToast(`${words.notKeptLead}: ${formatErrorMessage(e, 'the save did not go through')}`, 'error')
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
        ref={windowRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={words.title}
        data-testid={testId}
        style={{ width: 'min(560px, 100%)', background: 'var(--surface)', color: 'var(--text-strong)', border: '1px solid var(--border)', borderRadius: 12, padding: '1rem', display: 'grid', gap: '0.6rem', boxShadow: '0 12px 32px rgba(0,0,0,0.25)', outline: 'none' }}
      >
        <h2 style={{ margin: 0, fontSize: '1.05rem' }}>{words.title}</h2>
        <p style={{ margin: 0, fontSize: '0.875rem' }}>{words.lead}</p>
        {hasList ? (
          <ClockOutBidDay
            list={bidDay.list}
            board={bidDay.board}
            disabled={saving}
            onToggle={bidDay.toggle}
            onSay={bidDay.say}
            onAddFromBoard={(bidId) => {
              const pick = boardPicks.find((b) => b.id === bidId)
              if (pick) bidDay.add(pick)
            }}
          />
        ) : (
          <p role="status" style={{ ...muted, fontSize: '0.875rem' }}>
            {inPlaceOfList}
          </p>
        )}
        <p style={muted}>{words.officeWords}</p>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            disabled={!canKeep}
            onClick={() => void keep()}
            style={{ ...btn, background: canKeep ? GREEN : DEAD_PRESS_FILL, borderColor: canKeep ? GREEN : DEAD_PRESS_FILL, color: canKeep ? '#ffffff' : DEAD_PRESS_TEXT, cursor: canKeep ? 'pointer' : 'default' }}
            data-testid={`${testId}-keep`}
          >
            {saving ? words.keepingLabel : words.keepLabel(hasList ? bidDay.list.keptCount : 0)}
          </button>
          <button type="button" disabled={saving} onClick={onClose} style={btn} data-testid={`${testId}-close`}>
            {words.closeLabel}
          </button>
        </div>
        {words.later ? <p style={muted}>{words.later}</p> : null}
      </div>
    </div>,
    document.body,
  )
}
