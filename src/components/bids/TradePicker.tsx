/**
 * The trade picker in the Bids header and over the tabs of Materials: one button with the trade on screen, its icon and an arrow,
 * and under it a menu of the trades the person may see. It took the place of a button for each trade.
 *
 * Enter, Space, ↓ or ↑ on the button opens the menu on the trade that is on. ↑ and ↓ walk it, Home and
 * End jump, Enter picks, Escape closes and changes nothing, and the button has the focus again each
 * time. A press anywhere else closes it. A person with one trade has nothing to pick, so theirs reads
 * as a plain label. What is drawn is `lib/bids/tradePicker.ts`; what a pick does is the page's.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { useCloseOnOutsideClick } from '../../hooks/useCloseOnOutsideClick'
import { tradeMenuStart, tradeMenuStep, tradePickerView, type PickerTrade } from '../../lib/bids/tradePicker'
import { TradeIcon } from '../icons/TradeIcon'

/** The room the menu keeps from the screen's right edge. */
const GUTTER = 8

const FACE: CSSProperties = {
  position: 'relative',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.45rem',
  flexShrink: 0,
  maxWidth: '100%',
  boxSizing: 'border-box',
  // The height of the Trades | GC switch beside it, button or label.
  height: 34,
  padding: '0 0.75rem',
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  background: 'var(--bg-blue-tint)',
  color: 'var(--text-blue-500)',
  fontSize: '0.875rem',
  fontWeight: 600,
  lineHeight: 1.25,
}
const NAME: CSSProperties = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }

export function TradePicker({ trades, selectedId, onPick, off = false, phone = false }: {
  trades: readonly PickerTrade[]
  selectedId: string
  /** Told only when the pick is another trade. */
  onPick: (id: string) => void
  /** Followup → By builder lists every trade, so there the picker stands dimmed and does not open. */
  off?: boolean
  /** A phone: rows of 44 px, and a 44 px target on the button. */
  phone?: boolean
}) {
  const [asked, setAsked] = useState(false)
  const [lit, setLit] = useState(0)
  const [shift, setShift] = useState(0)
  const box = useRef<HTMLSpanElement>(null)
  const press = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const rows = useRef<Array<HTMLButtonElement | null>>([])
  const menuId = useId()
  const open = asked && !off

  const shut = useCallback(() => setAsked(false), [])
  useCloseOnOutsideClick(box, open, shut)

  // A long trade name can make the menu wider than the room beside the button: it slides left to fit.
  useLayoutEffect(() => {
    const at = open ? menu.current?.getBoundingClientRect() : null
    const over = at ? at.right - (document.documentElement.clientWidth - GUTTER) : 0
    setShift(at && over > 0 ? -Math.min(over, Math.max(0, at.left - GUTTER)) : 0)
  }, [open])

  useEffect(() => {
    if (open) rows.current[lit]?.focus({ preventScroll: true })
  }, [open, lit])

  const view = tradePickerView(trades, selectedId)
  if (view.kind === 'none') return null
  const dim: CSSProperties = off ? { opacity: 0.5 } : {}
  if (view.kind === 'label') {
    return (
      <span role="group" aria-label={`Trade: ${view.trade.name}`} style={{ ...FACE, ...dim }}>
        <TradeIcon trade={view.trade.name} />
        <span style={NAME}>{view.trade.name}</span>
      </span>
    )
  }

  const openMenu = () => {
    setLit(tradeMenuStart(trades, selectedId))
    setAsked(true)
  }
  const close = () => {
    setAsked(false)
    press.current?.focus({ preventScroll: true })
  }
  const onKey = (e: KeyboardEvent) => {
    if (!open) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      openMenu()
      return
    }
    if (e.key === 'Escape') {
      // It stops here, so nothing under the menu also closes.
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'Tab') {
      setAsked(false)
    } else {
      const next = tradeMenuStep(lit, e.key, trades.length)
      if (next == null) return
      e.preventDefault()
      setLit(next)
    }
  }

  return (
    <span ref={box} onKeyDown={onKey} style={{ position: 'relative', display: 'inline-flex', flexShrink: 0, maxWidth: '100%' }}>
      <button
        ref={press}
        type="button"
        data-bid-action="TradePicker/open-trades"
        aria-label={view.current ? `Trade: ${view.current.name}` : 'Pick a trade'}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={off}
        title={off ? 'By builder shows every trade' : undefined}
        onClick={() => (open ? close() : openMenu())}
        style={{ ...FACE, ...dim, fontFamily: 'inherit', cursor: off ? 'default' : 'pointer' }}
      >
        {view.current && <TradeIcon trade={view.current.name} />}
        <span style={NAME}>{view.current?.name ?? 'Pick a trade'}</span>
        <ChevronDown size={16} strokeWidth={2.25} aria-hidden style={{ flexShrink: 0, marginRight: '-0.2rem' }} />
        {phone && <span aria-hidden style={{ position: 'absolute', inset: '-5px 0' }} />}
      </button>
      {open && (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label="Trade"
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: shift,
            zIndex: 20,
            minWidth: 'max(100%, 11.5rem)',
            maxWidth: `calc(100vw - ${GUTTER * 2}px)`,
            boxSizing: 'border-box',
            padding: 4,
            background: 'var(--surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: 8,
            boxShadow: '0 12px 32px rgba(17, 24, 39, 0.18)',
          }}
        >
          {trades.map((t, i) => {
            const on = t.id === selectedId
            return (
              <button
                key={t.id}
                ref={(el) => { rows.current[i] = el }}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                tabIndex={-1}
                // The name the trade buttons had in Button history, so a pick still counts with the old ones.
                data-bid-action="Bids/set-selected-service-type-id"
                onMouseEnter={() => setLit(i)}
                onClick={() => {
                  close()
                  if (!on) onPick(t.id)
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  width: '100%',
                  minHeight: phone ? 44 : 38,
                  boxSizing: 'border-box',
                  padding: '0.35rem 0.6rem',
                  border: 'none',
                  borderRadius: 5,
                  background: on ? 'var(--bg-blue-tint)' : i === lit ? 'var(--bg-muted)' : 'transparent',
                  color: on ? 'var(--text-blue-500)' : 'var(--text-strong)',
                  fontFamily: 'inherit',
                  fontWeight: on ? 600 : 400,
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <TradeIcon trade={t.name} />
                <span style={{ ...NAME, flex: '1 1 auto' }}>{t.name}</span>
                {on && <Check size={16} strokeWidth={2.5} aria-hidden style={{ flexShrink: 0 }} />}
              </button>
            )
          })}
        </div>
      )}
    </span>
  )
}
