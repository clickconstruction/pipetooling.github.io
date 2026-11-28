/**
 * A bid's house line as a press (the owner, 2026-11-28): the house and the development's name, which
 * open the Development window. The Bid Board draws it under a bid's name in its three layouts and in
 * an open row's Development field. A bid with no development draws nothing.
 *
 * It is a button, so a row that opens on a click leaves the press alone (`handleBidBoardRowClick`
 * skips a click on a button). With no host listening the press goes to the page instead of doing nothing.
 */
import type { CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import type { BidWithDevelopment } from '../../lib/bids/bidBoardDevelopment'
import { DEVELOPMENT_LINE_NAV, developmentLineTitle, developmentPageHref, developmentWindowAskFor } from '../../lib/developments/developmentWindow'
import { openDevelopmentWindow } from '../../lib/developments/developmentWindowDoor'
import DevelopmentHouseIcon from '../icons/DevelopmentHouseIcon'

export function DevelopmentLinePress({ bid, variant = 'line', style }: { bid: BidWithDevelopment; /** `line`: the small grey line with the house. `field`: an open row's value, in the row's own size, no house. */ variant?: 'line' | 'field'; style?: CSSProperties }) {
  const navigate = useNavigate()
  const ask = developmentWindowAskFor(bid)
  if (!ask) return null
  const line = variant === 'line'
  return (
    <button
      type="button"
      data-testid="bid-development-press"
      data-nav={DEVELOPMENT_LINE_NAV}
      title={developmentLineTitle(ask.name)}
      onClick={() => {
        if (!openDevelopmentWindow(ask)) navigate(developmentPageHref(ask.id))
      }}
      style={{
        display: line ? 'flex' : 'inline-flex',
        alignItems: 'center',
        gap: '0.25rem',
        maxWidth: '100%',
        minWidth: 0,
        padding: 0,
        borderWidth: 0,
        background: 'none',
        fontFamily: 'inherit',
        fontSize: line ? '0.75rem' : 'inherit',
        color: 'var(--text-link)',
        cursor: 'pointer',
        textAlign: 'left',
        ...style,
      }}
    >
      {line ? <DevelopmentHouseIcon size={11} style={{ flexShrink: 0 }} /> : null}
      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ask.name}</span>
    </button>
  )
}
