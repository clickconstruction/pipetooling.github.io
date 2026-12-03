import { useMemo } from 'react'
import { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import { useAuth } from '../../hooks/useAuth'
import { useSessionsBidDay, type BidDaySession } from '../../hooks/useSessionsBidDay'
import { worksOnBids } from '../../lib/clock/bidDay'
import type { DayEditorSession } from '../../lib/myTimeDayTimeline'
import { SessionBidLabels } from '../clock-sessions/SessionBidLabels'

/**
 * The bids of the day, in the My Time day editor (punch list #469, step 3): above the day's timeline, the same
 * sentence, bar and labels People → Hours draws on a session, read from the list the person kept. A day in two
 * sessions draws one block a session that has bids. The typed note is left to the timeline, which shows it already,
 * and a pressed label has no door to the bid, since leaving the window would drop an edit.
 *
 * Who gets rows back is the table's own rule: the person, a dev, payroll access and the office. On a person's own
 * day the read is made only for the roles that work on bids, so a crew phone makes none.
 */
export function MyTimeDayBids({
  userId,
  editingSelf,
  sessions,
}: {
  userId: string | null
  editingSelf: boolean
  sessions: readonly DayEditorSession[]
}) {
  const { role } = useAuth()
  const prefixMap = useLedgerPrefixMap()
  const ask = !!userId && (!editingSelf || worksOnBids(role))

  // The rows as one string, so a parent that hands over a new list of the same sessions causes no second read.
  const rowsKey = JSON.stringify(
    ask && userId
      ? sessions.map(
          (s): BidDaySession => ({
            id: s.id,
            user_id: userId,
            work_date: s.work_date,
            clocked_in_at: s.clocked_in_at,
            clocked_out_at: s.clocked_out_at,
            // The editor's sessions are read without the rejected and the revoked ones.
            rejected_at: null,
            revoked_at: null,
            notes: s.notes,
            bid_id: s.bid_id,
            job_ledger_id: s.job_ledger_id,
          }),
        )
      : [],
  )
  const rows = useMemo(() => JSON.parse(rowsKey) as BidDaySession[], [rowsKey])

  const bidDayOf = useSessionsBidDay(rows, prefixMap)
  const days = rows.map((r) => ({ id: r.id, day: bidDayOf(r.id) })).filter((d) => d.day?.labels)
  if (days.length === 0) return null

  return (
    <section
      aria-label="The bids of this day"
      data-my-time-day-bids
      style={{ margin: '0 0 0.6rem 0', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', background: 'var(--bg-subtle)' }}
    >
      {days.map((d, i) =>
        d.day ? (
          <div key={d.id} style={{ marginTop: i === 0 ? 0 : 10 }}>
            <SessionBidLabels day={{ ...d.day, typedNote: '' }} personName={null} noBidDoor />
          </div>
        ) : null,
      )}
    </section>
  )
}
