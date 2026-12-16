import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, Plus, Search, X } from 'lucide-react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { useOptionalAuth } from '../../hooks/useAuth'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { BidCountRow } from '../../types/bids'
import { withSupabaseRetry, formatErrorMessage } from '../../utils/errorHandling'
import { readEdgeFunctionErrorBody } from '../../lib/readEdgeFunctionErrorBody'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { normalizeTag } from '../../lib/submittals/parseFixtureSchedule'
import { usePlanPages } from '../../hooks/usePlanPages'
import { PlugInScheduleModal } from './PlugInScheduleModal'
import './FixturePrices.css'

// The new table and RPC join generated types after the migration.
const db: SupabaseClient = supabase
type Product = {
  id: string
  tag: string
  manufacturer: string | null
  model: string | null
  description: string | null
  fixture: string | null
  confirmed_at: string | null
  updated_at: string
}
type Offer = {
  id: string
  url: string
  cents: number
  seller: string
  available: boolean
  checked: string
  evidence: string
  version_id: string | null
  product_stamp: string
}
export type Selection = { line: string | null; price: string; part: string; sequence: number }
type Props = {
  bid: BidWithBuilder
  version: string | null
  counts: BidCountRow[]
  onSaved: (result: Selection, row: string, cents: number) => void
}
const dollars = (c: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(c / 100)
export function FixturePrices(props: Props) {
  const auth = useOptionalAuth()
  const [open, set] = useState(false)
  const b = props.bid
  if (
    !auth?.user ||
    auth.readOnly ||
    !['estimator', 'dev', 'assistant', 'master_technician', 'controller'].includes(auth.role ?? '') ||
    b.estimator_id !== auth.user.id ||
    b.materials_model !== 'rough' ||
    b.bid_date_sent ||
    b.outcome ||
    b.twin_source_bid_id ||
    b.working_board_archived_at ||
    b.adopted_into_bid_id
  )
    return null
  return (
    <>
      <button type="button" className="fp-open" onClick={() => set(true)}>
        <Search size={15} />
        Fixture prices
      </button>
      {open && <Comparison {...props} close={() => set(false)} />}
    </>
  )
}
function Comparison({ bid, version, counts, close, onSaved }: Props & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const active = useRef(true)
  const [products, set] = useState<Product[]>([]),
    [id, select] = useState(''),
    [list, fill] = useState<Offer[]>([])
  const [busy, working] = useState(false),
    [message, say] = useState(''),
    [edit, editor] = useState(false),
    [generation, reload] = useState(0)
  const [link, setLink] = useState(''),
    [unit, setUnit] = useState('')
  const [chosen, choose] = useState(''),
    [rowId, target] = useState(''),
    [verified, verify] = useState(false),
    [only, book] = useState(false)
  const { state } = usePlanPages({
    bidId: bid.id,
    plansLink: bid.plans_link,
    shellBidId: null,
    enabled: edit,
    canWrite: false,
  })
  const s = products.find((p) => p.id === id)
  const eligible = counts.filter((c) => c.count > 0 && c.split_material_cents == null && !c.percent_rule)
  const row = eligible.find((c) => c.id === rowId)
  useEffect(() => verify(false), [row?.count, row?.fixture, row?.plan_tag])
  const o = list.find((v) => v.id === chosen)
  function reset() {
    verify(false)
    choose('')
    say('')
    book(false)
  }
  function change(p?: Product) {
    reset()
    setLink('')
    setUnit('')
    select(p?.id ?? '')
    fill([])
    const candidates = eligible.filter(
      (c) => p && (normalizeTag(c.plan_tag ?? '') === p.tag || c.fixture === p.fixture),
    )
    target(candidates.length === 1 ? candidates[0]!.id : '')
  }
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  useEffect(() => {
    if (!edit) dialog.current?.showModal()
  }, [edit])
  useEffect(() => {
    let alive = true
    working(true)
    void withSupabaseRetry(
      () =>
        db
          .from('bid_specified_products')
          .select('id,tag,manufacturer,model,description,fixture,confirmed_at,updated_at')
          .eq('bid_id', bid.id)
          .order('tag'),
      'Read fixture schedule',
    )
      .then((data) => {
        if (alive) {
          const items = (data ?? []) as Product[]
          set(items)
          change(items[0])
        }
      })
      .catch((e) => {
        if (alive) say(formatErrorMessage(e, 'Cannot read the schedule.'))
      })
      .finally(() => {
        if (alive) working(false)
      })
    return () => {
      alive = false
    }
    // Selection resets once per schedule read. Edited quantities never silently change the target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bid.id, generation])
  async function load(p: Product) {
    const data = await withSupabaseRetry(
      () =>
        db
          .from('fixture_price_offers')
          .select('id,url,cents,available,seller,checked,evidence,version_id,product_stamp')
          .eq('product_id', p.id)
          .eq('product_stamp', p.updated_at)
          .filter('version_id', version ? 'eq' : 'is', version ?? 'null')
          .order('checked', { ascending: false }),
      'Read fixture offers',
    )
    const rows = (data ?? []) as Offer[]
    return rows
      .filter((a, i) => rows.findIndex((b) => b.url === a.url) === i && a.url.startsWith('https://'))
      .sort((a, b) => a.cents - b.cents)
  }
  useEffect(() => {
    if (!s) return
    let alive = true
    working(true)
    void load(s)
      .then((rows) => {
        if (alive) fill(rows)
      })
      .catch((e) => {
        if (alive) say(formatErrorMessage(e, 'Unable to load prices.'))
      })
      .finally(() => {
        if (alive) working(false)
      })
    return () => {
      alive = false
    }
    // Each version has its own keyed dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s])
  async function search(listing?: { url: string; cents: number }) {
    if (!s) return
    reset()
    working(true)
    try {
      const { data, error } = await supabase.functions.invoke('fixture-price-search', {
        body: { product: s.id, version, ...(listing ? { listing } : {}) },
      })
      if (error) throw error
      const rows = await load(s)
      fill(rows)
      say(
        listing
          ? 'Added to the comparison. Parts and Takeoffs are unchanged.'
          : data.cached
            ? 'Showing the recent search.'
            : (data.count ?? 0) +
              ' matches this search. ' +
              (data.failed?.length ? 'Unavailable • ' + data.failed.join(', ') : '') +
              ' Earlier listings keep their dates.',
      )
    } catch (e) {
      say(
        (await readEdgeFunctionErrorBody(e)) ??
          formatErrorMessage(e, 'Search failed. Check the stored prices before using them.'),
      )
    } finally {
      working(false)
    }
  }
  async function save() {
    if (!o || !verified || (!only && !row)) return
    working(true)
    try {
      const result = (await withSupabaseRetry(
        () =>
          db.rpc('choose_fixture_price', {
            p_offer: o.id,
            p_version: version,
            p_row: only ? null : rowId,
            p_count: only ? null : row?.count,
            p_book_only: only,
            p_checked: verified,
          }),
        'Save fixture price',
      )) as Selection
      if (active.current) {
        onSaved(result, rowId, o.cents)
        reset()
        say(result.line ? 'Saved in Parts and on this takeoff.' : 'Saved in Parts. Bid unchanged.')
      }
    } catch (e) {
      say(formatErrorMessage(e, 'Check this offer and the current count before retrying.'))
    } finally {
      working(false)
    }
  }
  if (edit) {
    const raw =
      state.kind === 'ready'
        ? state.pages
            .map((p) => p.text ?? '')
            .filter((t) => /fixture\s+schedule/i.test(t))
            .map((t) => t.slice(t.search(/fixture\s+schedule/i)).replace(/\s+(?=[A-Z]{1,5}-\d{1,3}[A-Z]?\s)/g, '\n'))
            .join('\n')
        : ''
    if (state.kind === 'loading' || state.kind === 'reading' || state.kind === 'idle')
      return (
        <button type="button" onClick={() => editor(false)}>
          Reading schedule… Cancel
        </button>
      )
    return (
      <PlugInScheduleModal
        open
        bidId={bid.id}
        initialText={raw}
        bidLabel={bid.project_name ?? 'Bid'}
        rows={eligible}
        onClose={() => editor(false)}
        onSaved={() => {
          editor(false)
          reload((g) => g + 1)
        }}
      />
    )
  }
  return (
    <dialog
      ref={dialog}
      className="fp-modal"
      aria-label="Fixture prices"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="fp-row">
        <div>
          <small>{bid.project_name} · Takeoffs</small>
          <h2>Fixture prices</h2>
        </div>
        <button type="button" disabled={busy} onClick={close} aria-label="Close fixture prices">
          <X size={18} />
        </button>
      </div>

      {!s && (
        <button type="button" disabled={busy} onClick={() => editor(true)}>
          Review fixture schedule
        </button>
      )}
      {!s && !busy && (
        <p>
          Review a schedule from the plans or paste the fixture rows. Confirm the manufacturer and exact model before
          searching.
        </p>
      )}
      {s && (
        <>
          <div className="fp-row fp-section">
            <label htmlFor="fp-product">Specified product</label>
            <button type="button" disabled={busy} onClick={() => editor(true)}>
              Review fixture schedule
            </button>
          </div>
          <span className="fp-select">
            <select
              id="fp-product"
              value={id}
              disabled={busy}
              onChange={(e) => change(products.find((p) => p.id === e.target.value))}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {[p.tag, p.description || p.manufacturer, p.model].filter(Boolean).join(' · ')}
                </option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </span>
          {s.confirmed_at && s.manufacturer && s.model ? (
            <>
              <div className="fp-row fp-model">
                <strong>
                  {s.manufacturer} {s.model}
                </strong>
                <button type="button" disabled={busy} onClick={() => search()}>
                  <Search size={15} aria-hidden="true" />
                  Check 2 online stores
                </button>
              </div>
              <p className="fp-note">Only the model goes to General Plumbing Supply and Plumbing Planet.</p>
              <details>
                <summary>
                  <Plus size={15} aria-hidden="true" />
                  Compare another store
                </summary>
                <a
                  href={
                    'https://www.google.com/search?tbm=shop&q=' +
                    encodeURIComponent(s.manufacturer + ' "' + s.model + '"')
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  Search by manufacturer and model ↗
                </a>
                <p>Use a public listing for the exact model sold individually. Leave out private or account links.</p>
                <label>
                  Product link
                  <input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />
                </label>
                <label>
                  USD per item
                  <input type="text" inputMode="decimal" value={unit} onChange={(e) => setUnit(e.target.value)} />
                </label>
                <button
                  type="button"
                  disabled={
                    busy || !link.startsWith('https://') || !/^\d{1,6}(?:\.\d{1,2})?$/.test(unit) || Number(unit) <= 0
                  }
                  onClick={() => search({ url: link.trim(), cents: Math.round(Number(unit) * 100) })}
                >
                  Add to comparison
                </button>
              </details>
            </>
          ) : (
            <p>Confirm this product on the schedule first.</p>
          )}
          <label>
            Apply one per fixture
            <span className="fp-select">
              <select
                disabled={busy}
                value={rowId}
                onChange={(e) => {
                  target(e.target.value)
                  verify(false)
                }}
              >
                <option value="">Choose count row</option>
                {eligible.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.plan_tag} {c.fixture} × {c.count}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </span>
          </label>
          {list.length > 0 && (
            <div className="fp-row fp-caption">
              <small>Seller and source</small>
              <small>Before tax and freight</small>
            </div>
          )}
          {list.map((a) => {
            const unavailable = !a.available || Date.now() - Date.parse(a.checked) > 604800000
            return (
              <div className="fp-offer" key={a.id} data-picked={chosen === a.id}>
                <label>
                  <input
                    type="radio"
                    name="fixture-price"
                    disabled={busy || unavailable}
                    checked={chosen === a.id}
                    onChange={() => {
                      choose(a.id)
                      verify(false)
                    }}
                  />{' '}
                  {a.seller}
                  <small>
                    {a.evidence} · {calendarYmdInAppTzFromIso(a.checked)}
                    {unavailable ? ' · Unavailable or stale' : ''}
                  </small>
                </label>
                <b>
                  {dollars(a.cents)} ea.{row && <small>{dollars(a.cents * row.count)} total</small>}
                </b>
                <a href={a.url} aria-label={'Open ' + a.seller} target="_blank" rel="noreferrer">
                  <ArrowUpRight size={18} />
                </a>
              </div>
            )
          })}
          {o && (
            <>
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={only}
                  onChange={(e) => {
                    book(e.target.checked)
                    verify(false)
                  }}
                />{' '}
                Save to Parts only
              </label>
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={verified}
                  onChange={(e) => verify(e.target.checked)}
                />{' '}
                I checked the model, finish, unit and price at the source.
              </label>
              <button
                className="fp-save"
                type="button"
                disabled={!verified || busy || (!only && !row)}
                onClick={save}
              >
                {only ? 'Save to Parts' : 'Save to Parts & add to bid'}
              </button>
            </>
          )}
        </>
      )}
      <p role="status">{busy ? 'Working…' : message}</p>
    </dialog>
  )
}
