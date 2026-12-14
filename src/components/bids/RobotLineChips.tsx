/**
 * The chips over a board (punch list #468, step 3): how many bids stand in each of the robot line's states,
 * and a press that narrows the board to one. One look says how many bids no robot has. A state no bid is in
 * shows its zero as words, not as a press. The lit chip is pressed again to show every bid. On a phone
 * (`thumb`) every chip stands a fingertip tall (finding 1056: they stood 22 px at 375).
 */
import { ROBOT_LINE_GROUPS, ROBOT_LINE_GROUP_WORDS, type RobotLineGroup } from '../../lib/bids/robotLine'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'

const CHIP = {
  flex: '0 0 auto',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.3rem',
  padding: '0.15rem 0.55rem',
  borderRadius: 999,
  fontSize: '0.75rem',
  fontWeight: 600,
  fontFamily: 'inherit',
  whiteSpace: 'nowrap',
} as const

export function RobotLineChips({
  counts,
  active,
  onPick,
  thumb = false,
  labels = ROBOT_LINE_GROUP_WORDS,
}: {
  counts: Record<RobotLineGroup, number>
  active: RobotLineGroup | null
  /** The chip pressed, or null when the lit chip is pressed again. */
  onPick: (group: RobotLineGroup | null) => void
  /** A phone's width: each chip a fingertip tall. */
  thumb?: boolean
  labels?: typeof ROBOT_LINE_GROUP_WORDS
}) {
  const chip = thumb ? { ...CHIP, minHeight: PHONE_PRESS_MIN_HEIGHT, boxSizing: 'border-box' as const, padding: '0.15rem 0.75rem' } : CHIP
  return (
    <div role="group" aria-label="Robots on these bids" data-robot-chips style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.3rem 0.4rem', minWidth: 0 }}>
      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-strong)' }}>Robots:</span>
      {ROBOT_LINE_GROUPS.map((group) => {
        const count = counts[group]
        const on = active === group
        const words = labels[group]
        const number = <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>{count}</span>
        if (count === 0 && !on) {
          return (
            <span key={group} data-robot-chip={group} style={{ ...chip, border: '1px dashed var(--border)', color: 'var(--text-faint)' }}>
              {words} {number}
            </span>
          )
        }
        return (
          <button
            key={group}
            type="button"
            data-robot-chip={group}
            aria-pressed={on}
            onClick={() => onPick(on ? null : group)}
            title={on ? 'Show every bid again' : `Show only the bids that read ${words}`}
            style={{
              ...chip,
              cursor: 'pointer',
              border: on ? '1px solid var(--text-strong)' : '1px solid var(--border-strong)',
              background: on ? 'var(--text-strong)' : 'var(--surface)',
              color: on ? 'var(--surface)' : 'var(--text-700)',
            }}
          >
            {words} {number}
          </button>
        )
      })}
    </div>
  )
}
