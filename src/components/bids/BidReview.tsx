import { EmptyState } from '../EmptyState'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Archive, CirclePause, CirclePlay, CalendarClock, Bell } from 'lucide-react'
import { useOptionalAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'
import { withSupabaseRetry, formatErrorMessage } from '../../utils/errorHandling'
import { formatWorkDateYmdFriendly as date, todayYmdInAppTz, ymdAddDays } from '../../utils/dateUtils'
import { canOpenBids } from '../../lib/bids/bidsTabAccess'
import { developmentPageHref } from '../../lib/developments/developmentWindow'
import { activityDay, mine, reviewDue, reviewOf, shortcuts, statusOf, type ReviewBid } from '../../lib/bids/bidVisibility'
import './bidVisibility.css'

type Action = 'park' | 'archive' | 'activate'
type Decision = { bid: ReviewBid; action: Action }
type Person = { id: string; name: string | null }
const Decisions = createContext<{ open: (d: Decision) => void; people: Person[] } | null>(null)
export function BidDecisions({
  children,
  reload,
  showParked,
  hasReviews,
}: {
  children: ReactNode
  reload: () => void
  showParked?: () => void
  hasReviews: boolean
}) {
  const [choice, setChoice] = useState<Decision | null>(null)
  const [people, setPeople] = useState<Person[]>([])
  const [error, setError] = useState('')
  const needed = hasReviews || !!choice
  useEffect(() => {
    if (!needed) return
    let current = true
    setError('')
    void withSupabaseRetry(
      () => supabase.from('users').select('id,name,role').is('archived_at', null).eq('is_digital_twin', false).order('name'),
      'read review recipients',
    )
      .then((rows) => {
        if (current) setPeople((rows ?? []).filter((p) => canOpenBids(p.role) && p.name?.trim().toLowerCase() !== 'delete'))
      })
      .catch((e) => {
        if (current) setError(formatErrorMessage(e))
      })
    return () => {
      current = false
    }
  }, [needed])
  return (
    <Decisions.Provider value={{ open: setChoice, people }}>
      {children}
      {choice && (
        <DecisionDialog
          choice={choice}
          people={people}
          readError={error}
          close={() => setChoice(null)}
          reload={reload}
          showParked={showParked}
        />
      )}
    </Decisions.Provider>
  )
}

export function ReviewActions({
  bid,
  site = false,
  part = 'both',
  icons = false,
}: {
  bid: ReviewBid
  site?: boolean
  icons?: boolean
  part?: 'both' | 'details' | 'controls'
}) {
  const ctx = useContext(Decisions)
  const auth = useOptionalAuth()
  const state = statusOf(bid)
  if (state === 'other' || !ctx) return null
  const id = auth?.user?.id
  const edit = !!id && !auth?.readOnly && (auth.role === 'dev' || id === bid.estimator_id || id === bid.account_manager_id)
  if (part === 'controls' && !edit) return null
  const r = reviewOf(bid)
  const owner = r.recipient === id ? 'Me' : ctx.people.find((p) => p.id === r.recipient)?.name || 'Assigned teammate'
  return (
    <div className={part === 'controls' ? 'bv-actions bv-date-actions' : 'bv-actions'} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      {part !== 'controls' && (
        <>
          {!site && (
            <small title="Last edit or followup entry, excluding parking decisions">
              Last activity <b>{date(activityDay(bid)) || 'Unknown'}</b>
            </small>
          )}
          {state === 'parked' && r.revisit && (
            <small className="bv-amber">
              Parked · {date(r.revisit)} · Remind <b>{owner}</b>
            </small>
          )}
          {state === 'archived' && !site && <small>Archived</small>}
          {state !== 'active' && r.reason && <small>{r.reason}</small>}
        </>
      )}
      {edit && part !== 'details' && (
        <span>
          {state !== 'active' && !(state === 'archived' && site && !bid.bid_date_sent) && (
            <button type="button" title={state === 'archived' ? 'Restore' : 'Reactivate'} aria-label={state === 'archived' ? 'Restore' : 'Reactivate'} onClick={() => ctx.open({ bid, action: 'activate' })}>
              <CirclePlay />
              {!icons && (state === 'archived' ? 'Restore' : 'Reactivate')}
            </button>
          )}
          {state !== 'archived' && (
            <>
              <button type="button" aria-label={state === 'parked' ? 'Extend' : 'Park'} title={state === 'parked' ? 'Extend review date' : 'Pause pursuit until a review date'} onClick={() => ctx.open({ bid, action: 'park' })}>
                {state === 'parked' ? (
                  <>
                    <CalendarClock />
                    {!icons && 'Extend'}
                  </>
                ) : (
                  <>
                    <CirclePause />
                    {!icons && 'Park'}
                  </>
                )}
              </button>
              <button type="button" title="Archive bid" aria-label="Archive bid" onClick={() => ctx.open({ bid, action: 'archive' })}>
                <Archive />
              </button>
            </>
          )}
        </span>
      )}
    </div>
  )
}

function DecisionDialog({
  choice,
  close,
  people,
  readError,
  reload,
  showParked,
}: {
  choice: Decision
  close: () => void
  people: Person[]
  readError: string
  reload: () => void
  showParked?: () => void
}) {
  const id = useOptionalAuth()?.user?.id
  const { bid } = choice
  const state = statusOf(bid)
  const previous = reviewOf(bid)
  const [action, setAction] = useState(choice.action)
  const [reason, setReason] = useState(previous.reason || '')
  const [revisit, setDate] = useState('')
  const [selected, setSelected] = useState('')
  const preferred = previous.recipient || bid.estimator_id
  const recipient = selected || (people.some((p) => p.id === preferred) ? preferred : id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState<ReviewBid | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  const today = todayYmdInAppTz()
  const label =
    action === 'park'
      ? state === 'parked'
        ? 'Move review'
        : 'Park bid'
      : action === 'archive'
        ? 'Archive bid'
        : state === 'archived'
          ? 'Restore bid'
          : 'Reactivate bid'
  const valid =
    action === 'park'
      ? revisit > today && !!recipient && people.some((p) => p.id === recipient)
      : action !== 'archive' || !!reason.trim()
  async function save(undo = false) {
    if (busy || !id) return
    setBusy(true)
    setError('')
    try {
      const current = receipt || bid
      const archive = !undo && action === 'archive'
      const park = !undo && action === 'park'
      const patch = {
        bid_review: park ? { revisit, recipient, reason: reason.trim() } : archive ? { reason: reason.trim() } : null,
        working_board_archived_at: archive ? new Date().toISOString() : null,
        working_board_archived_by: archive ? id : null,
      }
      // Compare the row version so a stale tab cannot overwrite another person's review.
      const rows = await withSupabaseRetry(() => {
        let query = supabase.from('bids').update(patch).eq('id', bid.id)
        query = current.bid_date_sent ? query.eq('bid_date_sent', current.bid_date_sent) : query.is('bid_date_sent', null)
        query = current.outcome ? query.eq('outcome', current.outcome) : query.is('outcome', null)
        query = current.updated_at ? query.eq('updated_at', current.updated_at) : query.is('updated_at', null)
        return query.select('id,updated_at')
      }, 'change bid review')
      if (!rows?.length) throw new Error('The bid changed or access was refused. Refresh the board before trying again.')
      reload()
      if (park && state === 'active') setReceipt({ ...bid, updated_at: rows[0]!.updated_at })
      else close()
    } catch (e) {
      setError(formatErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={ref}
      aria-labelledby="bv-heading"
      className="bv-dialog"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <h2 id="bv-heading">{receipt ? 'Bid parked' : label}</h2>
      <strong>
        {bid.bid_number} · {bid.project_name}
      </strong>
      {receipt ? (
        <>
          <p>
            Last activity <b>{date(activityDay(bid)) || 'Unknown'}</b>
          </p>
          <p>
            Review on <b>{date(revisit)}</b> · Remind <b>{people.find((p) => p.id === recipient)?.name || 'Me'}</b>
          </p>
          <p>
            Find it under{' '}
            {showParked ? (
              <button
                onClick={() => {
                  close()
                  showParked()
                }}
              >
                Bid Board → Parked
              </button>
            ) : (
              <Link to="/bids?tab=bid-board&review=parked">Bid Board → Parked</Link>
            )}
          </p>
          <small>{bid.bid_date_sent ? 'Not yet won or lost' : 'Unsent / Working Bids'}</small>
          {bid.development_id && (
            <p>
              <Link onClick={close} to={developmentPageHref(bid.development_id) + '?review=parked'}>
                Development → Jobs &amp; bids → Parked
              </Link>
            </p>
          )}
          <footer>
            <button disabled={busy} onClick={() => save(true)}>
              Undo parking
            </button>
            <button className="bv-primary" disabled={busy} onClick={close}>
              Done
            </button>
          </footer>
        </>
      ) : (
        <>
          {action === 'activate' ? (
            <p>{bid.bid_date_sent ? 'Resume team follow-up under Not yet won or lost and clear the review reminder?' : 'Return this bid to Active for the team and clear its review reminder?'}</p>
          ) : (
            <>
              <div className="bv-choices">
                <button aria-pressed={action === 'park'} onClick={() => setAction('park')}>
                  <CirclePause /> <b>Park</b>
                  <small>{bid.bid_date_sent ? 'Pause follow-up until review.' : 'Pause and revisit. Keep Clock In available.'}</small>
                </button>
                <button aria-pressed={action === 'archive'} onClick={() => setAction('archive')}>
                  <Archive /> <b>Archive</b>
                  <small>{bid.bid_date_sent ? 'End follow-up. Keep the sent bid and its history.' : 'End pursuit. Remove from Clock In. Keep history.'}</small>
                </button>
              </div>
              {bid.bid_date_sent && <small>Sent {date(bid.bid_date_sent)} · The sent date, value and outcome stay unchanged.</small>}
              {action === 'park' && (
                <>
                  <label>
                    Revisit date
                    <input type="date" value={revisit} min={ymdAddDays(today, 1)} onChange={(e) => setDate(e.target.value)} />
                  </label>
                  <div className="bv-line">
                    {shortcuts(today).map(([text, day]) => (
                      <button
                        key={text}
                        disabled={day <= today}
                        title={date(day)}
                        aria-pressed={day === revisit}
                        onClick={() => setDate(day)}
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                  <label>
                    Remind
                    <select value={recipient ?? ''} onChange={(e) => setSelected(e.target.value)}>
                      {people.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.id === id ? 'Me' : p.name || 'Teammate'}
                          {p.id === bid.estimator_id ? ' · estimator' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  {readError && <p role="alert">{readError}</p>}
                  <small>
                    The team sees the review on the Bid Board. The person you choose gets an in-app reminder. After 7 days overdue,
                    managers see it in Mine too. Assignment stays the same.
                  </small>
                </>
              )}
              <label>
                Reason {action === 'park' ? '(optional)' : '(required)'}
                <textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
              <div className="bv-line">
                {(action === 'park'
                  ? ['Waiting on plans', 'On hold', 'Future phase']
                  : ['Cancelled', 'Duplicate', 'No longer pursuing']
                ).map((s) => (
                  <button key={s} onClick={() => setReason(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </>
          )}
          <footer>
            <button disabled={busy} onClick={close}>
              Cancel
            </button>
            <button className="bv-primary" disabled={!valid || busy} onClick={() => save()}>
              {busy ? 'Saving…' : label}
            </button>
          </footer>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </dialog>
  )
}

export function DueReviews({ bids, today }: { bids: ReviewBid[]; today: string }) {
  const auth = useOptionalAuth()
  const [personal, setPersonal] = useState(false)
  const manager = auth?.role === 'dev' || auth?.role === 'master_technician'
  const due = bids.filter((b) => reviewDue(b, today) >= 0).sort((a, b) => reviewDue(b, today) - reviewDue(a, today))
  const own = due.filter((b) => mine(b, today, auth?.user?.id || '', manager))
  if (!due.length) return null
  return (
    <details className="bv-due" open={!!own.length}>
      <summary>
        Parked bids ready for review · {due.length}{' '}
        {own.length > 0 && (
          <strong role="status">
            <Bell size={14} /> {own.length} for you
          </strong>
        )}
      </summary>
      <div className="bv-line">
        <button aria-pressed={!personal} onClick={() => setPersonal(false)}>
          Team {due.length}
        </button>
        <button aria-pressed={personal} onClick={() => setPersonal(true)}>
          Mine {own.length}
        </button>
      </div>
      {personal && !own.length && <EmptyState compact main="Nothing waiting on you today." />}
      {(personal ? own : due).map((b) => {
        const days = reviewDue(b, today)
        return (
          <div key={b.id} className="bv-review">
            <b>
              {b.bid_number} · {b.project_name}
            </b>
            <strong>
              {days ? `${days} days overdue` : 'Due today'}
              {days >= 7 ? ' · Manager review' : ''}
            </strong>
            <ReviewActions bid={b} />
          </div>
        )
      })}
    </details>
  )
}
