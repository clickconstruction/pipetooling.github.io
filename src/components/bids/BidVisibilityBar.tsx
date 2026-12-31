import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Square, SquareCheck, House, CirclePlay, CirclePause, Archive, Clock3, ChevronRight, ChevronDown } from 'lucide-react'
import { useToastContext } from '../../contexts/ToastContext'
import { Link } from 'react-router-dom'
import { formatWorkDateYmdFriendly as date } from '../../utils/dateUtils'
import { developmentPageHref } from '../../lib/developments/developmentWindow'
import { DEVELOPMENT_FILTER_NONE as none, type DevelopmentFilterOption } from '../../lib/developments/developmentFilterMenu'
import { cutoff, groupSites, toggleView, statusOf, type Filters, type ReviewBid, type View } from '../../lib/bids/bidVisibility'
import type { BidWithBuilder } from '../../types/bidWithBuilder'

const views = [
  ['active', 'Active', CirclePlay],
  ['parked', 'Parked', CirclePause],
  ['archived', 'Archived', Archive],
] as const
const periods = [
  [30, 'days'],
  [60, 'days'],
  [90, 'days'],
  [180, 'days'],
  [3, 'months'],
  [6, 'months'],
  [9, 'months'],
  [12, 'months'],
] as const
export type BarProps = {
  universal?: (controls: {
    input: ReactNode
    status: ReactNode
    development: ReactNode
    inactivity: ReactNode
    closePanel: () => void
  }) => ReactNode
  filters: Filters
  change: (f: Partial<Filters>) => void
  clear: () => void
  sites: DevelopmentFilterOption[]
  today: string
  bids: ReviewBid[]
  shown: number
  search: string
  setSearch: (text: string) => void
  manage?: () => void
  extra: boolean
  reviewLabels?: ReactNode
  tools: ReactNode
}
export function BidVisibilityBar({
  universal,
  filters: f,
  change,
  clear,
  sites,
  today,
  bids,
  shown,
  search,
  setSearch,
  manage,
  extra,
  reviewLabels,
  tools,
}: BarProps) {
  const { showToast } = useToastContext()
  const [panel, setPanel] = useState<'sites' | 'age' | null>(null)
  const [find, setFind] = useState('')
  const [expanded, setExpanded] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function outside(e: Event) {
      if (e.type === 'focusin' && e.target instanceof Element && !e.target.matches(':focus-visible')) return
      if (!root.current?.contains(e.target as Node)) {
        setPanel(null)
        setExpanded(false)
      }
    }
    document.addEventListener('click', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('click', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [])
  const counts: Record<View, number> = { active: 0, parked: 0, archived: 0 }
  const bySite = new Map<string, number>()
  for (const b of bids) {
    const state = statusOf(b)
    if (state === 'other') continue
    counts[state]++
    if (!f.views.includes(state)) continue
    const id = b.development_id || none
    bySite.set(id, (bySite.get(id) || 0) + 1)
  }
  const options = [...sites, { id: none, name: 'No development set' }]
  const changed = f.direction !== 'any' || f.order !== 'board'
  const total = counts.active + counts.parked + counts.archived
  const any = changed || f.sites.length || search || extra
  function press(name: string, icon: ReactNode, action: () => void, selected: boolean, count?: number) {
    const menu = name === 'Developments' ? 'sites' : name === 'Inactivity' ? 'age' : null
    return (
      <button
        type="button"
        key={name}
        className={universal ? 'cu-view' : 'bv-key'}
        title={name}
        aria-label={name + (count != null ? ' ' + count : '')}
        aria-pressed={selected}
        aria-expanded={menu ? panel === menu : undefined}
        onClick={() => {
          setExpanded(true)
          action()
        }}
      >
        {universal ? (
          count != null ? (
            <>
              {selected ? <SquareCheck size={15} /> : <Square size={15} />}
              {name} <WorkedOutValue>{count}</WorkedOutValue>
            </>
          ) : (
            <>
              {name === 'Developments' ? 'Development' : name}
              <ChevronDown size={14} />
            </>
          )
        ) : (
          <span>
            {icon}
            {count != null && <b>{count}</b>}
          </span>
        )}
        {!universal && <small>{name}</small>}
      </button>
    )
  }
  const input = (
    <input
      type="search"
      placeholder={universal ? 'Search all bids, projects, GCs…' : 'Search bids'}
      aria-label={universal ? 'Search all bids' : 'Search bids'}
      value={search}
      onChange={(e) => setSearch(e.target.value)}
    />
  )
  const development = press(
    'Developments',
    <House />,
    () => {
      setFind('')
      setPanel(panel === 'sites' ? null : 'sites')
    },
    !!f.sites.length,
  )
  const status = (
    <div
      className={universal ? 'cu-views' : 'bv-views'}
      role="group"
      aria-label="Unsent and pending bids, select one or more views"
    >
      {universal && (
        <span
          className="cu-scope"
          title="Status counts cover all unsent and pending bids. Shown and hidden counts cover the selected list."
        >
          Unsent &amp; pending
        </span>
      )}
      {views.map(([view, name, Icon]) =>
        press(
          name,
          <Icon />,
          () => {
            const next = toggleView(f.views, view)
            if (next === f.views) showToast(`Select another view before turning off ${name}.`)
            else change({ views: next })
            setPanel(null)
          },
          f.views.includes(view),
          counts[view],
        ),
      )}
    </div>
  )
  const inactivity = press('Inactivity', <Clock3 />, () => setPanel(panel === 'age' ? null : 'age'), changed)
  return (
    <div
      className="bv-bar"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setExpanded(false)
          setPanel(null)
        }
      }}
    >
      {universal ? (
        universal({ input, development, status, inactivity, closePanel: () => setPanel(null) })
      ) : (
        <div className="bv-top" data-expanded={expanded || !!panel}>
          {input}
          <div
            className="bv-keys"
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse' && e.currentTarget.offsetWidth < (root.current?.offsetWidth ?? 0))
                setExpanded(true)
            }}
            onPointerLeave={() => setExpanded(false)}
            onFocus={(e) => {
              if (e.target.matches(':focus-visible')) setExpanded(true)
            }}
          >
            {development}
            {status}
            {inactivity}
          </div>
          {tools}
        </div>
      )}
      {panel === 'sites' && (
        <section className="bv-panel" aria-label="Developments">
          <div className="bv-line">
            <b>Developments</b>
            <button aria-pressed={!f.exclude} onClick={() => change({ exclude: false })}>
              Include
            </button>
            <button aria-pressed={f.exclude} onClick={() => change({ exclude: true })}>
              Exclude
            </button>
          </div>
          <input type="search" placeholder="Find a development" value={find} onChange={(e) => setFind(e.target.value)} />
          <div className="bv-sites">
            {options
              .filter((o) => o.name.toLowerCase().includes(find.toLowerCase()))
              .map(({ id, name }) => (
                <div key={id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={f.sites.includes(id)}
                      onChange={() =>
                        change({
                          sites: f.sites.includes(id) ? f.sites.filter((i) => i !== id) : [...f.sites, id],
                        })
                      }
                    />
                    {name} <b>{bySite.get(id) || 0}</b>
                  </label>
                  {id !== none && <Link to={developmentPageHref(id)}>View site</Link>}
                </div>
              ))}
          </div>
          <div className="bv-line">
            {manage && <button onClick={manage}>Manage developments</button>}
            <button onClick={() => change({ sites: [], exclude: false })}>Clear</button>
            <button className="bv-primary" onClick={() => setPanel(null)}>
              Done
            </button>
          </div>
        </section>
      )}
      {panel === 'age' && (
        <section className="bv-panel" aria-label="Inactivity">
          <b>Time since last bid activity</b>
          <div className="bv-line">
            {(['any', 'more', 'less'] as const).map((dir, i) => (
              <button key={dir} aria-pressed={f.direction === dir} onClick={() => change({ direction: dir })}>
                {['Any time', 'More than', 'Less than'][i]}
              </button>
            ))}
          </div>
          <div className="bv-periods">
            {periods.map(([amount, unit]) => (
              <button
                key={amount}
                aria-pressed={f.direction !== 'any' && f.amount === amount && f.unit === unit}
                onClick={() =>
                  change({
                    amount,
                    unit,
                    direction: f.direction === 'any' ? 'more' : f.direction,
                  })
                }
              >
                {amount} {unit}
              </button>
            ))}
          </div>
          <div className="bv-line">
            Custom{' '}
            <input
              aria-label="Custom interval"
              type="number"
              min="1"
              max="3650"
              key={f.amount}
              defaultValue={f.amount}
              onBlur={(e) => {
                const n = Math.min(3650, Math.max(1, Math.floor(Number(e.target.value) || 1)))
                e.target.value = String(n)
                change({
                  amount: n,
                  direction: f.direction === 'any' ? 'more' : f.direction,
                })
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
            <select
              aria-label="Custom unit"
              value={f.unit}
              onChange={(e) =>
                change({
                  unit: e.target.value === 'days' ? 'days' : 'months',
                  direction: f.direction === 'any' ? 'more' : f.direction,
                })
              }
            >
              <option value="days">Days</option>
              <option value="months">Months</option>
            </select>
          </div>
          <small>
            {f.direction !== 'any' && (
              <>
                Last activity {f.direction === 'more' ? 'before' : 'after'} <b>{date(cutoff(f, today))}</b>.{' '}
              </>
            )}
            Filtering never parks a bid.
          </small>
          <label>
            Sort by{' '}
            <select value={f.order} onChange={(e) => change({ order: e.target.value as Filters['order'] })}>
              <option value="board">Board order</option>
              <option value="oldest">Oldest activity first</option>
              <option value="newest">Newest activity first</option>
            </select>
          </label>
          <div className="bv-line">
            <b>{shown} matching</b>
            <button onClick={() => change({ direction: 'any', order: 'board' })}>Clear</button>
            <button className="bv-primary" onClick={() => setPanel(null)}>
              Done
            </button>
          </div>
        </section>
      )}
      {!universal && <div className="bv-summary bv-line">
        <span role="status">
          Unsent + pending · <b>{shown}</b> shown · <b>{total - shown}</b> hidden
        </span>
        {f.sites.map((id) => (
          <button key={id} onClick={() => change({ sites: f.sites.filter((i) => i !== id) })}>
            {f.exclude ? 'Exclude' : 'Only'} {options.find((o) => o.id === id)?.name || 'Development'} ×
          </button>
        ))}
        {f.direction !== 'any' && (
          <button onClick={() => change({ direction: 'any' })}>
            {f.direction === 'more' ? 'More' : 'Less'} than {f.amount} {f.unit} ×
          </button>
        )}
        <button
          onClick={() =>
            change({
              order: f.order === 'board' ? 'oldest' : f.order === 'oldest' ? 'newest' : 'board',
            })
          }
        >
          Last activity {f.order === 'board' ? '↕' : f.order === 'oldest' ? '↑ Oldest' : '↓ Newest'}
        </button>
        <label>
          <input type="checkbox" checked={f.group} onChange={() => change({ group: !f.group })} />
          Group by development
        </label>
        {reviewLabels}
        {!!any && (
          <button
            onClick={() => {
              clear()
              setPanel(null)
            }}
          >
            Clear filters
          </button>
        )}
      </div>}
    </div>
  )
}

export function useSiteGroups() {
  const [folded, setFolded] = useState<string[]>([])
  return (rows: BidWithBuilder[], f: Filters, table: boolean, draw: (b: BidWithBuilder) => ReactNode, columns = 6, section = 'unsent') => {
    if (!f.group) return rows.map(draw)
    return groupSites(rows).flatMap(([key, items]) => {
      const fold = section + ':' + key
      const closed = folded.includes(fold)
      const title = (
        <div className="bv-group">
          <button aria-expanded={!closed} onClick={() => setFolded(closed ? folded.filter((i) => i !== fold) : [...folded, fold])}>
            {closed ? <ChevronRight /> : <ChevronDown />}
            {items[0]!.development?.name || 'No development set'} · {items.length}
          </button>
          {key !== none && <Link to={developmentPageHref(key)}>View site</Link>}
        </div>
      )
      return [
        table ? (
          <tr key={key}>
            <td colSpan={columns}>{title}</td>
          </tr>
        ) : (
          <div key={key}>{title}</div>
        ),
        ...(closed ? [] : items.map(draw)),
      ]
    })
  }
}
