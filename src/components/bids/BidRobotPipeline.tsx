import { useEffect, useRef, useState } from 'react'
import { Bot, ChevronRight, ChevronsUp, ListOrdered, Undo2, X, CheckCheck, Clock3 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { checkerWords, type AstraFleet } from '../../lib/bids/astraFleet'
import { queueAction, type PipelineEntry } from '../../lib/bids/bidPipeline'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { RobotLine } from '../../lib/bids/robotLine'
import { RobotLineBar } from './RobotLineView'
import './BidRobotPipeline.css'

export function RunLink({ item, open, summary, separateBar }: {
  item: PipelineEntry; open: () => void; summary?: RobotLine | null; separateBar?: boolean
}) {
  // The adjacent action already says Review draft or Answer question.
  const actionNext = item.row?.mine && (item.row.state === 'review' || item.row.state === 'waiting')
  return (
    <button
      type="button"
      className={'run-link ' + item.kind}
      aria-haspopup="dialog"
      title={summary?.timeHint ?? 'See robot pipeline'}
      style={summary?.tone === 'amber' ? { color: 'var(--text-amber-700)' } : undefined}
      onClick={open}
    >
      <Bot size={15} aria-hidden="true" />
      {summary ? <span style={{ minWidth: summary.bar && !separateBar ? 'min(11rem, calc(100% - 20px))' : 0 }}>
        {actionNext && summary.line && summary.timeHint ? 'Astra' : summary.head}
        {summary.line && <span style={{ marginLeft: 6, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>{summary.line}</span>}
        {' '}<ChevronRight size={13} aria-hidden="true" />
        {summary.bar && !separateBar && <span style={{ display: 'block', marginTop: 4 }}>
          <RobotLineBar parts={summary.bar} />
        </span>}
      </span> : <span>
        {item.text} <ChevronRight size={13} aria-hidden="true" />
        <span className="run-detail">{item.detail}</span>
      </span>}
    </button>
  )
}

type Props = {
  id: string
  entries: PipelineEntry[]
  bids: ReadonlyMap<string, BidWithBuilder>
  fleet?: AstraFleet
  refresh?: () => void
  close: () => void
  details: (bid: BidWithBuilder) => void
}
export function BidRobotPipeline({ id, entries, bids, fleet, refresh, close, details }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [selected, pick] = useState(id)
  const [notice, announce] = useState('')
  const [undo, setUndo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const item = entries.find((x) => x.id === selected)
  const target = bids.get(selected)
  const current = item?.row
  const action = queueAction(item, undo)
  const queue = entries.filter((x) => x.kind === 'queue').sort((a, b) => (a.row?.position ?? 0) - (b.row?.position ?? 0))
  const active = entries.filter((x) => x.kind === 'active')
  const waiting = entries.filter((x) => x.kind === 'waiting' || x.kind === 'hold')
  const done = entries.filter((x) => x.kind === 'finished').sort((a, b) => b.time - a.time)
  const name = (key: string) => bids.get(key)?.project_name || 'Bid in another list'
  const first = queue.find((x) => x.row?.position === 1)
  useEffect(() => {
    const d = dialog.current
    d?.showModal()
    return () => d?.close()
  }, [])
  async function move() {
    if (!action || !current?.queueEvent || submitting.current) return
    submitting.current = true
    setBusy(true)
    announce('')
    try {
      const data = await withSupabaseRetry<unknown>(
        () => supabase.rpc('astra_bid', { p_bid: selected, p_action: action, p_event: current.queueEvent! }),
        'update bid priority',
      )
      const result = data as { event?: string; state?: string } | null
      if (!result?.event || result.state !== 'queued' || result.event === current.queueEvent) {
        announce('The queue changed. Check the latest position.')
      } else {
        setUndo(action === 'front' ? result.event : null)
        announce(action === 'front' ? 'Moved to the front. Active work continues.' : 'Previous priority restored.')
      }
    } catch {
      announce('Could not confirm the change. Refresh the queue before retrying.')
    } finally {
      await refresh?.()
      setBusy(false)
      submitting.current = false
    }
  }
  function row(x: PipelineEntry) {
    const n = x.row?.position
    return (
      <button
        type="button"
        key={x.id}
        disabled={busy}
        aria-pressed={x.id === selected}
        className={'pipe-row ' + x.kind}
        onClick={() => {
          pick(x.id)
          announce('')
        }}
      >
        <span className="pipe-index">
          {x.kind === 'queue' ? (
            n
          ) : x.kind === 'active' ? (
            <Bot size={18} />
          ) : x.kind === 'finished' ? (
            <CheckCheck size={16} />
          ) : (
            <Clock3 size={16} />
          )}
        </span>
        <span className="pipe-who">
          <strong>{name(x.id)}</strong>
          <span>{x.detail}</span>
        </span>
        <span className="pipe-state">
          {x.row?.mine ? 'Yours' : bids.get(x.id)?.bid_number ? 'b' + bids.get(x.id)?.bid_number : ''}
        </span>
      </button>
    )
  }
  return (
    <dialog
      ref={dialog}
      className="pipe-panel"
      aria-labelledby="pipe-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="pipe-wrap">
        <header>
          <div>
            <h2 id="pipe-title">
              <ListOrdered size={21} /> Robot pipeline
            </h2>
            <p>{fleet ? 'Astra · ' + checkerWords(fleet) + ' · ' : ''}Central time</p>
          </div>
          <button type="button" aria-label="Close pipeline" onClick={close}>
            <X size={19} />
          </button>
        </header>
        <section className="pipe-focus" aria-live="polite">
          <div className="pipe-brief">
            <span>{name(selected)}</span>
            {current?.position && (
              <b>
                #{current.position} of {fleet?.queued}
              </b>
            )}
          </div>
          <p>
            {item?.text ?? 'This bid has changed. Check its current status.'}{' '}
            {item?.kind === 'queue' ? 'A move leaves active work running.' : item?.detail}
          </p>
          {action && (
            <div className="pipe-action">
              <button type="button" disabled={busy} onClick={() => void move()}>
                {action === 'front' ? (
                  <>
                    <ChevronsUp size={16} />
                    Move to front
                  </>
                ) : (
                  <>
                    <Undo2 size={15} />
                    Undo
                  </>
                )}
              </button>
              {action === 'front' && <span>{first ? name(first.id) : 'The first bid'} moves to #2.</span>}
            </div>
          )}
          {notice && (
            <div className="pipe-notice" role="status">
              {notice}
            </div>
          )}
          <div className="pipe-doors">
            {target && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  close()
                  details(target)
                }}
              >
                {current?.mine && current.state === 'waiting'
                  ? 'Answer question'
                  : current?.mine && current.state === 'review'
                    ? 'Review draft'
                    : 'Open bid status'}{' '}
                <ChevronRight size={14} />
              </button>
            )}
            {refresh && (
              <button type="button" disabled={busy} onClick={() => void refresh()}>
                Refresh
              </button>
            )}
          </div>
        </section>
        <div className="pipe-body">
          <h3>
            Working now <b>{active.length + Number(!!fleet?.busy && !active.some((x) => x.row))}</b>
          </h3>
          {active.map(row)}
          {fleet?.busy && !active.some((x) => x.row) && <p>Astra is busy on another bid.</p>}
          <h3>
            Up next <b>{fleet?.queued ?? queue.length}</b>
          </h3>
          {(fleet?.queued ?? 0) > queue.length && <p>Some bids are private. Positions include the whole Astra queue.</p>}
          {queue.map(row)}
          {waiting.length > 0 && (
            <>
              <h3>
                Waiting or on hold <b>{waiting.length}</b>
              </h3>
              {waiting.map(row)}
            </>
          )}
          {done.length > 0 && (
            <details open={item?.kind === 'finished'}>
              <summary>
                Finished <b>{done.length}</b>
              </summary>
              {done.map(row)}
            </details>
          )}
        </div>
      </div>
    </dialog>
  )
}
