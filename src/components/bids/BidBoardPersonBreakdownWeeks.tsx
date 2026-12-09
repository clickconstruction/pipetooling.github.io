import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import type { PulsePersonBreakdown } from '../../lib/bids/pulsePersonBreakdown'
import {
  PULSE_BREAKDOWN_WEEKS_HEAD,
  PULSE_BREAKDOWN_WEEKS_KEY,
  PULSE_BREAKDOWN_WEEKS_OLDER,
  pulseBreakdownWeekAxis,
  pulseBreakdownWeekBars,
  pulseBreakdownWeeksEmpty,
  pulseBreakdownWeeksHint,
  type PulseBreakdownWeekBar,
} from '../../lib/bids/pulseBreakdownWords'
import { EmptyState } from '../EmptyState'
import { PULSE_OUTCOME_COLORS } from './pulseOutcomeColors'

/**
 * A person's weeks (punch list #509, PR 3): a block of the breakdown window. One bar a company week of the
 * board's window, oldest first, its dollars stacked by outcome in the board's own three colours. A week that
 * holds a bid is a press that lists its bids.
 *
 * On a desk every week fits the column. On a phone a bar is 44 px wide so a finger can press it, and the bars
 * scroll sideways inside their own box, as the board's weekly chart does. The box opens on this week.
 */

const BARS_HEIGHT_PX = 74
/** The least a bar with dollars draws, so a small week still shows and can be pressed. */
const BAR_MIN_PX = 3
const PHONE_BAR_PX = 44
const GAP_PX = 3

function Bar({ bar, compact, onList }: { bar: PulseBreakdownWeekBar; compact: boolean; onList: (week: { label: string; bidIds: string[] }) => void }) {
  const column: CSSProperties = {
    flex: compact ? `0 0 ${PHONE_BAR_PX}px` : '1 1 0',
    minWidth: 0,
    height: BARS_HEIGHT_PX,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'flex-end',
    padding: 0,
    border: 'none',
    background: 'transparent',
  }
  if (bar.count === 0) {
    return (
      <div data-breakdown-week={bar.weekStart} title={bar.spoken} style={column}>
        <div style={{ height: BAR_MIN_PX, borderRadius: 2, background: 'var(--bg-muted)' }} />
      </div>
    )
  }
  const height = Math.max(BAR_MIN_PX, Math.round(bar.height * BARS_HEIGHT_PX))
  return (
    <button type="button" data-breakdown-week={bar.weekStart} aria-label={bar.spoken} title={bar.spoken} onClick={() => onList({ label: bar.name, bidIds: bar.bidIds })} style={{ ...column, cursor: 'pointer' }}>
      <span aria-hidden style={{ display: 'flex', flexDirection: 'column', height, borderRadius: 2, overflow: 'hidden', background: 'var(--bg-muted)' }}>
        {bar.parts.map((p) => (
          <span key={p.id} data-week-part={p.id} style={{ flex: `${p.share} 1 0`, background: PULSE_OUTCOME_COLORS[p.id] }} />
        ))}
      </span>
    </button>
  )
}

export function BidBoardPersonBreakdownWeeks({
  breakdown,
  windowWeeks,
  compact,
  onList,
}: {
  breakdown: Pick<PulsePersonBreakdown, 'weeks'>
  windowWeeks: number
  /** A phone: a bar is 44 px wide and the bars scroll inside their own box. */
  compact: boolean
  /** Lists the person's bids of one week. */
  onList: (week: { label: string; bidIds: string[] }) => void
}) {
  const bars = useMemo(() => pulseBreakdownWeekBars(breakdown.weeks), [breakdown.weeks])
  const axis = useMemo(() => pulseBreakdownWeekAxis(breakdown.weeks), [breakdown.weeks])
  const empty = bars.every((b) => b.count === 0)

  // A phone's box opens on this week, the bar furthest right.
  const boxRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = boxRef.current
    if (box && compact) box.scrollLeft = box.scrollWidth
  }, [compact, bars.length, empty])

  return (
    <section data-testid="person-breakdown-weeks" style={{ marginTop: '1rem' }}>
      <h4 style={{ margin: '0 0 0.1rem', fontSize: '0.92rem', fontWeight: 600 }}>{PULSE_BREAKDOWN_WEEKS_HEAD}</h4>
      {empty ? (
        <EmptyState compact main={pulseBreakdownWeeksEmpty(windowWeeks)} tail={PULSE_BREAKDOWN_WEEKS_OLDER} />
      ) : (
        <>
          <p style={{ margin: '0 0 0.3rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>{pulseBreakdownWeeksHint(windowWeeks)}</p>
          <div ref={boxRef} data-breakdown-weeks-box style={{ overflowX: compact ? 'auto' : undefined }}>
            <div style={{ width: compact ? bars.length * PHONE_BAR_PX + (bars.length - 1) * GAP_PX : undefined }}>
              <div role="group" aria-label={PULSE_BREAKDOWN_WEEKS_HEAD} style={{ display: 'flex', alignItems: 'flex-end', gap: GAP_PX }}>
                {bars.map((bar) => (
                  <Bar key={bar.weekStart} bar={bar} compact={compact} onList={onList} />
                ))}
              </div>
              <div aria-hidden style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.2rem', paddingTop: '0.15rem', borderTop: '1px solid var(--border)', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                {axis.map((label) => (
                  <span key={label}>{label}</span>
                ))}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.25rem 1rem', flexWrap: 'wrap', marginTop: '0.35rem', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            {PULSE_BREAKDOWN_WEEKS_KEY.map((k) => (
              <span key={k.id}>
                <span aria-hidden style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: PULSE_OUTCOME_COLORS[k.id], marginRight: '0.3rem', verticalAlign: -1 }} />
                {k.label}
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
