import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, X } from 'lucide-react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { aiTabs, viewNames, type AiView } from '../../lib/bids/aiBoard'
import { bidsTabOpenFor } from '../../lib/bids/bidsTabAccess'
import type { BidPlanSetRow } from '../../lib/bids/bidPlanSets'
import { AiBidPlans } from './AiBidPlans'

type Props = {
  bid: BidWithBuilder
  role: string
  view: AiView
  sets?: BidPlanSetRow[]
  close: () => void
  change: (tab: AiView) => void
  saving: boolean
  children: ReactNode
}

export function AiBidWorkspace({
  bid,
  role,
  view,
  sets,
  close,
  change,
  saving,
  children,
}: Props) {
  const root = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [visited, visit] = useState(view === 'plans')
  const top = useModalStackEntry()
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const origin = document.activeElement
    back.current?.focus({ preventScroll: true })
    return () => {
      if (origin instanceof HTMLElement) origin.focus({ preventScroll: true })
    }
  }, [])
  useLayoutEffect(() => {
    if (view === 'plans') visit(true)
    else if (body.current) body.current.scrollTop = 0
  }, [view])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        !top() ||
        !root.current ||
        !(e.target instanceof HTMLElement) ||
        !root.current.contains(e.target)
      )
        return
      if (
        e.target.closest('[role="dialog"],dialog,[role="alertdialog"]') !==
          root.current ||
        root.current.querySelector(
          '[role="dialog"],dialog[open],[aria-modal="true"]',
        )
      )
        return
      if (e.key === 'Escape') {
        if (e.target.matches('textarea,input,[contenteditable]')) {
          back.current?.focus({ preventScroll: true })
          return
        }
        e.preventDefault()
        close()
      } else if (e.key === 'Tab') {
        const items = Array.from(
          root.current.querySelectorAll<HTMLElement>(
            'a[href],button,input,select,textarea,[tabindex]',
          ),
        ).filter(
          (el) =>
            el.tabIndex >= 0 &&
            !el.matches(':disabled') &&
            el.getClientRects().length,
        )
        const first = items[0],
          last = items[items.length - 1]
        if (
          first &&
          last &&
          ((e.shiftKey && e.target === first) ||
            (!e.shiftKey && e.target === last))
        ) {
          e.preventDefault()
          ;(e.shiftKey ? last : first).focus()
        }
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [top, close])
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={viewNames[view] + ' · ' + bid.project_name}
      className="aiWorkspace"
      ref={root}
      data-click-bid={bid.id}
    >
      <div className="aiTop">
        <button
          type="button"
          ref={back}
          aria-label="Back to board"
          data-bid-action="AiBoard/back"
          onClick={close}
        >
          <ArrowLeft size={17} />
          <span>Back to board</span>
        </button>
        <select
          aria-label="Bid tab"
          data-bid-action="AiBoard/tab-menu"
          value={view}
          onChange={(e) => change(e.target.value as AiView)}
        >
          {aiTabs
            .filter((t) => t === 'plans' || bidsTabOpenFor(t, role))
            .map((t) => (
              <option key={t} value={t}>
                {viewNames[t]}
              </option>
            ))}
        </select>
        <div>
          <b>{bid.project_name}</b>
          <small>
            {[bid.bid_number, bid.bids_gc_builders?.name || bid.customers?.name]
              .filter(Boolean)
              .join(' · ')}
          </small>
        </div>
        {saving && <span role="status">Saving…</span>}
        <button
          type="button"
          aria-label="Close workspace"
          onClick={close}
          data-bid-action="AiBoard/close"
        >
          <X size={18} />
        </button>
      </div>
      {(visited || view === 'plans') && (
        <div className="aiPlans" hidden={view !== 'plans'}>
          <AiBidPlans bid={bid} sets={sets} />
        </div>
      )}
      <div className="aiTabBody" hidden={view === 'plans'} ref={body}>
        {children}
      </div>
    </div>,
    document.body,
  )
}
