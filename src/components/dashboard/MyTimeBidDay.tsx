import { useEffect, useState } from 'react'
import ClockOutBidDay from '../clock/ClockOutBidDay'
import { useAuth } from '../../hooks/useAuth'
import { useClockOutBidDay, type BidDayPick } from '../../hooks/useClockOutBidDay'
import { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import { useToastContext } from '../../contexts/ToastContext'
import { bidDayHasListToKeep, bidDayKeepLabel, bidDayKeptWords, worksOnBids } from '../../lib/clock/bidDay'
import { saveMyBidDay } from '../../lib/clock/bidDayIo'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { fetchWorkingBoardClockBidPicks } from '../../lib/fetchWorkingBoardClockBidPicks'
import { formatErrorMessage } from '../../utils/errorHandling'

/**
 * The bids of today on My Time, for the person (punch list #469, step 3): the list the clock-out sheet draws, with
 * its strip of the day, and one press that keeps it. A salaried estimator has no clock out, so this is where their
 * day's bids are kept. It is closed until pressed, and reads the day when it opens, so the Dashboard makes no read
 * for it on load. Only the person's own section draws it.
 */
export function MyTimeBidDay({ userId }: { userId: string }) {
  const { user: authUser, role } = useAuth()
  const prefixMap = useLedgerPrefixMap()
  const { showToast } = useToastContext()
  const own = authUser?.id === userId
  const [open, setOpen] = useState(false)
  const [boardPicks, setBoardPicks] = useState<BidDayPick[]>([])
  const [saving, setSaving] = useState(false)
  const bidDay = useClockOutBidDay({ open: open && own, userId: own ? userId : null, role, prefixMap, boardPicks })

  useEffect(() => {
    if (!open || !own) return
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
  }, [open, own, userId])

  if (!own || !worksOnBids(role)) return null

  const read = bidDay.workDate !== ''
  // A list with every bid taken off is still a list to keep: the take-off is what is saved (finding 1023).
  const canKeep = read && bidDayHasListToKeep(bidDay.list) && !saving
  const keep = async () => {
    if (!canKeep) return
    setSaving(true)
    try {
      const kept = await saveMyBidDay(bidDay.workDate, bidDay.entries())
      showToast(bidDayKeptWords(kept), 'success')
    } catch (e) {
      showToast(`Your list was not kept: ${formatErrorMessage(e, 'the save did not go through')}`, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ marginTop: '0.75rem', borderTop: '1px solid var(--border)', paddingTop: '0.6rem' }} data-testid="my-time-bid-day">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', color: 'var(--text-link)', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600 }}
      >
        <span aria-hidden>{open ? '▼' : '▶'}</span> Your bids today
      </button>
      {open ? (
        <div style={{ marginTop: '0.5rem' }}>
          {bidDay.failed ? (
            <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }}>Your day could not be read. Close this and open it again.</p>
          ) : !read ? (
            <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }}>Reading your day…</p>
          ) : (
            <>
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
              <div style={{ marginTop: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  disabled={!canKeep}
                  onClick={() => void keep()}
                  style={{
                    border: 'none',
                    borderRadius: 6,
                    padding: '0.4rem 0.8rem',
                    fontFamily: 'inherit',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    cursor: canKeep ? 'pointer' : 'default',
                    background: canKeep ? '#15803d' : DEAD_PRESS_FILL,
                    color: canKeep ? '#ffffff' : DEAD_PRESS_TEXT,
                  }}
                >
                  {saving ? 'Keeping…' : bidDayKeepLabel('Keep my list', bidDay.list)}
                </button>
                <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>The office reads the list you keep beside your hours.</span>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}
