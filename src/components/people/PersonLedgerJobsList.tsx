import type { CrewPnlPersonRow } from '../../lib/crewPnlSummary'
import { Money } from '../Money'

const HOURS = (n: number): string => n.toLocaleString(undefined, { maximumFractionDigits: 1 })

/**
 * The Jobs list in a person's ledger window: each job the person clocked on, with its hours and billing credit.
 * A desk draws three columns, the two figures in fixed 64 px and 100 px ones. On a phone those two columns left a
 * job's name about a third of the panel, so there a job's name takes the whole line and its two figures stand
 * under it with their names (punch list #520).
 */
export function PersonLedgerJobsList({ row, narrow }: { row: Pick<CrewPnlPersonRow, 'hours' | 'billing' | 'perJob'>; narrow: boolean }) {
  if (narrow) {
    return (
      <div data-ledger-jobs="phone" style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
        {row.perJob.map((l, i) => (
          <div key={`${l.jobId ?? 'x'}-${i}`} data-ledger-job style={{ padding: '0.5rem 0.7rem', borderTop: i === 0 ? undefined : '1px solid var(--border)', fontSize: '0.8125rem' }}>
            <div style={{ overflowWrap: 'anywhere' }}>
              {l.label}
              {l.estimated && <span style={{ color: 'var(--text-muted)', fontSize: '0.6875rem' }}> · estimated split</span>}
            </div>
            <JobFigures hours={l.hours} billing={l.billing} />
          </div>
        ))}
        <div data-ledger-jobs-total style={{ padding: '0.5rem 0.7rem', borderTop: '1px solid var(--border-strong)', fontSize: '0.8125rem', fontWeight: 600 }}>
          <div>Total (clocked crew labor)</div>
          <JobFigures hours={row.hours} billing={row.billing} />
        </div>
      </div>
    )
  }
  return (
    <div data-ledger-jobs="desk" style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
      <div style={{ display: 'flex', gap: '0.6rem', padding: '0.45rem 0.9rem', background: 'var(--bg-subtle)', fontSize: '0.6875rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', fontWeight: 600 }}>
        <span style={{ flex: 1 }}>Job</span>
        <span style={{ width: 64, textAlign: 'right' }}>Hours</span>
        <span style={{ width: 100, textAlign: 'right' }}>Billing credit</span>
      </div>
      {row.perJob.map((l, i) => (
        <div key={`${l.jobId ?? 'x'}-${i}`} style={{ display: 'flex', gap: '0.6rem', padding: '0.45rem 0.9rem', borderTop: '1px solid var(--border)', fontSize: '0.8125rem', alignItems: 'center' }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            {l.label}
            {l.estimated && <span style={{ color: 'var(--text-muted)', fontSize: '0.6875rem' }}> · estimated split</span>}
          </span>
          <span style={{ width: 64, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{HOURS(l.hours)}</span>
          <span style={{ width: 100, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}><Money amount={l.billing} /></span>
        </div>
      ))}
      <div style={{ display: 'flex', gap: '0.6rem', padding: '0.45rem 0.9rem', borderTop: '1px solid var(--border-strong)', fontSize: '0.8125rem', fontWeight: 600 }}>
        <span style={{ flex: 1 }}>Total (clocked crew labor)</span>
        <span style={{ width: 64, textAlign: 'right' }}>{HOURS(row.hours)}</span>
        <span style={{ width: 100, textAlign: 'right' }}><Money amount={row.billing} /></span>
      </div>
    </div>
  )
}

/** A phone's two figures under a job's name, each with its name, one at each end of the line. */
function JobFigures({ hours, billing }: { hours: number; billing: number }) {
  const name = { color: 'var(--text-muted)', fontSize: '0.75rem', fontWeight: 400 } as const
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', marginTop: '0.15rem', fontVariantNumeric: 'tabular-nums' }}>
      <span><span style={name}>Hours </span>{HOURS(hours)}</span>
      <span><span style={name}>Billing credit </span><Money amount={billing} /></span>
    </div>
  )
}
