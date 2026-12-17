/**
 * Bids → Estimators: who works on bids, and which bids their week went to. One block a person, one week at a time.
 * The rules are in `src/lib/bids/estimatorWeek.ts` and the reads in `useEstimatorWeek`.
 */
import { useMemo, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import { useEstimatorWeek } from '../../hooks/useEstimatorWeek'
import { useIsMobile } from '../../hooks/useIsMobile'
import { bidEstimatorsBidMatchesSearch, buildBidEstimatorsCostModeChip, formatBidValueK, normalizeBidEstimatorsSearchQuery } from '../../lib/bidEstimatorsTab'
import {
  BID_LISTS_BEGAN_YMD,
  ESTIMATOR_WINDOW_DAYS,
  estimatorDayKey,
  estimatorEntryShare,
  estimatorWeekDays,
  estimatorWeekStart,
  type EstimatorDayEntry,
} from '../../lib/bids/estimatorWeek'
import { formatBidLedgerNumberLabel, resolveBidLedgerPrefix } from '../../lib/ledgerDisplayPrefixes'
import { humanRoleLabel } from '../../lib/roleLabels'
import { isAssistantLike } from '../../lib/subcontractorLikeRole'
import type { Database } from '../../types/database'
import { formatWorkDateYmdFriendly, formatWorkDateYmdMonthDayShort, todayYmdInAppTz, ymdAddDays } from '../../utils/dateUtils'
import { EmptyState } from '../EmptyState'
import { BidsEstimatorsExtraUsersModal } from './BidsEstimatorsExtraUsersModal'
import { EstimatorPersonBlock } from './EstimatorPersonBlock'

export type BidsEstimatorsTabProps = {
  /** Set true when this tab is the active one — gates data load. */
  active: boolean
  /** Current viewer role; controls who sees "Always show…" and Cost mode. */
  viewerRole: Database['public']['Enums']['user_role'] | null
  /** Draws the link to People → Day book, for whoever may open it. */
  showDayBookDoor?: boolean
  /** Opens the bid preview modal when a bid is pressed. */
  onOpenBidPreview: (bidId: string) => void
}

const press: CSSProperties = { padding: '0.4rem 0.7rem', minHeight: 36, background: 'var(--bg-muted)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer', fontSize: '0.8125rem', color: 'var(--text-700)' }

const canManagePeople = (role: BidsEstimatorsTabProps['viewerRole']) => role === 'dev' || role === 'master_technician' || isAssistantLike(role)

export function BidsEstimatorsTab({ active, viewerRole, showDayBookDoor = false, onOpenBidPreview }: BidsEstimatorsTabProps) {
  const prefixes = useLedgerPrefixMap()
  const phone = useIsMobile()
  const [weeksBack, setWeeksBack] = useState(0)
  const [alwaysOpen, setAlwaysOpen] = useState(false)
  const [costMode, setCostMode] = useState(false)
  const [search, setSearch] = useState('')

  const todayYmd = todayYmdInAppTz()
  const weekStartYmd = estimatorWeekStart(todayYmd, weeksBack)
  const { days, workedDays, people, alwaysIds, whole, labels, hoursFailed, loading, error, reload, fromYmd } = useEstimatorWeek({ active, weekStartYmd, todayYmd })

  const numberOf = (bidId: string): string => {
    const bid = labels.get(bidId)
    return bid ? formatBidLedgerNumberLabel(resolveBidLedgerPrefix(bid.service_type_id, prefixes), bid.bid_number) : 'B?'
  }

  const query = normalizeBidEstimatorsSearchQuery(search)
  const searching = query !== ''
  const matched = useMemo(() => {
    const out = new Set<string>()
    if (query === '') return out
    for (const bid of labels.values()) {
      const ledgerLabel = formatBidLedgerNumberLabel(resolveBidLedgerPrefix(bid.service_type_id, prefixes), bid.bid_number)
      if (bidEstimatorsBidMatchesSearch(query, { ledgerLabel, bidNumber: bid.bid_number, projectName: bid.project_name, gcBuilderName: bid.gc_builder_name })) out.add(bid.id)
    }
    return out
  }, [query, labels, prefixes])

  // A search looks through every day read, not the week alone: the question is who worked on the bid, and when.
  const weekDays = estimatorWeekDays(weekStartYmd, todayYmd, workedDays)
  const foundDays = (userId: string) => [...workedDays].sort().filter((d) => (days.get(estimatorDayKey(userId, d)) ?? []).some((e) => matched.has(e.bidId)))
  const drawn = people.shown.map((person) => ({ person, shownDays: searching ? foundDays(person.id) : weekDays })).filter((b) => !searching || b.shownDays.length > 0)
  // What a search draws of a day is the bid asked for, so its time adds up to that bid's alone.
  const drawnDays = useMemo(() => {
    if (query === '') return days
    return new Map([...days].map(([key, entries]) => [key, entries.filter((e) => matched.has(e.bidId))]))
  }, [query, days, matched])

  const canManage = canManagePeople(viewerRole)
  // Punch list #188 row 63 (v2.6764): what estimating costs is the owner's number, so he turns cost mode on with a dev.
  const showCostModeToggle = viewerRole === 'dev' || viewerRole === 'master_technician'

  if (!active) return null

  const weekWords = weeksBack === 0 ? 'This week' : `${formatWorkDateYmdMonthDayShort(weekStartYmd)} to ${formatWorkDateYmdMonthDayShort(ymdAddDays(weekStartYmd, 6))}`

  const costOf = (e: EstimatorDayEntry) => {
    const chip = buildBidEstimatorsCostModeChip(labels.get(e.bidId)?.bid_value, estimatorEntryShare(e, whole))
    if (chip.kind === 'missing') return <div style={{ fontSize: '0.75rem', color: 'var(--text-red-600)' }}>no bid value</div>
    return (
      <div style={{ fontSize: '0.75rem', color: 'var(--text-700)' }}>
        {e.kind === 'hours' ? `${formatBidValueK(chip.scaledDollars)} of ` : ''}
        {formatBidValueK(chip.totalDollars)}
      </div>
    )
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Estimators</h2>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {showDayBookDoor ? (
            <Link to="/people?tab=day_book" title="What each estimator and office person got done, day by day" style={{ padding: '0.4rem 0.35rem', fontSize: '0.8125rem', color: 'var(--text-link)', whiteSpace: 'nowrap' }}>
              Day book →
            </Link>
          ) : null}
          {showCostModeToggle ? (
            <label
              style={{ ...press, display: 'inline-flex', alignItems: 'center', gap: '0.35rem', boxSizing: 'border-box', userSelect: 'none', ...(costMode ? { background: 'var(--bg-blue-tint)', border: '1px solid var(--border-blue)' } : null) }}
              title="Show each day's share of the bid's value, of the whole value"
            >
              <input type="checkbox" checked={costMode} onChange={(e) => setCostMode(e.target.checked)} style={{ margin: 0 }} />
              Cost mode
            </label>
          ) : null}
          {canManage ? (
            <button type="button" onClick={() => setAlwaysOpen(true)} style={press}>
              Always show…
            </button>
          ) : null}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
        <button type="button" onClick={() => setWeeksBack((n) => n + 1)} style={press} aria-label="The week before">
          ‹
        </button>
        <span aria-live="polite" style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-strong)' }}>{weekWords}</span>
        {weeksBack > 0 ? (
          <>
            <button type="button" onClick={() => setWeeksBack((n) => Math.max(0, n - 1))} style={press} aria-label="The week after">
              ›
            </button>
            <button type="button" onClick={() => setWeeksBack(0)} style={press}>
              Back to this week
            </button>
          </>
        ) : null}
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Find a bid by number, project or GC"
          aria-label="Search bids on the Estimators tab"
          style={{ flex: '1 1 16rem', minWidth: 0, padding: '0.4rem 0.6rem', minHeight: 36, boxSizing: 'border-box', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.875rem', background: 'var(--surface)', color: 'var(--text-strong)' }}
        />
      </div>

      {error ? (
        <p role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.875rem' }}>
          {error}{' '}
          <button type="button" onClick={reload} style={press}>
            Try again
          </button>
        </p>
      ) : null}
      {hoursFailed ? (
        <p role="alert" style={{ color: 'var(--text-amber-700)', fontSize: '0.875rem' }}>
          The clock hours are missing, so this shows the time seen. {hoursFailed}
        </p>
      ) : null}
      {!loading && !error && (searching ? fromYmd : weekStartYmd) < BID_LISTS_BEGAN_YMD ? (
        <p style={{ color: 'var(--text-muted)', fontSize: '0.8125rem', margin: '0 0 0.5rem' }}>
          Lists of bids began {formatWorkDateYmdFriendly(BID_LISTS_BEGAN_YMD)}. Days before it show only time clocked onto a bid.
        </p>
      ) : null}

      {loading ? (
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Loading…</p>
      ) : people.shown.length === 0 ? (
        error ? null : <EmptyState main={`Nobody had a bid on their day in these ${ESTIMATOR_WINDOW_DAYS} days.`} tail="People show here once they clock out with a bid on their list." />
      ) : drawn.length === 0 ? (
        <EmptyState main={`No bids worked on in these ${ESTIMATOR_WINDOW_DAYS} days match ‘${search.trim()}’.`} next={{ label: 'Clear the search', onPress: () => setSearch('') }} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {drawn.map(({ person, shownDays }) => (
            <EstimatorPersonBlock
              key={person.id}
              person={person}
              role={humanRoleLabel(person.role)}
              alwaysShown={alwaysIds.has(person.id)}
              days={drawnDays}
              shownDays={shownDays}
              todayYmd={todayYmd}
              when={searching ? 'found' : weeksBack === 0 ? 'this week' : 'that week'}
              phone={phone}
              matched={matched}
              numberOf={numberOf}
              projectOf={(id) => labels.get(id)?.project_name?.trim() ?? ''}
              onOpenBid={onOpenBidPreview}
              afterTime={costMode ? costOf : undefined}
            />
          ))}
        </div>
      )}

      {!loading && !error && (people.quiet.length > 0 || people.robots > 0) ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 1.5rem', marginTop: '0.75rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
          {people.quiet.length > 0 ? (
            <details>
              <summary style={{ cursor: 'pointer' }}>
                Quiet for {ESTIMATOR_WINDOW_DAYS} days: {people.quiet.length} {people.quiet.length === 1 ? 'estimator' : 'estimators'}
              </summary>
              <div style={{ marginTop: '0.25rem' }}>{people.quiet.map((u) => u.name?.trim()).join(', ')}</div>
            </details>
          ) : null}
          {people.robots > 0 ? (
            <span>
              {people.robots} {people.robots === 1 ? 'robot is' : 'robots are'} on the <Link to="/bids?tab=robot-board">Robot Board</Link>
            </span>
          ) : null}
        </div>
      ) : null}

      <BidsEstimatorsExtraUsersModal open={alwaysOpen} onClose={() => setAlwaysOpen(false)} onChanged={reload} />
    </div>
  )
}
