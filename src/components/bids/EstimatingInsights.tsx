import { priceStrategies, matchingStrategy } from '../../lib/bids/priceDecisions'
import { useStrategyIndex } from '../../hooks/usePriceDecisions'
import { EmptyState } from '../EmptyState'
import { useContext, useState, useMemo, useRef, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ChartScatter,
  MapPin,
  BarChart3,
  Table2,
  Map as MapIcon,
  ChevronRight,
} from 'lucide-react'
import { useOptionalAuth } from '../../hooks/useAuth'
import { PlumbingHistoryContext } from '../../hooks/usePlumbingHistory'
import { useAddressGeocodeCoords } from '../../hooks/useAddressGeocodeCoords'
import { PinsMapFrame } from '../map/PinsMapFrame'
import { Money, MoneyText } from '../Money'
import { BidLabelLine } from './BidLabelDesk'
import { editable, workName } from '../../lib/research/bidLabels'
import { projectTypes, workTypes, sources } from '../../lib/research/plumbingHistory'
import {
  summary,
  peers,
  bucket,
  layers,
  colors,
  stages,
  priceBands,
  shareBands,
  type Insight,
} from '../../lib/research/estimatingInsights'
import { calendarYmdInAppTzFromIso, todayYmdInAppTz, ymdAddDays } from '../../utils/dateUtils'
import './EstimatingInsights.css'

const pct = (n: number | null, d = 2) => (n == null ? '—' : n > 0 && n < 0.005 ? '<0.01%' : n.toFixed(d) + '%')
const short = (n: number) =>
  n >= 1e6
    ? '$' + Number((n / 1e6).toFixed(2)) + 'M'
    : n >= 1000
      ? '$' + Number((n / 1000).toFixed(1)) + 'k'
      : '$' + Math.round(n)
const price = (n: number | null) => (n == null ? '—' : <Money amount={n} />)
const number = (r: Insight) => (r.b.bid_number ? 'B' + r.b.bid_number : '')
const title = (r: Insight) => [number(r), r.name].filter(Boolean).join(' · ')
const marker = (r: Insight) => colors[stages.indexOf(r.outcome)]
const tabs = ['Overview', 'Project types', 'Bid share', 'Map']
export type Explore = {
  tab: number
  id?: string
  type?: string
  work?: string
  issued?: boolean
  skip?: boolean
  ids?: string[]
}
type Pick = (title: string, items: Insight[]) => void
export function ShareButton({ row: r, expand }: { row: Insight; expand: () => void }) {
  return (
    <button
      type="button"
      className="ei-share"
      title={
        r.source
          ? [r.source, r.reference, r.verified ? 'Verified' : 'Verify match'].join(' · ')
          : 'Add reported project value'
      }
      onClick={expand}
    >
      {r.invalid
        ? 'Check scope'
        : !r.declared
          ? '+ Project value'
          : !r.verified
            ? 'Verify value'
            : !r.price
              ? 'Add bid price'
              : <MoneyText text={pct(r.share) + ' of ' + short(r.declared)} />}
    </button>
  )
}
function Reference({ row: r }: { row: Insight }) {
  const state = useContext(PlumbingHistoryContext)
  const auth = useOptionalAuth()
  const [edit, setEdit] = useState(false),
    [busy, setBusy] = useState(false),
    [message, say] = useState('')
  const [value, setValue] = useState(String(r.declared ?? '')),
    [source, setSource] = useState(r.source || 'Issued'),
    [ref, setRef] = useState(r.reference),
    [verified, check] = useState(false)
  const [before, setBefore] = useState(r.manual)
  const canEdit = auth?.user && editable(r.b, auth.user.id, auth.role === 'dev', !!auth.readOnly)
  const refs = state?.references
  const valid = Number(value) > 0 && Number(value) < 1e13 && /^\d+(\.\d{1,2})?$/.test(value) && !!ref.trim()
  const begin = () => {
    setBefore(r.manual)
    setValue(String(r.declared ?? ''))
    setSource(r.source || 'Issued')
    setRef(r.reference)
    check(false)
    say('')
    setEdit(true)
  }
  async function save() {
    if (!valid || busy || !refs || !canEdit) return
    setBusy(true)
    try {
      await refs.save(r.id, before, { declared: Number(value), reference: ref.trim(), source, verified })
      setEdit(false)
      say('Project value saved.')
    } catch {
      say('Could not save. Check the latest source before trying again.')
      await refs.refresh()
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="ei-line">
        <span>Reported project value</span>
        <b>{price(r.declared)}</b>
      </div>
      {r.declared && (
        <small>
          {[
            r.source,
            r.reference,
            r.confirmed ? r.city : '',
            r.verified ? 'Verified' : 'Needs review',
            r.manual ? calendarYmdInAppTzFromIso(r.manual.saved_at) : r.confirmed ? r.day : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </small>
      )}
      {r.invalid && <p>Bid exceeds project value. Check scope.</p>}
      {refs?.rows === null ? (
        <button type="button" onClick={() => void refs.refresh()}>
          Retry project values
        </button>
      ) : (
        !r.confirmed &&
        canEdit &&
        refs?.rows &&
        (!edit ? (
          <button type="button" onClick={begin}>
            {r.declared ? 'Review project value' : '+ Project value'}
          </button>
        ) : (
          <div className="ei-editor">
            <label>
              Whole project ($)
              <input
                inputMode="decimal"
                value={value}
                onChange={(e) => {
                  check(false)
                  setValue(e.target.value.replace(/,/g, ''))
                }}
              />
            </label>
            <label>
              Source
              <select
                value={source}
                onChange={(e) => {
                  check(false)
                  setSource(e.target.value)
                }}
              >
                {[...sources, 'Owner estimate'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Record or estimate ID
              <input
                maxLength={96}
                value={ref}
                onChange={(e) => {
                  check(false)
                  setRef(e.target.value)
                }}
              />
            </label>
            <label>
              <input type="checkbox" checked={verified} onChange={(e) => check(e.target.checked)} /> I verified the
              address, scope and value
            </label>
            <small>
              Shared with the team. Only verified values qualify. Saving replaces the reference for this bid.
            </small>
            <div className="ei-line">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setEdit(false)
                  say('')
                }}
              >
                Cancel
              </button>
              <button type="button" disabled={busy || !valid} onClick={() => void save()}>
                {busy ? 'Saving…' : 'Save value'}
              </button>
            </div>
          </div>
        ))
      )}
      {message && <small role="status">{message}</small>}
    </>
  )
}
export function BidComparison({
  row: r,
  rows,
  explore,
  edit,
}: {
  row: Insight
  rows: Insight[]
  explore: (options: Explore) => void
  edit: () => void
}) {
  const [wide, all] = useState(false),
    [issued, strict] = useState(false),
    [skip, omit] = useState(false),
    [rate, setRate] = useState(4)
  const [sample, inspect] = useState('')
  const a = peers(rows, r, wide, issued, skip)
  const { wins, losses } = summary(a)
  const d = r.share != null && wins.value != null ? r.share - wins.value : null
  const group = sample === 'Won' ? wins : losses
  const active = !!(wide || (r.category && r.work))
  return (
    <section className="ei ei-detail" aria-label="Plumbing comparison">
      <div className="ei-card ei-pricing">
        <h3>Project & pricing</h3>
        <BidLabelLine bid={r.b} />
        <button type="button" className="ei-line" onClick={edit}>
          {r.b.bid_date_sent ? 'Submitted bid' : 'Current estimate'} <b>{price(r.price)}</b>
        </button>
        {r.b.agreed_value != null && <small>Agreed value · {price(r.b.agreed_value)}</small>}
        <Reference row={r} />
        <div className="ei-line">
          {price(r.price)} ÷ {price(r.declared)} <b className="ei-blue">{pct(r.share)}</b>
        </div>
        <button type="button" onClick={() => explore({ tab: 3, id: r.id })}>
          <MapPin size={15} />
          Map
        </button>
      </div>
      <div className="ei-card">
        <div className="ei-line">
          <h3>Similar plumbing bids</h3>
          <button
            type="button"
            disabled={!active}
            onClick={() =>
              explore({ tab: 2, id: r.id, type: wide ? '' : r.category, work: wide ? '' : r.work, issued, skip })
            }
          >
            Explore in Insights <ArrowRight size={14} />
          </button>
        </div>
        <div className="ei-tools">
          <button type="button" aria-pressed={!wide} onClick={() => all(false)}>
            {r.category && r.work ? r.category + ' · ' + workName(r.work) : 'Matching labels'}
          </button>
          <button type="button" aria-pressed={wide} onClick={() => all(true)}>
            All types
          </button>
          <button type="button" aria-pressed={issued} onClick={() => strict(!issued)}>
            Issued only
          </button>
          <button type="button" aria-pressed={skip} onClick={() => omit(!skip)}>
            Skip GC losses
          </button>
        </div>
        <div className="ei-cards">
          <div className="ei-own">
            <small>This bid</small>
            <strong>{pct(r.share)}</strong>
            <small>{price(r.price)} plumbing</small>
          </div>
          {(
            [
              ['Won', wins],
              ['Lost', losses],
            ] as const
          ).map(([label, g]) => (
            <button
              key={label}
              type="button"
              disabled={!g.rows.length}
              onClick={() => inspect(sample === label ? '' : label)}
            >
              <small>
                {label} median · {g.rows.length}
              </small>
              <strong>{pct(g.value)}</strong>
              <small>
                {r.verified && r.declared && g.value != null ? (
                  <>{price((r.declared * g.value) / 100)} on this job</>
                ) : (
                  g.rows.length ? 'Verify the project value' : 'Try broader filters'
                )}
              </small>
            </button>
          ))}
        </div>
        {!active ? (
          <p>Complete both labels to match similar work.</p>
        ) : (
          <p>
            {d != null &&
              (Math.abs(d) < 0.005
                ? 'At the won median. '
                : Math.abs(d).toFixed(2) +
                  ' percentage points ' +
                  (d > 0 ? 'above' : 'below') +
                  ' the won median. ')}
            {a.length} comparable bids · excludes this filing.{' '}
            {Math.min(wins.rows.length, losses.rows.length) < 5 ? 'Small sample. ' : ''}Reference only.
          </p>
        )}
        {sample && (
          <div className="ei-records">
            {group.rows.map((b) => (
              <div className="ei-line" key={b.id}>
                {title(b)} · {b.source} <b>{pct(b.share)}</b>
              </div>
            ))}
          </div>
        )}
        {r.declared && (
          <div className="ei-line ei-scenario">
            <span>
              Try a share<small>Preview only</small>
            </span>
            <div className="ei-tools">
              {[3, 4, 5].map((n) => (
                <button key={n} type="button" aria-pressed={rate === n} onClick={() => setRate(n)}>
                  {n}%
                </button>
              ))}
            </div>
            <input
              aria-label="Preview share"
              type="range"
              min={2}
              max={6}
              step={0.1}
              value={rate}
              onChange={(e) => setRate(Number(e.target.value))}
            />
            <b>
              {price((r.declared * rate) / 100)} <small>at {pct(rate, 1)}</small>
            </b>
          </div>
        )}
      </div>
    </section>
  )
}

type VisualProps = {
  rows: Insight[]
  id: string
  choose: (id: string) => void
  list: Pick
  open: (id: string) => void
  go: (tab: number) => void
  phone: boolean
}
function Inspector({ rows, id, choose, open, go, map }: { map: boolean } & VisualProps) {
  const i = Math.max(
    0,
    rows.findIndex((r) => r.id === id),
  )
  const r = rows[i]
  if (!r) return null
  return (
    <aside className="ei-card ei-pricing">
      <div className="ei-line">
        <b>
          {number(r)} · {r.outcome}
        </b>
        <div className="ei-tools">
          {[-1, 1].map((n) => (
            <button
              type="button"
              key={n}
              aria-label={n < 0 ? 'Previous bid' : 'Next bid'}
              onClick={() => choose(rows[(i + n + rows.length) % rows.length]!.id)}
            >
              {n < 0 ? '←' : '→'}
            </button>
          ))}
        </div>
      </div>
      <h3>{r.name}</h3>
      <small>
        {r.gc} · {r.est}
      </small>
      <BidLabelLine bid={r.b} />
      <small>{r.b.address || 'No address'}</small>
      <div className="ei-own">
        Plumbing share<strong>{pct(r.share)}</strong>
        <small>
          {price(r.price)} ÷ {price(r.declared)}
        </small>
      </div>
      <div className="ei-line">
        {r.b.bid_date_sent ? 'Submitted bid' : 'Current estimate'} <b>{price(r.price)}</b>
      </div>
      <Reference key={r.id} row={r} />
      {r.gcLost && <small>GC lost the job</small>}
      <button type="button" className="ei-primary" onClick={() => open(r.id)}>
        Open expanded bid
      </button>
      <button
        type="button"
        disabled={map && r.share === null}
        onClick={() => {
          choose(r.id)
          go(map ? 2 : 3)
        }}
      >
        {map ? 'See bid share' : 'Locate on map'}
      </button>
    </aside>
  )
}
function Legend({ keys, counts }: { keys: string[]; counts?: Map<string, number> }) {
  return (
    <div className="ei-legend">
      {keys.map((k, i) =>
        !counts || counts.get(k) ? (
          <span key={k}>
            <i style={{ background: colors[i] }} />
            {k} {counts?.get(k)}
          </span>
        ) : null,
      )}
    </div>
  )
}
function Geography(p: VisualProps & { layer: string; setLayer: (s: string) => void }) {
  const { rows, choose, layer, setLayer } = p
  const addresses = useMemo(
    () =>
      Array.from(
        new Map(
          rows
            .filter((r) => r.addressKey)
            .map((r) => [r.addressKey, { key: r.addressKey, display: r.b.address! }]),
        ).values(),
      ),
    [rows],
  )
  const { coords, resolving } = useAddressGeocodeCoords(addresses, true, 'Estimating Insights map')
  const [fit, refit] = useState(0)
  const groups =
    layer === layers[0]
      ? stages
      : layer === layers[1]
        ? shareBands
        : layer === layers[2]
          ? [...projectTypes, 'Unlabeled']
          : priceBands
  const counts = new Map<string, number>()
  const missing = rows.filter((r) => !coords.has(r.addressKey))
  const pins = rows.flatMap((r) => {
    const point = coords.get(r.addressKey)
    if (!point) return []
    const k = bucket(r, layer)
    counts.set(k, (counts.get(k) || 0) + 1)
    return [
      {
        ...point,
        id: r.id,
        title: title(r) + ' · ' + r.outcome + ' · ' + pct(r.share),
        color: colors[groups.indexOf(k)]!,
      },
    ]
  })
  const id = rows.find((r) => r.id === p.id)?.id ?? pins[0]?.id ?? rows[0]?.id ?? ''
  const selected = rows.find((r) => r.id === id)
  return (
    <div className="ei-visual">
      <section className="ei-card">
        <div className="ei-line">
          <div className="ei-tools">
            {layers.map((l) => (
              <button type="button" key={l} aria-pressed={l === layer} onClick={() => setLayer(l)}>
                {l}
              </button>
            ))}
          </div>
          <div className="ei-tools">
            <small>{pins.length} mapped</small>
            <button type="button" onClick={() => p.list('Unmapped', missing)}>
              {missing.length} unmapped
            </button>
            <button type="button" onClick={() => refit((n) => n + 1)}>
              Fit all
            </button>
          </div>
        </div>
        {resolving ? (
          <small>Locating bids…</small>
        ) : (
          selected && !coords.has(selected.addressKey) && <p>This bid has no map location.</p>
        )}
        {pins.length > 0 && (
          <div className="ei-map">
            <PinsMapFrame
              surface="Estimating Insights"
              pins={pins}
              selectedId={id}
              onSelect={(v) => {
                if (v) choose(v)
              }}
              fitSignal={fit}
              height={p.phone ? 310 : 450}
              isMobile={p.phone}
              cluster
              clusterNoun="bids"
              renderPopup={(key) => {
                const r = rows.find((x) => x.id === key)
                return (
                  r && (
                    <button type="button" onClick={() => p.open(r.id)}>
                      {title(r)} · {pct(r.share)}
                    </button>
                  )
                )
              }}
            />
          </div>
        )}
        <Legend keys={groups} counts={counts} />
      </section>
      <Inspector {...p} id={id} map />
    </div>
  )
}
function Chart(p: VisualProps) {
  const rows = p.rows.filter((r) => r.share != null)
  const id = rows.some((r) => r.id === p.id) ? p.id : rows[0]?.id || ''
  const top = Math.max(8, Math.ceil(Math.max(0, ...rows.map((r) => r.share!)) / 2) * 2)
  const max = Math.max(1000000, Math.ceil(Math.max(0, ...rows.map((r) => r.declared!)) / 1e6) * 1e6)
  return (
    <div className="ei-visual">
      <section className="ei-card">
        <div className="ei-line">
          <h3>Bid share vs. project value</h3>
          <div className="ei-tools">
            <small>{rows.length} plotted</small>
            <button
              type="button"
              onClick={() =>
                p.list(
                  'Missing or invalid shares',
                  p.rows.filter((r) => r.share == null),
                )
              }
            >
              {p.rows.length - rows.length} excluded
            </button>
          </div>
        </div>
        <Legend keys={stages} />
        {p.id && p.id !== id && <p>The previous selection has no point here. Showing the filtered results.</p>}
        {rows.length ? (
          <div className="ei-chart">
            <b>Plumbing share</b>
            {[0, 1, 2, 3, 4].map((n) => (
              <div key={n}>
                <div className="ei-y" style={{ bottom: n * 25 + '%' }}>
                  <span>{pct((top * n) / 4, 1)}</span>
                </div>
                <div className="ei-x" style={{ left: n * 25 + '%' }}>
                  <span><MoneyText text={short((max * n) / 4)} /></span>
                </div>
              </div>
            ))}
            {[3, 4, 5].map((n) => (
              <div className="ei-guide" key={n} style={{ bottom: (100 * n) / top + '%' }}>
                <span>{n}%</span>
              </div>
            ))}
            {rows.map((r) => (
              <button
                type="button"
                key={r.id}
                title={title(r) + ' · ' + pct(r.share) + ' of ' + short(r.declared!)}
                aria-pressed={r.id === id}
                onClick={() => p.choose(r.id)}
                style={{
                  left: (100 * r.declared!) / max + '%',
                  bottom: (100 * r.share!) / top + '%',
                  background: marker(r),
                }}
              />
            ))}
            <b>Reported project value</b>
          </div>
        ) : (
          <EmptyState compact main="No verified shares in this selection." next={{label:"Review project values", onPress:()=>p.list('Check values',p.rows)}}/>
        )}
        <small>3%, 4% and 5% are guides. Select a dot to see its source and amounts.</small>
      </section>
      <Inspector {...p} rows={rows} id={id} map={false} />
    </div>
  )
}
function Breakdown({
  rows,
  tab,
  plot,
  go,
  list,
}: {
  rows: Insight[]
  tab: number
  plot: (s: string) => void
  go: (n: number) => void
  list: Pick
}) {
  const [sort, change] = useState(1),
    [direction, flip] = useState(-1)
  const parts = Array.from(new Set(rows.map((r) => r.category || 'Unlabeled')))
    .map((name) => {
      const all = rows.filter((r) => (r.category || 'Unlabeled') === name)
      const g = summary(all)
      return {
        name,
        all,
        ...g,
        keys: [
          name,
          g.decisions.length,
          g.won.length,
          g.lost.length,
          g.rate,
          g.wins.value,
          g.losses.value,
          g.decisions.length - g.excluded.length,
        ],
      }
    })
    .sort((a, b) => {
      const x = a.keys[sort],
        y = b.keys[sort]
      return x == null
        ? 1
        : y == null
          ? -1
          : direction * (typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y))
    })
  const s = summary(rows)
  const max = Math.max(1, ...parts.map((g) => g.decisions.length))
  if (tab === 1)
    return (
      <section className="ei-card">
        <h3>Results by project type</h3>
        <div className="ei-table">
          <table>
            <thead>
              <tr>
                {['Project type', 'Decided', 'Won', 'Lost', 'Win rate', 'Won share', 'Lost share', 'Verified'].map(
                  (h, i) => (
                    <th key={h}>
                      <button
                        type="button"
                        aria-label={h}
                        onClick={() => {
                          change(i)
                          flip(i === sort ? -direction : i ? -1 : 1)
                        }}
                      >
                        {h} {i === sort ? (direction === 1 ? '↑' : '↓') : '↕'}
                      </button>
                    </th>
                  ),
                )}
                <th>Plot</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((g) => (
                <tr key={g.name}>
                  {[
                    g.all,
                    g.decisions,
                    g.won,
                    g.lost,
                    g.decisions,
                    g.wins.rows,
                    g.losses.rows,
                    g.decisions.filter((r) => r.eligible),
                  ].map((subset, i) => (
                    <td key={i}>
                      <button type="button" disabled={!subset.length} onClick={() => list(g.name, subset)}>
                        {i === 4
                          ? pct(g.rate, 1)
                          : i === 5 || i === 6
                            ? pct(i === 5 ? g.wins.value : g.losses.value) + ' · ' + subset.length
                            : g.keys[i]}
                      </button>
                    </td>
                  ))}
                  <td>
                    <button type="button" title={'Plot ' + g.name} onClick={() => plot(g.name)}>
                      <ChartScatter size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small>Shares show the median and sample size. Groups under five are preliminary.</small>
      </section>
    )
  return (
    <div className="ei-overview">
      <section className="ei-card">
        <div className="ei-line">
          <h3>Wins and losses by type</h3>
          <button type="button" onClick={() => go(1)}>
            View table →
          </button>
        </div>
        <Legend keys={stages.slice(0, 2)} />
        {parts.map((g) => (
          <button className="ei-bars" type="button" key={g.name} onClick={() => plot(g.name)}>
            <b>
              {g.name}
              <small>
                {g.won.length} won · {g.lost.length} lost
              </small>
            </b>
            <span>
              {[g.won, g.lost].map((set, i) => (
                <span key={i} style={{ background: colors[i], width: (100 * set.length) / max + '%' }} />
              ))}
            </span>
            <b>{pct(g.rate, 0)}</b>
          </button>
        ))}
      </section>
      <div>
        <section className="ei-card">
          <div className="ei-line">
            <h3>Share of reported value</h3>
            <button type="button" onClick={() => go(2)}>
              Open plot →
            </button>
          </div>
          {[s.wins, s.losses].map((g, i) => (
            <button className="ei-bars" key={i} type="button" onClick={() => list(stages[i]!, g.rows)}>
              <b>
                {stages[i]} · {g.rows.length}
              </b>
              <span>
                <span
                  style={{
                    background: colors[i],
                    width: (100 * (g.value || 0)) / Math.max(8, s.wins.value || 0, s.losses.value || 0) + '%',
                  }}
                />
              </span>
              <b>{pct(g.value)}</b>
            </button>
          ))}
          <p>Median shares describe previous bids. Scope and GC outcomes can affect the difference.</p>
        </section>
        <section className="ei-card">
          <h3>Data to review</h3>
          {(
            [
              ['Needs labels', rows.filter((r) => !r.category || !r.work)],
              ['Missing project value', rows.filter((r) => !r.declared)],
              ['Check source or scope', rows.filter((r) => r.declared && (!r.verified || r.invalid))],
              ['GC lost the project', rows.filter((r) => r.gcLost)],
              ['Missing address', rows.filter((r) => !r.addressKey)],
            ] as const
          ).map(([label, a]) => (
            <button type="button" key={label} className="ei-line" onClick={() => list(label, a)}>
              {label}
              <b>{a.length} ›</b>
            </button>
          ))}
        </section>
      </div>
    </div>
  )
}

export function EstimatingInsights({
  initial,
  rows,
  close,
  phone,
  draw,
  opened,
  show,
}: {
  opened: string
  show: (key: string) => void
  initial: Explore
  rows: Insight[]
  close: () => void
  phone: boolean
  draw: (id: string) => ReactNode
}) {
  const [tab, setTab] = useState(initial.tab),
    [id, choose] = useState(initial.id || ''),
    [layer, setLayer] = useState(layers[0]!)
  const strategies=useStrategyIndex()
  const blank = {
    strategy: '',
    type: '',
    work: '',
    outcome: '',
    gc: '',
    est: '',
    city: '',
    range: '',
    period: '',
    issued: false,
    skip: false,
    q: '',
    selection: false,
  }
  const [f, set] = useState({
    ...blank,
    type: initial.type || '',
    work: initial.work || '',
    skip: !!initial.skip,
    issued: !!initial.issued,
    selection: !!initial.ids,
  })
  const [more, toggle] = useState(false)

  const [listing, setListing] = useState<{ title: string; ids: Set<string> }>()
  const [limit, extend] = useState(50)
  const top = useRef<HTMLDivElement>(null)
  const scroll = () => requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' }))
  const list: Pick = (title, a) => {
    setListing({ title, ids: new Set(a.map((r) => r.id)) })
    extend(50)
    scroll()
  }
  const go = (n: number) => {
    setTab(n)
    setListing(undefined)
    show('')
    scroll()
  }
  const open = (key: string) => {
    choose(key)
    show(key)
    scroll()
  }
  const cutoff = ymdAddDays(todayYmdInAppTz(), -Number(f.period))
  const a = useMemo(() => {
    const ids = new Set(initial.ids)
    return rows.filter(
      (r) =>
        (!f.strategy || (strategies && (matchingStrategy(strategies.get(r.id)??[],r.b.bid_date_sent,r.price)??'No matched strategy')===f.strategy)) &&
        (!f.selection || ids.has(r.id)) &&
        (!f.type || f.type === (r.category || 'Unlabeled')) &&
        (!f.work || f.work === (r.work || 'Unlabeled')) &&
        (!f.city || f.city === r.city) &&
        (!f.est || f.est === r.est) &&
        (!f.gc || f.gc === r.gc) &&
        (!f.outcome || r.outcome === f.outcome) &&
        (!f.period || !r.b.bid_date_sent || r.b.bid_date_sent >= cutoff) &&
        (!f.issued || (r.verified && r.source === 'Issued')) &&
        (!f.skip || !r.gcLost) &&
        (!f.range ||
          (r.verified &&
            r.declared &&
            (f.range === 'Under $1M'
              ? r.declared < 1e6
              : f.range === 'Over $3M'
                ? r.declared > 3e6
                : r.declared >= 1e6 && r.declared <= 3e6))) &&
        [title(r), r.gc, r.est, r.b.address, r.category, r.work, r.reference]
          .join(' ')
          .toLowerCase()
          .includes(f.q.toLowerCase().trim()),
    )
  }, [rows, f, initial.ids, cutoff, strategies])
  const s = summary(a)
  const pick = (key: keyof typeof blank, label: string, values: string[]) => (
    <select aria-label={label} value={String(f[key])} onChange={(e) => set({ ...f, [key]: e.target.value })}>
      <option value="">{label}</option>
      {values.map((v) => (
        <option key={v} value={v}>
          {key === 'work' ? workName(v) : key === 'period' ? 'Last ' + v + ' days' : v}
        </option>
      ))}
    </select>
  )
  const unique = (key: 'gc' | 'est' | 'city') =>
    Array.from(new Set(rows.map((r) => r[key] || '').filter(Boolean))).sort()
  const parts = { rows: a, id, choose, list, open, go, phone }
  const records = listing ? rows.filter((r) => listing.ids.has(r.id)) : []
  return (
    <div className="ei" ref={top}>
      <div className="ei-line">
        <div className="ei-tools">
          <button type="button" onClick={close}>
            <ArrowLeft size={15} />
            Board
          </button>
          <h2>Estimating Insights</h2>
        </div>
        <button
          type="button"
          onClick={() => {
            show('')
            list('Filtered bids', a)
          }}
        >
          {a.length} of {rows.length} plumbing bids <ChevronRight size={16} />
        </button>
      </div>
      {opened ? (
        <>
          <button
            type="button"
            onClick={() => {
              show('')
              scroll()
            }}
          >
            ← Back to {listing?.title || tabs[tab]}
          </button>
          <div className="bt-box">{draw(opened)}</div>
        </>
      ) : listing ? (
        <section className="ei-card">
          <div className="ei-line">
            <h3>
              {listing.title} · {records.length}
            </h3>
            <button type="button" onClick={() => go(tab)}>
              Back to {tabs[tab]}
            </button>
          </div>
          {records.slice(0, limit).map((r) => (
            <button type="button" className="ei-line" key={r.id} onClick={() => open(r.id)}>
              <span>
                {title(r)}{' '}
                <small>
                  {r.gc} · {r.category || 'Needs type'} · {workName(r.work) || 'Needs work'}
                </small>
              </span>
              <span>
                {r.outcome} · {price(r.price)} · {pct(r.share)} ›
              </span>
            </button>
          ))}
          {records.length > limit && (
            <button type="button" onClick={() => extend(limit + 50)}>
              Show more bids
            </button>
          )}
        </section>
      ) : (
        <>
          <div className="ei-nav">
            {tabs.map((label, i) => {
              const Icon = [BarChart3, Table2, ChartScatter, MapIcon][i]!
              return (
                <button
                  type="button"
                  key={label}
                  aria-label={label}
                  aria-pressed={tab === i}
                  onClick={() => go(i)}
                >
                  <Icon size={16} />
                  {label}
                </button>
              )
            })}
          </div>
          <div className="ei-tools">
            {f.selection && (
              <button type="button" aria-pressed onClick={() => set({ ...f, selection: false })}>
                Board selection ×
              </button>
            )}
            {pick('type', 'All types', [...projectTypes, 'Unlabeled'])}
            {pick('work', 'All work', [...workTypes, 'Unlabeled'])}
            {pick('outcome', 'All outcomes', stages)}
            {strategies && <span title="Matches the saved target to the board value through the sent date. Later revisions are excluded.">{pick('strategy', 'All pricing strategies', [...priceStrategies, 'No matched strategy'])}</span>}
            {strategies===null && <small>Pricing strategies unavailable</small>}
            {pick('period', 'All dates', ['90', '180', '365'])}
            <button
              type="button"
              aria-pressed={!!(more || f.est || f.gc || f.city || f.range || f.q)}
              onClick={() => toggle(!more)}
            >
              More
            </button>
            <button type="button" aria-pressed={f.issued} onClick={() => set({ ...f, issued: !f.issued })}>
              Issued only
            </button>
            <button type="button" aria-pressed={f.skip} onClick={() => set({ ...f, skip: !f.skip })}>
              Skip GC losses
            </button>
            {Object.values(f).some(Boolean) && (
              <button type="button" onClick={() => set(blank)}>
                Clear
              </button>
            )}
          </div>
          {more && (
            <div className="ei-tools">
              {pick('est', 'All estimators', unique('est'))}
              {pick('gc', 'All GCs', unique('gc'))}
              {pick('city', 'All permit cities', unique('city'))}
              {pick('range', 'All project values', ['Under $1M', '$1M – $3M', 'Over $3M'])}
              <input
                aria-label="Find project"
                placeholder="Find bid, address or source…"
                value={f.q}
                onChange={(e) => set({ ...f, q: e.target.value })}
              />
            </div>
          )}
          <div className="ei-cards ei-kpis">
            {(
              [
                ['Win rate', pct(s.rate, 1), s.won.length + ' won · ' + s.lost.length + ' lost', s.decisions],
                ['Won median', pct(s.wins.value), s.wins.rows.length + ' verified shares', s.wins.rows],
                ['Lost median', pct(s.losses.value), s.losses.rows.length + ' verified shares', s.losses.rows],
                [
                  'Value coverage',
                  s.decisions.length - s.excluded.length + ' / ' + s.decisions.length,
                  s.excluded.length + ' excluded from medians',
                  s.excluded,
                ],
              ] as const
            ).map(([k, v, n, arr]) => (
              <button
                key={k}
                type="button"
                onClick={() => list(k === 'Value coverage' ? 'Excluded from medians' : k, arr)}
              >
                <small>{k} ↗</small>
                <strong>{v}</strong>
                <small>{n}</small>
              </button>
            ))}
          </div>
          {!a.length ? (
            <EmptyState compact main="No matching bids." next={{label:"Clear filters",onPress:()=>set(blank)}}/>
          ) : tab === 2 ? (
            <Chart {...parts} />
          ) : tab === 3 ? (
            <Geography {...parts} layer={layer} setLayer={setLayer} />
          ) : (
            <Breakdown
              rows={a}
              list={list}
              go={go}
              tab={tab}
              plot={(type) => {
                set({ ...f, type })
                go(2)
              }}
            />
          )}
          <p>
            Win rate counts sent wins including started jobs, divided by sent wins and losses. Share uses the
            submitted price or current estimate divided by the whole project value. Medians require verified,
            comparable decisions and exclude duplicate filings. Dates filter sent bids and retain working
            estimates.
          </p>
        </>
      )}
    </div>
  )
}
