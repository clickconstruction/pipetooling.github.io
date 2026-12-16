import { useState, type CSSProperties } from 'react'
import { LABELS_SHOWN, bidDayMoreLabel } from '../../lib/clock/bidDayLabels'
import type { WeekBidLabel } from '../../lib/dashboard/myTimeWeekBids'

/**
 * The bids of a week's office-job row on My time, as one line of labels above its notes (punch list #469). The
 * first three show, then a press for the rest. A label is the bid's colour, its number, its name and what was
 * done: solid for a bid that was changed, dashed for one opened or added. It carries no hours, since how a day's
 * hours fall on its bids is punch list #475's question. The labels are the kernel's (`myTimeWeekBids.ts`).
 */

const muted: CSSProperties = { color: 'var(--text-muted)' }

function labelStyle(label: WeekBidLabel): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    border: `1px ${label.kind === 'changed' ? 'solid' : 'dashed'} var(--border-strong)`,
    borderRadius: 7,
    background: 'var(--surface)',
    fontSize: '0.78rem',
    padding: '2px 9px 2px 3px',
  }
}

export function MyTimeWeekBidLabels({ labels }: { labels: readonly WeekBidLabel[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? labels : labels.slice(0, LABELS_SHOWN)
  const more = bidDayMoreLabel(labels.length, all)
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 5, padding: '0.4rem 0.75rem 0.4rem 1.25rem', borderBottom: '1px solid var(--border)' }} data-testid="my-time-week-bid-labels">
      {shown.map((l) => (
        <span key={l.bidId} data-label-kind={l.kind} style={labelStyle(l)}>
          <span aria-hidden style={{ width: 6, height: 18, borderRadius: 3, flex: 'none', background: l.color }} />
          <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <b>{l.number}</b> {l.name}
            {l.jobLabel ? <span style={muted}> · {l.jobLabel}</span> : null}
            <span style={muted}> · {l.did}</span>
          </span>
        </span>
      ))}
      {more ? (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll((prev) => !prev)}
          style={{ border: '1px solid var(--border-strong)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text-link)', fontFamily: 'inherit', fontSize: '0.78rem', fontWeight: 600, padding: '2px 10px', cursor: 'pointer' }}
        >
          {more}
        </button>
      ) : null}
    </div>
  )
}
