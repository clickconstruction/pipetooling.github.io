/**
 * The three presses that say how a library paper's words are written: HTML, Plain text or Markdown. Both of the
 * library's forms draw it inside **The paper's facts**. Moved whole from `ContractBookModal.tsx` (punch list #459, step 7).
 */
import type { ContractBodyFormat } from '../../lib/contractBodyFormat'

export function BookBodyFormatToggle({
  value,
  onChange,
  disabled,
}: {
  value: ContractBodyFormat
  onChange: (v: ContractBodyFormat) => void
  disabled?: boolean
}) {
  const btn = (active: boolean) =>
    ({
      padding: '0.25rem 0.55rem',
      fontSize: '0.75rem',
      fontWeight: 600,
      border: '1px solid var(--border-strong)',
      borderRadius: 6,
      background: active ? 'var(--bg-blue-tint)' : 'var(--surface)',
      color: active ? 'var(--text-blue-700)' : 'var(--text-700)',
      cursor: disabled ? 'not-allowed' : 'pointer',
    }) as const

  return (
    <div
      role="group"
      aria-label="Library body format"
      style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: '0.35rem' }}
    >
      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Format:</span>
      <button type="button" aria-pressed={value === 'html'} style={btn(value === 'html')} disabled={disabled} onClick={() => onChange('html')}>
        HTML
      </button>
      <button type="button" aria-pressed={value === 'plain'} style={btn(value === 'plain')} disabled={disabled} onClick={() => onChange('plain')}>
        Plain text
      </button>
      <button type="button" aria-pressed={value === 'markdown'} style={btn(value === 'markdown')} disabled={disabled} onClick={() => onChange('markdown')}>
        Markdown
      </button>
    </div>
  )
}

export default BookBodyFormatToggle
