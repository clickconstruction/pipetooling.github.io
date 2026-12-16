import type { CSSProperties, ReactNode } from 'react'
import {
  BACK_TO_WORK_BUSY_LABEL,
  BACK_TO_WORK_LABEL,
  BREAK_BUSY_LABEL,
  BREAK_CLOCK_IN_LABEL,
  BREAK_CLOCK_IN_TITLE,
  BREAK_DONE_LABEL,
  BREAK_DONE_TITLE,
  BREAK_LABEL,
  BREAK_TITLE,
  backToWorkLabel,
  onBreakLine,
  type ClockBreak,
} from '../../lib/clock/clockBreak'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'

/**
 * The break's presses on the clock bar (punch list #473). **Break** sits beside Clock Out. The row below it is what
 * the bar draws while a break is in hand. The rule and every word are `src/lib/clock/clockBreak.ts`, and the two
 * presses are sent by `useClockBreak`.
 */

/**
 * Break, in the bar's two sizes: the 48 px row, and the phone's one line. In the 48 px row it starts narrower than
 * Clock Out and Update Focus and grows with them, so on a narrow row it sits beside Clock Out or fills a row of its own.
 */
export function BreakPress({ compact, disabled, busy, onPress }: { compact: boolean; disabled: boolean; busy: boolean; onPress: () => void }) {
  const size: CSSProperties = compact
    ? { flexShrink: 0, minHeight: 40, padding: '0 0.75rem', fontSize: '0.875rem', border: '1px solid #b45309' }
    : { flex: '1 1 110px', minWidth: 0, minHeight: 48, padding: '0.5rem 1rem', fontSize: '1rem', border: '2px solid #b45309' }
  return (
    <button
      type="button"
      data-clock-break
      onClick={onPress}
      disabled={disabled}
      title={BREAK_TITLE}
      style={{
        ...size,
        boxSizing: 'border-box',
        fontWeight: 600,
        whiteSpace: 'nowrap',
        borderRadius: 8,
        background: 'var(--surface)',
        color: 'var(--text-amber-800)',
        cursor: disabled ? 'not-allowed' : 'pointer',
      }}
    >
      {busy ? BREAK_BUSY_LABEL : BREAK_LABEL}
    </button>
  )
}

/** The bar while a break is in hand: the line, Back to work, Clock In… and Done for the day. */
export function OnBreakRow({
  brk,
  nowMs,
  compact,
  disabled,
  busy,
  onBack,
  onClockIn,
  onDone,
  trailing,
}: {
  brk: ClockBreak
  nowMs: number
  /** The phone's one line: the short Back to work, and smaller presses. */
  compact: boolean
  disabled: boolean
  /** Back to work is being sent. */
  busy: boolean
  /** Left out where another press on the screen is Back to work: the phone's bar on Job Mode. */
  onBack?: () => void
  /** Left out where the screen has its own way to clock in on something else: Job Mode's day press. */
  onClockIn?: () => void
  onDone: () => void
  /** The bar's own doors beside Clock In, drawn after the presses. */
  trailing?: ReactNode
}) {
  const h = compact ? 40 : 48
  const press: CSSProperties = {
    minWidth: 0,
    minHeight: h,
    boxSizing: 'border-box',
    padding: compact ? '0 0.75rem' : '0.5rem 1rem',
    fontSize: compact ? '0.875rem' : '1rem',
    fontWeight: 600,
    whiteSpace: 'nowrap',
    borderRadius: 8,
    cursor: disabled ? 'not-allowed' : 'pointer',
  }
  return (
    <div data-clock-on-break style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem', width: '100%', minWidth: 0 }}>
      <p role="status" style={{ margin: 0, fontSize: '0.9375rem', fontVariantNumeric: 'tabular-nums', color: 'var(--text-700)' }}>
        <ValueSentence text={onBreakLine(brk, nowMs)} />
      </p>
      {onBack || onClockIn || trailing ? (
        <div style={{ display: 'flex', alignItems: 'stretch', gap: '0.5rem', flexWrap: 'wrap', width: '100%' }}>
          {onBack ? (
            <button
              type="button"
              data-clock-back-to-work
              onClick={onBack}
              disabled={disabled}
              title={brk.about ? `Clock in again on ${brk.about}` : 'Clock in again on what you left'}
              style={{ ...press, flex: '1 1 200px', overflow: 'hidden', textOverflow: 'ellipsis', border: '2px solid #15803d', background: '#15803d', color: 'white' }}
            >
              {busy ? BACK_TO_WORK_BUSY_LABEL : compact ? BACK_TO_WORK_LABEL : backToWorkLabel(brk)}
            </button>
          ) : null}
          {onClockIn ? (
            <button
              type="button"
              onClick={onClockIn}
              disabled={disabled}
              title={BREAK_CLOCK_IN_TITLE}
              style={{ ...press, flex: '0 1 auto', border: '2px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)' }}
            >
              {BREAK_CLOCK_IN_LABEL}
            </button>
          ) : null}
          {trailing}
        </div>
      ) : null}
      <div>
        <button
          type="button"
          onClick={onDone}
          disabled={disabled}
          title={BREAK_DONE_TITLE}
          style={{ padding: '0.25rem 0', minHeight: 32, border: 'none', background: 'none', fontFamily: 'inherit', fontSize: '0.8125rem', color: 'var(--text-link)', textDecoration: 'underline', cursor: disabled ? 'not-allowed' : 'pointer' }}
        >
          {BREAK_DONE_LABEL}
        </button>
      </div>
    </div>
  )
}
