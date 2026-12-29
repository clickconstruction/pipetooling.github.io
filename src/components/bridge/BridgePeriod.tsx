import { formatPayWeekLabel } from '../../lib/payWeekAnchor'

/** Keep the dates with the figure, including when the user pages through past weeks. */
export function BridgePeriod({ label, dates }: { label: string; dates: string | { start: string; end: string } }) {
  const range = typeof dates === 'string' ? dates : formatPayWeekLabel(dates)
  return (
    <span data-testid="bridge-period" style={{ display: 'inline-block', fontSize: '0.75rem', fontWeight: 500, lineHeight: 1.4, letterSpacing: 'normal', textTransform: 'none', color: 'var(--text-700)', background: 'var(--bg-blue-tint)', borderRadius: 5, padding: '0.1rem 0.38rem' }}>
      <b>{label}</b> · <span>{range}</span>
    </span>
  )
}
