import { SharedPreview } from './QuickRfi'
import {AnswerAdvice} from './AnswerAdvice'
import {questionAdvice} from '../../lib/bids/answerAdvice'
import { FableReview } from './FableReview'
import { EstimateHistory } from './EstimateHistory'
import { QuestionPlan } from './QuestionPlan'
import { useContext, useEffect, useRef, useState } from 'react'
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
import { privateReview, releasedResult, robotReview, reviewStart, setupSteps } from '../../lib/bids/robotReview'
import type { ReadState } from '../../lib/bids/aiBoardReads'
import { ReviewPickerList } from './ReviewPickerList'
import type { PickerReview } from '../../lib/bids/reviewPicker'
import { TeamQuestions } from './TeamQuestions'
import { estimatorLabel, questionForBid } from '../../lib/bids/teamQuestions'
import { BidPickerSearchRow } from './BidPickerSearchRow'
import { AstraSurfaceContext } from './AstraSurface'
import { Activity, ArrowDown, Files, RefreshCw, ArrowLeftRight, MessageCircleQuestion } from 'lucide-react'
import { WorkedOutValue as Value } from '../valuesInPlace/ValuesInPlace'
import { Answer, AssistedReview } from './AssistedReview'
import type { WorksheetLink, ReviewTab } from './ReviewWorksheet'
import { RobotReview, type ReviewJump } from './RobotReview'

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
  const basis = useRef<HTMLDetailsElement>(null)
  const jump = useRef<ReviewJump>(null)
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
  else if (statusOpen) message = 'Close the progress window to check for updates.'
  else if (loading) message = 'Checking this bid…'
  else if (view) {
    message = astraMessage(view)
    if (view.state === 'ready' && !view.visibility)
      message = view.enabled
        ? 'Select “Check Astra’s progress”, then “Ask Astra to bid”.'
        : 'Select “Check Astra’s progress” to see if a worker is available.'
    if (blind)
      message =
        'Blind review. Questions and estimates stay private until released. ' +
        (view.state === 'review' || view.state === 'waiting' || view.state === 'approved'
          ? 'Select “Check Astra’s progress”.'
          : view.state === 'queued'
            ? 'In the queue.'
            : astraMessage(view))
    else if (view.state === 'held' && saved)
      message = 'Fixture counts saved. Takeoff paused. ' + astraMessage(view)
    else if (!result && ['review', 'approved', 'waiting'].includes(view.state))
      message = 'The result is unavailable. Check access and refresh.'
  } else if (hidden) message = 'Blind review. Select “Check Astra’s progress”.'
  else if (legacyWork)
    message =
      'This bid has other robot activity. Open the progress window. An Astra review is unavailable here.'
  else if (steps.length) message = 'Check the following before requesting a robot bid.'
  const review = result || saved || open.length ? robotReview(
    draft ?? result, saved && result?.kind === 'question' ? [result.question, ...open] : open,
  ) : null
  const question = assisted && view?.state === 'waiting' && view.event && result?.kind === 'question'
    ? result.question : undefined
  const ready = assisted && view?.state === 'review' && !view.closed && draft && review
    ? reviewStart(draft, review) : null
  const showSetup = !loading && !result && !saved && !shared && !blind && !statusOpen &&
    !restricted && !error && steps.length > 0 && !['queued','running'].includes(view?.state ?? '')
  const checkCopy = mine && !statusOpen && !bid.bid_date_sent && !bid.outcome && trade?.toLowerCase() === 'plumbing'
  const hasPlans = !!bid.plans_link?.trim()
  const focus = ready?.target
  function showBasis() {
    if (!basis.current) return
    basis.current.open = true
    basis.current.querySelector('summary')?.focus({preventScroll:true})
    basis.current.scrollIntoView({ block: 'start' })
  }
  function nextStep() {
    if (error) return ['refresh', 'Try loading the review again'] as const
    if (question || shared || restricted || statusOpen || loading) return [null, null] as const
    if (blind) return ['status', 'Independent review'] as const
    if (open.length && view?.state !== 'held') return ['questions', 'Check the open robot questions'] as const
    if (ready) return [focus === 'plans' && !hasPlans ? 'status' : ready.target, ready.title] as const
    if (view?.closed) return [null, null] as const
    if (showSetup && !bid.robot_opt_out && !bid.bid_date_sent && !bid.outcome)
      return ['edit', 'Check the bid setup'] as const
    if (!mine) return [null, null] as const
    if (view?.state === 'running') return ['refresh', 'Astra is working'] as const
    if (view?.state === 'queued') return ['refresh', 'Waiting for Astra'] as const
    if (view?.state === 'held') return ['status', 'Check why Astra paused'] as const
    if (view?.state === 'approved' && result) return [null, 'Review approved'] as const
    return ['status', 'Check Astra’s progress'] as const
  }
  const [primary, heading] = nextStep()
  const actions = [
    { key: 'status', label: 'Check Astra’s progress', icon: Activity, show: !restricted, run: status,
      hint: 'Check pickup, progress and options for this bid' },
    { key: 'plans', label: 'Open linked plans', icon: Files, show: hasPlans, run: plans,
      hint: 'Open the plans linked to this bid' },
    { key: 'refresh', label: 'Check for updates', icon: RefreshCw, show: true, run: refresh,
      hint: 'Read the latest work and questions. Unsaved edits will clear.' },
    { key: 'questions', label: 'Review questions', icon: MessageCircleQuestion, show: open.length > 0, run: needs,
      hint: 'Open the other robot questions for this bid' },
    { key: 'edit', label: 'Open bid details', icon: Files, show: showSetup, run: edit,
      hint: 'Check the setup for this bid' },
  ].filter(action => action.show)
  function tools(main: boolean) {
    return actions.filter(a => (a.key === primary) === main).map(({key, label, run, icon: Icon, hint}) => (
      <button type="button" key={key} onClick={run} title={hint} className={main ? 'rr-primary' : undefined}>
        <Icon size={16} aria-hidden />{label}{key === 'questions' && <Value>{open.length}</Value>}
      </button>
    ))
  }
  return (
    <div className="rr-detail">
      <header className="rr-head rr-bar">
        <div className="rr-actions">
          <h2>{bid.project_name} {bid.bid_number != null && <small>Bid <Value>{bid.bid_number}</Value></small>}</h2>
          {close && <button type="button" onClick={close}><ArrowLeftRight size={15} aria-hidden />Choose another bid</button>}
        </div>
        <div className="rr-actions" role="group" aria-label="Tools for this bid">{tools(false)}</div>
      </header>
      <div className={remember ? 'rr-overview rr-pair' : 'rr-overview'}>
        <div className="rr-lead">
          <section className="rr-head rr-start" aria-label="Next step">
            {question && view?.event ? <>
              <small className="rr-kicker">Waiting for you</small>
              <Answer bid={bid} event={view.event} question={question} draft={draft} refresh={refresh} />
            </> : shared ? <>
              <small className="rr-kicker">Team question</small>
              <section aria-label="Shared Astra question">
                <h3>Review Astra’s question</h3>
                <small>Assigned to <Value>{estimatorLabel(bid)}</Value></small>
                <p>{message}</p>
                <QuestionPlan bid={bid.id} question={shared} kind="open" auto
                  lead={text => <p style={{ whiteSpace: 'pre-wrap' }}>{text}</p>} />
                <AnswerAdvice key={shared} advice={questionAdvice(shared)} />
                <SharedPreview key={bid.id + shared} project={bid.project_name || 'Team question'} question={shared}
                  evidence={<QuestionPlan bid={bid.id} question={shared} kind="open" />} />
              </section>
            </> : <>
              <small className="rr-kicker">{primary ? 'Next step' : 'Review status'}</small>
              {heading && <h3>{heading}</h3>}
              {error ? <p role="alert">Status unknown. {error}</p>
                : primary === 'questions' ? <>
                  <p>Read each question against the plans before deciding what to include.</p>
                  {!ready && <p role="status">{message}</p>}
                </>
                : ready ? <p>{focus === 'flags' ? <>Lines to check · <Value>{review?.flagged}</Value>. Start with the cited sheets and rates.</>
                  : focus === 'conflicts' ? 'Compare the notes with the latest drawings and addenda.'
                  : focus === 'estimate' ? 'Check the takeoff, labor and travel against your total.'
                  : focus === 'fixtures' ? 'Compare each quantity and rate with its source.'
                  : 'Astra returned a draft without any lines. Check the current drawings.'}</p>
                : <p role="status">{message}</p>}
              {showSetup && <ul>{steps.map(s => <li key={s}>{s}</li>)}</ul>}
              {draft && !draft.estimate && <p className="rr-partial">Fixture subtotal only. The full takeoff and travel are still open.</p>}
              {tools(true)}
              {(primary === 'fixtures' || primary === 'estimate') && (
                <button type="button" className="rr-primary" onClick={showBasis}>
                  {primary === 'fixtures' ? `Check ${draft?.lines.length === 1 ? '1 item' : (draft?.lines.length ?? 0) + ' items'} and rates` : 'Compare totals'} <ArrowDown size={16} aria-hidden />
                </button>
              )}
              {(primary === 'flags' || primary === 'conflicts') && (
                <button type="button" className="rr-primary" onClick={() => jump.current?.(primary)}>
                  {primary === 'flags' ? 'Review flagged lines' : 'Review plan conflicts'} <ArrowDown size={16} aria-hidden />
                </button>
              )}
            </>}
            {questionRead !== 'read' && mine && (
              <p>{questionRead === 'reading' ? 'Checking other robot questions…'
                : 'Other robot questions could not be checked. Refresh to try again.'}</p>
            )}
            {checkCopy && bid.bid_due_date && bid.bid_due_date < todayYmdInAppTz() && (
              <p>The due date has passed. Confirm this bid is still open before preparing a request.</p>
            )}
          </section>
          {view && (assisted || (view.closed && draft)) && (
            <AssistedReview
              key={'work-' + view.event}
              bid={bid}
              view={view}
              draft={draft}
              basis={basis}
              hasHistory={!!remember?.visit}
              refresh={refresh}
            />
          )}
        </div>
        {remember && <ReviewHistory bid={bid.id} journal={remember} />}
      </div>
      {mine && !blind && !statusOpen && !restricted && view && !shared && (view.state !== 'review' || draft?.estimate) && (
        <FableReview bid={id} refresh={refresh} value={bid.bid_value == null ? null : Number(bid.bid_value)} />
      )}
      {review && (
        <RobotReview
          key={view?.event}
          journal={remember}
          worksheets={worksheets && view?.state==='review' && view.reviewKey && remember ? {
            allowed: worksheets.allowed, open: (tab,indices) => worksheets.open(tab,indices,view.reviewKey!),
          } : undefined}
          activeQuestion={assisted && result?.kind === 'question' ? result.question.trim() : undefined}
          jump={jump}
          review={review}
          bidId={id}
          project={bid.project_name ?? ''}
        />
      )}
      {(mine && !hidden || review) && (
        <footer className="rr-head rr-more" aria-label="History and help">
          {mine && !hidden && <EstimateHistory context="robot" bid={bid} />}
          {checkCopy && <PlanSetCheck digest={draft?.planDigest} />}
          {review && (
            <details className="rr-guidance">
              <summary>What if I see it differently?</summary>
              <p>A second set of eyes on the plans. You decide what belongs in the bid.</p>
              <p>Start with a room you know. Compare Astra’s note with the latest plans and addenda.
                Astra can miss a revision or count the same fixture twice.</p>
              <p>Use your judgment. Skip a suggestion or turn it into a question for the builder.
                Reading notes and editing drafts here won’t change your counts or prices. Nothing gets sent.</p>
            </details>
          )}
        </footer>
      )}
    </div>
  )
}
