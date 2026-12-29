import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PlumbingHistoryContext } from '../../hooks/usePlumbingHistory'
import { boardWins, type boardPermit } from '../../lib/research/boardPermitShare'
import { Money } from '../Money'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { SimilarPlumbingBids } from './SimilarPlumbingBids'
import './BidPermitComparison.css'

type Props = { id: string; name: string; comparison: NonNullable<ReturnType<typeof boardPermit>> }

export function BoardPermitShare({ id, name, comparison }: Props) {
  const [open, setOpen] = useState(false)
  const history = useContext(PlumbingHistoryContext)?.history
  const wins = useMemo(() => boardWins(history, id), [history, id])
  const title = comparison.share + ' of permit' + (wins ? ' · Won median ' + wins.rate + ' from ' + wins.count + (wins.count === 1 ? ' bid' : ' bids') : '')
  return <>
    <button type="button" className="bid-permit-comparison board-permit-share" title={title}
      aria-label={'Compare ' + name + ' · ' + title} aria-haspopup="dialog"
      onKeyDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); setOpen(true) }}>
      <span><WorkedOutValue>{comparison.share}</WorkedOutValue> of permit</span>
      {wins && <span>Won <WorkedOutValue>{wins.rate}</WorkedOutValue></span>}
    </button>
    {open && createPortal(<PermitDialog id={id} name={name} comparison={comparison} close={() => setOpen(false)} />, document.body)}
  </>
}

function PermitDialog({ id, name, comparison, close }: Props & { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { permit, share, amount } = comparison
  const [trial, setTrial] = useState(4)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return <dialog ref={ref} className="bid-permit-comparison board-permit-dialog" aria-label="Permit comparison"
    onCancel={close} onClick={event => { event.stopPropagation(); if (event.target === ref.current) close() }}
    onKeyDown={event => event.stopPropagation()} onPointerDown={event => event.stopPropagation()}>
    <div>
      <header><strong>{name}</strong><button type="button" onClick={close} aria-label="Close comparison">Close</button></header>
      <div>Issued permit · {permit.number} · <Money amount={permit.declared} /></div>
      {'city' in permit && <div>{[permit.city, permit.day].filter(Boolean).join(' · ')}</div>}
      <p>Bid <Money amount={amount} /> · <WorkedOutValue>{share}</WorkedOutValue> of permit</p>
      <div className="board-permit-trial">
        <div>Try {trial.toFixed(2)}% · <Money amount={permit.declared * trial / 100} /></div>
        <input aria-label="Trial percentage" type="range" min="2" max="6" step="0.05" value={trial}
          onChange={event => setTrial(Number(event.target.value))} />
        <div>{[3, 4, 5].map(rate => <button key={rate} type="button" aria-pressed={rate === trial}
          onClick={() => setTrial(rate)}>{rate}%<br /><Money cents={false} amount={permit.declared * rate / 100} /></button>)}</div>
      </div>
      <small>Check the permit scope. Trying a percentage leaves your bid unchanged.</small>
      <SimilarPlumbingBids id={id} amount={amount} declared={permit.declared} />
    </div>
  </dialog>
}
