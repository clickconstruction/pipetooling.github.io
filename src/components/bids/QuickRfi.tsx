import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { FileQuestion, X } from 'lucide-react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { questionAdvice, type Advice } from '../../lib/bids/answerAdvice'
import { BidRfiQueue } from './BidRfiQueue'
import { ReviewSteps } from './AnswerAdvice'
import './QuickRfi.css'

type Access = { bid: BidWithBuilder; user: string }
export const QuickBid = createContext<Access | null>(null)
type Props = {
  bidId: string
  label?: string
  question?: string
  advice?: Advice
  seed?: string
  sheet?: string
  count?: number
  unit?: string
  rate?: number | null
  evidence?: ReactNode
}
export function QuickRfi(props: Props) {
  const access = useContext(QuickBid)
  const [open, show] = useState(false)
  if (!access || access.bid.id !== props.bidId) return null
  return (
    <>
      <button
        type="button"
        className="aa-launch"
        aria-haspopup="dialog"
        onClick={(e) => {
          e.stopPropagation()
          show(true)
        }}
      >
        <FileQuestion size={15} aria-hidden />
        {props.label ?? 'Quick RFI'}
      </button>
      {open &&
        createPortal(
          <Review
            key={JSON.stringify([access.user, access.bid.id, props.question, props.sheet])}
            {...props}
            {...access}
            close={() => show(false)}
          />,
          document.body,
        )}
    </>
  )
}

function Review({
  bid,
  user,
  close,
  question,
  advice,
  count,
  unit,
  rate,
  evidence,
  sheet = '',
  seed = '',
}: Props & Access & { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [answer, write] = useState('')
  const [changed, dirty] = useState(false)
  const [pending, work] = useState(false)
  const [confirm, warn] = useState(false)
  const [saved, say] = useState('')
  useEffect(() => {
    const host = ref.current!
    host.showModal()
    return () => host.close()
  }, [])
  function leave() {
    if (pending) return
    if (confirm) warn(false)
    else if (changed || answer.trim()) warn(true)
    else close()
  }
  return (
    <dialog
      ref={ref}
      aria-label="Quick RFI"
      className={'quick-review' + (question ? ' with-question' : '')}
      onCancel={(e) => {
        e.preventDefault()
        leave()
      }}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="quick-title">
        <div>
          <small>{bid.project_name}</small>
          <h3>Quick RFI</h3>
        </div>
        <button
          className="aa-launch"
          type="button"
          disabled={pending}
          aria-label="Close Quick RFI"
          onClick={leave}
        >
          <X size={18} />
        </button>
      </div>
      {confirm ? (
        <div className="quick-confirm">
          <b>Discard unsaved wording?</b>
          <p>Drafts already saved in RFIs stay there.</p>
          <button type="button" className="aa-launch" onClick={() => warn(false)}>
            Keep editing
          </button>
          <button type="button" className="aa-launch" onClick={close}>
            Discard unsaved wording
          </button>
        </div>
      ) : null}
      <div className="quick-body" hidden={confirm}>
        {question && (
          <section>
            <ReviewSteps
              question={question}
              advice={advice ?? questionAdvice(question)}
              control={{ value: answer, onChange: write }}
              count={count}
              unit={unit}
              rate={rate}
              evidence={evidence}
            />
            <small>Private working note. Copy it to your decision or call notes before closing.</small>
          </section>
        )}
        <section>
          <BidRfiQueue bid={bid} authUser={{ id: user }} quick={{ sheet, seed, dirty, work, say }} />
          {saved && <p role="status">{saved}</p>}
        </section>
      </div>
    </dialog>
  )
}
