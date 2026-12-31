import { comparisonAdvice, fableSource } from '../../lib/bids/answerAdvice'
import { AnswerAdvice } from './AnswerAdvice'
import { QuickRfi } from './QuickRfi'
import { useState, Fragment } from 'react'
import { ArrowRight, ChevronDown, CheckCircle2, Bot, LockKeyhole } from 'lucide-react'
import { calendarYmdInAppTzFromIso as day } from '../../utils/dateUtils'
import { useFable, useFableHistory } from '../../hooks/useFable'
import {
  comparison,
  sum,
  flag,
  gap,
  holds,
  rounded,
  type Row,
  type Pick,
  type Side,
  type Status,
} from '../../lib/bids/fableReview'
import { AstraEstimatePanel } from './AstraEstimatePanel'
import { AstraSource } from './AstraSource'
import { RobotDrawing } from './RobotDrawing'
import type { AstraDraft } from '../../lib/bids/astraBid'
import './FableReview.css'

const usd = (n: number) =>
  n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
const money = (n: number | undefined | null) => (n == null ? '—' : usd(n))
const sides: Side[] = ['astra', 'fable']
const names = { astra: 'Astra', fable: 'Fable' }
function Saved({ lines }: { lines: Pick[] }) {
  return (
    <div className="fb-saved">
      {lines.map((x, i) => (
        <div key={i}>
          <b>
            {x.item} · {x.qty} {x.unit}
          </b>
          {x.note && <p>{x.note}</p>}
          {x.question && <p>Private RFI draft · {x.question}</p>}
        </div>
      ))}
    </div>
  )
}
export function FableHistory({ bid, compact = false }: { bid: string; compact?: boolean }) {
  const rows = useFableHistory(bid)
  if (!rows.length || (compact && !rows.some((r) => r.reviews.length))) return null
  return (
    <details className="fb-history">
      <summary>
        Fable · {compact ? 'Review drafts' : 'Independent estimates'} ({rows.length})
      </summary>
      {rows.map((r) => (
        <div key={r.id}>
          <b>
            {day(r.at)} · {usd(r.total)}
          </b>{' '}
          · Plan {r.digest}
          {r.reviews.map((draft, i) => (
            <details key={i}>
              <summary>
                Reviewed draft {i + 1} · {day(draft.at)} · {draft.lines.length} decisions
              </summary>
              <Saved lines={draft.lines} />
            </details>
          ))}
          {r.estimate && (
            <details>
              <summary>Original Fable takeoff</summary>
              <AstraEstimatePanel estimator="Fable" estimate={r.estimate} />
            </details>
          )}
        </div>
      ))}
      <small>Private to the assigned estimator. Worksheet values stay unchanged.</small>
    </details>
  )
}
function Decide({
  row,
  prev,
  bid,
  digest,
  onSave,
  close,
}: {
  row: Row
  prev?: Pick
  bid: string
  digest: string
  onSave: (p: Pick) => void
  close: () => void
}) {
  const [qty, set] = useState(prev ? String(prev.qty) : ''),
    [note, edit] = useState(prev?.note ?? ''),
    [question, ask] = useState(prev?.question ?? '')
  const advice = comparisonAdvice(row)
  const values = [row.mine, ...sides.map((s) => sum(row[s], 'qty'))]
  const choices = Array.from(new Set(values.filter((x): x is number => x != null)))
  const valid = /^\d{1,6}(\.\d{1,2})?$/.test(qty)
  return (
    <div className="fb-decision">
      <div className="fb-evidence">
        {sides.map((side) => (
          <div key={side}>
            <b>
              {names[side]} · {row[side].length ? sum(row[side], 'qty') + ' ' + row.unit : 'Missing line'}
            </b>
            {row[side].map((x, i) => (
              <div key={i}>
                <p>
                  {x.item} · {x.hours} labor h · {x.method}
                  {x.match === 'proxy' ? ' · Substitute rate' : ''}
                </p>
                <p>{side === 'fable' ? fableSource(x.source).source : x.source}</p>
                {side === 'fable' && fableSource(x.source).confidence && (
                  <p>
                    <b>
                      Fable recommends {x.qty} {x.unit} · {fableSource(x.source).confidence} confidence
                    </b>
                    <br />
                    {fableSource(x.source).why}
                  </p>
                )}
                <AstraSource
                  bid={bid}
                  digest={digest}
                  line={{
                    page: x.page,
                    source: x.source,
                    name: x.item,
                    count: x.qty,
                    unit: x.unit,
                  }}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
      <AnswerAdvice
        advice={advice}
        control={{
          value: note,
          onChange: (v, o) => {
            edit(v)
            if (o) set(o.qty != null ? String(o.qty) : '')
          },
        }}
      />
      <b>What belongs in your base bid?</b>
      <div className="fb-actions">
        {choices.map((n) => (
          <button type="button" key={n} aria-pressed={qty === String(n)} onClick={() => set(String(n))}>
            {n} {row.unit} ·{' '}
            {values
              .map((v, i) => (v === n ? ['You', 'Astra', 'Fable'][i] : null))
              .filter(Boolean)
              .join(' + ')}
          </button>
        ))}
        <label>
          Quantity{' '}
          <input
            type="number"
            min="0"
            max="999999"
            step=".01"
            value={qty}
            placeholder="Other"
            onChange={(e) => set(e.target.value)}
          />
        </label>
      </div>
      <label>
        Decision note{' '}
        <input
          placeholder="Why you chose this quantity"
          maxLength={500}
          value={note}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      <QuickRfi
        bidId={bid}
        label="Quick RFI"
        question={'Confirm the scope and quantity for ' + row.item + '?'}
        advice={advice}
        sheet={Array.from(new Set([...row.astra, ...row.fable].map((i) => 'PDF ' + i.page))).join(', ')}
        unit={row.unit}
        rate={row.rate}
        count={valid ? Number(qty) : undefined}
        seed={'Please confirm the base bid scope and quantity for ' + row.item + '.'}
      />
      {question ? (
        <label>
          Private RFI draft <textarea maxLength={500} value={question} onChange={(e) => ask(e.target.value)} />
        </label>
      ) : (
        <button
          className="fb-link"
          type="button"
          onClick={() => ask('Please confirm the base bid quantity and scope for ' + row.item + '.')}
        >
          Draft a question for the GC
        </button>
      )}
      <div className="fb-actions">
        <span>
          {valid
            ? usd(rounded(Number(qty) * row.rate)) + ' at Robot Default'
            : 'Enter a quantity, including 0 to exclude'}
        </span>
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          className="fb-primary"
          disabled={!valid}
          onClick={() =>
            onSave({
              item: row.item,
              unit: row.unit,
              rate: row.rate,
              qty: Number(qty),
              note: note.trim(),
              question: question.trim(),
            })
          }
        >
          Keep in draft <ArrowRight size={14} />
        </button>
      </div>
    </div>
  )
}
type Props = { bid: string; value?: number | null }
type Flow = ReturnType<typeof useFable>
function Compare({ bid, value, status: s, busy, send }: Props & { status: Status; busy: boolean; send: Flow['send'] }) {
  const a = s.astra!,
    f = s.fable!
  const rows = comparison(a, f, s.counts ?? [])
  const [cost, toggle] = useState(false),
    [all, expand] = useState(false),
    [open, select] = useState<number | null>(null)
  const [choices, set] = useState<Record<number, Pick>>({}),
    [confirm, check] = useState(false)
  const [saved, done] = useState(false)
  const differing = rows.filter((x) => flag(x)).length
  const next = rows.findIndex((x, i) => flag(x) && !choices[i])
  const picks = Object.values(choices)
  const remaining = rows.filter((row, i) => flag(row) && !choices[i]).length
  const diff = rounded(a.total - f.total)
  async function commit() {
    if (await send('save', picks)) {
      done(true)
      check(false)
    }
  }
  function choose(i: number, p: Pick) {
    const updated = { ...choices, [i]: p }
    set(updated)
    done(false)
    check(false)
    const j = rows.findIndex((x, n) => flag(x) && !updated[n])
    select(j < 0 ? null : j)
  }
  return (
    <>
      <div className="fb-top">
        <b>Compare estimates</b>
        <small>Same PDF · {s.digest?.slice(0, 10)} · Robot Default</small>
      </div>
      {a.inputSeal === 1 && f.inputSeal === 1 ? (
        <p role="status">Sealed independently · Neither robot received the other estimate or your decisions.</p>
      ) : s.assisted && a.inputSeal !== 1 ? (
        <p className="fb-alert">Earlier assisted estimate · Astra may have used your answers.</p>
      ) : null}
      <div className="fb-totals">
        {[value, a.total, f.total].map((v, i) => (
          <div key={i}>
            <small>{['You · Bid value', 'Astra', 'Fable'][i]}</small>
            <strong>{money(v)}</strong>
            <small>{i === 0 ? 'Original' : (i === 1 ? a.hours : f.hours) + ' labor h'}</small>
          </div>
        ))}
      </div>
      <details className="fb-gap">
        <summary>
          {diff === 0 ? 'Totals match' : (diff > 0 ? 'Astra' : 'Fable') + ' is ' + usd(Math.abs(diff)) + ' higher'} ·
          Why?
        </summary>
        <p>
          Installed prices include labor. A missing line has no extension on that side. Check for items priced under
          another name.
        </p>
        {rows
          .filter((x) => gap(x) !== 0)
          .map((row, i) => (
            <div key={i} className="fb-top">
              <span>{row.item}</span>
              <b>
                {gap(row) > 0 ? 'Astra' : 'Fable'} +{usd(Math.abs(gap(row)))}
              </b>
            </div>
          ))}
        <p>
          Travel · Astra {usd(a.travel)} · Fable {usd(f.travel)}
        </p>
      </details>
      <div className="fb-top">
        <b>{remaining ? remaining + ' to review' : differing ? 'Choices recorded' : 'Quantities match'}</b>
        <div className="fb-actions">
          {['Qty', 'Cost'].map((x, i) => (
            <button type="button" aria-pressed={cost === !!i} key={x} onClick={() => toggle(!!i)}>
              {x}
            </button>
          ))}
        </div>
      </div>
      <div className="fb-line fb-head">
        <span>Scope</span>
        <span>You</span>
        <span>Astra</span>
        <span>Fable</span>
      </div>
      {rows.map((row, i) => {
        const why = flag(row)
        if (!all && differing && !why) return null
        const amounts = [
          row.mine == null ? undefined : cost ? rounded(row.mine * row.rate) : row.mine,
          ...sides.map((k) => sum(row[k], cost ? 'amount' : 'qty')),
        ]
        return (
          <Fragment key={i}>
            <button
              type="button"
              className="fb-line"
              aria-expanded={open === i}
              onClick={() => {
                select(open === i ? null : i)
                check(false)
              }}
            >
              <span>
                <b>{row.item}</b>
                <small>
                  {choices[i] ? '✓ ' + choices[i].qty + ' ' + row.unit : (why || 'Matches') + ' · ' + row.unit}{' '}
                  <ChevronDown size={12} />
                </small>
              </span>
              {amounts.map((v, j) => (
                <span key={j}>{v == null ? '—' : cost ? usd(v) : v}</span>
              ))}
            </button>
            {open === i &&
              (!s.closed ? (
                <Decide
                  bid={bid}
                  digest={s.digest!}
                  row={row}
                  prev={choices[i]}
                  close={() => select(null)}
                  onSave={(p) => choose(i, p)}
                />
              ) : (
                <div>
                  {sides.map((side) => (
                    <p key={side}>
                      {names[side]} ·{' '}
                      {row[side].map((x) => 'PDF ' + x.page + ' · ' + x.source).join(' / ') || 'Missing line'}
                    </p>
                  ))}
                </div>
              ))}
          </Fragment>
        )
      })}
      <small>
        Only exact worksheet matches appear under You. A dash means unmatched.{' '}
        {cost ? 'Your matched quantities use Robot Default rates.' : ''}
      </small>
      {differing > 0 && differing < rows.length && (
        <button
          className="fb-link"
          type="button"
          onClick={() => {
            expand(!all)
            select(null)
          }}
        >
          {all ? 'Show differences only' : 'Show all ' + rows.length + ' lines'}
        </button>
      )}
      {!s.closed && (
        <div className="fb-foot">
          {confirm ? (
            <>
              <b>Save {picks.length} decisions to Estimate history?</b>
              <Saved lines={picks} />
              <div className="fb-actions">
                <button type="button" disabled={busy} onClick={() => check(false)}>
                  Back
                </button>
                <button type="button" className="fb-primary" onClick={() => void commit()} disabled={busy}>
                  Save to history
                </button>
              </div>
            </>
          ) : (
            <div className="fb-top">
              <div>
                <b>{saved ? 'Saved to Estimate history' : picks.length + ' choices in this draft'}</b>
                <small>Counts and Pricing stay unchanged. Questions stay private.</small>
              </div>
              {picks.length > 0 && !saved && (
                <button
                  type="button"
                  disabled={busy || open !== null}
                  className="fb-primary"
                  onClick={() => check(true)}
                >
                  Save reviewed draft
                </button>
              )}
              {next >= 0 && open === null && (
                <button className={picks.length ? '' : 'fb-primary'} type="button" onClick={() => select(next)}>
                  Review differences
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {s.reviews?.map((r, i) => (
        <details key={i}>
          <summary>
            Saved draft {i + 1} · {day(r.at)}
          </summary>
          <Saved lines={r.lines} />
        </details>
      ))}
    </>
  )
}
export function FableReview({
  bid,
  value,
  refresh,
  human,
  draft,
}: Props & {
  refresh?: () => void
  human?: string | null
  draft?: AstraDraft
}) {
  const { status: s, read, send, error, busy } = useFable(bid)
  const [asking, ask] = useState(false)
  if (!s && !error) return null
  const both = s?.state === 'empty',
    retry = s?.state === 'held'
  const start = both ? 'Ask both to estimate' : retry ? 'Retry Fable' : 'Ask Fable too'
  const can = s && !s.closed && (both || retry || s.state === 'available')
  const title = both
    ? 'Two independent plumbing estimates'
    : s?.state === 'waiting'
      ? 'Fable is ready · Waiting for Astra'
      : s?.state === 'running'
        ? s.automatic
          ? 'Fable started automatically · Extra High'
          : 'Fable is reading the plans · Extra High'
        : s?.state === 'changed'
          ? 'Comparison on hold'
          : retry
            ? 'Fable paused'
            : 'Independent estimate · Fable'
  return (
    <section className="fb-panel" aria-label="Astra and Fable">
      {s && s.state !== 'changed' && (
        <RobotDrawing
          bid={bid}
          digest={s.digest || draft?.planDigest || ''}
          human={human}
          astra={
            s.astra ?? (draft?.planDigest && (!s.digest || draft.planDigest === s.digest) ? draft.estimate : undefined)
          }
          fable={s.fable ?? s.partial}
        />
      )}
      {s && s.state === 'done' && s.astra && s.fable ? (
        <Compare key={s.job} bid={bid} status={s} value={value} send={send} busy={busy} />
      ) : (
        s && (
          <>
            <div className="fb-top">
              <b>
                <Bot size={18} /> {title}
              </b>
              {can && !asking && (
                <button type="button" className="fb-primary" disabled={busy} onClick={() => ask(true)}>
                  {start} <ArrowRight size={15} />
                </button>
              )}
            </div>
            {s.partial && retry && !s.closed ? (
              <div className="fb-partial">
                <p role="status">
                  Prices needed · {s.partial.items.filter((x) => x.amount === null).length} of {s.partial.items.length}{' '}
                  items. The full estimate stays on hold.
                </p>
                <p>
                  Priced lines {usd(s.partial.building)} · Travel {usd(s.partial.travel)} · {s.partial.hours} labor
                  hours
                </p>
                {s.partial.items
                  .filter((x) => x.amount === null)
                  .map((x, i) => (
                    <details key={i}>
                      <summary>
                        {x.item} · {x.qty} {x.unit} · PDF {x.page}
                      </summary>
                      <p>{x.source}</p>
                    </details>
                  ))}
                <details>
                  <summary>View priced lines</summary>
                  {s.partial.items.map((x, i) =>
                    x.amount === null ? null : (
                      <p key={i}>
                        <b>{x.item}</b> · {x.qty} {x.unit} · {usd(x.amount)} · PDF {x.page}
                        <br />
                        {x.source}
                      </p>
                    ),
                  )}
                </details>
              </div>
            ) : s.reason ? (
              <p role="status">{holds[s.reason] || 'The estimate did not finish. Check the plan set and retry.'}</p>
            ) : (
              <p>
                {both
                  ? 'Astra and Fable read the same plans separately.'
                  : s.state === 'available'
                    ? 'Fable starts automatically at Extra High once Astra confirms an eligible PDF. You can also request it now.'
                    : 'Astra · ' + s.astraState + ' · This review checks for updates automatically.'}
              </p>
            )}
            <small>New estimates are sealed. Each robot works without the other bid or your choices.</small>
            {asking && can && (
              <div className="fb-confirm">
                <b>{both ? 'Request two estimates?' : 'Request an independent Fable estimate?'}</b>
                <p>
                  {both ? 'Astra will join the normal queue.' : 'Astra’s existing work stays in place.'} Fable receives
                  one PDF and the plumbing catalog at Extra High effort. ClickTooling applies Robot Default prices. Only
                  matching plans and rates can be compared.
                </p>
                <p>
                  <LockKeyhole size={14} /> Use only plans approved for Anthropic processing and 30-day retention. This
                  uses the company API account. No bid or message is sent.
                </p>
                <div className="fb-actions">
                  <button type="button" disabled={busy} onClick={() => ask(false)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="fb-primary"
                    disabled={busy}
                    onClick={async () => {
                      if (await send(both ? 'both' : retry ? 'retry' : 'add')) {
                        ask(false)
                        if (both) refresh?.()
                      }
                    }}
                  >
                    {busy ? 'Requesting…' : both ? 'Start both estimates' : 'Request Fable'}
                  </button>
                </div>
              </div>
            )}
          </>
        )
      )}
      {s?.fable && (
        <details>
          <summary>
            <CheckCircle2 size={14} /> Fable’s original estimate · {usd(s.fable.total)}
          </summary>
          <AstraEstimatePanel estimator="Fable" bid={bid} estimate={s.fable} value={value} digest={s.digest} />
        </details>
      )}
      {error && (
        <p role="alert">
          {error}{' '}
          <button type="button" onClick={() => void read()}>
            Check status
          </button>
        </p>
      )}
    </section>
  )
}
