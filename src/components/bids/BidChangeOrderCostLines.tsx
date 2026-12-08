import { MoneyText } from '../Money'
import { formatSignedDollars } from '../../lib/bidDocuments/changeOrderBridge'
import {
  costLineAmountCents,
  costLineUnitPriceCents,
  newCostLine,
  sanitizeQuantityTyping,
  sanitizeUnitPriceTyping,
  type ChangeOrderCostLine,
} from '../../lib/bidDocuments/changeOrderLines'

type BidChangeOrderCostLinesProps = {
  lines: ChangeOrderCostLine[]
  onChange: (next: ChangeOrderCostLine[]) => void
}

const fieldStyle = {
  padding: '0.5rem',
  border: '1px solid var(--border-strong)',
  borderRadius: 4,
  fontSize: '0.875rem',
  boxSizing: 'border-box',
  background: 'var(--surface)',
  color: 'var(--text-strong)',
  fontFamily: 'inherit',
} as const

/**
 * The cost lines of the Bids change-order form: an item, a quantity and a unit price a row,
 * with the row's amount worked out beside them. A credit is a negative unit price. The rows
 * wrap, so on a phone the numbers drop under the item instead of pushing the page sideways.
 */
export function BidChangeOrderCostLines({ lines, onChange }: BidChangeOrderCostLinesProps) {
  const update = (id: string, patch: Partial<ChangeOrderCostLine>) => onChange(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)))
  const remove = (id: string) => onChange(lines.filter((l) => l.id !== id))
  const add = () => onChange([...lines, newCostLine(lines)])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '0.5rem' }}>
      {lines.map((line, index) => {
        const n = index + 1
        const amount = costLineAmountCents(line)
        // An item named with no price is not a mistake: it prints under "Not yet priced".
        const toBePriced = line.item.trim() !== '' && costLineUnitPriceCents(line.unitPrice) === null
        return (
          <div key={line.id} data-testid={`co-cost-line-${n}`} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
            <input
              type="text"
              value={line.item}
              onChange={(e) => update(line.id, { item: e.target.value })}
              placeholder="Item"
              aria-label={`Item, cost line ${n}`}
              style={{ ...fieldStyle, flex: '1 1 14rem', minWidth: 0 }}
            />
            <input
              type="text"
              inputMode="decimal"
              value={line.quantity}
              onChange={(e) => update(line.id, { quantity: sanitizeQuantityTyping(e.target.value) })}
              placeholder="Qty"
              aria-label={`Quantity, cost line ${n}`}
              style={{ ...fieldStyle, width: '4.5rem', textAlign: 'right' }}
            />
            <input
              type="text"
              inputMode="decimal"
              value={line.unitPrice}
              onChange={(e) => update(line.id, { unitPrice: sanitizeUnitPriceTyping(e.target.value) })}
              placeholder="Unit price"
              aria-label={`Unit price, cost line ${n}`}
              title="A credit is a negative price, such as -390"
              style={{ ...fieldStyle, width: '7.5rem', textAlign: 'right' }}
            />
            <strong
              aria-label={`Amount, cost line ${n}`}
              style={{ minWidth: '6.5rem', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontSize: '0.875rem', color: toBePriced ? 'var(--text-amber-800)' : amount === null ? 'var(--text-muted)' : 'var(--text-strong)' }}
            >
              {toBePriced ? 'To be priced' : amount === null ? '—' : <MoneyText text={formatSignedDollars(amount)} />}
            </strong>
            <button
              type="button"
              onClick={() => remove(line.id)}
              aria-label={`Remove cost line ${n}`}
              title="Remove this line"
              style={{ minWidth: 44, minHeight: 36, padding: '0.25rem 0.5rem', background: 'var(--surface)', color: 'var(--text-700)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer', fontFamily: 'inherit', fontSize: '1rem' }}
            >
              ×
            </button>
          </div>
        )
      })}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
        <button
          type="button"
          onClick={add}
          style={{ padding: '0.4rem 0.9rem', background: 'var(--bg-muted)', color: 'var(--text-700)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.875rem' }}
        >
          Add a cost line
        </button>
        {lines.length === 0 ? (
          <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Break the cost into lines. Each one becomes its own cost line on the draft.</span>
        ) : (
          <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Leave the price blank for an item nobody can price yet.</span>
        )}
      </div>
    </div>
  )
}
