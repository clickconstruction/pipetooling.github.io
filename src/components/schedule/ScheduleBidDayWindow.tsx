import ResponsiveModalShell from '../ResponsiveModalShell'
import { scheduleBidDayLead, type ScheduleBidDay } from '../../lib/schedule/scheduleBidDays'
import { formatWorkDateYmdWeekdayShortFriendly } from '../../utils/dateUtils'

/**
 * The bids of an office block's day (punch list #469, step 6): what a press on a block that reads *Bids · 9* shows.
 * One label a bid: its colour, its number, its name and what was done, solid for a bid that was changed and dashed
 * for one opened or added. No size and no time of day. **Open the office job** does what the press did before.
 */
export function ScheduleBidDayWindow({
  day,
  who,
  officeJobTitle,
  onOpenJob,
  onClose,
}: {
  day: ScheduleBidDay
  who: string
  /** The office job as the block named it before, for the press that opens it. */
  officeJobTitle: string
  onOpenJob?: () => void
  onClose: () => void
}) {
  return (
    <ResponsiveModalShell title={`${day.title} · ${who.trim() || 'Office'}`} onRequestClose={onClose} maxWidthDesktop={480}>
      <div style={{ display: 'grid', gap: '0.6rem' }} data-testid="schedule-bid-day">
        <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{scheduleBidDayLead(who, formatWorkDateYmdWeekdayShortFriendly(day.workDate))}</p>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 5 }}>
          {day.labels.map((l) => (
            <li
              key={l.bidId}
              data-label-kind={l.kind}
              style={{ display: 'flex', alignItems: 'center', gap: 6, border: `1px ${l.kind === 'changed' ? 'solid' : 'dashed'} var(--border-strong)`, borderRadius: 7, background: 'var(--surface)', fontSize: '0.875rem', padding: '4px 9px 4px 3px' }}
            >
              <span aria-hidden style={{ width: 6, alignSelf: 'stretch', minHeight: 18, borderRadius: 3, flex: 'none', background: l.color }} />
              <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <b>{l.number}</b> {l.name}
                <span style={{ color: 'var(--text-muted)' }}> · {l.did}</span>
              </span>
            </li>
          ))}
        </ul>
        {onOpenJob ? (
          <button
            type="button"
            onClick={onOpenJob}
            title={officeJobTitle}
            style={{ justifySelf: 'start', padding: '0.35rem 0.8rem', minHeight: 40, borderRadius: 999, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', fontFamily: 'inherit', fontSize: '0.8125rem', cursor: 'pointer' }}
          >
            Open the office job
          </button>
        ) : null}
      </div>
    </ResponsiveModalShell>
  )
}
