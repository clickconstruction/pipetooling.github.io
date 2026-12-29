/**
 * The robot's line, drawn (punch list #468, step 3): a small mark, the words `robotLine` wrote, the press in
 * the line and the bar of five. The same view wherever a bid is drawn. The words carry the meaning. The mark
 * is only what the eye finds first, so it says nothing by its outline or its fill.
 */
import type { CSSProperties } from 'react'
import {
  ROBOT_LINE_PART_FILL,
  ROBOT_LINE_PART_WORDS,
  ROBOT_LINE_STEPS,
  ROBOT_LINE_STEP_WORDS,
  robotLineBarWords,
  type RobotLine,
  type RobotLinePart,
  type RobotLinePressKey,
  type RobotLineTone,
} from '../../lib/bids/robotLine'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { ROBOT_ICON_PATH } from './RobotGlyph'
import './RobotLineView.css'

const HEAD_COLOR: Record<RobotLineTone, string> = {
  gray: 'var(--text-muted)',
  blue: 'var(--text)',
  amber: 'var(--text-amber-700)',
  green: 'var(--text-green-700)',
}

const WORDS_BUTTON: CSSProperties = {
  background: 'none',
  border: 0,
  padding: 0,
  margin: 0,
  textAlign: 'left',
  color: 'inherit',
  fontSize: 'inherit',
  fontFamily: 'inherit',
  lineHeight: 'inherit',
  cursor: 'pointer',
  minWidth: 0,
}

export function RobotLineBar({ parts, underEstimate = false }: { parts: readonly RobotLinePart[]; underEstimate?: boolean }) {
  return (
    <span role="img" aria-label={underEstimate ? `Robot · ${robotLineBarWords(parts)}` : robotLineBarWords(parts)} data-robot-bar style={{ display: 'flex', gap: 2, maxWidth: '11rem' }}>
      {ROBOT_LINE_STEPS.map((key, i) => {
        const part = parts[i] ?? 'todo'
        return (
          <span
            key={key}
            data-part={part}
            title={`${underEstimate ? 'Robot · ' : ''}${ROBOT_LINE_STEP_WORDS[key]}: ${ROBOT_LINE_PART_WORDS[part]}`}
            style={{
              flex: 1, height: 4, borderRadius: 2,
              background: underEstimate && part !== 'todo' ? 'var(--text-violet-700)' : ROBOT_LINE_PART_FILL[part],
              opacity: underEstimate && part === 'now' ? 0.55 : 1,
              outline: underEstimate && (part === 'unchecked' || part === 'waiting' || part === 'question') ? '1px dashed var(--text-violet-700)' : undefined,
            }}
          />
        )
      })}
    </span>
  )
}

export function RobotLineView({
  line,
  onOpen,
  onPress,
  thumb = false,
  separateBar = false,
  inlineBackIn = false,
}: {
  line: RobotLine
  separateBar?: boolean
  /** The Classic table can share one button when both targets open the opt-out sheet. */
  inlineBackIn?: boolean
  /** A press on the words opens the robot's sheet, as a press on the mark did. */
  onOpen?: () => void
  /** The press in the line. Left out, the line shows no press. */
  onPress?: (key: RobotLinePressKey) => void
  /** On a phone: each press is a thumb tall and on its own row, so one is never under the other (finding 1052). */
  thumb?: boolean
}) {
  const withMeter = !!(onOpen && line.bar && !separateBar && line.timeHint)
  const caption = line.line && (
    <span data-robot-where style={{ color: 'var(--text-muted)',
      ...(line.timeHint ? { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', marginLeft: '0.25rem' } : {}) }}>
      <ValueSentence text={line.line} />
    </span>
  )
  const press = line.press
  const joined = inlineBackIn && !thumb && onOpen && onPress && press?.key === 'back-in'
  const linkStyle: CSSProperties = { color: 'var(--text-link)', textDecoration: 'underline', fontWeight: 600 }
  const words = (
    <>
      <span aria-hidden="true" style={{ display: 'inline-flex', verticalAlign: 'text-bottom', marginRight: '0.3rem', color: 'var(--text-muted)' }}>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={34}>
          <path d={ROBOT_ICON_PATH} />
        </svg>
      </span>
      <span data-robot-head style={{ fontWeight: 600, color: HEAD_COLOR[line.tone] }}>
        <ValueSentence text={line.head} />
      </span>{' '}
      {!withMeter && caption}
      {joined && (
        <>
          {'\u00a0'}
          <span style={linkStyle}>{press.label}</span>
        </>
      )}
    </>
  )
  const bar = line.bar && !separateBar ? <RobotLineBar parts={line.bar} /> : null
  const wordsThumb: CSSProperties = thumb ? { display: 'block', width: '100%', minHeight: PHONE_PRESS_MIN_HEIGHT } : {}
  const pressThumb: CSSProperties = thumb ? { display: 'flex', alignItems: 'center', flex: '0 0 100%', minHeight: PHONE_PRESS_MIN_HEIGHT } : {}
  return (
    <div data-robot-line data-robot-group={line.group} style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: '0.78rem', lineHeight: 1.35, minWidth: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: '0.4rem', minWidth: 0 }}>
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            data-robot-open={bar ? '' : undefined}
            aria-haspopup={bar ? 'dialog' : undefined}
            title={line.timeHint ?? 'Open the robot’s sheet'}
            style={bar ? (thumb ? { minHeight: PHONE_PRESS_MIN_HEIGHT } : undefined) : { ...WORDS_BUTTON, ...wordsThumb }}
          >
            <span>{words}</span>
            {withMeter ? <span data-robot-meter>{bar}{caption}</span> : bar}
          </button>
        ) : (
          <span style={{ minWidth: 0 }}>{words}</span>
        )}
        {press && onPress && !joined ? (
          <button
            type="button"
            onClick={() => onPress(press.key)}
            style={{ ...WORDS_BUTTON, ...linkStyle, ...pressThumb }}
          >
            {press.label}
          </button>
        ) : null}
      </div>
      {!onOpen && bar}
    </div>
  )
}
