import { Money } from '../Money'
import { contractSumLines, type ContractChangeOrderSum } from '../../lib/changeOrders/contractChangeOrders'

/** The total line's room above it, on both of its cells. */
const CONTRACT_SUM_TOTAL_ROOM = { borderTop: '2px solid transparent', paddingTop: 4, marginTop: 3 } as const
/** The rule a sum is drawn under: two pixels, over the amounts' column alone. */
const CONTRACT_SUM_RULE = { ...CONTRACT_SUM_TOTAL_ROOM, borderTop: '2px solid var(--text-muted)' } as const

/**
 * A contract's sum, one fact a line with the values in a column (punch list #491): the contract, its signed
 * change orders, the price now, and what still waits on the customer. The same drawing in every place the
 * contract's change orders are listed.
 */
export function ContractSum({ sum, padding = '9px 12px' }: { sum: ContractChangeOrderSum; padding?: string | number }) {
  return (
    <div data-testid="co-list-sum" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '2px 14px', padding, fontSize: '0.84rem' }}>
      {contractSumLines(sum).map((l) => {
        // The sum's rule is a sum's rule: over the amounts alone and heavier than the lines between a panel's
        // sections, so it never reads as one more of them. The label keeps the same room so the two stay level.
        const room = l.total ? CONTRACT_SUM_TOTAL_ROOM : null
        const rule = l.total ? CONTRACT_SUM_RULE : null
        return [
          <span key={`${l.label}-label`} style={{ ...room, fontWeight: l.total ? 700 : undefined, color: l.quiet ? 'var(--text-muted)' : undefined }}>
            {l.label}
          </span>,
          <span key={`${l.label}-value`} data-sum-rule={l.total ? 'amounts' : undefined} style={{ ...rule, textAlign: 'right', fontWeight: l.quiet ? 500 : 700, color: l.quiet ? 'var(--text-muted)' : 'var(--text-strong)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
            <Money amount={l.cents === null ? null : l.cents / 100} sign={l.signed ? 'both' : 'loss'} />
          </span>,
        ]
      })}
    </div>
  )
}
