/**
 * The paper's blanks in the send window, under the **Signer name** and **Title** boxes: each blank as a chip against
 * the value a signer will read in its place. A value is bold with where it comes from. A blank with no value is amber
 * and says where a person sets it. A name in square brackets, which nobody fills, is a ruled line. The chips are the
 * library strip's own colours (`PaperBlankChips.tsx`), and here they are labels, not presses.
 *
 * Rules and words: `sendBlankChips.ts`. What it stands on: `useSendBlankChips`.
 */
import type { CSSProperties } from 'react'
import type { SendBlankChipsState } from '../../hooks/useSendBlankChips'
import { SEND_BLANK_WORDS, sendBlankChipSays, type SendBlankChip } from '../../lib/contracts/sendBlankChips'
import { ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

const chipBase: CSSProperties = {
  display: 'inline-block',
  maxWidth: '100%',
  padding: '0.15rem 0.6rem',
  borderRadius: 999,
  fontSize: '0.8125rem',
  lineHeight: 1.3,
  overflowWrap: 'anywhere',
}
/** A blank the app fills: blue under white words, as its chip is in the library. */
const filledChip: CSSProperties = { ...chipBase, border: '1px solid #2563eb', background: '#2563eb', color: 'white' }
/** A blank whose value is not known until the paper is made: the blue of a filled one, not yet solid. */
const laterChip: CSSProperties = { ...chipBase, border: '1px solid var(--border-blue)', background: 'var(--bg-blue-tint)', color: 'var(--text-blue-800)' }
/** A blank with no value: amber, as its chip is in the library. */
const amberChip: CSSProperties = { ...chipBase, border: '1px dashed var(--text-amber-700)', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-700)' }
/** A blank nobody fills: dashed, on the muted ground. */
const ruledChip: CSSProperties = { ...chipBase, border: '1px dashed var(--border-strong)', background: 'var(--bg-muted)', color: 'var(--text-700)' }

const quiet: CSSProperties = { fontSize: '0.8125rem', color: 'var(--text-muted)' }
const line: CSSProperties = { display: 'inline-block', width: '7em', borderBottom: '1px solid var(--text-700)', verticalAlign: 'baseline' }

const chipStyle = (chip: SendBlankChip): CSSProperties => (chip.kind === 'ruled' ? ruledChip : chip.state === 'filled' ? filledChip : chip.state === 'later' ? laterChip : amberChip)

function ChipValue({ chip }: { chip: SendBlankChip }) {
  if (chip.kind === 'ruled')
    return (
      <>
        <span aria-hidden="true" style={line} /> <span style={quiet}>{SEND_BLANK_WORDS.byPen}</span>
      </>
    )
  if (chip.state === 'filled')
    return (
      <>
        <WorkedOutValue>{chip.value}</WorkedOutValue> <span style={quiet}>{chip.from}</span>
      </>
    )
  if (chip.state === 'later') return <span style={quiet}>{SEND_BLANK_WORDS.later}</span>
  return (
    <>
      <span style={{ fontWeight: 700, color: 'var(--text-amber-700)' }}>{SEND_BLANK_WORDS.noValue}</span> <span style={quiet}>{chip.door}</span>
    </>
  )
}

export function SendWindowBlankChips({ strip }: { strip: SendBlankChipsState }) {
  if (strip.state === 'none') return null
  return (
    <div data-testid="contract-send-blank-chips" role="group" aria-label={SEND_BLANK_WORDS.heading} style={{ marginTop: '0.75rem' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem', fontSize: '0.8125rem', fontWeight: 600, marginBottom: '0.35rem' }}>
        <span>{SEND_BLANK_WORDS.heading}</span>
        <WorkedOutValue>{strip.chips.length}</WorkedOutValue>
      </div>
      <ValueLines>
          {strip.chips.map((chip) => (
            <ValueLine
              key={chip.id}
              label={
                <span data-send-blank-chip={chip.kind === 'ruled' ? 'ruled' : chip.state} title={sendBlankChipSays(chip)} style={chipStyle(chip)}>
                  {chip.label}
                </span>
              }
            >
              <ChipValue chip={chip} />
            </ValueLine>
          ))}
      </ValueLines>
    </div>
  )
}

export default SendWindowBlankChips
