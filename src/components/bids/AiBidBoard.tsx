import { EmptyState } from '../EmptyState'
import { useEffect, useMemo, useRef, useState } from 'react'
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
import {
  describeBid,
  groups,
  onAiBoard,
  orderRows,
  viewNames,
  type AiView,
  type AiRow,
} from '../../lib/bids/aiBoard'
import {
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
        <UserRound size={15} /> Human
      </button>
      <button
        type="button"
        data-bid-action="Board/ai-mode"
        aria-pressed={ai}
        onClick={() => change(true)}
      >
        <Sparkles size={15} /> AI mode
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
  place: AiListPlace
  setPlace: (next: (was: AiListPlace) => AiListPlace) => void
  /** The bid a link just named, and a count of landings, so the same bid can be named twice. */
  landOn: string | null
  landing: number
  edit: (bid: BidWithBuilder, opts?: { focus?: BidFormFocus }) => void
  refresh: () => void
  /** Where the page's own reads stand. The steps on file are the board's own read. */
  reads: Omit<AiReads, 'progress'>
  readAgain: (read: Exclude<AiReadName, 'progress'>) => void
}

function due(bid: BidWithBuilder) {
  const d = bid.bid_due_date
  if (!d) return 'No due date'
  const date = new Date(d + 'T12:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
  const time = bid.bid_due_time?.match(/^(\d\d?):(\d\d)/)
  return (
    date +
    (time
      ? ' · ' +
        (Number(time[1]) % 12 || 12) +
        ':' +
        time[2] +
        (Number(time[1]) >= 12 ? ' PM' : ' AM')
      : '')
  )
}
function StageButtons({
  row,
  open,
  compact,
}: {
  row: AiRow
  open: Open
  compact?: boolean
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
            aria-label={'Open ' + viewNames[key] + ' for ' + row.name + status}
            onClick={() => open(row.bid, key)}
          >
            {value === true ? <Check size={16} /> : <ChevronRight size={16} />}
            <span hidden={compact}>{viewNames[key]}</span>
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
  place,
  setPlace,
  landOn,
  landing,
  edit,
  refresh,
  reads: pageReads,
  readAgain,
}: Props) {
  const { query, person, choice } = place
  const keep = (patch: Partial<AiListPlace>) =>
    setPlace((was) => ({ ...aiListPlaceFor(trade, was), ...patch }))
  const search = (query: string) => keep({ query })
  const filter = (person: string) => keep({ person })
  const select = (choice: string) => keep({ choice })
  const visible = !openBidId
  const [generation, reload] = useState(0)
  const pressed = useRef<HTMLElement | null>(null)
  const lastOpen = useRef(openBidId)
  useEffect(() => {
    const closed = lastOpen.current
    lastOpen.current = openBidId
    if (openBidId || !closed) return
    reload((n) => n + 1)
    keep({ choice: closed })
    // The way back: the press that opened the bid, or the bid's row when that press is gone or was for another bid.
    const from = pressed.current
    const row = document.getElementById(aiRowId(closed))
    const back =
      from?.isConnected && from.closest('[data-click-bid]')?.getAttribute('data-click-bid') === closed
        ? from
        : row?.querySelector('button')
    if (!back) return
    back.focus({ preventScroll: true })
    // The page gets its scroll back as the last hold on it lets go, so look for the row after that.
    const show = () => {
      if (isBodyScrollLockHeld()) return false
      const box = back.getBoundingClientRect()
      if (box.top < 0 || box.bottom > window.innerHeight)
        back.scrollIntoView({ block: 'center' })
      return true
    }
    if (show()) return
    const stop = subscribeBodyScrollLock(() => {
      if (show()) stop()
    })
    return stop
    // Runs when a bid opens or closes over the board, and only then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openBidId])
  const panel = useRef<HTMLElement>(null)
  const board = useRef<HTMLDivElement>(null)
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
  const rows = all
    .filter(
      (r) =>
        (!person || r.owner === person) &&
        r.search.includes(query.trim().toLowerCase()),
    )
    .sort(orderRows)
  useEffect(() => {
    if (!landOn || !all.some((r) => r.bid.id === landOn)) return
    keep(
      rows.some((r) => r.bid.id === landOn)
        ? { choice: landOn }
        : { choice: landOn, query: '', person: '' },
    )
    // Once for each landing: the reader may pick another bid, or narrow the list, right after it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landOn, landing])
  const current = rows.find((r) => r.bid.id === choice) ?? rows[0]
  const needs = all.filter((r) => r.group === 0).length
  const show = (row: AiRow) => {
    select(row.bid.id)
    if (window.matchMedia('(max-width: 1050px)').matches)
      panel.current?.scrollIntoView({ block: 'start' })
  }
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
      <div className="aiTools">
        <div>
          <b>{all.length} open bids</b>
          {needsCount === 'known'
            ? ` · ${needs} need attention`
            : needsCount === 'reading' && ' · Checking what needs you…'}
        </div>
        <input
          aria-label="Search bids"
          type="search"
          placeholder="Search by project, builder or bid number"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Estimator"
          value={person}
          onChange={(e) => filter(e.target.value)}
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
        <div className="aiList" ref={board}>
          <div className="aiLine aiLabels">
            <span>Project</span>
            {stages.map((k) => (
              <span key={k}>{viewNames[k]}</span>
            ))}
            <span>Next step</span>
          </div>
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
                    className="aiLine aiJob"
                    data-selected={row === current}
                    data-click-bid={row.bid.id}
                  >
                    <button
                      type="button"
                      className="aiName"
                      aria-pressed={row === current}
                      data-bid-action="AiBoard/details"
                      onClick={() => show(row)}
                    >
                      <b>{row.name}</b>
                      <small>
                        {row.number} · {due(row.bid)} · {row.owner}
                      </small>
                      {row.next.why ? (
                        <small className="aiWhy">{row.next.why}</small>
                      ) : (
                        row.line && (
                          <small className="aiRobot">
                            {plainSentence(row.line.head)}
                          </small>
                        )
                      )}
                    </button>
                    <StageButtons
                      row={row}
                      open={(bid, tab) => {
                        select(bid.id)
                        open(bid, tab)
                      }}
                      compact
                    />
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
                  main="No matching bids."
                  next={{
                    label: 'Clear filters',
                    onPress: () => {
                      keep({ query: '', person: '' })
                    },
                  }}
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
        {current && (
          <aside
            ref={panel}
            className="aiPanel"
            data-click-bid={current.bid.id}
          >
            <div className="aiTools">
              <button
                type="button"
                className="aiBack"
                onClick={() => board.current?.scrollIntoView()}
              >
                ↑ Back to board
              </button>
              <strong>{groups[current.group]}</strong>
              {rows.length > 1 && (
                <button
                  type="button"
                  data-bid-action="AiBoard/next-bid"
                  onClick={() =>
                    show(rows[(rows.indexOf(current) + 1) % rows.length]!)
                  }
                >
                  Next bid <ArrowRight size={15} />
                </button>
              )}
            </div>
            <h2>{current.name}</h2>
            <small>
              {[current.number, current.builder, current.owner]
                .filter(Boolean)
                .join(' · ')}
            </small>
            <div className="aiDue">
              <Clock3 size={14} />
              {due(current.bid)}
              <button
                type="button"
                data-bid-action="AiBoard/edit"
                onClick={() => edit(current.bid)}
              >
                Edit bid
              </button>
            </div>
            <div className="aiJumps">
              <StageButtons row={current} open={open} />
            </div>
            <div className="aiStatus">
              {current.next.why && (
                <strong className="aiWhy">{current.next.why}</strong>
              )}
              {current.next.door.kind === 'details' ? (
                <strong>{current.next.label}</strong>
              ) : (
                <button
                  type="button"
                  className="aiNext"
                  data-bid-action="AiBoard/details-next-step"
                  data-urgent={current.group === 0}
                  onClick={() => act(current)}
                >
                  {current.next.label}
                  <ChevronRight size={15} />
                </button>
              )}
              {current.line && (
                <div aria-label={robotLinePlain(current.line)}>
                  <BidRobotLine
                    bid={current.bid}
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
                      {current.signals[k] === true
                        ? 'On file'
                        : current.signals[k] === false
                          ? 'Missing'
                          : 'Unknown'}
                    </dd>
                  </div>
                ))}
              <div>
                <dt>Review</dt>
                <dd>{current.bid.reviewed_at ? 'Recorded' : 'Pending'}</dd>
              </div>
            </dl>
          </aside>
        )}
      </div>
    </section>
  )
}
