/**
 * The filter press the State roll's views share (v2.8765, shared by Our own since v2.8783):
 * a thumb tall on a phone and the height of a desk control on a desk, lit in blue when it is on, its count drawn
 * as a value beside its words.
 */
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { countWords } from '../../lib/licenseRoll/rollPulls'
import { filterHeight, LIT_LINE } from './stateRollFilterLook'

export function RollChip({ on, label, count, thumb, onPress }: { on: boolean; label: string; count?: number; thumb: boolean; onPress: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPress}
      style={{
        fontFamily: 'inherit',
        minHeight: filterHeight(thumb),
        padding: thumb ? '0 14px' : '0 10px',
        borderRadius: 999,
        fontSize: '0.8125rem',
        whiteSpace: 'nowrap',
        flexShrink: 0,
        cursor: 'pointer',
        border: `1px solid ${on ? LIT_LINE : 'var(--border)'}`,
        background: on ? 'var(--bg-blue-tint)' : 'var(--surface)',
        color: on ? 'var(--text-blue-700)' : 'var(--text)',
        fontWeight: on ? 600 : 400,
      }}
    >
      {label}
      {count != null && (
        <>
          {' '}
          <WorkedOutValue>{countWords(count)}</WorkedOutValue>
        </>
      )}
    </button>
  )
}
