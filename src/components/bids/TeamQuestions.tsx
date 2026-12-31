import { QuestionPlan } from './QuestionPlan'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { AstraFleet } from '../../lib/bids/astraFleet'
import { estimatorLabel, questionForBid } from '../../lib/bids/teamQuestions'
import { formatWorkDateYmdFriendly } from '../../utils/dateUtils'
import { BTN, MUTED } from './twinConsoleStyles'
import './RobotReview.css'

export function TeamQuestions({
  fleet,
  bids,
  select,
}: {
  fleet?: AstraFleet
  bids: ReadonlyMap<string, BidWithBuilder>
  select?: (bid: BidWithBuilder) => void
}) {
  const items = fleet?.teamQuestions?.flatMap(({ id }) => {
    const bid = bids.get(id)
    if (!bid) return []
    const question = questionForBid(fleet, bid)
    return question ? [{ bid, question }] : []
  })
  if (!items?.length) return null
  return (
    <details className="rr-head">
      <summary style={{ cursor: 'pointer' }}>
        <strong>{items.length} open {items.length === 1 ? 'question' : 'questions'} across the team</strong>
      </summary>
      <p style={MUTED}>
        Open questions on assisted bids, soonest due first. The assigned
        estimator answers in Robot Review.
      </p>
      {items.map(({ bid, question }) => (
        <article
          key={bid.id}
          style={{
            borderTop: '1px solid var(--border)',
            paddingBlock: '0.85rem',
          }}
        >
          <strong>
            {bid.project_name} <small>{bid.bid_number}</small>
          </strong>
          <div style={MUTED}>
            {estimatorLabel(bid)}
            {bid.bid_due_date &&
              ' · Due ' + formatWorkDateYmdFriendly(bid.bid_due_date)}
          </div>
          {!select && <p style={{ whiteSpace: 'pre-wrap' }}>{question}</p>}
          <QuestionPlan bid={bid.id} question={question} kind="open"
            lead={select ? text => <p style={{ whiteSpace: 'pre-wrap' }}>{text}</p> : undefined} />
          {select && (
            <button type="button" style={BTN} onClick={() => select(bid)}>
              Open Robot Review
            </button>
          )}
        </article>
      ))}
    </details>
  )
}
