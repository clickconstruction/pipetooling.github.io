import type { CSSProperties } from 'react'
import type { BidDayStrip } from '../../lib/clock/bidDayStrip'

/**
 * A day's bids as a thin strip along the bottom of the day's cell on People → Hours (punch list #488,
 * to-dos/hours-grid-day-bids). One block a kept bid, in the bid's own colour, and no word in the cell: the hours stay
 * what is read. On a wide screen the strip is a press of its own that says *Bids · N*, and a hover says it too. On a
 * phone the whole cell is one press already, so the strip is a picture there and the day's sheet says the words.
 * The blocks and the words are the kernel's (`bidDayStrip.ts`).
 */

const blocksRow: CSSProperties = { display: 'flex', gap: 2, height: 4, width: '100%' }

function Blocks({ strip }: { strip: BidDayStrip }) {
  return (
    <span aria-hidden style={blocksRow}>
      {strip.blocks.map((b) => (
        <span key={b.bidId} data-bid-strip-block style={{ flex: 1, minWidth: 0, borderRadius: 2, background: b.color }} />
      ))}
    </span>
  )
}

export function PeopleHoursGridBidStrip({
  strip,
  leftInset,
  picture = false,
  open = false,
  onToggle,
  onClose,
}: {
  strip: BidDayStrip
  /** Room left at the cell's left edge for what already sits in its corner, in points. */
  leftInset: number
  /** A picture only, with no press: for a cell that is one press already. */
  picture?: boolean
  /** The words are showing. */
  open?: boolean
  onToggle?: () => void
  onClose?: () => void
}) {
  const place: CSSProperties = { position: 'absolute', left: leftInset, right: 4, bottom: 0, zIndex: 5 }
  if (picture) {
    return (
      <span data-bid-strip="picture" style={{ ...place, bottom: 2, pointerEvents: 'none' }}>
        <Blocks strip={strip} />
      </span>
    )
  }
  return (
    <>
      <button
        type="button"
        data-bid-strip="press"
        aria-label={strip.words}
        aria-expanded={open}
        title={strip.words}
        onClick={(e) => {
          e.stopPropagation()
          onToggle?.()
        }}
        onMouseDown={(e) => e.stopPropagation()}
        onMouseLeave={onClose}
        onBlur={onClose}
        style={{
          ...place,
          display: 'block',
          // Four points of colour inside eight of press, so the strip can be hit without covering the hours.
          height: 8,
          minHeight: 0,
          padding: '2px 0',
          margin: 0,
          border: 'none',
          borderRadius: 0,
          background: 'none',
          lineHeight: 0,
          cursor: 'pointer',
        }}
      >
        <Blocks strip={strip} />
      </button>
      {open ? (
        <span
          role="status"
          data-bid-strip-words
          style={{
            position: 'absolute',
            right: 4,
            // Under the cell, never over its hours.
            top: 'calc(100% + 2px)',
            zIndex: 8,
            padding: '2px 7px',
            borderRadius: 6,
            border: '1px solid var(--border-strong)',
            background: 'var(--surface)',
            color: 'var(--text-strong)',
            fontSize: '0.72rem',
            fontWeight: 700,
            lineHeight: 1.3,
            whiteSpace: 'nowrap',
            boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
            pointerEvents: 'none',
          }}
        >
          {strip.words}
        </span>
      ) : null}
    </>
  )
}
