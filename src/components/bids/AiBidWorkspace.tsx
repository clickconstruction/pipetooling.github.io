import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft } from 'lucide-react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { aiTabs, viewNames, type AiView } from '../../lib/bids/aiBoard'
import { bidsTabOpenFor } from '../../lib/bids/bidsTabAccess'
import type { BidPlanSetRow } from '../../lib/bids/bidPlanSets'
import { AiBidPlans } from './AiBidPlans'

const WINDOWS =
  '[role="dialog"],[role="alertdialog"],[aria-modal="true"],dialog[open]'

/** A window on screen over the open bid. One left open in a tab that is now hidden does not count. */
function windowOver(root: HTMLElement, within: ParentNode) {
  return Array.from(within.querySelectorAll(WINDOWS)).some(
    (el) =>
      !el.contains(root) &&
      // The board stays drawn under the open bid with `visibility: hidden`, which counts as visible unless asked.
      (el.checkVisibility?.({ visibilityProperty: true }) ?? true),
  )
}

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
  /** The key the workspace may act on: nothing stood over it when the key went down. */
  const mine = useRef<KeyboardEvent | null>(null)
  /** The last field typed in, which a press on an empty area leaves behind. */
  const typed = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)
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
    // Asked before any other listener hears the key. A window over the bid closes on this same
    // key, and by the time `key` runs the workspace would already read as the top one.
    function before(e: KeyboardEvent) {
      const within = e.target === document.body ? document : root.current
      const free =
        top() && root.current && within && !windowOver(root.current, within)
      mine.current = free ? e : null
    }
    function type(e: Event) {
      if (
        (e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement) &&
        root.current?.contains(e.target)
      )
        typed.current = e.target
    }
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        mine.current !== e ||
        !root.current ||
        !(e.target instanceof HTMLElement)
      )
        return
      // A press on an empty area hands the focus to the body, which is still this bid.
      if (e.target === document.body) {
        if (e.key !== 'Escape') return
        e.preventDefault()
        // Words just typed get the same step first as Escape inside their field.
        const field = typed.current
        typed.current = null
        if (field?.isConnected && field.value)
          back.current?.focus({ preventScroll: true })
        else close()
        return
      }
      if (!root.current.contains(e.target)) return
      if (
        e.target.closest('[role="dialog"],dialog,[role="alertdialog"]') !==
        root.current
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
    window.addEventListener('keydown', before, true)
    window.addEventListener('keydown', key)
    window.addEventListener('input', type, true)
    return () => {
      window.removeEventListener('keydown', before, true)
      window.removeEventListener('keydown', key)
      window.removeEventListener('input', type, true)
    }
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
