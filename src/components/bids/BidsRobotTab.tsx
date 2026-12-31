import { FableReview } from './FableReview'
import { EstimateHistory } from './EstimateHistory'
import { QuestionPlan } from './QuestionPlan'
import { useContext, useEffect, useState } from 'react'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { useReviewJournal } from '../../hooks/useReviewJournal'
import { ReviewHistory } from './ReviewJournal'
import { PlanSetCheck } from './PlanSetCheck'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { supabase } from '../../lib/supabase'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import { bidNumberMatchesQuery, type LedgerPrefixMap } from '../../lib/ledgerDisplayPrefixes'
import { bidPickerEmptyWords } from '../../lib/bids/bidPickerEmptyWords'
import { astraMessage, type AstraBid } from '../../lib/bids/astraBid'
import { privateReview, releasedResult, robotReview, setupSteps } from '../../lib/bids/robotReview'
import type { ReadState } from '../../lib/bids/aiBoardReads'
import { ReviewPickerList } from './ReviewPickerList'
import type { PickerReview } from '../../lib/bids/reviewPicker'
import { TeamQuestions } from './TeamQuestions'
import { estimatorLabel, questionForBid } from '../../lib/bids/teamQuestions'
import { BidPickerSearchRow } from './BidPickerSearchRow'
import { AstraSurfaceContext } from './AstraSurface'
import { AssistedReview } from './AssistedReview'
import type { WorksheetLink, ReviewTab } from './ReviewWorksheet'
import { RobotReview } from './RobotReview'

export function RobotBidPicker({
  bids,
  onlyMine,
  setMine,
  isMine,
  prefixMap,
  select,
  review,
}: {
  review: PickerReview
  bids: BidWithBuilder[]
  onlyMine: boolean
  setMine: (mine: boolean) => void
  isMine: (b: BidWithBuilder) => boolean
  prefixMap: LedgerPrefixMap
  select: (b: BidWithBuilder) => void
}) {
  const [query, search] = useState('')
  const surface = useContext(AstraSurfaceContext)
  const scope = onlyMine ? bids.filter(isMine) : bids
  const term = query.trim().toLowerCase()
  const matches = term
    ? scope.filter(
        (b) =>
          bidNumberMatchesQuery(b, term, prefixMap) ||
          [b.project_name, b.address, b.customers?.name, b.bids_gc_builders?.name].some((v) =>
            v?.toLowerCase().includes(term),
          ),
      )
    : scope
  return (
    <>
      <h2>Robot Review</h2>
      <p>See where each bid stands. Open a question to read it, or choose a bid to review the work.</p>
      <TeamQuestions fleet={review.restricted ? undefined : surface?.fleet} bids={new Map(bids.map(b => [b.id, b]))} select={select} />
      <BidPickerSearchRow
        query={query}
        onQueryChange={search}
        onlyMyBids={onlyMine}
        onOnlyMyBidsChange={setMine}
      />
      <ReviewPickerList
        review={review}
        allBids={bids}
        bids={matches}
        searching={!!term}
        prefixMap={prefixMap}
        onSelectBid={select}
        empty={bidPickerEmptyWords({
          total: bids.length,
          onlyMyBids: onlyMine,
          mine: scope.length,
          query,
          clearQuery: () => search(''),
          showEveryBid: () => setMine(false),
        })}
      />
    </>
  )
}

type Props = {
  worksheets?: { allowed: WorksheetLink['allowed']; open:(tab:ReviewTab,indices:number[],token:string)=>void }
  bid: BidWithBuilder
  userId?: string
  restricted: boolean
  trade: string | null
  questions: string[]
  questionRead: ReadState
  refreshQuestions: () => void
  status: () => void
  plans: () => void
  edit: () => void
  needs: () => void
  close?: () => void
  legacyWork: boolean
  statusOpen: boolean
}

export function BidsRobotTab(props: Props) {
  const { bid, userId, restricted } = props
  const surface = useContext(AstraSurfaceContext)
  const row = surface?.row?.(bid.id)
  const [refresh, reload] = useState(0)
  // Drop the entire review, including unsaved drafts, when its authority or run changes.
  const key = JSON.stringify([
    userId,
    restricted,
    bid.id,
    bid.estimator_id,
    bid.robot_way,
    bid.bid_date_sent,
    bid.plans_link,
    bid.robot_opt_out,
    bid.plan_pages,
    bid.service_type_id,
    bid.distance_from_office,
    bid.priced_on_set_id,
    bid.design_drawing_plan_date,
    bid.outcome,
    bid.selected_bid_version_id,
    props.statusOpen,
    row?.mine !== false,
    !!row?.hidden,
    row?.queueEvent,
    row?.state,
    refresh,
  ])
  const mine = !!userId && userId === bid.estimator_id && !restricted && row?.mine !== false
  return (
    <ScopedReview
      key={key}
      {...props}
      mine={mine}
      hidden={!!row?.hidden}
      refresh={() => {
        reload((n) => n + 1)
        props.refreshQuestions()
        surface?.refresh?.()
      }}
    />
  )
}

function ScopedReview({
  worksheets,
  bid,
  restricted,
  mine,
  hidden,
  trade,
  questions,
  questionRead,
  status,
  plans,
  edit,
  needs,
  close,
  refresh,
  legacyWork,
  statusOpen,
}: Props & { mine: boolean; hidden: boolean; refresh: () => void }) {
  const [view, show] = useState<AstraBid | null>()
  const [error, fail] = useState('')
  const id = bid.id
  useEffect(() => {
    if (!mine || statusOpen) return
    let current = true
    void withSupabaseRetry(
      () => supabase.rpc('astra_bid', { p_bid: id, p_action: 'status' }),
      'read bid review',
    )
      .then((data) => {
        if (!current) return
        const snapshot = data as unknown as AstraBid | null
        if (snapshot != null && typeof snapshot.state !== 'string') throw new Error('Invalid bid status')
        show(snapshot)
        fail('')
      })
      .catch((err) => {
        if (!current) return
        show(null)
        fail(formatErrorMessage(err, 'Could not read the robot review.'))
      })
    return () => {
      current = false
    }
  }, [id, mine, statusOpen])
  const surface = useContext(AstraSurfaceContext)
  const shared = !restricted && !mine && !hidden && !statusOpen
    ? questionForBid(surface?.fleet, bid) : null
  const loading = mine && view === undefined && !error
  const blind = hidden || (view && privateReview(view)) ||
    (bid.robot_way === 'blind' && !bid.bid_date_sent && !!view && !view.closed)
  const result = blind || statusOpen ? null : releasedResult(view ?? null)
  const assisted = mine && !blind && !statusOpen && !bid.robot_opt_out && !bid.bid_date_sent &&
    !bid.outcome && bid.robot_way === 'beside' && view && !view.closed &&
    ['waiting', 'queued', 'running', 'held', 'review', 'approved'].includes(view.state)
  const journal = useReviewJournal(id, assisted ? view : null)
  const remember = assisted && view?.reviewKey && view.event ? journal : undefined
  const saved = assisted && view?.checkpoint?.kind === 'draft' && !view.checkpoint.estimate &&
    ['waiting', 'queued', 'running', 'held'].includes(view.state) && view.step !== 'changed'
    ? view.checkpoint : null
  const draft = result?.kind === 'draft' ? result : saved
  const open =
    questionRead === 'read' &&
    mine &&
    !blind &&
    !loading &&
    !error &&
    !statusOpen &&
    (bid.robot_way === 'beside' || !!bid.bid_date_sent)
      ? questions
      : []
  const steps = setupSteps(bid, trade)
  let message =
    'Astra has not returned a review here. Check the plans and pickup status before requesting work.'
  if (restricted) message = 'This account cannot open a private estimate.'
  else if (shared) message = 'Read only · The assigned estimator answers and resumes Astra.'
  else if (!mine)
    message = bid.estimator_id
      ? 'Only the assigned estimator can open Astra’s review.'
      : 'Astra’s review is private until an estimator is assigned.'
  else if (statusOpen) message = 'Close Robot status to refresh the review.'
  else if (loading) message = 'Checking this bid…'
  else if (view) {
    message = astraMessage(view)
    if (view.state === 'ready' && !view.visibility)
      message = view.enabled
        ? 'Open Robot status and choose Ask Astra to bid.'
        : 'Check worker availability in Robot status.'
    if (blind)
      message =
        'Blind review. Questions and estimates stay private until released. ' +
        (view.state === 'review' || view.state === 'waiting' || view.state === 'approved'
          ? 'Open Robot status to check progress.'
          : view.state === 'queued'
            ? 'In the queue.'
            : astraMessage(view))
    else if (view.state === 'held' && saved)
      message = 'Fixture counts saved. Takeoff paused. ' + astraMessage(view)
    else if (view.state === 'review' && !view.closed && result)
      message = 'A second set of eyes on the plans. You decide what belongs in the bid.'
    else if (!result && ['review', 'approved', 'waiting'].includes(view.state))
      message = 'The result is unavailable. Check access and refresh.'
  } else if (hidden) message = 'Blind review. Open Robot status to check progress.'
  else if (legacyWork)
    message =
      'This bid has other robot activity. Check Robot status for progress. An Astra review is unavailable here.'
  else if (steps.length) message = 'Check the following before requesting a robot bid.'
  return (
    <>
      <header className="rr-head">
        <div className="rr-row">
          <h2>
            {bid.project_name} <small>{bid.bid_number}</small>
          </h2>
          {close && (
            <button type="button" onClick={close}>
              Change bid
            </button>
          )}
        </div>
        {mine && !hidden && !shared && <EstimateHistory context="robot" bid={bid}/>}
        {shared && (
          <section aria-label="Shared Astra question">
            <h3>Astra’s question</h3>
            <small>{estimatorLabel(bid)}</small>
            <QuestionPlan bid={bid.id} question={shared} kind="open" auto
              lead={text => <p style={{ whiteSpace: 'pre-wrap' }}>{text}</p>} />
          </section>
        )}
        {error ? <p role="alert">Status unknown. {error}</p> : <p role="status">{message}</p>}
        {(result || saved || open.length > 0) && (
          <details className="rr-guidance">
            <summary>What if I see it differently?</summary>
            <p>
              Start with a room you know. Compare Astra’s note with the latest plans and addenda.
              Astra can miss a revision or count the same fixture twice.
            </p>
            <p>
              Use your judgment. Skip a suggestion or turn it into a question for the builder.
              Reading notes and editing drafts here won’t change your counts or prices. Nothing gets sent.
            </p>
          </details>
        )}
        {questionRead !== 'read' && mine && (
          <p>
            {questionRead === 'reading'
              ? 'Checking other robot questions…'
              : 'Other robot questions could not be checked. Refresh to try again.'}
          </p>
        )}
        {!loading && !result && steps.length > 0 && (
          <ul>
            {steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        )}
        <div className="rr-row">
          {!restricted && (
            <button type="button" onClick={status}>
              Robot status
            </button>
          )}
          {open.length > 0 && (
            <button type="button" onClick={needs}>
              Review questions
            </button>
          )}
          {bid.plans_link?.trim() && (
            <button type="button" onClick={plans}>
              Review plans
            </button>
          )}
          {!restricted && !result && steps.length > 0 && (
            <button type="button" onClick={edit}>
              Open bid details
            </button>
          )}
          <button type="button" onClick={refresh}>
            Refresh review
          </button>
        </div>
        {mine && !statusOpen && !bid.bid_date_sent && !bid.outcome && trade?.toLowerCase() === 'plumbing' && (
          <>
            {bid.bid_due_date && bid.bid_due_date < todayYmdInAppTz() && (
              <p>The due date has passed. Confirm this bid is still open before preparing a request.</p>
            )}
            <PlanSetCheck digest={draft?.planDigest} />
          </>
        )}
      </header>
      {mine && !blind && !statusOpen && !restricted && view && !shared && (view.state !== 'review' || draft?.estimate) && (
        <FableReview bid={id} refresh={refresh} value={bid.bid_value == null ? null : Number(bid.bid_value)} />
      )}
      {remember && <ReviewHistory bid={bid.id} journal={remember} />}
      {view && (assisted || (view.closed && draft)) && (
        <AssistedReview
          key={'work-' + view.event}
          bid={bid}
          view={view}
          draft={draft}
          question={result?.kind === 'question' ? result.question : undefined}
          refresh={refresh}
        />
      )}
      {(result || saved || open.length > 0) && (
        <RobotReview
          key={view?.event}
          journal={remember}
          worksheets={worksheets && view?.state==='review' && view.reviewKey && remember ? {
            allowed: worksheets.allowed, open: (tab,indices) => worksheets.open(tab,indices,view.reviewKey!),
          } : undefined}
          activeQuestion={assisted && result?.kind === 'question' ? result.question.trim() : undefined}
          review={robotReview(draft ?? result, saved && result?.kind === 'question' ? [result.question, ...open] : open)}
          bidId={id}
          project={bid.project_name ?? ''}
        />
      )}
    </>
  )
}
