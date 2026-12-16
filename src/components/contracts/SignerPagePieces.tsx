/**
 * The pieces the two pages of one signing share (the owner's pick of 2026-12-01, on finding 762's page): the row of
 * three steps, and the look of a box with its label. The page a signing code opens draws step 1 lit and the signing
 * page draws step 3, so a signer reads the two as one road. A box's label stands over it on the left, and what the
 * box is for is said in small words under the label.
 */
import type { CSSProperties } from 'react'
import { useMeasuredWidth } from '../../hooks/useMeasuredWidth'
import { stepsStack } from '../../lib/contracts/signingCodePage'

/** Three columns of one width, and none narrower than its own word: a long word takes its room from its neighbours. */
const row: CSSProperties = { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(3, minmax(max-content, 1fr))', gap: '0.4rem' }
/** The row on a narrow phone: three columns of one width, each number over its word. */
const rowStacked: CSSProperties = { ...row, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }
const step: CSSProperties = { display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0, padding: '0.4rem 0.5rem', border: '1px solid var(--border)', borderRadius: 8, fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-muted)', background: 'var(--surface)' }
const stepLit: CSSProperties = { ...step, border: '1px solid #2563eb', color: 'var(--text-strong)' }
const stacked: CSSProperties = { flexDirection: 'column', gap: '0.2rem', padding: '0.4rem 0.25rem' }
const dot: CSSProperties = { flex: '0 0 auto', display: 'grid', placeContent: 'center', width: 22, height: 22, borderRadius: 999, fontSize: '0.75rem', fontWeight: 700, background: 'var(--bg-muted)', color: 'var(--text-700)' }
const dotLit: CSSProperties = { ...dot, background: '#2563eb', color: 'white' }
/** A step's word never breaks: every word is one line. */
const word: CSSProperties = { minWidth: 0, whiteSpace: 'nowrap' }

/**
 * The three steps in a row, one of them lit. `current` counts from 0. Each word sits on one line beside its number.
 * On a row too narrow for that (`stepsStack`), all three draw the number over the word, so the three read alike.
 */
export function SignerSteps({ steps, current, label }: { steps: readonly [string, string, string]; current: 0 | 1 | 2; label: string }) {
  const [rowRef, rowWidth] = useMeasuredWidth<HTMLOListElement>()
  const stack = stepsStack(rowWidth)
  return (
    <ol ref={rowRef} aria-label={label} data-testid="signer-steps" data-stacked={stack ? 'true' : 'false'} style={stack ? rowStacked : row}>
      {steps.map((words, at) => (
        <li key={words} aria-current={at === current ? 'step' : undefined} data-lit={at === current ? 'true' : 'false'} style={{ ...(at === current ? stepLit : step), ...(stack ? stacked : null) }}>
          <span aria-hidden="true" style={at === current ? dotLit : dot}>
            {at + 1}
          </span>
          <span style={word}>{words}</span>
        </li>
      ))}
    </ol>
  )
}

/** A small lock, drawn in the words' own colour. */
export function LockMark() {
  return (
    <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 16 16" style={{ flex: '0 0 auto', marginTop: 2 }}>
      <path fill="currentColor" d="M8 1a3.5 3.5 0 0 0-3.5 3.5V7H4a1.5 1.5 0 0 0-1.5 1.5v5A1.5 1.5 0 0 0 4 15h8a1.5 1.5 0 0 0 1.5-1.5v-5A1.5 1.5 0 0 0 12 7h-.5V4.5A3.5 3.5 0 0 0 8 1Zm2 6H6V4.5a2 2 0 1 1 4 0V7Z" />
    </svg>
  )
}
