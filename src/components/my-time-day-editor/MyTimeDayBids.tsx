import { useMemo } from 'react'
import { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import { useAuth } from '../../hooks/useAuth'
import { useSessionsBidDays, type BidDaySession } from '../../hooks/useSessionsBidDay'
import { worksOnBids } from '../../lib/clock/bidDay'
import { QUIET_RULE, type BidDayQuietStretch } from '../../lib/clock/bidDayLabels'
import { sayLock, sayStretchArgs } from '../../lib/clock/bidDaySaid'
import { saveSaidStretch } from '../../lib/clock/bidDaySaidIo'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import type { DayEditorSession } from '../../lib/myTimeDayTimeline'
import { SessionBidLabels } from '../clock-sessions/SessionBidLabels'
import { SessionQuietLines } from '../clock-sessions/SessionQuietLines'

/**
 * The bids of the day, in the My Time day editor (punch list #469, step 3): above the day's timeline, the same
 * sentence, bar and labels People → Hours draws on a session, read from the list the person kept. A day in two
 * sessions draws one block a session that has bids. The typed note is left to the timeline, which shows it already,
 * and a pressed label has no door to the bid, since leaving the window would drop an edit.
 *
 * Under a session whose quiet time is spread (punch list #475) sit its quiet stretches, one a line. On the person's
 * own day, for seven days, a line is a press that says where the stretch went: another bid of the day, or no bid. It
 * saves at once through `save_my_bid_day_stretch`, apart from the window's own Save, and changes no hours.
 *
 * What a day says once (the owner, 2026-12-10). The rule of the spread, `QUIET_RULE`, is the first line of the box on
 * a day with quiet time given to a bid, and no session's sentence repeats it. The line under *Where the quiet time
 * went* shows on the day's first list alone.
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

  const { ofSession: bidDayOf, reloadSaid } = useSessionsBidDays(rows, prefixMap)
  const days = rows.map((r) => ({ id: r.id, workDate: r.work_date, day: bidDayOf(r.id) })).filter((d) => d.day?.labels)
  if (days.length === 0) return null
  // A day says the rule once, when some session of it gave quiet time to a bid, by the guess or by the person's word.
  const saysRule = days.some((d) => d.day?.labels?.spread && (d.day.labels.likelySeconds > 0 || d.day.labels.saidSeconds > 0))
  const firstQuietId = days.find((d) => (d.day?.labels?.quiet.length ?? 0) > 0)?.id ?? null
  const today = todayYmdInAppTz()
  /** Saves where one stretch went, then reads the day's rows again so the lines, the bar and the labels follow. */
  const say = async (workDate: string, stretch: BidDayQuietStretch, picked: string) => {
    await saveSaidStretch(sayStretchArgs({ workDate, fromMs: stretch.fromMs, toMs: stretch.toMs, picked }))
    await reloadSaid()
  }

  return (
    <section
      aria-label="The bids of this day"
      data-my-time-day-bids
      style={{ margin: '0 0 0.6rem 0', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', background: 'var(--bg-subtle)' }}
    >
      {saysRule ? (
        <div style={{ margin: '0 0 6px 0', fontSize: '0.75rem', color: 'var(--text-muted)' }} data-quiet-rule>
          {QUIET_RULE}
        </div>
      ) : null}
      {days.map((d, i) =>
        d.day ? (
          <div key={d.id} style={{ marginTop: i === 0 ? 0 : 10 }}>
            <SessionBidLabels day={{ ...d.day, typedNote: '' }} personName={null} noBidDoor />
            <SessionQuietLines
              quiet={d.day.labels?.quiet ?? []}
              bids={d.day.dayBids ?? []}
              lock={sayLock({ editingSelf, workDate: d.workDate, today })}
              onSay={(stretch, picked) => say(d.workDate, stretch, picked)}
              caption={d.id === firstQuietId}
            />
          </div>
        ) : null,
      )}
    </section>
  )
}
