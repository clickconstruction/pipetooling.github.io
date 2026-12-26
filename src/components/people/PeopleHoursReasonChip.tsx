import { useState, type CSSProperties, type ReactNode } from 'react'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'

type Props = {
  /** What a desk reads on hover, and a phone reads under the chip after a press. With none, the chip is words alone. */
  reason?: string | null
  /** The chip's own look. A phone draws it the same. */
  style?: CSSProperties
  testId?: string
  children: ReactNode
}

const REASON_LINE: CSSProperties = {
  display: 'block',
  flexBasis: '100%',
  width: '100%',
  fontSize: '0.75rem',
  fontWeight: 400,
  fontStyle: 'normal',
  lineHeight: 1.4,
  color: 'var(--text-muted)',
  whiteSpace: 'normal',
  textAlign: 'left',
}

/**
 * A chip of the Hours windows that says why it is there (punch list #523). A desk draws it as it always did: the
 * words, and the reason on hover. A phone cannot hover, so there the chip is a press and its reason draws on a line
 * under it, and a second press puts the line away. The press stands a fingertip tall inside a `data-pay-window`
 * and gives the growth back to the line it sits in (`data-press-in-line`).
 */
export function PeopleHoursReasonChip({ reason, style, testId, children }: Props) {
  const phone = useNarrowViewport640()
  const [open, setOpen] = useState(false)
  const words = (reason ?? '').trim()
  if (!phone || !words) {
    return (
      <span style={style} title={words || undefined} data-testid={testId}>
        {children}
      </span>
    )
  }
  return (
    <>
      <button
        type="button"
        data-press-in-line
        data-reason-chip
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        style={{ display: 'inline-flex', alignItems: 'center', border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', color: 'inherit', verticalAlign: 'middle' }}
      >
        <span style={style} data-testid={testId}>
          {children}
        </span>
      </button>
      {open ? (
        <span role="note" data-reason-line style={REASON_LINE}>
          {words}
        </span>
      ) : null}
    </>
  )
}
