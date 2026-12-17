import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft } from 'lucide-react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useAiOverlayKeys } from '../../hooks/useAiOverlayKeys'
import { aiTabs, viewNames, type AiView } from '../../lib/bids/aiBoard'
import { bidsTabOpenFor } from '../../lib/bids/bidsTabAccess'
import type { BidPlanSetRow } from '../../lib/bids/bidPlanSets'
import { AiBidPlans, type AiPlansBid } from './AiBidPlans'

type Props = {
  bid: BidWithBuilder
  role: string
  view: AiView
  sets?: BidPlanSetRow[]
  close: () => void
  change: (tab: AiView) => void
  saving: boolean
  plans: AiPlansBid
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
  plans,
  children,
}: Props) {
  const root = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [visited, visit] = useState(view === 'plans')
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
  useAiOverlayKeys({ root, back, close })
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
          <AiBidPlans
            bid={bid}
            sets={sets}
            shown={view === 'plans'}
            {...plans}
          />
        </div>
      )}
      <div className="aiTabBody" hidden={view === 'plans'} ref={body}>
        {children}
      </div>
    </div>,
    document.body,
  )
}
