/** Stable pricing doors. Supplier status retains its own desk, comparison or robot handler. */
import { useEffect, useRef, useState, useId, type ReactNode } from 'react'
import { ChevronDown, Printer, Truck, Users } from 'lucide-react'
import './PricingShareMenu.css'

type Item = {
  key: 'print' | 'csv' | 'review' | 'fixtures' | 'd22audit' | 'plugquote' | 'plugschedule' | 'robot'
  label: string
  hint?: string
  disabled?: boolean
  title?: string
  /** Draw a separator above this item. */
  dividerBefore?: boolean
  /** Render as an indented child of the item above (elbow connector, smaller type). */
  childOfPrevious?: boolean
  onPick: () => void
}

export function PricingShareMenu({
  status,
  canShare,
  shareDisabled,
  shareTitle,
  onShare,
  csvDisabled,
  csvTitle,
  fixturesDisabled,
  fixturesTitle,
  onPrint,
  onCsv,
  onReview,
  onCopyFixtures,
  onOpenD22Audit,
  onPlugInQuote,
  onPlugInSchedule,
  onPriceWithRobot,
  robotDisabled,
  robotTitle,
}: {
  status?: ReactNode
  canShare: boolean
  shareDisabled: boolean
  shareTitle: string
  onShare: () => void
  csvDisabled: boolean
  csvTitle: string
  fixturesDisabled: boolean
  fixturesTitle: string
  onPrint: () => void
  onCsv: () => void
  onReview: () => void
  onCopyFixtures: () => void
  /** Ledger-writer roles only — omit to hide the "Division 22 codes" item. */
  onOpenD22Audit?: () => void
  /** Cost-side roles only — omit to hide the "Plug in a quote" item (RFQ v2.2630). */
  onPlugInQuote?: () => void
  /** Cost-side roles only — omit to hide "Plug in the fixture schedule" (Submittals stage 1, v2.3460). */
  onPlugInSchedule?: () => void
  /** Cost-side roles only — omit to hide "Price it with the robot" (Price Matrix PR 2). */
  onPriceWithRobot?: () => void
  robotDisabled?: boolean
  robotTitle?: string
}) {
  const items: Item[] = [
    { key: 'print', label: 'Print', hint: 'the price you’re viewing', onPick: onPrint },
    {
      key: 'csv',
      label: 'Download CSV',
      disabled: csvDisabled,
      title: csvDisabled ? csvTitle : undefined,
      onPick: onCsv,
    },
    {
      key: 'review',
      label: 'Print all prices — review',
      hint: 'every price option in one document',
      dividerBefore: true,
      onPick: onReview,
    },
    {
      key: 'fixtures',
      label: 'Supply house prices',
      hint: 'your parts list by Division 22 — names + counts, none of your prices — copy it or send a quote link',
      disabled: fixturesDisabled,
      title: fixturesDisabled ? fixturesTitle : undefined,
      dividerBefore: true,
      onPick: onCopyFixtures,
    },
    ...(onOpenD22Audit
      ? [
          {
            key: 'd22audit',
            label: 'Division 22 codes',
            hint: 'audit every fixture name — pin the missing codes',
            childOfPrevious: true,
            onPick: onOpenD22Audit,
          } satisfies Item,
        ]
      : []),
    ...(onPlugInQuote
      ? [
          {
            key: 'plugquote',
            label: 'Plug in a quote',
            hint: 'paste a supply house reply — prices land on each part',
            childOfPrevious: true,
            onPick: onPlugInQuote,
          } satisfies Item,
        ]
      : []),
    ...(onPlugInSchedule
      ? [
          {
            key: 'plugschedule',
            label: 'Plug in the fixture schedule',
            hint: 'paste the plan’s schedule — the compare then says which picks are as specified',
            childOfPrevious: true,
            onPick: onPlugInSchedule,
          } satisfies Item,
        ]
      : []),
    ...(onPriceWithRobot
      ? [
          {
            key: 'robot',
            label: 'Price it with the robot',
            hint: 'reads the quotes in your folders, builds the best-price matrix',
            childOfPrevious: true,
            disabled: robotDisabled,
            title: robotDisabled ? robotTitle : undefined,
            onPick: onPriceWithRobot,
          } satisfies Item,
        ]
      : []),
  ]

  const supplier = items.slice(3)
  return (
    <div className="wb-price-actions">
      <div className="wb-price-supplier">
        {status}
        <PriceActionsMenu name="Supplier quote tools" items={supplier}>
          {!status && (
            <>
              <Truck size={16} />
              <span>Prices from suppliers</span>
            </>
          )}
        </PriceActionsMenu>
      </div>
      {canShare && (
        <button
          type="button"
          title={shareTitle}
          aria-label="Share with team"
          disabled={shareDisabled}
          onClick={onShare}
        >
          <Users size={16} />{' '}
          <span>
            Share<span className="wb-long"> with team</span>
          </span>
        </button>
      )}
      <PriceActionsMenu name="Print & export" items={items.slice(0, 3)}>
        <Printer size={16} />
        <span className="wb-long">Print &amp; export</span>
        <span className="wb-short">Export</span>
      </PriceActionsMenu>
    </div>
  )
}

function PriceActionsMenu({ name, items, children }: { name: string; items: Item[]; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const node = menu.current
    if (node) {
      const box = node.getBoundingClientRect()
      node.style.transform =
        'translateX(' + (Math.min(0, window.innerWidth - box.right - 10) + Math.max(0, 10 - box.left)) + 'px)'
      if (box.bottom > window.innerHeight - 8 && box.top > window.innerHeight / 2) {
        node.style.top = 'auto'
        node.style.bottom = 'calc(100% + 6px)'
      }
      node.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true })
    }
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const close = () => setOpen(false)
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        close()
        trigger.current?.focus()
        return
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
      const cells = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('button:enabled') ?? [])
      const index = cells.indexOf(document.activeElement as HTMLButtonElement)
      const n = cells.length
      if (n)
        cells[
          e.key === 'End' ? n - 1 : e.key === 'Home' ? 0 : (index + (e.key === 'ArrowDown' ? 1 : -1) + n) % n
        ]?.focus()
      e.preventDefault()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', key, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', key, true)
      window.removeEventListener('resize', close)
    }
  }, [open])
  return (
    <div ref={root} className="wb-price-menu">
      <button
        type="button"
        ref={trigger}
        aria-label={name}
        title={name}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        {children}
        <ChevronDown size={14} />
      </button>
      {open && (
        <div id={id} ref={menu} role="menu" aria-label={name}>
          {items.map((it) => (
            <button
              key={it.key}
              type="button"
              role="menuitem"
              title={it.title}
              disabled={it.disabled}
              onClick={() => {
                setOpen(false)
                trigger.current?.focus({ preventScroll: true })
                it.onPick()
              }}
            >
              {it.label}
              {it.hint && <small>{it.hint}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
