import { ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { formatSignedDollars } from '../../lib/bidDocuments/changeOrderBridge'
import { contractSummaryRows, type ChangeOrderContractSummary } from '../../lib/bidDocuments/changeOrderContract'

type BidChangeOrderContractSummaryProps = {
  summary: ChangeOrderContractSummary
  /** The earlier change orders are still being read. */
  loading: boolean
  /** Why the earlier change orders could not be read, or null. */
  failure: string | null
  onRetry: () => void
  onEditBid: () => void
}

const pressStyle = {
  padding: '0.3rem 0.75rem',
  background: 'var(--bg-muted)',
  color: 'var(--text-700)',
  border: '1px solid var(--border-strong)',
  borderRadius: 4,
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: '0.8125rem',
} as const

/**
 * What this change order does to the contract price, on the form where the cost is typed:
 * the bid's price, the change orders already signed on it, this one, and the price after it.
 * All four are worked out. The same four lines print in the document.
 */
export function BidChangeOrderContractSummary({ summary, loading, failure, onRetry, onEditBid }: BidChangeOrderContractSummaryProps) {
  const rows = contractSummaryRows(summary)
  const earlierUnknown = loading || failure !== null
  return (
    <div data-testid="co-contract-summary" style={{ marginTop: '0.75rem', padding: '0.75rem', border: '1px solid var(--border)', borderRadius: 4, fontSize: '0.875rem' }}>
      <div style={{ fontWeight: 500, marginBottom: '0.4rem' }}>Contract summary</div>
      <ValueLines>
        {rows.map((row, i) => {
          // Rows 1 and 3 lean on the earlier change orders: while those are unread, neither figure is known.
          const waits = earlierUnknown && (i === 1 || i === 3)
          return (
            <ValueLine key={row.label} label={row.label}>
              {waits ? (
                <span style={{ color: 'var(--text-muted)' }}>{loading ? 'Reading…' : 'Not read'}</span>
              ) : row.cents === null ? (
                <span style={{ color: 'var(--text-muted)' }}>—</span>
              ) : (
                <WorkedOutValue>{formatSignedDollars(row.cents)}</WorkedOutValue>
              )}
            </ValueLine>
          )
        })}
      </ValueLines>
      {failure !== null ? (
        <div role="alert" style={{ marginTop: '0.5rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', fontSize: '0.8125rem', color: 'var(--text-amber-800)' }}>
          <span>The earlier change orders on this bid could not be read: {failure}</span>
          <button type="button" onClick={onRetry} style={pressStyle}>Read them again</button>
        </div>
      ) : null}
      {summary.originalCents === null ? (
        <div style={{ marginTop: '0.5rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
          <span>This bid holds no agreed price or bid value yet. Add one and the revised price works itself out.</span>
          <button type="button" onClick={onEditBid} style={pressStyle}>Edit bid</button>
        </div>
      ) : summary.thisCents === null && failure === null && !loading ? (
        <div style={{ marginTop: '0.5rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Add a cost line and the revised price works itself out.</div>
      ) : null}
    </div>
  )
}
