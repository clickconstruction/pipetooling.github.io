import { useState } from 'react'
import { ROBOT_LINE_PART_FILL, ROBOT_LINE_PART_WORDS } from '../../lib/bids/robotLine'
import { ROBOT_STEPS, ROBOT_STEPS_WORDS, type RobotStep, type RobotSteps } from '../../lib/bids/robotSteps'
import { PHONE_PILL_MIN_HEIGHT, PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { plainSentence } from '../../lib/valuesInPlace'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { ROBOT_ICON_PATH } from './RobotGlyph'

/**
 * A bid's steps, with the robot under each (punch list #468, step 3). Two faces of one kernel (`robotSteps`):
 * `inline`, the Counts head's one-line pill that unfolds to the boxes, in the bid flow strip's shape; `full`,
 * the six boxes at the top of the robot's sheet. A box says her standing first and the robot's under a dashed
 * rule. Its top edge is the bar's part for that step, in the bar's own colours, so the line on a card and the
 * boxes here never disagree.
 */
export type RobotStageStripProps = {
  steps: RobotSteps
  variant: 'inline' | 'full'
  /** She took robot fixtures on this bid: the run keeps its score, out of the gate. */
  assisted?: boolean
  /** inline: unfolded or not; the tab remembers it with the bid flow's fold. */
  expanded?: boolean
  onToggleExpanded?: () => void
  /** The press in the line under the boxes: the robot's fixtures on Counts, or her check of them. */
  onNotePress?: (() => void) | null
  /**
   * inline only: the pill toggles and the parent draws the boxes (the `full` face) on a row of their own, so an
   * unfolded panel never hangs off a pill that sits at the right end of a head (v2.6237: it ran off the window).
   */
  detached?: boolean
  /** On a phone: the press under the boxes is a thumb tall on a row of its own, and the pill a pill tall. */
  thumb?: boolean
}

function boxTitle(s: RobotStep): string {
  const robot = s.part === 'none' ? plainSentence(s.robot) : `${ROBOT_LINE_PART_WORDS[s.part]}. ${plainSentence(s.robot)}`
  return [s.label, s.you ? `${ROBOT_STEPS_WORDS.you}: ${plainSentence(s.you)}` : null, `${ROBOT_STEPS_WORDS.robot}: ${robot}`].filter(Boolean).join('. ')
}

function Boxes({ steps }: { steps: RobotSteps }) {
  return (
    <ol aria-label="This bid’s steps, with the robot under each" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(132px, 1fr))', gap: 6 }}>
      {ROBOT_STEPS.map((key) => {
        const s = steps.steps.find((x) => x.key === key)
        if (!s) return null
        const quiet = s.part === 'todo' || s.part === 'none'
        return (
          <li
            key={key}
            data-testid={`robot-step-${key}`}
            data-part={s.part}
            data-on={s.on ? 'true' : undefined}
            title={boxTitle(s)}
            style={{ minWidth: 0, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', padding: '0 0.55rem 0.45rem', overflow: 'hidden', ...(s.on ? { outline: `2px solid ${s.part === 'waiting' ? '#d97706' : '#2563eb'}`, outlineOffset: -1 } : {}) }}
          >
            <div aria-hidden style={{ height: 3, margin: '0 -0.55rem 0.4rem', background: s.part === 'none' ? 'var(--border)' : ROBOT_LINE_PART_FILL[s.part] }} />
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-strong)', lineHeight: 1.2 }}>{s.label}</div>
            {s.you ? (
              <div data-step-you style={{ fontSize: '0.74rem', color: 'var(--text-700)', lineHeight: 1.3, marginTop: 2 }}>
                {ROBOT_STEPS_WORDS.you}: <ValueSentence text={s.you} />
              </div>
            ) : null}
            <div data-step-robot style={{ fontSize: '0.74rem', lineHeight: 1.3, marginTop: 5, paddingTop: 5, borderTop: '1px dashed var(--border)', color: quiet ? 'var(--text-muted)' : s.part === 'waiting' ? 'var(--text-amber-700)' : 'var(--text-violet-800)' }}>
              {ROBOT_STEPS_WORDS.robot}: <ValueSentence text={s.robot} />
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export function RobotStageStrip({ steps, variant, assisted = false, expanded = false, onToggleExpanded, onNotePress = null, detached = false, thumb = false }: RobotStageStripProps) {
  const [localOpen, setLocalOpen] = useState(false)
  const open = onToggleExpanded ? expanded : localOpen
  const toggle = onToggleExpanded ?? (() => setLocalOpen((v) => !v))
  const chip = assisted ? (
    <span data-testid="robot-stage-assisted" title="You took robot fixtures on this bid. Its run keeps its score but sits beside the practice runs, out of the gate." style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', borderRadius: 999, padding: '0 6px', border: '1px solid var(--border-violet)', color: 'var(--text-violet-800)', background: 'var(--bg-violet-100)' }}>
      assisted
    </span>
  ) : null
  const note = steps.note
  const noteLine =
    note || (chip && variant === 'full') ? (
      <p data-testid="robot-stage-note" style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-700)', display: 'flex', gap: '0.5rem', alignItems: 'baseline', flexWrap: 'wrap' }}>
        {note ? (
          <span>
            <ValueSentence text={note.words} />
          </span>
        ) : null}
        {variant === 'full' ? chip : null}
        {note?.press && onNotePress ? (
          <button type="button" onClick={onNotePress} style={{ fontFamily: 'inherit', fontSize: '0.8rem', fontWeight: 600, background: 'none', border: 'none', color: 'var(--text-link)', textDecoration: 'underline', cursor: 'pointer', padding: 0, textAlign: 'left', ...(thumb ? { display: 'flex', alignItems: 'center', flex: '0 0 100%', minHeight: PHONE_PRESS_MIN_HEIGHT } : {}) }}>
            {note.press}
          </button>
        ) : null}
      </p>
    ) : null

  if (variant === 'full') {
    return (
      <div data-testid="robot-stage-strip" style={{ display: 'grid', gap: 6, margin: '0 0 0.9rem' }}>
        <Boxes steps={steps} />
        {noteLine}
      </div>
    )
  }

  return (
    <div data-testid="robot-stage-inline" style={{ display: 'inline-flex', flexDirection: 'column', gap: 6, minWidth: 0, maxWidth: '100%' }}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        title="This bid’s steps, with the robot under each"
        style={{ fontFamily: 'inherit', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.2rem 0.6rem', borderRadius: 999, border: `1px solid ${steps.waiting ? 'var(--border-amber)' : 'var(--border-blue)'}`, background: steps.waiting ? 'var(--bg-amber-tint)' : 'var(--bg-blue-tint)', color: steps.waiting ? 'var(--text-amber-800)' : 'var(--text-blue-800)', cursor: 'pointer', maxWidth: '100%', ...(thumb ? { minHeight: PHONE_PILL_MIN_HEIGHT } : {}) }}
      >
        <svg viewBox="0 0 640 512" width={13} height={13} aria-hidden style={{ fill: 'currentColor', flex: '0 0 auto' }}><path d={ROBOT_ICON_PATH} /></svg>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{steps.inline}</span>
        {chip}
        <span aria-hidden style={{ color: 'var(--text-muted)' }}>{open ? '▾' : '▸'}</span>
      </button>
      {open && !detached ? (
        <div style={{ display: 'grid', gap: 6, padding: '0.5rem 0.6rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', minWidth: 'min(520px, 90vw)' }}>
          <Boxes steps={steps} />
          {noteLine}
        </div>
      ) : null}
    </div>
  )
}
