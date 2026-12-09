/**
 * The Estimates list's *For* cell (punch list #491): a change order's bid and job as doors, or the
 * words for one that is on neither. The table stacks the doors, a phone card runs them on one line.
 */
import { Link } from 'react-router-dom'
import { CHANGE_ORDER_DOOR_STYLE, changeOrderDoorThumb } from '../changeOrders/changeOrderLooks'
import type { EstimateListFor as EstimateListForValue } from '../../lib/estimates/estimateListFor'

export default function EstimateListFor({ value, card = false }: { value: EstimateListForValue; card?: boolean }) {
  if (value.kind === 'none') return null
  if (value.kind === 'stray') {
    return (
      <span data-testid="estimate-list-for-stray" style={{ fontSize: '0.8125rem', color: 'var(--text-amber-800)', fontWeight: 600 }}>
        {value.words}
      </span>
    )
  }
  return (
    <span
      data-testid="estimate-list-for"
      style={{
        display: 'flex',
        flexDirection: card ? 'row' : 'column',
        flexWrap: card ? 'wrap' : 'nowrap',
        gap: card ? '0 0.9rem' : '0.15rem',
        alignItems: card ? 'center' : undefined,
        minWidth: 0,
        fontSize: '0.8125rem',
        lineHeight: 1.35,
      }}
    >
      {value.doors.map((door) => (
        <span key={door.kind} style={{ display: 'inline-flex', alignItems: card ? 'center' : 'baseline', gap: '0.35rem', minWidth: 0 }}>
          <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>{door.label}</span>
          <Link
            to={door.href}
            title={`Open the ${door.label.toLowerCase()}`}
            style={{ ...CHANGE_ORDER_DOOR_STYLE, minWidth: 0, overflowWrap: 'anywhere', display: 'inline-flex', alignItems: 'center', ...changeOrderDoorThumb(card, true) }}
          >
            {door.words}
          </Link>
        </span>
      ))}
    </span>
  )
}
