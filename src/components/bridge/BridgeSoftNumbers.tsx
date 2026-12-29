import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { shortK } from '../../lib/bridge/headline'
import type { SoftNumber } from '../../lib/bridge/softNumbers'

/**
 * Soft numbers (v2.6840, punch list #303, PR 2): the one list of what makes the Bridge's
 * reading unsure, each row with what it moves and its door, the biggest mover first. It stands
 * where *This week* and *Fix the reading* stood side by side.
 */

const label: CSSProperties = { fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }
const panel: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '0.7rem 0.9rem' }

export type SoftActions = { onPercent: () => void; onCash: () => void }

export function SoftAction({ row, actions }: { row: SoftNumber; actions?: SoftActions }) {
  if (actions && row.key === 'cash_typed') return <button type="button" className="bridge-soft-action" onClick={actions.onCash}>Check cash ›</button>
  if (actions && row.key === 'assumed_half') return <button type="button" className="bridge-soft-action" onClick={actions.onPercent}>Set percent ›</button>
  const record = row.records?.[0]
  if (record) return <Link className="bridge-soft-action" to={record.to} title={record.label}>{row.key === 'no_contract' ? 'Price job' : 'Review bid'} ›</Link>
  return row.door ? <Link className="bridge-soft-action" to={row.door.to}>{row.door.label} ›</Link> : null
}

export function SoftImpact({ row, compact }: { row: SoftNumber; compact?: boolean }) {
  const impact = row.impact
  if (!impact) return <span style={{ color: 'var(--text-muted)' }}>Impact unknown</span>
  return (
    <span style={{ fontVariantNumeric: 'tabular-nums' }}>
      <b>{impact.estimated && '≈ '}{impact.usd >= 1_000_000 ? `$${(impact.usd / 1_000_000).toFixed(2)}M` : shortK(impact.usd)}</b>{' '}
      <span style={{ color: 'var(--text-muted)' }}>{compact ? (row.key === 'bids_no_value' ? 'potential sales' : 'to review') : impact.basis}</span>
    </span>
  )
}

export function BridgeSoftNumbers({ rows, actions }: { rows: SoftNumber[]; actions?: SoftActions }) {
  return (
    <div style={{ ...panel, minWidth: 0 }} data-testid="bridge-soft-numbers">
      <div style={label}>Soft numbers</div>
      <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>Largest dollar amounts first. ≈ marks an estimate. Amounts can overlap and include potential sales, so keep them separate.</p>
      <ul style={{ listStyle: 'none', margin: '0.35rem 0 0', padding: 0 }}>
        {rows.map((r, index) => (
          <li key={r.key} data-testid={`bridge-soft-${r.key}`} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.2rem 0.8rem', alignItems: 'center', padding: '0.45rem 0', borderTop: '1px solid var(--border)', minHeight: 44 }}>
            <span style={{ flex: '0 1 14rem', fontSize: '0.82rem' }}>{index + 1}. <SoftImpact row={r} /></span>
            <span style={{ flex: '1 1 16rem', minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: '0.88rem', color: 'var(--text-amber-900)' }}>{r.name}</b>
              <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-700)', lineHeight: 1.35 }}>{r.moves}</span>
              {r.records && r.records.length > 1 && (
                <details style={{ fontSize: '0.82rem', marginTop: 4 }}>
                  <summary style={{ cursor: 'pointer' }}>Review all {r.records.length} {r.key === 'no_contract' ? 'jobs' : 'bids'}</summary>
                  {r.records.map((record) => <Link key={record.to} style={{ display: 'block', padding: '0.4rem 0' }} to={record.to}>{record.label} ›</Link>)}
                </details>
              )}
            </span>
            <SoftAction row={r} actions={actions} />
          </li>
        ))}
      </ul>
    </div>
  )
}
