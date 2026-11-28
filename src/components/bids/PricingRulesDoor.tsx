/**
 * The Pricing tab's door to Pricing rules (v2.8775): a quiet press on the Workbench's difficulty strip that opens the
 * same window the Bid Board opens, `BidDifficultyPriceModal`, with the same role gates. The rules are the company's
 * and versioned, so the window is not the bid's; only the door stands beside the bid.
 *
 * The door keeps its own open state and draws the window on the page's body. The Pricing tab above it is not drawn
 * again by an open or a close, so the bid, the scroll and every number stay where they were. While the window is open
 * Escape closes it and goes no further, so a drawer open under it stays open. A close hands the keyboard back to the
 * press without moving the page.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useOptionalAuth } from '../../hooks/useAuth'
import { DIFFICULTY_PRICE_WORDS as W } from '../../lib/bids/difficultyPrice'
import type { DifficultyPriceIo } from '../../lib/bids/difficultyPriceIo'
import BidDifficultyPriceModal from './BidDifficultyPriceModal'
import type { ScorecardTargetIo } from './ScorecardTargetRule'

/** A quiet press that reads as one: link blue, underlined, and 44 px tall under a thumb without moving the line. */
const PRESS: CSSProperties = { fontFamily: 'inherit', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-link)', background: 'none', border: 'none', display: 'inline-block', padding: '14px 0', margin: '-14px 0', cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 2, textAlign: 'left' }

export default function PricingRulesDoor({ text, label, io, targetIo }: { text: string; label: string; /** The window's reads, for a test. */ io?: DifficultyPriceIo; targetIo?: ScorecardTargetIo }) {
  const role = useOptionalAuth()?.role
  const [open, setOpen] = useState(false)
  const pressRef = useRef<HTMLButtonElement | null>(null)
  const close = useCallback(() => {
    setOpen(false)
    pressRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, close])

  return (
    <>
      <button ref={pressRef} type="button" style={PRESS} onClick={() => setOpen(true)} aria-label={label} aria-haspopup="dialog" title={W.doorTitle} data-testid="pricing-rules-door">
        {text}
      </button>
      {open && typeof document !== 'undefined' ? createPortal(<BidDifficultyPriceModal role={role} onClose={close} io={io} targetIo={targetIo} />, document.body) : null}
    </>
  )
}
