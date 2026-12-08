import { Money } from '../Money'
import { contractSumLines, type ContractChangeOrderSum } from '../../lib/changeOrders/contractChangeOrders'

/**
 * A contract's sum, one fact a line with the values in a column (punch list #491): the contract, its signed
 * change orders, the price now, and what still waits on the customer. The same drawing in every place the
 * contract's change orders are listed.
 */
export function ContractSum({ sum, padding = '9px 12px' }: { sum: ContractChangeOrderSum; padding?: string | number }) {
  return (
    <div data-testid="co-list-sum" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '2px 14px', padding, fontSize: '0.84rem' }}>
      {contractSumLines(sum).map((l) => {
        const rule = l.total ? { borderTop: '1px solid var(--border-strong)', paddingTop: 3, marginTop: 2 } : null
        return [
          <span key={`${l.label}-label`} style={{ ...rule, color: l.quiet ? 'var(--text-muted)' : undefined }}>
            {l.label}
          </span>,
          <span key={`${l.label}-value`} style={{ ...rule, textAlign: 'right', fontWeight: l.quiet ? 500 : 700, color: l.quiet ? 'var(--text-muted)' : 'var(--text-strong)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
            <Money amount={l.cents === null ? null : l.cents / 100} sign={l.signed ? 'both' : 'loss'} />
          </span>,
        ]
      })}
    </div>
  )
}
