import { FableHistory } from './FableReview'
import { EmptyState } from '../EmptyState'
import { useEffect, useState } from 'react'
import { History, LockKeyhole, ChevronDown } from 'lucide-react'
import { moneyWords } from '../../lib/moneyParts'
import { Money } from '../Money'
import { useOptionalAuth } from '../../hooks/useAuth'
import {
  type EstimateNote,
  addEstimateNote,
  decisionsForBid,
  historyForBid,
  savePriceDecision,
  type HistoryBid,
} from '../../hooks/usePriceDecisions'
import {
  canReadDecisions,
  cents,
  priceStrategies,
  priceTarget,
  type Adjustment,
  type PriceDecision,
  type Strategy,
} from '../../lib/bids/priceDecisions'
import { calendarYmdInAppTzFromIso as day } from '../../utils/dateUtils'
import './EstimateHistory.css'

type Price = { id: string; name: string; bid_version_id: string | null; bid_id: string | null; is_robot: boolean }
type Props = {
  bid: HistoryBid
  price?: Price
  context: 'board' | 'pricing' | 'robot' | 'letter'
  cost?: number
  revising?: boolean
  grid?: number
  locked?: boolean
  onRevisit?: () => void
  onPreview?: (price: number) => void
  letter?: number
  onUse?: (price: number) => void
}

function Delta({ amount, base }: { amount: number; base: number }) {
  const d = cents(amount) - cents(base)
  return (
    <span className={d ? 'eh-diff' : ''}>
      {d === 0 ? (
        'Matches'
      ) : (
        <>
          {d > 0 ? '+' : '−'}
          <Money amount={Math.abs(d) / 100} /> {base > 0 ? '(' + (d > 0 ? '+' : '') + (d / base).toFixed(1) + '%)' : ''}
        </>
      )}
    </span>
  )
}

type HistoryInfo = Awaited<ReturnType<typeof historyForBid>>

function FollowUps({ info, bid, readOnly }: { info: HistoryInfo; bid: HistoryBid; readOnly: boolean }) {
  const [text, edit] = useState('')
  const [posting, setPosting] = useState(false)
  const [error, fail] = useState(false)
  const [added, append] = useState<EstimateNote[]>([])
  const [selection, pick] = useState('')
  const sent = info.sends.map((s) => ({
    id: s.id,
    date: s.sent_on,
    amount: s.value,
    label: s.round_label || (s.is_alternate ? 'Alternate' : 'Version'),
  }))
  if (bid.bid_date_sent)
    sent.unshift({
      id: '',
      date: bid.bid_date_sent,
      amount: bid.bid_value == null ? null : Number(bid.bid_value),
      label: 'Board amount',
    })
  const choice = sent.find((x) => x.id === selection) ?? sent[0]
  const entries = [...added, ...(info.notes ?? [])]
  if (!choice && !entries.length) return null
  async function save() {
    if (!text.trim() || !choice || posting) return
    setPosting(true)
    fail(false)
    try {
      const saved = await addEstimateNote({
        bid_id: bid.id,
        send_id: choice.id || null,
        sent_on: choice.date,
        sent_value: choice.amount,
        body: text.trim(),
      })
      append((prev) => [saved, ...prev])
      edit('')
    } catch {
      fail(true)
    } finally {
      setPosting(false)
    }
  }
  return (
    <div className="eh-entry">
      <strong>Private follow-up notes</strong>
      <small> · Pricing team only</small>
      {entries.map((n) => (
        <p key={n.id}>
          <small>
            {day(n.recorded_at)} · For {n.sent_on} · <Money amount={n.sent_value} />
          </small>
          <br />
          {n.body}
        </p>
      ))}
      {!readOnly && choice && info.notes != null && (
        <details>
          <summary>Add private note</summary>
          <label>
            Submitted price
            <select disabled={posting} value={choice.id} onChange={(e) => pick(e.target.value)}>
              {sent.map((s, i) => (
                <option key={s.id} value={s.id}>
                  {i + 1}. {s.label} · {s.date} · {s.amount == null ? 'Amount unavailable' : moneyWords(s.amount)}
                </option>
              ))}
            </select>
          </label>
          <label>
            What changed since this proposal?
            <textarea
              rows={2}
              disabled={posting}
              maxLength={1500}
              value={text}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <button type="button" onClick={() => void save()} disabled={!text.trim() || posting}>
            {posting ? 'Saving…' : 'Save private note'}
          </button>
          {error && (
            <p role="alert">Couldn’t confirm the note. Reopen history to check the submission before trying again.</p>
          )}
        </details>
      )}
    </div>
  )
}

function PriorEstimates({ bid, readOnly }: { bid: HistoryBid; readOnly: boolean }) {
  const [info, set] = useState<Awaited<ReturnType<typeof historyForBid>> | null>()
  useEffect(() => {
    let stop = false
    void historyForBid(bid)
      .then((x) => {
        if (!stop) set(x)
      })
      .catch(() => {
        if (!stop) set(null)
      })
    return () => {
      stop = true
    }
  }, [bid])
  if (!info)
    return (
      <small role="status">
        {info === null ? 'Could not load estimates. Close history and try again.' : 'Loading estimates…'}
      </small>
    )
  const { best, robots, sends } = info
  const released = robots.filter((r) => r.amount != null)
  return (
    <>
      {info.partial && <small role="status">Some records could not be loaded. Reopen history to retry.</small>}
      <div className="eh-grid">
        <div>
          <strong>Submitted prices</strong>
          {bid.bid_date_sent ? (
            <p>
              Board amount · {bid.bid_date_sent}{' '}
              <b>
                <Money amount={bid.bid_value == null ? null : Number(bid.bid_value)} />
              </b>
            </p>
          ) : (
            <EmptyState compact main="No sent date recorded on the Bid Board." />
          )}
          {sends.map((s) => (
            <p key={s.id}>
              {s.round_label || (s.is_alternate ? 'Alternate' : 'Version')} · {s.sent_on}{' '}
              <b>
                <Money amount={s.value} />
              </b>
            </p>
          ))}
          {best && (
            <p>
              Best effort · {day(best.recorded_at)}{' '}
              <b>
                <Money amount={best.value} />
              </b>
            </p>
          )}
        </div>
        <div>
          <strong>Robot estimates</strong>
          {!robots.length && <EmptyState compact main="No linked runs yet. Check Robot Review for progress." />}
          {robots.map((r) => (
            <p key={r.id}>
              {r.number || 'Robot'}
              {r.axis ? ' · ' + r.axis : ''} {r.when && <small> · {day(r.when)}</small>}
              <br />
              {r.amount == null ? (
                'Sealed until scored'
              ) : (
                <>
                  <b>
                    <Money amount={r.amount} />
                  </b>{' '}
                  {r.reference != null && (
                    <>
                      <Delta base={r.reference} amount={r.amount} /> vs {r.basis} <Money amount={r.reference} />
                    </>
                  )}
                </>
              )}
            </p>
          ))}
          {released.length === 2 && (
            <p>
              Second vs first <Delta amount={released[1]!.amount!} base={released[0]!.amount!} />
            </p>
          )}
        </div>
      </div>
      <FollowUps info={info} bid={bid} readOnly={readOnly} />
    </>
  )
}

function RecordStrategy({
  bid,
  price,
  grid,
  cost,
  prior,
  saved,
}: {
  bid: HistoryBid
  price: Price
  grid: number
  cost?: number
  prior?: PriceDecision
  saved: (decision: PriceDecision) => void
}) {
  const [strategy, choose] = useState<Strategy>(prior?.strategy ?? 'Standard')
  const [reason, note] = useState(prior?.reason ?? '')
  const [mode, change] = useState<Adjustment>(prior ? 'Final price' : 'Amount')
  const [value, edit] = useState(prior ? String(prior.target_amount) : '0')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const target = priceTarget(grid, mode, value)
  async function submit() {
    if (!target || busy) return
    setBusy(true)
    setError(false)
    try {
      saved(
        await savePriceDecision({
          bid_id: bid.id,
          bid_version_id: price.bid_version_id,
          previous_sent_on: bid.bid_date_sent ?? null,
          pricing_id: price.id,
          price_name: price.name,
          grid_amount: cents(grid) / 100,
          target_amount: target,
          strategy,
          reason: reason.trim(),
        }),
      )
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <fieldset disabled={busy}>
      <legend>Pricing strategy · {price.name}</legend>
      <div className="eh-row">
        <label>
          Strategy
          <select aria-label="Strategy" value={strategy} onChange={(e) => choose(e.target.value as Strategy)}>
            {priceStrategies.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Adjust by
          <select
            aria-label="Adjust by"
            value={mode}
            onChange={(e) => {
              change(e.target.value as Adjustment)
              edit(e.target.value === 'Final price' ? String(grid) : '0')
            }}
          >
            {['Amount', 'Percent', 'Final price'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          {mode === 'Percent' ? 'Change (%)' : mode === 'Amount' ? 'Change ($)' : 'Target ($)'}
          <input value={value} onChange={(e) => edit(e.target.value)} />
        </label>
        <div>
          Saved grid{' '}
          <b>
            <Money amount={grid} />
          </b>
          <br />
          Target{' '}
          <b>
            <Money amount={target} />
          </b>{' '}
          {target != null && <Delta amount={target} base={grid} />}
          {target != null && cost != null && cost > 0 && (
            <div>
              Target margin <b>{((100 * (target - cost)) / target).toFixed(1)}%</b>
              {target < cost && (
                <span className="eh-diff" role="alert">
                  {' '}
                  · Below cost by <Money amount={cost - target} />
                </span>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              change('Amount')
              edit('0')
            }}
          >
            Use grid price
          </button>
        </div>
      </div>
      <label>
        Why this price?{' '}
        <textarea
          rows={2}
          maxLength={1500}
          placeholder="For example, allow for weekend work."
          value={reason}
          onChange={(e) => note(e.target.value)}
        />
      </label>
      <div className="eh-row">
        <button type="button" className="eh-primary" disabled={!target} onClick={() => void submit()}>
          {busy ? 'Saving…' : 'Save strategy'}
        </button>
        <small>Internal only. Saving adds an entry. Your grid and letter stay as they are.</small>
      </div>
      {!target && <small role="alert">Enter a positive target below $100 million.</small>}
      {error && <small role="alert">Couldn’t confirm the save. Check history before trying again.</small>}
    </fieldset>
  )
}

export function EstimateHistory(props: Props) {
  const auth = useOptionalAuth()
  if (!canReadDecisions(auth?.role) || props.bid.twin_source_bid_id) return null
  return (
    <HistoryPanel
      key={[props.bid.id, props.price?.id, auth?.user?.id].join('/')}
      {...props}
      readOnly={!!auth?.readOnly}
    />
  )
}

function HistoryPanel({
  bid,
  context,
  price,
  grid,
  cost,
  revising,
  letter,
  onUse,
  locked,
  onRevisit,
  onPreview,
  readOnly,
}: Props & { readOnly: boolean }) {
  const [list, setList] = useState<PriceDecision[] | null>()
  const [history, expand] = useState(false)
  const [editing, change] = useState(false)
  const [receipt, confirm] = useState(false)
  const [retry, again] = useState(0)
  const current = list?.find(
    (d) =>
      d.pricing_id === price?.id &&
      d.bid_version_id === price.bid_version_id &&
      (!revising || d.previous_sent_on === bid.bid_date_sent),
  )
  const compact = context === 'board' || context === 'robot'
  const fetch = !compact || history
  useEffect(() => {
    if (!fetch) return
    let stop = false
    void decisionsForBid(bid.id)
      .then((x) => {
        if (!stop) setList(x)
      })
      .catch(() => {
        if (!stop) setList(null)
      })
    return () => {
      stop = true
    }
  }, [bid.id, fetch, retry])
  const active =
    price && !price.is_robot && price.bid_id === bid.id && grid != null && Number.isFinite(grid) && grid >= 0
  const editable = active && context === 'pricing' && !locked && !readOnly && !!list
  const mismatch = current && letter != null && cents(letter) !== cents(current.target_amount)
  return (
    <section className="eh-panel" aria-label="Internal estimate history">
      <div className="eh-row">
        <button type="button" className="eh-toggle" aria-expanded={history} onClick={() => expand(!history)}>
          <History size={15} /> Estimate history <ChevronDown size={14} />
        </button>
        {context === 'pricing' && (
          <button
            type="button"
            disabled={!editable}
            title={locked ? 'Revisit to revise this sent price' : 'Record a private target for the open price'}
            aria-expanded={editing && !!editable}
            onClick={() => {
              change(!editing)
              confirm(false)
            }}
          >
            {current ? 'Edit strategy' : 'Pricing strategy'}
          </button>
        )}
        {current && (
          <span>
            <LockKeyhole size={13} /> {current.strategy} · Target{' '}
            <b>
              <Money amount={current.target_amount} />
            </b>
          </span>
        )}
        {locked && context === 'pricing' && !history && <small>Sent price locked · Open history to revisit</small>}
        {receipt && <small role="status">Saved to history</small>}
        {current &&
          context === 'pricing' &&
          active &&
          cents(grid) !== cents(current.target_amount) &&
          onPreview &&
          !locked &&
          !readOnly && (
            <button type="button" onClick={() => onPreview(current.target_amount)}>
              Preview in Solver
            </button>
          )}
        {letter != null && current && (
          <span className={mismatch ? 'eh-diff' : ''}>
            Letter <Money amount={letter} /> · <Delta amount={letter} base={current.target_amount} />{' '}
            {mismatch ? 'vs target' : ''}
          </span>
        )}
        {mismatch && onUse && !readOnly && !locked && (
          <button type="button" onClick={() => onUse(current.target_amount)}>
            Use target on letter
          </button>
        )}
        {history && onRevisit && !readOnly && (
          <button type="button" onClick={onRevisit}>
            {context === 'board' ? 'Revisit bid in Pricing' : 'Revisit bid'}
          </button>
        )}
      </div>
      {list === null && fetch && (
        <small role="status">
          Strategy unavailable.{' '}
          <button type="button" onClick={() => again(retry + 1)}>
            Retry
          </button>
        </small>
      )}
      {editing && editable && (
        <RecordStrategy
          key={grid}
          cost={cost}
          price={price}
          prior={current}
          grid={grid}
          bid={bid}
          saved={(d) => {
            setList([d, ...list])
            change(false)
            confirm(true)
          }}
        />
      )}
      {history && (
        <div className="eh-history">
          <small>
            <LockKeyhole size={12} /> Internal only. Submitted prices and original estimates stay on file.{' '}
            {locked && onRevisit ? 'Revisit uses the existing Revise control for this session.' : ''}
          </small>
          {!readOnly && <FableHistory bid={bid.id} key={bid.id} />}
          <PriorEstimates bid={bid} readOnly={readOnly} />
          <strong>Pricing decisions</strong>
          {list?.length === 0 && <p>No saved strategy yet. Record one in Pricing.</p>}
          {list?.map((d) => (
            <div key={d.id} className="eh-entry">
              <b>{d.strategy}</b> · {d.price_name} · {day(d.recorded_at)}
              <br />
              Grid <Money amount={d.grid_amount} /> → Target{' '}
              <b>
                <Money amount={d.target_amount} />
              </b>{' '}
              <Delta amount={d.target_amount} base={d.grid_amount} />
              {d.reason && <p>{d.reason}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
