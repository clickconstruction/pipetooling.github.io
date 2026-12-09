/**
 * *Can't be scored* (team scorecard, punch list #360, PR 2): the chip on a Bid Board row whose priced
 * bid the Scores tab would hold, with the reason in its hover. On a bid still on the desk it is a
 * press that opens the tab that mends it (Labor for hours, Takeoffs for a takeoff cost); on a bid that went out it only says so,
 * since the margin was kept at send.
 */
import type { CSSProperties } from 'react'
import { scoreHoldDoor, scoreHoldTitle, type ScoreHoldDoorTab, type ScoreReadiness } from '../../lib/scorecard/scoreReadiness'

const CHIP: CSSProperties = { display: 'inline-block', font: 'inherit', fontSize: '0.7rem', fontWeight: 600, padding: '0.08rem 0.5rem', borderRadius: 999, background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', border: '1px solid var(--border-amber)', whiteSpace: 'nowrap', lineHeight: 1.4 }

export default function BidScoreHoldChip({ hold, onOpenDoor }: { hold: Extract<ScoreReadiness, { kind: 'hold' }> | null | undefined; onOpenDoor?: ((tab: ScoreHoldDoorTab) => void) | null }) {
  if (!hold) return null
  const title = scoreHoldTitle(hold)
  if (onOpenDoor) {
    const door = scoreHoldDoor(hold)
    return (
      <button
        type="button"
        data-testid="bid-score-hold-chip"
        title={title}
        aria-label={`${hold.chip}. ${title} ${door.label}.`}
        onClick={(e) => {
          e.stopPropagation()
          onOpenDoor(door.tab)
        }}
        style={{ ...CHIP, cursor: 'pointer' }}
      >
        {hold.chip}
      </button>
    )
  }
  return (
    <span data-testid="bid-score-hold-chip" title={title} style={CHIP}>
      {hold.chip}
    </span>
  )
}
