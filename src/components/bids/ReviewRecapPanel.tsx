import { QuestionPlan } from './QuestionPlan'
import { formatCompactNoteDateTime as when } from '../../utils/dateUtils'
import type { ReviewRecap } from '../../lib/bids/reviewRecap'
import { MoneyText } from '../Money'
import './ReviewJournal.css'

export function ReviewRecapPanel({ recap, bid, preview }: { recap: ReviewRecap; bid: string; preview: boolean }) {
  if (!recap.seen) return <p>Your first full review will give you a starting point for future comparisons.</p>
  const { changes, decisions } = recap
  const cards = changes.map((change, i) => (
    <article key={i}>
      <b>{change.label}</b>
      <div>
        <span>
          <small>Before</small>
          <MoneyText text={change.before} />
        </span>
        <span>
          <small>Now</small>
          <MoneyText text={change.after} />
        </span>
      </div>
    </article>
  ))
  return (
    <section className="rr-recap">
      <h3>Since your last visit</h3>
      <small>{when(recap.seen)} · Previewing keeps changes unread.</small>
      {recap.revisionChanged && decisions.some((d) => d.earlier) && (
        <p className="rr-recheck">
          The source or pricing changed. Check your earlier decisions against the new work.
        </p>
      )}
      {changes.length ? (
        <div className="rr-changes">
          {cards.slice(0, 3)}
          {cards.length > 3 && (
            <details>
              <summary>
                Show {cards.length - 3} more {cards.length === 4 ? 'change' : 'changes'}
              </summary>
              {cards.slice(3)}
            </details>
          )}
        </div>
      ) : (
        <p>There are no new review changes.</p>
      )}
      <h3>Your latest decisions</h3>
      {decisions.length ? (
        decisions.map((d, i) => (
          <article key={i}>
            <small>
              {d.label} · {when(d.at)}
              {d.earlier ? ' · Earlier revision' : ''}
            </small>
            {'question' in d && typeof d.question === 'string' && !d.earlier ? (
              <QuestionPlan bid={bid} question={d.question} kind="answer" auto={preview && i===0}
                lead={text => <><strong>{text}</strong>{d.detail && <div>{d.detail}</div>}</>} />
            ) : <><strong>{d.subject}</strong>{d.detail && <div>{d.detail}</div>}</>}
            {d.earlier && <small>Check this against the current source.</small>}
          </article>
        ))
      ) : (
        <p>You haven’t saved a decision on this bid yet.</p>
      )}
    </section>
  )
}
