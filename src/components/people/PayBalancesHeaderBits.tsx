import { useEffect, useId, useState, type CSSProperties } from 'react'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { payCountingStartDayWords } from '../../lib/people/payCountingStart'
import { PayCountingStartShort } from './PayCountingStartLine'

/**
 * Payroll → Balances: what stands beside the view's switch on the one line under the Pay tabs (punch list #470).
 * The day pay is counted from, a question mark at the right edge, and the box the question mark opens under the
 * line. The box holds the words that were always on the page before: what the page is, and what + and − mean.
 *
 * The pieces are siblings with no wrapper of their own, because they are laid out by the line they are drawn
 * into: the question mark is pushed to the right edge and the box takes a row of its own.
 */

const mark = (tall: boolean): CSSProperties => ({
  marginLeft: 'auto',
  flexShrink: 0,
  width: tall ? 36 : 26,
  height: tall ? 36 : 26,
  borderRadius: 999,
  border: '1px solid var(--border-strong)',
  background: 'var(--surface)',
  color: 'var(--text-700)',
  fontFamily: 'inherit',
  fontSize: '0.8rem',
  fontWeight: 700,
  lineHeight: 1,
  padding: 0,
  cursor: 'pointer',
})
/** The box takes a whole row of the line, so it stands under the switch whatever its own width is. */
const BOX_ROW: CSSProperties = { flexBasis: '100%', minWidth: 0 }
const BOX: CSSProperties = {
  maxWidth: '70ch',
  margin: 0,
  padding: '0.5rem 0.75rem',
  borderRadius: 8,
  border: '1px solid var(--border)',
  background: 'var(--surface)',
  color: 'var(--text-muted)',
  fontSize: '0.8rem',
  lineHeight: 1.5,
}
const SIGN: CSSProperties = { color: 'var(--text)' }

export type PayBalancesHeaderBitsProps = {
  /** The day pay is counted from, or null when none is set. */
  start: string | null
  /** A dev and the controller change the day, so for them it is the door to Offsets. */
  canChange: boolean
  /** A phone's question mark is as tall as a thumb needs. */
  tall?: boolean
}

export function PayBalancesHeaderBits({ start, canChange, tall = false }: PayBalancesHeaderBitsProps) {
  const [open, setOpen] = useState(false)
  const boxId = useId()

  // Escape shuts the box, unless a field or a window over the page has already taken the key.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <PayCountingStartShort start={start} canChange={canChange} />
      <button type="button" aria-label="What this page shows" aria-expanded={open} aria-controls={open ? boxId : undefined} onClick={() => setOpen((v) => !v)} style={mark(tall)}>
        ?
      </button>
      {open ? (
        <div style={BOX_ROW}>
          <p id={boxId} role="note" data-balances-help style={BOX}>
            What we owe each person on payroll, and which reports are still waiting. The oldest week is first, with what is paid on each. <b style={SIGN}>+</b> means we owe them. <b style={SIGN}>−</b> means they owe us.
            {start != null ? (
              <>
                {' '}
                Hours before <WorkedOutValue>{payCountingStartDayWords(start)}</WorkedOutValue> are not counted.{canChange ? ' Press the day to change it on Offsets.' : ''}
              </>
            ) : null}
          </p>
        </div>
      ) : null}
    </>
  )
}
