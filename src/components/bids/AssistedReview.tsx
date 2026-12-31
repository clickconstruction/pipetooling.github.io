import { suggestedReplies } from '../../lib/bids/questionFocus'
import { QuestionPlan } from './QuestionPlan'
import { useRef, useState } from 'react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { AstraBid, AstraDraft } from '../../lib/bids/astraBid'
import { supabase } from '../../lib/supabase'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import { formatCompactNoteDateTime, formatWorkDateYmdFriendly } from '../../utils/dateUtils'
import { Money } from '../Money'
import { AstraEstimatePanel } from './AstraEstimatePanel'
import { AstraFixtureDraft } from './AstraFixtureDraft'
import { AstraNote } from './AstraSource'
import { RobotRfi } from './RobotRfi'

type Props = {
  bid: BidWithBuilder
  view: AstraBid
  draft: AstraDraft | null
  question?: string
  refresh: () => void
}

function Answer({ bid, event, refresh, question, draft }: Pick<Props, 'bid' | 'refresh' | 'draft'> & {
  event: string
  question: string
}) {
  const [answer, setAnswer] = useState('')
  const replies = suggestedReplies(question)
  const [problem, fail] = useState('')
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)
  async function resume() {
    const text = answer.trim()
    if (!text || sending.current) return
    sending.current = true
    setBusy(true)
    try {
      const response = await withSupabaseRetry(
        () => supabase.rpc('astra_bid', { p_bid: bid.id, p_action: 'answer', p_event: event, p_answer: text }),
        'answer Astra question',
        { maxRetries: 0 },
      )
      const next = response as unknown as AstraBid | null
      if (!next?.decisions?.some(d => d.event === event && d.answer === text && d.by === bid.estimator_id)) {
        fail('Could not confirm your answer. Refresh review to check for another reply or a change to the bid.')
        return
      }
      refresh()
    } catch (error) {
      fail(formatErrorMessage(error, 'Could not confirm your answer.') + ' Refresh review before trying again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="rr-head rr-decision">
      <div className="rr-row">
        <h3>Needs your decision</h3>
        {bid.bid_due_date && <small>Due {formatWorkDateYmdFriendly(bid.bid_due_date)}</small>}
      </div>
      <QuestionPlan bid={bid.id} question={question} kind="open" auto
        lead={text => <p><strong>{text}</strong></p>}
        prose={text => <AstraNote bid={bid.id} digest={draft?.planDigest} text={text} lines={draft?.lines ?? []} />} />
      {replies.length===2 && !answer && <div className="rr-row">
        <small>Start an editable reply</small>
        {replies.map(reply=><button type="button" key={reply} disabled={busy || !!problem}
          onClick={()=>setAnswer(reply)}>{reply}</button>)}
      </div>}
      <label>
        Your answer for Astra
        <textarea value={answer} onChange={e => setAnswer(e.target.value)} maxLength={2000} disabled={busy || !!problem}
          rows={3} placeholder="Include the source or addendum you used." />
      </label>
      <div className="rr-row">
        <button type="button" disabled={busy || !!problem || !answer.trim() || answer.length > 2000}
          onClick={() => void resume()}>{busy ? 'Checking…' : 'Answer and resume'}</button>
        <RobotRfi kind="astra" bidId={bid.id} source={event} question={question} onUse={setAnswer} />
      </div>
      <small>Astra saves your answer and continues on its next turn. Your worksheet stays as it is. Nothing is sent.</small>
      {problem && <p role="alert">{problem}</p>}
    </section>
  )
}

function Basis({ draft, bid }: { draft: AstraDraft; bid: BidWithBuilder }) {
  const estimate = draft.estimate
  if (estimate) {
    const allowances = estimate.items.filter(item => item.method === 'allowance')
    return (
      <>
        {allowances.length > 0 && <p>Allowances already included · <Money amount={allowances.reduce((sum, x) => sum + x.amount, 0)} /></p>}
        <AstraEstimatePanel bid={bid.id} estimate={estimate} counts={draft.lines} digest={draft.planDigest}
          value={bid.bid_value == null ? null : Number(bid.bid_value)} />
      </>
    )
  }
  const priced = draft.lines.filter(x => x.amount != null && x.rate != null)
  const missing = draft.lines.length - priced.length
  return (
    <>
      <div className="rr-row">
        <strong>Saved fixture counts</strong>
        {priced.length > 0 ? <b>Priced fixture subtotal · <Money amount={priced.reduce((sum, x) => sum + (x.amount ?? 0), 0)} /></b>
          : <b>Unpriced</b>}
      </div>
      <p>{priced.length} of {draft.lines.length} lines priced · {missing} unpriced. The full takeoff and travel are still open.</p>
      <details>
        <summary>Check quantities, sheets and rates</summary>
        <AstraFixtureDraft bid={bid.id} result={draft} />
      </details>
    </>
  )
}

function ContinueTakeoff({bid,view,refresh}: Pick<Props,'bid'|'view'|'refresh'>) {
  const [busy,pending]=useState(false)
  const [error,fail]=useState('')
  const writing=useRef(false)
  async function resume() {
    const event=view.event
    if (!event || writing.current) return
    writing.current=true
    pending(true)
    try {
      const response=await withSupabaseRetry(
        () => supabase.rpc('astra_bid',{p_bid:bid.id,p_action:'resume_takeoff',p_event:event}),
        'resume saved takeoff',{maxRetries:0},
      )
      const next=response as unknown as AstraBid|null
      if (next?.state !== 'queued' || !next.event || next.event===event || !next.checkpoint?.planDigest ||
          next.checkpoint.planDigest!==view.checkpoint?.planDigest) {
        fail('Could not confirm the retry. Refresh review to check the current work.')
        return
      }
      refresh()
    } catch(e) {
      fail(formatErrorMessage(e,'Could not confirm the retry.')+' Refresh review before trying again.')
    } finally {
      pending(false)
    }
  }
  return <div>
    <p>Once the issue is fixed, Astra can try the takeoff again with your earlier answers and saved counts. It checks the plan file again first.</p>
    <button type="button" onClick={()=>void resume()} disabled={busy||!!error}>{busy?'Checking…':'Retry from saved counts'}</button>
    {error && <p role="alert">{error}</p>}
  </div>
}

export function AssistedReview({ bid, view, draft, question, refresh }: Props) {
  const decisions = !view.closed && view.step !== 'changed' ? view.decisions ?? [] : []
  return (
    <>
      {!view.closed && view.state === 'waiting' && view.event && question && (
        <Answer key={view.event} bid={bid} event={view.event} question={question} draft={draft} refresh={refresh} />
      )}
      {(draft || decisions.length > 0) && (
        <section aria-label="Saved work" className="rr-head rr-saved">
          {view.state==='held' && view.canResume && view.event && draft?.planDigest && !draft.estimate && (
            <ContinueTakeoff bid={bid} view={view} refresh={refresh}/>
          )}
          {decisions.length > 0 && (
            <details>
              <summary>Your saved answers · {decisions.length}</summary>
              {decisions.map(d => (
                <article className="rr-note" key={d.event}>
                  <small>{formatCompactNoteDateTime(d.at)}</small>
                  <QuestionPlan bid={bid.id} question={d.question.question} kind="answer"
                    lead={text => <><p>{text}</p><p><strong>{d.answer}</strong></p></>} />
                </article>
              ))}
            </details>
          )}
          {draft && <Basis draft={draft} bid={bid} />}
        </section>
      )}
    </>
  )
}
