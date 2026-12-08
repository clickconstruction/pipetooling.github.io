import { useEffect, useId, useState } from 'react'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import type { BidPick } from '../../lib/changeOrders/changeOrderOnJobIo'
import { formatErrorMessage } from '../../utils/errorHandling'
import { CHANGE_ORDER_DOOR_STYLE, changeOrderPressStyle } from './changeOrderLooks'

export type PutOnBidSearchProps = {
  /** Bids whose number or name holds the words typed. */
  search: (query: string) => Promise<BidPick[]>
  /** A bid's words as its door reads them: "BP412 Cedar Hollow Bldg C". */
  bidWords: (bid: BidPick) => string
  /** A bid was picked. The caller confirms and writes. */
  onPick: (bid: BidPick) => void
  /** The write is running, so nothing can be picked twice. */
  busy: boolean
}

/**
 * **Put it on a bid** (punch list #491, PR 3): the press of a change order that names no bid. It turns into a
 * search box right where it stands, and a press on a bid found puts the change order on it.
 */
export function PutOnBidSearch({ search, bidWords, onPick, busy }: PutOnBidSearchProps) {
  const narrow = useNarrowViewport640()
  const boxId = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<{ query: string; bids: BidPick[]; failure: string | null } | null>(null)
  const typed = query.trim()

  useEffect(() => {
    if (!open || typed.length < 2) return
    let live = true
    // A short wait, so a search goes when the typing pauses and not on each letter.
    const timer = setTimeout(() => {
      search(typed)
        .then((bids) => {
          if (live) setFound({ query: typed, bids, failure: null })
        })
        .catch((e: unknown) => {
          if (live) setFound({ query: typed, bids: [], failure: formatErrorMessage(e, 'The search did not finish.') })
        })
    }, 250)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [open, typed, search])

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} style={changeOrderPressStyle('go', narrow)}>
        Put it on a bid
      </button>
    )
  }

  const mine = found && found.query === typed ? found : null
  return (
    <div data-testid="co-put-on-bid" style={{ flexBasis: '100%', display: 'grid', gap: 6, marginTop: 4 }}>
      <label htmlFor={boxId} style={{ fontSize: '0.8125rem', fontWeight: 600 }}>
        Which bid is this change order for?
      </label>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <input
          id={boxId}
          type="search"
          autoFocus
          value={query}
          disabled={busy}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false)
          }}
          placeholder="A bid’s number or name"
          style={{ flex: '1 1 14rem', minWidth: 0, minHeight: narrow ? 44 : undefined, padding: '0.4rem 0.6rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit', fontSize: narrow ? '1rem' : '0.875rem', boxSizing: 'border-box' }}
        />
        <button type="button" onClick={() => setOpen(false)} disabled={busy} style={{ ...CHANGE_ORDER_DOOR_STYLE, minHeight: narrow ? 44 : undefined }}>
          Cancel
        </button>
      </div>
      {typed.length < 2 ? (
        <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Type two letters or more.</span>
      ) : mine === null ? (
        <span role="status" style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
          Searching the bids…
        </span>
      ) : mine.failure !== null ? (
        <span role="alert" style={{ fontSize: '0.8125rem', color: 'var(--text-amber-800)' }}>
          The bids could not be searched: {mine.failure}
        </span>
      ) : mine.bids.length === 0 ? (
        <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Nothing found for “{typed}”. Try the bid’s number, or fewer letters of its name.</span>
      ) : (
        <div role="list" aria-label="Bids found" style={{ display: 'grid', gap: 4 }}>
          {mine.bids.map((bid) => (
            <div role="listitem" key={bid.id}>
              <button
                type="button"
                disabled={busy}
                onClick={() => onPick(bid)}
                style={{ display: 'block', width: '100%', minHeight: narrow ? 44 : undefined, padding: '0.35rem 0.6rem', textAlign: 'left', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text-strong)', fontFamily: 'inherit', fontSize: '0.875rem', cursor: busy ? 'wait' : 'pointer' }}
              >
                <strong>{bidWords(bid)}</strong>
                {(bid.address ?? '').trim() ? <span style={{ color: 'var(--text-muted)' }}> · {(bid.address ?? '').trim()}</span> : null}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
