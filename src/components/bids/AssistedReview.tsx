import { suggestedReplies } from '../../lib/bids/questionFocus'
import { QuestionPlan } from './QuestionPlan'
import { useRef, useState, type RefObject } from 'react'
import { ChevronDown } from 'lucide-react'
import { WorkedOutValue as Value } from '../valuesInPlace/ValuesInPlace'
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
  basis: RefObject<HTMLDetailsElement>
  hasHistory: boolean
  refresh: () => void
}

export function Answer({ bid, event, refresh, question, draft }: Pick<Props, 'bid' | 'refresh' | 'draft'> & {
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
    <section className="rr-decision">
      <div className="rr-row">
        <h3>Answer Astra’s question</h3>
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

function Basis({ draft, bid, basis }: { draft: AstraDraft; bid: BidWithBuilder; basis: Props['basis'] }) {
  const estimate = draft.estimate
  const allowances = estimate?.items.filter(item => item.method === 'allowance') ?? []
  const priced = draft.lines.filter(x => x.amount != null && x.rate != null)
  const missing = draft.lines.length - priced.length
  return (
    <details className="rr-basis" ref={basis}>
      <summary>
        <ChevronDown size={18} aria-hidden />
        <span>
          <strong>{estimate ? 'Takeoff and pricing' : 'Saved fixture counts'}</strong>
          <small>{estimate ? <>Compare totals, labor and travel</> : <>
            <Value>{priced.length}</Value> of <Value>{draft.lines.length}</Value> lines priced · <Value>{missing}</Value> unpriced
          </>}</small>
        </span>
        <span className="rr-price">
          {estimate ? <><small>Comparison total</small><Money amount={estimate.total} /></>
            : priced.length ? <><small>Priced fixture subtotal</small><Money amount={priced.reduce((sum, x) => sum + (x.amount ?? 0), 0)} /></>
            : 'Unpriced'}
        </span>
      </summary>
      {estimate ? <>
        {allowances.length > 0 && <p>Allowances already included · <Money amount={allowances.reduce((sum, x) => sum + x.amount, 0)} /></p>}
        <AstraEstimatePanel bid={bid.id} estimate={estimate} counts={draft.lines} digest={draft.planDigest}
          value={bid.bid_value == null ? null : Number(bid.bid_value)} />
      </> : <AstraFixtureDraft bid={bid.id} result={draft} />}
    </details>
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

export function AssistedReview({ bid, view, draft, hasHistory, basis, refresh }: Props) {
  const decisions = !hasHistory && !view.closed && view.step !== 'changed' ? view.decisions ?? [] : []
  return (
    <>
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
          {draft && <Basis draft={draft} bid={bid} basis={basis} />}
        </section>
      )}
    </>
  )
}
