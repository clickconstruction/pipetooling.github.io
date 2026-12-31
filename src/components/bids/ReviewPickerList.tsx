import { QuestionPlan } from './QuestionPlan'
import { useContext, useEffect, useRef, useState, type ComponentProps } from 'react'
import { ChevronRight, Info, LockKeyhole, MessageSquareText, X } from 'lucide-react'
import { type PickerReview, reviewSummary, type ReviewSummary } from '../../lib/bids/reviewPicker'
import {
  ROBOT_LINE_STEPS,
  ROBOT_LINE_PART_FILL,
  ROBOT_LINE_PART_WORDS,
  ROBOT_LINE_STEP_WORDS,
  robotLineBarWords,
} from '../../lib/bids/robotLine'
import { loadRobotsBeside } from '../../lib/bids/robotsBesideStore'
import { bidDisplayName } from '../../lib/bids/bidFormatting'
import { estimatorLabel, questionForBid } from '../../lib/bids/teamQuestions'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { EmptyState } from '../EmptyState'
import { BidEvidenceRail } from '../search/UnifiedSearchResultRow'
import { AstraSurfaceContext } from './AstraSurface'
import { BidPickerStandardList, bidWithBuilderEvidence } from './BidPickerStandardList'
import { useReviewRecaps } from '../../hooks/useReviewRecaps'
import type { ReviewRecap } from '../../lib/bids/reviewRecap'
import { ReviewRecapPanel } from './ReviewRecapPanel'
import './ReviewPickerList.css'

const changedFilter = 'Changed since my last visit'
const filters = ['With questions', 'Ready to review', changedFilter] as const
type Filter = (typeof filters)[number]
function filterWords(choice: Filter, n: number | null, incomplete: boolean) {
  if (choice === changedFilter) return <>{choice} <b>{n ?? '—'}</b></>
  if (choice === 'Ready to review')
    return n === null ? <>Ready to check <b>—</b></> : <><b>{n}</b> {n === 1 ? 'bid' : 'bids'} ready to check</>
  if (n === null) return <>Bids with open questions <b>—</b></>
  if (!n) return incomplete ? 'No visible open questions in this list' : 'No open questions in this list'
  return <><b>{n}</b> {n === 1 ? 'bid' : 'bids'} with open questions</>
}

type Panel = { id: string; questionsFirst: boolean; recapFirst?: boolean }

function Track({ summary }: { summary: ReviewSummary }) {
  return (
    <span className="rr-track" aria-hidden="true">
      {summary.bar ? (
        summary.bar.map((part, i) => <i key={i} style={{ background: ROBOT_LINE_PART_FILL[part] }} />)
      ) : summary.tone === 'private' ? (
        <LockKeyhole size={14} />
      ) : (
        <Info size={14} />
      )}
    </span>
  )
}

function ReviewCells({
  bid,
  summary,
  recap,
  open,
  select,
}: {
  bid: BidWithBuilder
  summary: ReviewSummary
  recap?: ReviewRecap
  open: (panel: Panel) => void
  select: () => void
}) {
  const name = [bid.bid_number, bidDisplayName(bid)].filter(Boolean).join(' · ')
  const { questions, bar, label } = summary
  const count = questions?.length
  const words =
    count === undefined
      ? 'Question count private or unavailable'
      : count + (count === 1 ? ' open question' : ' open questions')
  return (
    <>
      <button
        type="button"
        className="rr-stage"
        data-tone={summary.tone}
        aria-haspopup="dialog"
        aria-label={name + ' · ' + label + ' · Show robot progress'}
        title={bar ? robotLineBarWords(bar) : summary.detail}
        onClick={() => open({ id: bid.id, questionsFirst: false })}
      >
        <Track summary={summary} />
        <span>{label}</span>
      </button>
      <span className="rr-open">
        {count ? (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={'Show ' + words + ' for ' + name}
            onClick={() => open({ id: bid.id, questionsFirst: true })}
          >
            <MessageSquareText size={15} aria-hidden />
            {count} open
          </button>
        ) : (
          <span aria-label={words} title={words}>
            {count === 0 && <MessageSquareText size={14} aria-hidden />}
            {count ?? '—'}
          </span>
        )}
      </span>
      <span className="rr-visit-cell">
        {recap && (
          <button
            type="button"
            aria-haspopup="dialog"
            data-changed={!!recap.changes.length}
            aria-label={recap.label + ' · ' + name + ' · See changes and decisions'}
            onClick={() => open({ id: bid.id, questionsFirst: false, recapFirst: true })}
          >
            {recap.label}
          </button>
        )}
      </span>
      <button
        type="button"
        className="rr-due"
        onClick={select}
        title={'Open ' + name}
        aria-label={'Open ' + name + ' in Robot Review'}
      >
        <BidEvidenceRail evidence={bidWithBuilderEvidence(bid)} stacked />
        <ChevronRight size={15} aria-hidden />
      </button>
    </>
  )
}

function ReviewPanel({
  bid,
  summary,
  questionsFirst,
  recapFirst,
  recap,
  close,
  select,
}: {
  bid: BidWithBuilder
  summary: ReviewSummary
  questionsFirst: boolean
  recapFirst?: boolean
  recap?: ReviewRecap
  close: () => void
  select: () => void
}) {
  const shared = questionForBid(useContext(AstraSurfaceContext)?.fleet, bid)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  const { questions, bar } = summary
  const notes = questions?.length ? (
    <section>
      <h3>Open questions · {questions.length}</h3>
      {questions.map((text, i) => (
        <div key={i}>
          {text === shared ? (
            <QuestionPlan bid={bid.id} question={text} kind="open" auto={questionsFirst}
              lead={words => <p className="rr-ask"><MessageSquareText size={17} aria-hidden />{words}</p>} />
          ) : <p className="rr-ask"><MessageSquareText size={17} aria-hidden />{text}</p>}
        </div>
      ))}
      <p>
        {summary.mine
          ? 'Check the plans before answering in Robot Review.'
          : estimatorLabel(bid) + ' can answer in Robot Review.'}
      </p>
    </section>
  ) : (
    <p>
      {questions
        ? 'There are no open questions for you here.'
        : 'The question count is private or unavailable.'}
    </p>
  )
  return (
    <dialog className="rr-panel" ref={ref} onCancel={close} aria-labelledby="rr-panel-title">
      <header>
        <h2 id="rr-panel-title">{bidDisplayName(bid) || 'Robot progress'}</h2>
        <button type="button" aria-label="Close progress" onClick={close}>
          <X size={19} />
        </button>
      </header>
      <div>
        {bid.bid_number} · {estimatorLabel(bid)}
      </div>
      {recapFirst &&
        (recap ? (
          <ReviewRecapPanel recap={recap} bid={bid.id} preview={!!recapFirst && !shared} />
        ) : (
          <p>Your comparison is unavailable. Check the current review.</p>
        ))}
      {questionsFirst && notes}
      <h3>{summary.label}</h3>
      {bar && (
        <ol>
          {bar.map((part, i) => (
            <li key={i}>
              <i style={{ background: ROBOT_LINE_PART_FILL[part] }} />
              <strong>{ROBOT_LINE_STEP_WORDS[ROBOT_LINE_STEPS[i] ?? 'number']}</strong>
              <span>{ROBOT_LINE_PART_WORDS[part]}</span>
            </li>
          ))}
        </ol>
      )}
      {summary.detail && <p>{summary.detail}</p>}
      {!questionsFirst && notes}
      {!recapFirst && recap && <ReviewRecapPanel recap={recap} bid={bid.id} preview={false} />}
      <button type="button" className="rr-enter" onClick={select}>
        Open Robot Review <ChevronRight size={16} aria-hidden />
      </button>
    </dialog>
  )
}

export function ReviewPickerList({
  review,
  allBids,
  ...props
}: ComponentProps<typeof BidPickerStandardList> & { review: PickerReview; allBids: BidWithBuilder[] }) {
  const surface = useContext(AstraSurfaceContext)
  const visits = useReviewRecaps(allBids, review, surface?.row)
  const [filter, setFilter] = useState<Filter | null>(null)
  const [panel, open] = useState<Panel | null>(null)
  // Keep only the id, never a copy of a question after a refresh or change of owner.
  const summaries = new Map<string, ReviewSummary>()
  function get(bid: BidWithBuilder) {
    const saved = summaries.get(bid.id)
    if (saved) return saved
    const current = reviewSummary(bid, review, surface?.fleet, surface?.row?.(bid.id))
    summaries.set(bid.id, current)
    return current
  }
  const match = (bid: BidWithBuilder, choice: Filter) =>
    choice === changedFilter
      ? !!visits.recaps?.get(bid.id)?.changes.length
      : choice === 'With questions'
        ? !!get(bid).questions?.length
        : get(bid).tone === 'ready'
  const active = panel && props.bids.find((b) => b.id === panel.id)
  const failed = !review.trainingIds || Object.values(review.reads).some((read) => typeof read !== 'string')
  const pending = Object.values(review.reads).includes('reading')
  return (
    <div className="rr-picker" data-recaps={!!visits.recaps?.size}>
      <BidPickerStandardList
        {...props}
        searching={props.searching || !!filter}
        columns={{
          matches: filter ? (bid) => match(bid, filter) : undefined,
          toolbar: (visible) => (
            <>
              <div className="rr-tools">
                <details>
                  <summary>
                    <Info size={15} aria-hidden /> Robot progress
                  </summary>
                  <p>
                    {ROBOT_LINE_STEPS.map((key) => ROBOT_LINE_STEP_WORDS[key]).join(' → ')}. Select a stage
                    for details. Each step follows the Bid Board.
                  </p>
                  <p>
                    Counts include only the open questions you can read. A dash means the count is private or
                    unavailable.
                  </p>
                  <p>
                    Changes compare your assigned assisted bids with your last full review. Select a change to
                    preview it without marking it seen.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      visits.refresh()
                      review.refresh()
                    }}
                  >
                    Refresh progress and questions
                  </button>
                </details>
                {filters.map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    aria-pressed={filter === choice}
                    onClick={() => setFilter(filter === choice ? null : choice)}
                  >
                    {filterWords(choice,
                      pending || failed || (choice === changedFilter && (visits.pending || visits.failed))
                        ? null
                        : visible.filter((bid) => match(bid, choice)).length,
                      choice === 'With questions' && (review.capped || visible.some(bid => !get(bid).questions)),
                    )}
                  </button>
                ))}
              </div>
              {visits.failed && (
                <p role="status">
                  Some comparisons could not load.{' '}
                  <button type="button" onClick={visits.refresh}>
                    Try again
                  </button>
                </p>
              )}
              {filter === changedFilter && visits.pending && <p role="status">Checking your visits…</p>}
              {pending && <p role="status">Checking robot progress and questions…</p>}
              {!pending && (failed || review.capped) && (
                <p role="status">
                  Some progress or questions may be missing.{' '}
                  <button
                    type="button"
                    onClick={() => {
                      if (!review.trainingIds) void loadRobotsBeside()
                      review.refresh()
                    }}
                  >
                    Refresh
                  </button>
                </p>
              )}
              {filter &&
                !(filter === changedFilter && (visits.pending || visits.failed)) &&
                !visible.some((bid) => match(bid, filter)) &&
                !pending &&
                !failed && (
                  <EmptyState
                    compact
                    main="No bids match this filter."
                    next={{ label: 'Clear filter', onPress: () => setFilter(null) }}
                  />
                )}
            </>
          ),
          heading: (
            <span className="rr-headings" aria-hidden="true">
              <span>Robot progress</span>
              <span>Open questions</span>
              {visits.recaps?.size ? <span>Last visit</span> : null}
              <span>Bid status</span>
            </span>
          ),
          cells: (bid) => (
            <ReviewCells
              recap={visits.recaps?.get(bid.id)}
              bid={bid}
              summary={get(bid)}
              open={open}
              select={() => props.onSelectBid(bid)}
            />
          ),
        }}
      />
      <div className="rr-legend">
        {(['done', 'now', 'waiting', 'todo'] as const).map((part, i) => (
          <span key={part}>
            <i style={{ background: ROBOT_LINE_PART_FILL[part] }} />
            {['Done', 'In progress', 'Needs input', 'Not reached'][i]}
          </span>
        ))}
      </div>
      {active && (
        <ReviewPanel
          bid={active}
          summary={get(active)}
          questionsFirst={panel.questionsFirst}
          recapFirst={panel.recapFirst}
          recap={visits.recaps?.get(active.id)}
          close={() => open(null)}
          select={() => props.onSelectBid(active)}
        />
      )}
    </div>
  )
}
