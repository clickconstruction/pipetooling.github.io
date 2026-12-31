import { EmptyState } from '../EmptyState'
import { Money } from '../Money'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Clock3,
  Sparkles,
  UserRound,
} from 'lucide-react'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { useBidFlowFacts } from '../../hooks/useBidFlowFacts'
import { useMatchMedia } from '../../hooks/useMatchMedia'
import {
  aiFilters,
  countFilters,
  describeBid,
  filterNames,
  groups,
  inFilter,
  matchesSearch,
  onAiBoard,
  orderRows,
  viewNames,
  type AiDue,
  type AiFilter,
  type AiRow,
  type AiView,
} from '../../lib/bids/aiBoard'
import {
  filterCountKnown,
  needsCountState,
  readFailure,
  type AiReadName,
  type AiReads,
} from '../../lib/bids/aiBoardReads'
import {
  aiListPlaceFor,
  aiRowId,
  type AiListPlace,
} from '../../lib/bids/aiModePlace'
import { landOnBidFlowTarget } from '../../lib/bids/bidFlowLanding'
import type { BidFormFocus } from '../../lib/bids/bidFormFocus'
import type { GcPacket } from '../../lib/bids/gcPackets'
import { plainSentence } from '../../lib/valuesInPlace'
import { robotLinePlain } from '../../lib/bids/robotLine'
import {
  isBodyScrollLockHeld,
  subscribeBodyScrollLock,
} from '../../lib/bodyScrollLock'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { AiBidSheet } from './AiBidSheet'
import { AiBoardFailedReads } from './AiBoardFailedReads'
import { BidRobotLine, type BidRobotLineDoors } from './BidRobotLine'
import './aiBoard.css'

export function BidModeSwitch({
  ai,
  change,
}: {
  ai: boolean
  change: (ai: boolean) => void
}) {
  return (
    <div className="bidModes" role="group" aria-label="Bid mode">
      <button
        type="button"
        data-bid-action="Board/human-mode"
        aria-pressed={!ai}
        onClick={() => change(false)}
      >
        <UserRound size={15} /> All boards
      </button>
      <button
        type="button"
        data-bid-action="Board/ai-mode"
        aria-pressed={ai}
        onClick={() => change(true)}
      >
        <Sparkles size={15} /> Open bids
      </button>
    </div>
  )
}

const stages = [
  'plans',
  'counts',
  'takeoffs',
  'labor',
  'pricing',
  'cover-letter',
] as const
const evidence = {
  plans: 'Plan or project link',
  counts: 'Count rows',
  takeoffs: 'Takeoff lines',
  labor: 'Open labor',
  pricing: 'Price assignments or bid value',
  'cover-letter': 'Proposal room',
} as const
/** An empty filter in its own words. Two of these are good news. */
const nothingIn: Record<AiFilter, string> = {
  all: 'No open bids.',
  needs: 'Nothing waiting on you.',
  working: 'No robot is working on a bid right now.',
  late: 'Nothing past due.',
  mine: 'None of these bids are yours.',
}
type Open = (bid: BidWithBuilder, view: AiView) => void
type Props = {
  bids: BidWithBuilder[]
  trade: string
  sets: ReadonlyMap<string, readonly unknown[]>
  packets: Readonly<Record<string, GcPacket[]>>
  robot: BidRobotLineDoors
  open: Open
  /** The bid open over the board. The board stays drawn under it, so the page keeps its length and its scroll. */
  openBidId: string | null
  /** The bid whose details lie over the list, on a screen too narrow for both. The address holds it. */
  details: string | null
  showDetails: (bidId: string | null) => void
  place: AiListPlace
  setPlace: (next: (was: AiListPlace) => AiListPlace) => void
  /** The filter that is on until a person presses one. */
  start: AiFilter
  /** The page's own *Only my bids*: the estimator, the account manager, or a bid someone marked for you. */
  isMine: (bid: BidWithBuilder) => boolean
  /** The bid a link just named, and a count of landings, so the same bid can be named twice. */
  landOn: string | null
  landing: number
  edit: (bid: BidWithBuilder, opts?: { focus?: BidFormFocus }) => void
  refresh: () => void
  /** Where the page's own reads stand. The steps on file are the board's own read. */
  reads: Omit<AiReads, 'progress'>
  readAgain: (read: Exclude<AiReadName, 'progress'>) => void
}

function Due({ due }: { due: AiDue }) {
  return (
    <>
      <b className="aiDueWords" data-tone={due.tone}>
        {due.words}
      </b>
      {due.day && <small>{due.day}</small>}
    </>
  )
}
function Amount({ row }: { row: AiRow }) {
  return <Money amount={row.amount} empty="No amount yet" />
}
function StageButtons({
  row,
  open,
}: {
  row: AiRow
  open: Open
}) {
  return (
    <>
      {stages.map((key) => {
        const value = row.signals[key]
        const status =
          key === 'labor'
            ? ''
            : value == null
              ? ' · Unknown'
              : value
                ? ' · Recorded'
                : ' · No record'
        return (
          <button
            key={key}
            type="button"
            className="aiStage"
            data-recorded={value === true}
            data-bid-action={'AiBoard/' + key}
            title={evidence[key] + status}
            aria-label={(key === 'plans' ? '' : 'Open ') + viewNames[key] + ' for ' + row.name + status}
            onClick={() => open(row.bid, key)}
          >
            {value === true ? <Check size={16} /> : <ChevronRight size={16} />}
            <span>{viewNames[key]}</span>
          </button>
        )
      })}
    </>
  )
}

export function AiBidBoard({
  bids,
  trade,
  sets,
  packets,
  robot,
  open,
  openBidId,
  details,
  showDetails,
  place,
  setPlace,
  start,
  isMine,
  landOn,
  landing,
  edit,
  refresh,
  reads: pageReads,
  readAgain,
}: Props) {
  const { query, person, choice } = place
  const filter = place.filter ?? start
  const keep = (patch: Partial<AiListPlace>) =>
    setPlace((was) => ({ ...aiListPlaceFor(trade, was), ...patch }))
  const search = (query: string) => keep({ query })
  const select = (choice: string) => keep({ choice })
  const visible = !openBidId
  const [generation, reload] = useState(0)
  const scoped = useMemo(
    () => bids.filter((b) => onAiBoard(b, trade, packets[b.id])),
    [bids, trade, packets],
  )
  const ids = useMemo(() => scoped.map((b) => b.id), [scoped])
  const { factsByBid, loading, read: progress } = useBidFlowFacts(ids, generation)
  const reads: AiReads = { ...pageReads, progress }
  const needsCount = needsCountState(reads)
  const stepsUnread = !!readFailure(progress)
  const today = todayYmdInAppTz()
  const all = scoped.map((b) =>
    describeBid(
      b,
      factsByBid[b.id],
      !!sets.get(b.id)?.length,
      robot.inputFor(b).openQuestions ?? 0,
      robot.lineFor(b),
      today,
      packets[b.id],
      stepsUnread,
    ),
  )
  const people = Array.from(new Set(all.map((r) => r.owner))).sort()
  // The search and the estimator come first, so each filter's count is what a press on it would show.
  const pool = all.filter(
    (r) => (!person || r.owner === person) && matchesSearch(r, query),
  )
  const counts = countFilters(pool, isMine)
  const rows = pool
    .filter((r) => inFilter(r, filter, isMine))
    .sort(orderRows)
  useEffect(() => {
    if (!landOn || !all.some((r) => r.bid.id === landOn)) return
    keep(
      rows.some((r) => r.bid.id === landOn)
        ? { choice: landOn }
        : { choice: landOn, query: '', person: '', filter: 'all' },
    )
    // Once for each landing: the reader may pick another bid, or narrow the list, right after it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landOn, landing])
  const chosen = rows.find((r) => r.bid.id === choice)
  const current = chosen ?? rows[0]
  // Beside the list one bid always shows. Where the details lie over it, only a bid someone picked is marked.
  const narrow = useMatchMedia('(max-width: 1050px)')
  const marked = narrow ? chosen : current
  const sheet = narrow && details ? all.find((r) => r.bid.id === details) : undefined
  const sheetId = sheet?.bid.id ?? null
  const sheetBack = useRef<HTMLButtonElement>(null)
  const over = openBidId ?? sheetId
  useEffect(() => {
    // A link straight into a bid the starting filter hides, or its details: the board under it widens, so the way
    // back finds its row.
    const under = all.find((r) => r.bid.id === over)
    if (under && place.filter === null && !inFilter(under, start, isMine))
      keep({ filter: 'all' })
    // Once for each bid opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over])
  const show = (row: AiRow) => {
    select(row.bid.id)
    if (narrow) showDetails(row.bid.id)
  }
  const after = (row: AiRow) =>
    rows.length > 1 || (rows[0] && rows[0] !== row)
      ? () => show(rows[(rows.indexOf(row) + 1) % rows.length]!)
      : null
  const pressed = useRef<HTMLElement | null>(null)
  const last = useRef({ open: openBidId, sheet: sheetId })
  useEffect(() => {
    const was = last.current
    last.current = { open: openBidId, sheet: sheetId }
    const closed = openBidId ? null : was.open ?? (sheetId ? null : was.sheet)
    if (!closed) return
    if (was.open) reload((n) => n + 1)
    keep({ choice: closed })
    // The way back: the press that opened the bid, or the bid's row when that press is gone or was for another bid.
    const from = pressed.current
    const press =
      from?.isConnected && from.closest('[data-click-bid]')?.getAttribute('data-click-bid') === closed
        ? from
        : null
    // A bid opened from its details goes back to them.
    if (sheetId) return (press ?? sheetBack.current)?.focus({ preventScroll: true })
    const back = press ?? document.getElementById(aiRowId(closed))?.querySelector('button')
    if (!back) return
    back.focus({ preventScroll: true })
    // The page gets its scroll back as the last hold on it lets go, so look for the row after that.
    const look = () => {
      if (isBodyScrollLockHeld()) return false
      const box = back.getBoundingClientRect()
      if (box.top < 0 || box.bottom > window.innerHeight)
        back.scrollIntoView({ block: 'center' })
      return true
    }
    if (look()) return
    const stop = subscribeBodyScrollLock(() => {
      if (look()) stop()
    })
    return stop
    // Runs when a bid or its details open or close over the board, and only then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openBidId, sheetId])
  const act = (row: AiRow) => {
    const { door } = row.next
    if (door.kind === 'details') return show(row)
    select(row.bid.id)
    if (door.kind === 'robot-needs') robot.onOpenNeeds(row.bid)
    else if (door.kind === 'robot-status') robot.onOpenStatus(row.bid)
    else if (door.kind === 'edit') edit(row.bid, { focus: door.focus })
    else {
      open(row.bid, door.tab)
      landOnBidFlowTarget(door.target)
    }
  }
  const detailsOf = (row: AiRow): ReactNode => (
    <>
      <h2>{row.name}</h2>
      <small>
        {[row.number, row.builder, row.owner]
          .filter(Boolean)
          .join(' · ')}
      </small>
      {row.address && <small>{row.address}</small>}
      <div className="aiDue">
        <Clock3 size={14} />
        <div className="aiWhen">
          <Due due={row.due} />
          <Amount row={row} />
        </div>
        <button
          type="button"
          data-bid-action="AiBoard/edit"
          onClick={() => edit(row.bid)}
        >
          Edit bid
        </button>
      </div>
      <div className="aiJumps">
        <StageButtons row={row} open={open} />
      </div>
      <div className="aiStatus">
        {row.next.why && (
          <strong className="aiWhy">{row.next.why}</strong>
        )}
        {row.next.door.kind === 'details' ? (
          <strong>{row.next.label}</strong>
        ) : (
          <button
            type="button"
            className="aiNext"
            data-bid-action="AiBoard/details-next-step"
            data-urgent={row.group === 0}
            onClick={() => act(row)}
          >
            {row.next.label}
            <ChevronRight size={15} />
          </button>
        )}
        {row.line && (
          <div aria-label={robotLinePlain(row.line)}>
            <BidRobotLine
              bid={row.bid}
              doors={robot}
              onOpenCounts={(b) => open(b, 'counts')}
            />
          </div>
        )}
      </div>
      <dl>
        {stages
          .filter((k) => k !== 'labor')
          .map((k) => (
            <div key={k}>
              <dt>{evidence[k]}</dt>
              <dd>
                {row.signals[k] === true
                  ? 'On file'
                  : row.signals[k] === false
                    ? 'Missing'
                    : 'Unknown'}
              </dd>
            </div>
          ))}
        <div>
          <dt>Review</dt>
          <dd>{row.bid.reviewed_at ? 'Recorded' : 'Pending'}</dd>
        </div>
      </dl>
    </>
  )
  return (
    <section
      aria-label="AI bid board"
      className="aiBoard"
      style={visible ? undefined : { visibility: 'hidden' }}
      onClickCapture={(e) => {
        pressed.current =
          e.target instanceof Element ? e.target.closest('button') : null
      }}
    >
      <p className="aiPurpose">
        Open bids, with what needs you first. Looking at a bid never starts a
        robot.
      </p>
      {all.length > 0 && (
        <div className="aiFilters" role="group" aria-label="Filter bids">
          {aiFilters.map((f) => (
            <button
              key={f}
              type="button"
              data-bid-action={'AiBoard/filter-' + f}
              aria-pressed={f === filter}
              onClick={() => keep({ filter: f })}
            >
              {filterNames[f]}{' '}
              {filterCountKnown(f, reads) && <b>{counts[f]}</b>}
            </button>
          ))}
        </div>
      )}
      <div className="aiTools">
        <div aria-live="polite">
          <b>
            {rows.length === all.length
              ? all.length
              : `${rows.length} of ${all.length}`}{' '}
            open {all.length === 1 ? 'bid' : 'bids'}
          </b>
          {needsCount === 'reading' && ' · Checking what needs you…'}
        </div>
        <input
          aria-label="Search bids"
          type="search"
          placeholder="Search by project, builder, address or bid number"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Estimator"
          value={person}
          onChange={(e) => keep({ person: e.target.value })}
        >
          <option value="">All estimators</option>
          {people.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <button
          type="button"
          data-bid-action="AiBoard/refresh"
          onClick={() => {
            refresh()
            reload((n) => n + 1)
          }}
        >
          Refresh
        </button>
      </div>
      {all.length > 0 && (
        <AiBoardFailedReads
          reads={reads}
          readAgain={(read) =>
            read === 'progress' ? reload((n) => n + 1) : readAgain(read)
          }
        />
      )}
      <div className="aiLayout">
        <div className="aiList">
          {groups.map((label, i) => {
            const items = rows.filter((row) => row.group === i)
            if (!items.length) return null
            return (
              <section key={label}>
                <h3 data-urgent={i === 0 || i === 3}>
                  {/* The first group holds only what was read, so a count of it would look like all of them. */}
                  {i === 0 && needsCount !== 'known'
                    ? label
                    : `${label} · ${items.length}`}
                </h3>
                {items.map((row) => (
                  <div
                    key={row.bid.id}
                    id={aiRowId(row.bid.id)}
                    className="aiJob"
                    data-selected={row === marked}
                    data-click-bid={row.bid.id}
                  >
                    <button
                      type="button"
                      className="aiName"
                      aria-pressed={narrow ? undefined : row === marked}
                      aria-haspopup={narrow ? 'dialog' : undefined}
                      data-bid-action="AiBoard/details"
                      onClick={() => show(row)}
                    >
                      <b>{row.name}</b>
                      <small>
                        {[row.number, row.builder, row.owner]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                      {row.address && <small>{row.address}</small>}
                    </button>
                    <div className="aiWhen">
                      <Due due={row.due} />
                      <Amount row={row} />
                    </div>
                    <div className="aiProgress">
                      <div className="aiSteps">
                        <StageButtons
                          row={row}
                          open={(bid, tab) => {
                            select(bid.id)
                            open(bid, tab)
                          }}
                        />
                      </div>
                      {row.next.why ? (
                        <small className="aiWhy">{row.next.why}</small>
                      ) : (
                        row.line && (
                          <small className="aiRobot">
                            {plainSentence(row.line.head)}
                          </small>
                        )
                      )}
                    </div>
                    <button
                      type="button"
                      className="aiNext"
                      data-bid-action="AiBoard/next-step"
                      data-urgent={row.group === 0}
                      aria-label={row.next.label + ' for ' + row.name}
                      onClick={() => act(row)}
                    >
                      {row.next.label}
                      <ChevronRight size={15} />
                    </button>
                  </div>
                ))}
              </section>
            )
          })}
          {!current && (
            <div role="status">
              {all.length ? (
                <EmptyState
                  main={
                    (!query && !person && filterCountKnown(filter, reads)) ||
                    (filter === 'mine' && pool.length)
                      ? nothingIn[filter]
                      : 'No matching bids.'
                  }
                  // Bids that match sit behind the filter alone: widen it and keep the words typed.
                  next={
                    pool.length
                      ? {
                          label:
                            query || person
                              ? 'Show all matching bids'
                              : 'Show all bids',
                          onPress: () => keep({ filter: 'all' }),
                        }
                      : {
                          label: 'Clear filters',
                          onPress: () =>
                            keep({ query: '', person: '', filter: 'all' }),
                        }
                  }
                />
              ) : (
                <EmptyState
                  main="No open bids for this trade."
                  next={{ label: 'Refresh', onPress: refresh }}
                  tail="to check for new bids."
                />
              )}
            </div>
          )}
          <p className="aiHint">
            {loading
              ? 'Checking progress…'
              : 'Checks show records on file. Review each step before relying on it.'}
          </p>
        </div>
        {current && !narrow && (
          <aside
            className="aiPanel"
            data-click-bid={current.bid.id}
          >
            <div className="aiTools">
              <strong>{groups[current.group]}</strong>
              {after(current) && (
                <button
                  type="button"
                  data-bid-action="AiBoard/next-bid"
                  onClick={after(current)!}
                >
                  Next bid <ArrowRight size={15} />
                </button>
              )}
            </div>
            {detailsOf(current)}
          </aside>
        )}
      </div>
      {sheet && (
        <AiBidSheet
          bidId={sheet.bid.id}
          name={sheet.name}
          group={groups[sheet.group]!}
          under={!!openBidId}
          back={sheetBack}
          close={() => showDetails(null)}
          next={after(sheet)}
        >
          {detailsOf(sheet)}
        </AiBidSheet>
      )}
    </section>
  )
}
