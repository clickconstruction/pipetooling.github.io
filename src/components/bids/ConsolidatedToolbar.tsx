import { EmptyState } from '../EmptyState'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, BookmarkCheck, ChevronRight, Ellipsis, EyeOff, Info, Search, Star, X } from 'lucide-react'
import type { BidWithBuilder as Bid } from '../../types/bidWithBuilder'
import type { LedgerPrefixMap } from '../../lib/ledgerDisplayPrefixes'
import { matchesTerms, outsideReason, searchRecord } from '../../lib/bids/consolidatedView'
import type { useConsolidatedView } from './useConsolidatedView'
import { BidVisibilityBar, type BarProps } from './BidVisibilityBar'
import './ConsolidatedToolbar.css'

export type ConsolidatedControls = {
  personal: ReturnType<typeof useConsolidatedView>
  clearPersonal: (reset: boolean) => void
  visibleIds: Set<string>
  isMarked: (id: string) => boolean
  prefixes: LedgerPrefixMap
  open: (b: Bid) => void
  visibility: Omit<BarProps, 'search' | 'setSearch'>
  more: ReactNode
  asks: ReactNode
  notices: ReactNode
}
type Props = {
  controls: ConsolidatedControls
  rows: Bid[]
  visible: Set<string>
  list: Set<string>
  person: Set<string>
  who: string
  tabs: ReactNode
  filters: ReactNode
  children: ReactNode
}

export function ConsolidatedToolbar({
  controls: c,
  rows,
  visible,
  list,
  person,
  who,
  tabs,
  filters,
  children,
}: Props) {
  const [query, setQuery] = useState('')
  const [here, scope] = useState(false)
  const [limit, setLimit] = useState(40)
  const [panel, pick] = useState<'more' | 'memory' | 'hidden'>()
  const head = useRef<HTMLDivElement>(null)
  const { view, update, failed } = c.personal
  const f = c.visibility.filters
  const tab = view.tab
  const searching = !!query.trim()
  const hidden = panel === 'hidden' && !searching
  const settings = { ...view, tab, filters: f }
  const choices = [
    tab,
    who,
    f.group ? 'By development' : view.byPerson ? 'By person' : tab === 'Pipeline' ? 'By stage' : 'By task',
    f.views.join(' + '),
    view.marked ? 'Marked' : '',
    view.robotKey,
  ]
    .filter(Boolean)
    .join(' · ')
  const extra = [
    ...f.sites.map(
      (id) =>
        (f.exclude ? 'Exclude ' : 'Only ') +
        (c.visibility.sites.find((s) => s.id === id)?.name || 'No development set'),
    ),
    f.direction === 'any' ? '' : (f.direction === 'more' ? 'Over ' : 'Under ') + f.amount + ' ' + f.unit,
    f.order === 'board' ? '' : f.order === 'oldest' ? 'Oldest first' : 'Newest first',
  ]
    .filter(Boolean)
    .join(' · ')
  const changed =
    !!extra ||
    view.marked ||
    view.person !== '*' ||
    view.robotKey !== undefined ||
    view.personKey !== undefined ||
    f.views.length !== 1 ||
    f.views[0] !== 'active' ||
    f.group ||
    view.byPerson
  const active = searching || hidden
  const index = useMemo(
    () => (active ? rows.map((b) => searchRecord(b, c.prefixes)) : []),
    [rows, c.prefixes, active],
  )
  const results = index.filter(({ b, fields }) =>
    hidden ? list.has(b.id) && !visible.has(b.id) : matchesTerms(fields, query),
  )
  const inside = results.filter(({ b }) => visible.has(b.id))
  const outside = results.filter(({ b }) => !visible.has(b.id))
  const hits = here && !hidden ? inside : [...inside, ...outside]
  const input = () => head.current?.querySelector<HTMLInputElement>('.bv-top > input')
  const change = (q: string) => {
    setQuery(q)
    scope(false)
    pick(undefined)
    setLimit(40)
  }
  function back() {
    change('')
    input()?.focus()
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.target instanceof Element &&
        !e.target.closest('input,textarea,select,[contenteditable=true],[role=dialog]') &&
        !document.querySelector('dialog[open],[role=dialog][aria-modal=true]')
      ) {
        e.preventDefault()
        input()?.focus()
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
  return (
    <>
      <div
        className="cu-head"
        ref={head}
        onKeyDown={(e) => {
          if (e.target === input() && e.key === 'Enter' && !e.nativeEvent.isComposing && hits[0]) {
            e.preventDefault()
            c.open(hits[0].b)
          }
          if (e.key === 'Escape' && e.target === input()) {
            e.preventDefault()
            back()
          }
        }}
      >
        <div className="bt-line bt-tabs cu-tabs">
          {tabs}
          <button
            type="button"
            className="cu-save"
            aria-label="View preferences"
            title="View preferences"
            aria-expanded={panel === 'memory'}
            onClick={() => pick(panel === 'memory' ? undefined : 'memory')}
          >
            {view.remember && !failed ? <BookmarkCheck size={16} /> : <EyeOff size={16} />}
            <span>{view.remember && !failed ? 'View saved' : 'Session only'}</span>
          </button>
          <button
            type="button"
            aria-label="More board tools"
            title="More board tools"
            aria-expanded={panel === 'more'}
            onClick={() => pick(panel === 'more' ? undefined : 'more')}
          >
            <Ellipsis size={17} />
          </button>
        </div>
        {panel === 'more' && <div className="cu-panel bt-line">{c.more}</div>}
        {panel === 'memory' && (
          <div className="cu-panel bt-line">
            <label>
              <input
                type="checkbox"
                checked={view.remember}
                onChange={() => update({ remember: !view.remember })}
              />{' '}
              Remember my view
            </label>
            <button
              type="button"
              onClick={() => {
                c.clearPersonal(true)
                back()
              }}
            >
              Reset my view
            </button>
            <small>
              {choices}
              {extra && ' · ' + extra}
            </small>
            <small>
              {failed
                ? 'Browser storage unavailable. Changes last for this visit.'
                : view.remember
                  ? 'Your list, filters, grouping and collapsed sections return on this browser. Searches are temporary.'
                  : 'Saved preferences cleared. Next visit opens the active Worklist.'}
            </small>
          </div>
        )}
        <BidVisibilityBar {...c.visibility} universal search={query} setSearch={change} />
        {!active && (
          <>
            <div className="bt-line bt-tabs cu-filters">
              {filters}
              <button
                type="button"
                title="Marked and marked for me"
                aria-label="Marked"
                aria-pressed={view.marked}
                onClick={() => update({ marked: !view.marked })}
              >
                <Star size={15} /> Marked
              </button>
              {c.asks}
              <button
                type="button"
                className="cu-count"
                aria-label="Visibility breakdown"
                title="Bids in this list hidden by your filters"
                onClick={() => {
                  scope(false)
                  pick('hidden')
                }}
              >
                {visible.size} shown · {list.size - visible.size} hidden <Info size={14} />
              </button>
              {changed && (
                <button type="button" className="cu-clear" onClick={() => c.clearPersonal(false)}>
                  Clear filters
                </button>
              )}
            </div>
            {extra && <small>{extra}</small>}
            <div className="cu-notices">{c.notices}</div>
          </>
        )}
      </div>
      {active ? (
        <section className="cu-results" aria-label={hidden ? 'Hidden bids' : 'Search results'}>
          <div className="bt-line bt-tabs">
            <button type="button" onClick={back}>
              <ArrowLeft size={15} /> Back to {tab}
            </button>
            {hidden ? (
              <b>
                {outside.length} hidden in {tab}
              </b>
            ) : (
              <>
                <button type="button" aria-pressed={!here} onClick={() => scope(false)}>
                  All matches {results.length}
                </button>
                <button type="button" aria-pressed={here} onClick={() => scope(true)}>
                  This view {inside.length}
                </button>
                <small role="status">{outside.length} outside your view</small>
              </>
            )}
            {searching && (
              <button type="button" aria-label="Clear search" onClick={back}>
                <X size={16} />
              </button>
            )}
          </div>
          <small>
            {choices}
            {extra && ' · ' + extra}
          </small>
          {!hits.length && (
            <div className="cu-empty">
              <Search size={20} />
              <EmptyState
                compact
                main={hidden ? 'Every bid in this list is visible.' : here && outside.length
                  ? 'No matches in this view.'
                  : 'No matches across your bids, including parked and archived.'}
                next={hidden ? {label:'Return to '+tab,onPress:back} : here && outside.length
                  ? {label:'Show all matches',onPress:()=>scope(false)}
                  : {label:'Try another search',onPress:back}}
              />
            </div>
          )}
          {hits.slice(0, limit).map(({ b, number, gc, team, status, stage }, i) => {
            const inView = visible.has(b.id)
            return (
              <div key={b.id}>
                {(i === 0 || i === inside.length) && !hidden && (
                  <h4>
                    {inView ? 'In this view' : 'Outside this view'} · {inView ? inside.length : outside.length}
                  </h4>
                )}
                <button
                  type="button"
                  className="cu-hit"
                  onClick={() => c.open(b)}
                  data-click-bid={b.id}
                  data-bid-action="Board/preview-bid"
                >
                  <strong>{number}</strong>
                  <span>
                    <b>{b.project_name || 'Untitled bid'}</b>
                    <small>{[gc, b.development?.name, team, b.address].filter(Boolean).join(' · ')}</small>
                  </span>
                  <span>
                    <b>
                      {status && status !== 'Active' ? status + ' · ' : ''}
                      {stage}
                    </b>
                    <small>
                      {inView
                        ? 'In ' + tab
                        : outsideReason(
                            b,
                            settings,
                            c.visibility.today,
                            c.isMarked(b.id),
                            list.has(b.id),
                            person.has(b.id),
                          )}
                    </small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              </div>
            )
          })}
          {hits.length > limit && (
            <div className="bt-line bt-tabs">
              <button type="button" onClick={() => setLimit(limit + 40)}>
                Show more ({hits.length - limit} left)
              </button>
            </div>
          )}
        </section>
      ) : (
        children
      )}
    </>
  )
}
