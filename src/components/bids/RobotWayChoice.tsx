import { ROBOT_WAY_HEADING, ROBOT_WAY_WORDS, type RobotWay } from '../../lib/bids/robotWay'
import { TWIN_VIOLET } from './twinConsoleStyles'

/**
 * The choice of three (punch list #468, step 2, the mock-up's *The estimator chooses, on each bid*): three
 * presses side by side, each with its name bold and one sentence under it, the chosen one with a violet edge,
 * and one line under them that says what the choice means for the score. Drawn on the bid's form where the
 * tick *Don't let robots shadow this bid* was, and on the robot's sheet where *Leave this one to me* was.
 * Pure over its props: the kernel is `robotWay.ts`.
 */
export type RobotWayChoiceProps = {
  /** The presses to draw, in order (`robotWayChoices`). */
  choices: readonly RobotWay[]
  current: RobotWay
  onPick: (way: RobotWay) => void
  disabled?: boolean
  /** The label over the presses; the sheet draws its own line and leaves it out. */
  heading?: boolean
}

export function RobotWayChoice({ choices, current, onPick, disabled = false, heading = true }: RobotWayChoiceProps) {
  return (
    <div data-testid="robot-way-choice">
      {heading ? <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-700)', marginBottom: '0.35rem' }}>{ROBOT_WAY_HEADING}</div> : null}
      <div role="group" aria-label={ROBOT_WAY_HEADING} style={{ display: 'grid', gridTemplateColumns: `repeat(${choices.length}, minmax(0, 1fr))`, gap: '0.5rem' }}>
        {choices.map((way) => {
          const on = way === current
          const words = ROBOT_WAY_WORDS[way]
          return (
            <button
              key={way}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              data-way={way}
              onClick={() => { if (!on) onPick(way) }}
              style={{
                fontFamily: 'inherit',
                textAlign: 'left',
                padding: '0.5rem 0.65rem',
                borderRadius: 8,
                border: on ? `2px solid ${TWIN_VIOLET}` : '1px solid var(--border-strong)',
                // The chosen press is two pixels of edge: one less of padding keeps the three the same size.
                margin: on ? -1 : 0,
                background: on ? 'var(--bg-violet-100)' : 'var(--surface)',
                color: 'var(--text-base)',
                cursor: disabled ? 'default' : 'pointer',
              }}
            >
              <b style={{ display: 'block', fontSize: '0.84rem', color: 'var(--text-strong)' }}>{words.name}</b>
              <span style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-700)', lineHeight: 1.35 }}>{words.sentence}</span>
            </button>
          )
        })}
      </div>
      <p data-testid="robot-way-means" style={{ margin: '0.4rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>{ROBOT_WAY_WORDS[current].means}</p>
    </div>
  )
}
