import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import type { ContractChangeOrders } from '../../lib/changeOrders/contractChangeOrders'
import type { ContractDoor, ContractNoPrice, SiblingChip } from '../../lib/changeOrders/changeOrderContractStrip'
import { ContractSum } from './ContractSum'
import { CHANGE_ORDER_DOOR_STYLE, CHANGE_ORDER_TONE_WORDS, changeOrderPressStyle } from './changeOrderLooks'

export type ChangeOrderContractStripProps = {
  /** True while the contract is being read. */
  loading: boolean
  /** Why the contract could not be read, or null. */
  failure: string | null
  onRetry: () => void
  /** The doors to the bid, the job and the site. Empty when the change order names none of them. */
  doors: ContractDoor[]
  /** The change order names a bid. False draws the line that says it names none. */
  hasBid: boolean
  /** The contract's change orders, or null when no bid was read to add them up on. */
  list: ContractChangeOrders | null
  chips: SiblingChip[]
  /** The contract's amounts show only when the bid's price was read. */
  showMoney: boolean
  /** The bid keeps no price, so the sum's *Contract* and *Now* are blank: the line that says why, with the bid's door. */
  noPrice?: ContractNoPrice | null
  /** The link kept to the finished Google Doc, or null. */
  finalCopyUrl: string | null
  /** A draft with no link yet: the press that takes the person to the box the link goes in. */
  onAddFinalCopy?: () => void
  /** Copy this change order and open the Google Doc template. */
  onCopyDoc: () => void
  /** A signed change order that is on no job yet: the words and the press that puts it on one. */
  needsYou?: { words: ReactNode; press: ReactNode } | null
  /** A change order whose bill went out: the words that say so, and the door to the bill. No one's move. */
  standing?: { words: ReactNode; press: ReactNode } | null
  /** A change order that names no bid: the press that puts it on one, or the words that say why it cannot yet. */
  noBidPress?: ReactNode
}

const SIDE = 12

/**
 * The *This contract* strip under a change order's title (punch list #491, PR 2): whose contract this is,
 * as doors to the bid, the job and the site, the contract's sum as it stands now, the other change orders on
 * it as chips, and the Google Doc copy with the link to the final copy.
 */
export function ChangeOrderContractStrip({ loading, failure, onRetry, doors, hasBid, list, chips, showMoney, noPrice = null, finalCopyUrl, onAddFinalCopy, onCopyDoc, needsYou = null, standing = null, noBidPress = null }: ChangeOrderContractStripProps) {
  const narrow = useNarrowViewport640()
  const thumb: CSSProperties = narrow ? { minHeight: 44, display: 'inline-flex', alignItems: 'center' } : {}
  const rowPad: CSSProperties = { padding: `7px ${SIDE}px` }
  return (
    <section data-testid="co-contract-strip" aria-label="This contract" style={{ border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', margin: '0.75rem 0 1rem', overflow: 'hidden', fontSize: '0.875rem' }}>
      <h2 style={{ margin: 0, padding: `7px ${SIDE}px`, borderBottom: '1px solid var(--border)', background: 'var(--bg-subtle)', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>This contract</h2>
      {loading ? (
        <div role="status" style={{ ...rowPad, color: 'var(--text-muted)' }}>
          Reading this contract…
        </div>
      ) : null}
      {failure !== null ? (
        <div role="alert" style={{ ...rowPad, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', color: 'var(--text-amber-800)' }}>
          <span>This contract could not be read: {failure}</span>
          <button type="button" onClick={onRetry} style={changeOrderPressStyle('quiet', narrow)}>
            Read it again
          </button>
        </div>
      ) : null}
      {!loading && failure === null ? (
        <>
          <div data-testid="co-contract-doors" style={{ ...rowPad, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: narrow ? '0 18px' : '4px 22px' }}>
            {doors.map((door) => (
              <span key={`${door.kind}-${door.href}`} style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6, minWidth: 0 }}>
                <span style={{ color: 'var(--text-muted)' }}>{door.label}</span>
                <Link to={door.href} title={`Open the ${door.label.toLowerCase()}`} style={{ ...CHANGE_ORDER_DOOR_STYLE, ...thumb, fontSize: 'inherit', minWidth: 0, overflowWrap: 'anywhere' }}>
                  {door.kind === 'site' ? '⌂ ' : ''}
                  {door.words} ›
                </Link>
              </span>
            ))}
            {!hasBid ? <span style={{ color: 'var(--text-muted)' }}>This change order names no bid, so its contract cannot be added up here.</span> : null}
            {!hasBid ? noBidPress : null}
          </div>
          {needsYou ? (
            <div data-testid="co-contract-needs-you" style={{ ...rowPad, borderTop: '1px solid var(--border)', background: 'var(--bg-amber-tint)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '6px 12px' }}>
              <span style={{ color: 'var(--text-amber-800)' }}>{needsYou.words}</span>
              {needsYou.press}
            </div>
          ) : null}
          {standing ? (
            <div data-testid="co-contract-standing" style={{ ...rowPad, borderTop: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '6px 12px' }}>
              <span style={{ color: 'var(--text-green-700)' }}>{standing.words}</span>
              {standing.press}
            </div>
          ) : null}
          {list && showMoney ? (
            <div style={{ borderTop: '1px solid var(--border)' }}>
              <ContractSum sum={list.sum} padding={`8px ${SIDE}px`} />
              {noPrice ? (
                <div data-testid="co-contract-no-price" style={{ padding: `0 ${SIDE}px 8px`, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: narrow ? '0 12px' : '2px 12px', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                  <span>{noPrice.words}</span>
                  <Link to={noPrice.door.href} style={{ ...CHANGE_ORDER_DOOR_STYLE, ...thumb, fontSize: 'inherit' }}>
                    {noPrice.door.words} ›
                  </Link>
                </div>
              ) : null}
            </div>
          ) : null}
          {chips.length > 0 ? (
            <div data-testid="co-contract-chips" style={{ ...rowPad, borderTop: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: narrow ? '0 8px' : 6 }}>
              {chips.map((chip) => {
                const look: CSSProperties = {
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '2px 9px',
                  borderRadius: 999,
                  border: `1px solid ${chip.here ? 'var(--border-strong)' : 'var(--border)'}`,
                  background: chip.here ? 'var(--bg-subtle)' : 'var(--surface)',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: chip.here ? 'var(--text-strong)' : CHANGE_ORDER_TONE_WORDS[chip.tone],
                  textDecoration: 'none',
                  whiteSpace: 'nowrap',
                }
                if (chip.href === null) {
                  return (
                    <span key={chip.key} aria-current="page" style={look}>
                      {chip.label}
                    </span>
                  )
                }
                // A chip is a small press: on a phone it sits in a box a thumb can find.
                return (
                  <Link key={chip.key} to={chip.href} title="Open this change order" style={{ ...thumb, textDecoration: 'none' }}>
                    <span style={look}>{chip.label}</span>
                  </Link>
                )
              })}
            </div>
          ) : null}
        </>
      ) : null}
      <div data-testid="co-contract-copy" style={{ ...rowPad, borderTop: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: narrow ? '0 18px' : '4px 18px' }}>
        {finalCopyUrl ? (
          <a href={finalCopyUrl} target="_blank" rel="noopener noreferrer" style={{ ...CHANGE_ORDER_DOOR_STYLE, ...thumb }}>
            ▤ Final copy ›
          </a>
        ) : onAddFinalCopy ? (
          <button type="button" onClick={onAddFinalCopy} style={{ ...CHANGE_ORDER_DOOR_STYLE, ...thumb }}>
            Add the final copy’s link
          </button>
        ) : null}
        <button type="button" onClick={onCopyDoc} style={{ ...CHANGE_ORDER_DOOR_STYLE, ...thumb }}>
          Copy &amp; open Google Doc
        </button>
      </div>
    </section>
  )
}
