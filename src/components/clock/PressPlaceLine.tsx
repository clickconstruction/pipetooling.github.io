import type { CSSProperties } from 'react'
import { CallPhoneButton } from '../CallPhoneButton'
import { ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { PRESS_LINE_JOINER, pressLineCallName, pressLinePieces, type PressLine } from '../../lib/clock/pressPlaceLine'

/**
 * Where a clock in was pressed, on the row of People → Hours being approved (punch list #504, PR 3). A press on
 * the lot is one green word. A press away from the job is an amber line with what the person said, what came
 * next and **Call**. A place the phone was not sure of is small grey words. The words are the kernel's
 * (`pressPlaceLine.ts`); the distance and the time are drawn as values.
 */
const nowrap = (text: string) => (
  <WorkedOutValue>
    <span style={{ whiteSpace: 'nowrap' }}>{text}</span>
  </WorkedOutValue>
)
const VALUES = { miles: nowrap, time: nowrap }

const awayStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '0.25rem 0.5rem',
  maxWidth: '22rem',
  padding: '0.25rem 0.5rem',
  borderRadius: 6,
  border: '1px solid var(--bg-amber-200)',
  background: 'var(--bg-amber-tint)',
  color: 'var(--text-amber-800)',
  whiteSpace: 'normal',
  textAlign: 'left',
}

export function PressPlaceLine({ line, phone, personName }: { line: PressLine; phone?: string | null; personName?: string | null }) {
  if (line.tone === 'on_lot') {
    return (
      <span data-testid="press-place-on-lot" style={{ color: 'var(--text-green-700)', fontWeight: 600 }}>
        {line.words}
      </span>
    )
  }
  if (line.tone === 'quiet') {
    return (
      <span data-testid="press-place-unsure" style={{ color: 'var(--text-muted)' }}>
        {line.words}
      </span>
    )
  }
  const pieces = pressLinePieces(line)
  return (
    <span data-testid="press-place-away" style={awayStyle}>
      <span>
        {pieces.map((piece, i) => (
          <span key={i}>
            {i > 0 ? PRESS_LINE_JOINER : null}
            <ValueSentence text={piece} values={VALUES} />
          </span>
        ))}
      </span>
      <CallPhoneButton phone={phone} site="hours-away-line" ariaLabel={pressLineCallName(personName)} style={{ padding: '0.15rem 0.5rem', fontSize: '0.8125rem' }} />
    </span>
  )
}
