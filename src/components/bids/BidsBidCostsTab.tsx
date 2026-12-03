import { Fragment, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { TeamLaborBidRow } from '../../utils/teamLabor'
import { bidHoursSeenOnlyLine } from '../../lib/bids/bidHours'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { formatCurrency } from '../../lib/format'
import type { BidAssignedCosts } from '../../lib/bids/bidAssignedCosts'
import {
  DEFAULT_PURSUIT_FILTER,
  PURSUIT_OUTCOMES,
  PURSUIT_OUTCOME_LABELS,
  PURSUIT_WINDOWS,
  PURSUIT_WINDOW_WORDS,
  buildPursuitRows,
  filterPursuitRows,
  formatPursuitHours,
  formatPursuitPeople,
  formatUsdShort,
  pursuitByEstimator,
  pursuitByOutcome,
  pursuitRowsInWindow,
  pursuitSummary,
  type PursuitFilter,
  type PursuitOutcome,
  type PursuitRow,
  type PursuitWindow,
} from '../../lib/bids/bidPursuit'
import { PURSUIT_OUTCOME_CHIP_COLORS } from '../../lib/bids/pursuitOutcomeColors'
import { COST_TO_WIN_GROUP_LABELS, costToWinRows, costToWinTotal, costToWinWords, type CostToWinGroup, type CostToWinRow } from '../../lib/bids/bidCostToWin'
import { Link } from 'react-router-dom'
import { BID_VS_ACTUAL_READ_LABELS, bidVsActualTiles, budgetRowLikeOf, buildBidVsActualRows, type BidVsActualBidInput, type BidVsActualRead, type BidVsActualRow } from '../../lib/bids/bidVsActual'
import { useBidVsActual } from '../../hooks/useBidVsActual'
import { pricedMarginDetailWords, pricedMarginPctWords, pricedVsDirectWords } from '../../lib/bids/pricedMargin'
import { useBidVsActualBurnInputs } from '../../hooks/useBidVsActualBurnInputs'
import { bidVsActualDirectWords, bidVsActualJobVerdict } from '../../lib/bids/bidVsActualBurn'
import { useLaborBurdenFactor } from '../../hooks/useLaborBurdenFactor'
import type { CostsVerdict } from '../../lib/jobs/jobCostsVerdict'
import { BidVsActualRowDetail } from './BidVsActualRowDetail'
import { BidsForecastLens } from './BidsForecastLens'
import { bidCostsTableEmptyWords, pursuitWindowEmptyWords } from '../../lib/bids/bidsEmptyWords'
import { EmptyState, type EmptyStateWords } from '../EmptyState'
import { MoneyText } from '../Money'

/**
 * Bids → Bid Costs — the Pursuit ledger (v2.3336). What it costs us to bid:
 * clocked estimating time at recorded wages, plus card charges and materials
 * moved onto a bid from a job. One table with the outcome as a filter, a
 * summary strip, and an estimator rail. Every number comes from the pure
 * kernel in `bidPursuit.ts`; this file only lays it out.
 *
 * `showDollars` is the role gate for wages: dev, master and controller read
 * dollars; assistants and estimators read the same ledger in hours.
 *
 * Three lenses: **Pursuit** (the ledger), **Cost to win** (v2.3341 — the
 * economics by estimator or by GC — `bidCostToWin.ts`; a row opens the ledger
 * filtered to that person or GC) and **Bid vs actual** (v2.3342 — the jobs
 * linked to their bids against the bid's predicted hours and direct cost —
 * `bidVsActual.ts` + `useBidVsActual`; "Cost it →" opens the Labor tab on
 * the bid). **History & forecast** (v2.3355 — `BidsForecastLens` over
 * `bidForecast.ts`: sent bids by month, time to decision, the size-aware
 * forecast by person; every bar and tile opens the bids behind it).
 */
type Lens = 'pursuit' | 'cost-to-win' | 'bid-vs-actual' | 'forecast'
const LENS_LABELS: Record<Lens, string> = { pursuit: 'Pursuit', 'cost-to-win': 'Cost to win', 'bid-vs-actual': 'Bid vs actual', forecast: 'History & forecast' }
/** Settings → Data → Link jobs to their bids (the backfill block). */
const SETTINGS_BACKFILL_HREF = '/settings?tab=settings-data#settings-bid-job-backfill'
const jobWindowHref = (jobId: string) => `/jobs?jobDetail=${jobId}`
type BidsBidCostsTabProps = {
  bids: BidWithBuilder[]
  teamLaborData: TeamLaborBidRow[]
  /** Costs migrated onto bids (v2.1165 mirrors), keyed by bid id. */
  bidAssignedCosts: Map<string, BidAssignedCosts>
  onSelectBid: (bid: BidWithBuilder) => void
  /** "Cost it →" — select the bid and open the Labor tab. */
  onCostIt: (bid: BidWithBuilder) => void
  /** Open the Bid window (History & forecast drill lists, v2.3357). */
  onOpenBid: (bid: BidWithBuilder) => void
  showDollars: boolean
}

const OUTCOME_COLORS = PURSUIT_OUTCOME_CHIP_COLORS

const usd = (n: number): string => `$${formatCurrency(n)}`
const pct = (r: number | null): string => (r == null ? '—' : `${Math.round(r * 100)}%`)

const cellStyle: CSSProperties = { padding: '0.5rem 0.6rem', borderBottom: '1px solid var(--border)', verticalAlign: 'top', whiteSpace: 'nowrap' }
const numStyle: CSSProperties = { ...cellStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }
const thStyle: CSSProperties = { padding: '0.5rem 0.6rem', textAlign: 'left', borderBottom: '1px solid var(--border)', fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }
const thNum: CSSProperties = { ...thStyle, textAlign: 'right' }
const subStyle: CSSProperties = { display: 'block', color: 'var(--text-muted)', fontSize: '0.72rem', whiteSpace: 'normal' }
const tileStyle: CSSProperties = { border: '1px solid var(--border)', borderRadius: 6, padding: '0.6rem 0.75rem', background: 'var(--surface)' }
const tileN: CSSProperties = { display: 'block', fontSize: '1.25rem', fontWeight: 600, fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }
const tileL: CSSProperties = { fontSize: '0.75rem', color: 'var(--text-muted)' }
const chipBase: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 4, borderRadius: 999, padding: '2px 9px', fontSize: '0.75rem', borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--border)', background: 'none', color: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }

function OutcomeChip({ outcome }: { outcome: PursuitOutcome }) {
  const c = OUTCOME_COLORS[outcome]
  return <span style={{ ...chipBase, cursor: 'default', borderWidth: 0, color: c.fg, background: c.bg, fontWeight: 500 }}>{PURSUIT_OUTCOME_LABELS[outcome]}</span>
}

export function BidsBidCostsTab({ bids, teamLaborData, bidAssignedCosts, onSelectBid, onCostIt, onOpenBid, showDollars }: BidsBidCostsTabProps) {
  const [filter, setFilter] = useState<PursuitFilter>(DEFAULT_PURSUIT_FILTER)
  const [lens, setLens] = useState<Lens>('pursuit')
  const [group, setGroup] = useState<CostToWinGroup>('estimator')
  const todayYmd = useMemo(() => calendarYmdInAppTzFromIso(new Date().toISOString()), [])

  const bidById = useMemo(() => new Map(bids.map((b) => [b.id, b])), [bids])
  const laborByBid = useMemo(() => new Map(teamLaborData.map((r) => [r.bidId, r])), [teamLaborData])
  // Days kept before the times of day were kept hold seen time only, and the lead says how many (punch list #475).
  const seenOnlyLine = useMemo(() => bidHoursSeenOnlyLine(teamLaborData.reduce((n, r) => n + (r.seenOnlyDays ?? 0), 0)), [teamLaborData])
  const rows = useMemo(() => buildPursuitRows({ bids, laborByBid, assignedByBid: bidAssignedCosts }), [bids, laborByBid, bidAssignedCosts])

  const inWindow = useMemo(() => pursuitRowsInWindow(rows, filter.window, todayYmd, filter.showRobots), [rows, filter.window, filter.showRobots, todayYmd])
  const summary = useMemo(() => pursuitSummary(inWindow), [inWindow])
  const byEstimator = useMemo(() => pursuitByEstimator(inWindow), [inWindow])
  const byOutcome = useMemo(() => pursuitByOutcome(inWindow), [inWindow])
  const shown = useMemo(() => filterPursuitRows(rows, filter, todayYmd), [rows, filter, todayYmd])
  const costToWin = useMemo(() => costToWinRows(inWindow, group), [inWindow, group])
  const costToWinAll = useMemo(() => costToWinTotal(inWindow), [inWindow])

  const bva = useBidVsActual(lens === 'bid-vs-actual')
  const bvaRows = useMemo(() => {
    const byBid = new Map<string, BidVsActualBidInput>()
    for (const r of rows) byBid.set(r.bidId, { id: r.bidId, bid_number: r.bidNumber, project_name: r.projectName, estimatorName: r.estimatorName })
    for (const [id, b] of bva.bidsById) if (!byBid.has(id)) byBid.set(id, { id, bid_number: b.bid_number, project_name: b.project_name, estimatorName: null })
    const pursuitByBid = new Map(rows.map((r) => [r.bidId, { usd: r.totalUsd, hours: r.hours }]))
    return buildBidVsActualRows({ jobs: bva.jobs, budgets: bva.budgets, bids: byBid, hoursByJob: bva.hoursByJob, pursuitByBid, pricedByBid: bva.pricedByBid })
  }, [bva, rows])
  const bvaTiles = useMemo(() => bidVsActualTiles(bvaRows), [bvaRows])
  // v2.5046 (Burn against the bid, piece 2): each linked job's dollar burn, read and built as its
  // Costs tab reads and builds it. Only while the lens is open, and only for the roles that read wages.
  const bvaBurn = useBidVsActualBurnInputs(lens === 'bid-vs-actual' && showDollars, bva.jobs.map((j) => j.id))
  // Punch list #448: the burn's labor at the burden, as each job's Costs tab prices it.
  const laborBurden = useLaborBurdenFactor(lens === 'bid-vs-actual' && showDollars)
  const bvaVerdicts = useMemo(() => {
    const budgetByJob = new Map(bva.budgets.map((b) => [b.job_id, b]))
    const bidNumberById = new Map<string, string | null>(rows.map((r) => [r.bidId, r.bidNumber]))
    for (const [id, b] of bva.bidsById) if (!bidNumberById.has(id)) bidNumberById.set(id, b.bid_number)
    const out = new Map<string, CostsVerdict | 'error'>()
    for (const r of bvaRows) {
      const inputs = bvaBurn.inputsByJob.get(r.jobId)
      if (inputs === undefined) continue
      out.set(r.jobId, inputs === 'error' ? 'error' : bidVsActualJobVerdict({ inputs, budgetRow: budgetRowLikeOf(budgetByJob.get(r.jobId)), status: r.jobStatus, bidNumber: bidNumberById.get(r.bidId) ?? null, todayYmd, laborBurden }))
    }
    return out
  }, [bvaRows, bvaBurn.inputsByJob, bva.budgets, bva.bidsById, rows, todayYmd, laborBurden])

  const outcomeCounts = useMemo(() => {
    const counts: Record<PursuitOutcome, number> = { unsent: 0, open: 0, won: 0, lost: 0 }
    for (const r of inWindow) if (filter.showEmpty || r.totalUsd > 0 || r.hours > 0) counts[r.outcome]++
    return counts
  }, [inWindow, filter.showEmpty])
  const emptyCount = useMemo(() => inWindow.filter((r) => !(r.totalUsd > 0 || r.hours > 0)).length, [inWindow])
  const robotCount = useMemo(() => rows.filter((r) => r.robot).length, [rows])
  const anyMaterials = useMemo(() => shown.some((r) => r.materialsUsd > 0), [shown])
  const anyCards = useMemo(() => shown.some((r) => r.cardUsd > 0), [shown])

  const totals = useMemo(() => shown.reduce((t, r) => ({ hours: t.hours + r.hours, usd: t.usd + r.totalUsd, card: t.card + r.cardUsd, materials: t.materials + r.materialsUsd, value: t.value + (r.bidValue ?? 0) }), { hours: 0, usd: 0, card: 0, materials: 0, value: 0 }), [shown])

  const toggleOutcome = (o: PursuitOutcome) =>
    setFilter((f) => {
      const next = new Set(f.outcomes)
      if (next.has(o)) next.delete(o)
      else next.add(o)
      return { ...f, outcomes: next }
    })

  const windowLabel = PURSUIT_WINDOW_WORDS[filter.window]
  // Empty words (punch list #184, sweep C): what hides the rows, and the press that brings them back.
  const widenWindow = (wider: PursuitWindow) => setFilter((f) => ({ ...f, window: wider }))
  const tableEmpty = bidCostsTableEmptyWords(filter, {
    clearSearch: () => setFilter((f) => ({ ...f, query: '' })),
    clearFilters: () => setFilter((f) => ({ ...f, outcomes: new Set(PURSUIT_OUTCOMES), estimator: null, gc: null, query: '' })),
    widen: widenWindow,
  })
  const maxEstimator = byEstimator[0]?.usd || byEstimator[0]?.hours || 1
  const openLedgerFor = (row: CostToWinRow) => {
    setFilter((f) => ({ ...f, estimator: group === 'estimator' ? row.key : null, gc: group === 'gc' ? row.key : null, outcomes: new Set(PURSUIT_OUTCOMES), showEmpty: false }))
    setLens('pursuit')
  }
  const windowSeg = (
    <span role="group" aria-label="Window" style={{ display: 'inline-flex', border: '1px solid var(--border)', borderRadius: 5, overflow: 'hidden' }}>
      {PURSUIT_WINDOWS.map((w) => (
        <button key={w.key} type="button" aria-pressed={filter.window === w.key} onClick={() => setFilter((f) => ({ ...f, window: w.key as PursuitWindow }))} style={{ border: 'none', background: filter.window === w.key ? 'var(--bg-subtle)' : 'none', color: filter.window === w.key ? 'inherit' : 'var(--text-muted)', fontWeight: filter.window === w.key ? 600 : 400, padding: '4px 9px', cursor: 'pointer' }}>
          {w.label}
        </button>
      ))}
    </span>
  )
  const robotsBox = (
    <label style={{ color: 'var(--text-muted)', display: 'inline-flex', gap: 4, alignItems: 'center' }}>
      <input type="checkbox" checked={filter.showRobots} onChange={(e) => setFilter((f) => ({ ...f, showRobots: e.target.checked }))} /> robot bids ({robotCount})
    </label>
  )

  return (
    <div>
      <h2 style={{ margin: '0 0 0.25rem', fontSize: '1.25rem' }}>Bid Costs</h2>
      <p style={{ margin: '0 0 0.75rem', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
        {lens === 'pursuit'
          ? <>What it costs us to bid: clocked estimating time{showDollars ? ' at recorded wages' : ''}, with a day's office hours split onto the bids kept at clock out, plus card charges and materials moved onto a bid from a job (Edit Job → Delete → Reassign). Robot bids and bids with no time are folded.{seenOnlyLine ? ` ${seenOnlyLine}.` : ''}</>
          : lens === 'cost-to-win'
            ? <>What bidding costs and what it wins, by estimator or by GC. Counts and values read every bid in the window; {showDollars ? 'spend and ' : ''}hours read the bids someone clocked against. Click a row to open the ledger for that {group === 'estimator' ? 'person' : 'GC'}.</>
            : lens === 'bid-vs-actual'
              ? <>Every job linked to its bid: what it cost to bid, what we bid, what the bid predicted in hours{showDollars ? ' and direct cost' : ''}, and what the job has recorded. A bid that was never costed says so — <b>Cost it →</b> opens its Labor tab.</>
              : <>How our bids turn out month by month, how long a decision takes, and what the open ones should bring in — each open bid counted at the odds bids of its size have actually won. Click any bar or number to see the bids behind it.</>}
      </p>
      {/* v2.5979: wraps, so on a 375 px phone History & forecast drops a line instead of pushing the page sideways (the four chips need about 420 px). */}
      <div role="tablist" aria-label="Bid Costs lens" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
        {(['pursuit', 'cost-to-win', 'bid-vs-actual', 'forecast'] as const).map((l) => (
          <button key={l} type="button" role="tab" aria-selected={lens === l} onClick={() => setLens(l)} style={{ ...chipBase, padding: '4px 12px', fontSize: '0.8rem', color: lens === l ? 'var(--text-link)' : 'inherit', background: lens === l ? 'var(--bg-subtle)' : 'none', borderColor: lens === l ? 'var(--text-link)' : 'var(--border)', fontWeight: lens === l ? 600 : 400 }}>
            {LENS_LABELS[l]}
          </button>
        ))}
      </div>

      {lens === 'forecast' && (
        <BidsForecastLens rows={rows} todayYmd={todayYmd} showRobots={filter.showRobots} onToggleRobots={(on) => setFilter((f) => ({ ...f, showRobots: on }))} robotCount={robotCount} onSelectBid={(bidId) => { const b = bidById.get(bidId); if (b) onSelectBid(b) }} onOpenBid={(bidId) => { const b = bidById.get(bidId); if (b) onOpenBid(b) }} />
      )}

      {lens === 'bid-vs-actual' && (
        <BidVsActualView rows={bvaRows} tiles={bvaTiles} loading={bva.loading && !bva.loaded} showDollars={showDollars} verdicts={bvaVerdicts} burnLoading={bvaBurn.loading} onCostIt={(bidId) => { const b = bidById.get(bidId); if (b) onCostIt(b) }} canCostIt={(bidId) => bidById.has(bidId)} />
      )}

      {lens === 'cost-to-win' && (
        <CostToWinView rows={costToWin} total={costToWinAll} group={group} onGroup={setGroup} showDollars={showDollars} windowSeg={windowSeg} robotsBox={robotsBox} windowLabel={windowLabel} onOpen={openLedgerFor} empty={pursuitWindowEmptyWords('No bids', filter.window, widenWindow)} />
      )}

      {lens === 'pursuit' && (<>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, marginBottom: 14 }}>
        <div style={tileStyle}>
          <span style={tileN}>{showDollars ? <MoneyText text={formatUsdShort(summary.spendUsd)} /> : `${Math.round(summary.hours)} h`}</span>
          <span style={tileL}>{showDollars ? `spent bidding · ${Math.round(summary.hours)} h` : 'clocked against bids'}</span>
          <span style={{ ...tileL, display: 'block' }}>{windowLabel} · {summary.bidsWithTime} bid{summary.bidsWithTime === 1 ? '' : 's'} with time</span>
        </div>
        <div style={tileStyle}>
          <span style={tileN}>{summary.perBidUsd == null ? '—' : showDollars ? <MoneyText text={`${usd(summary.perBidUsd)} · ${summary.perBidHours!.toFixed(1)} h`} /> : `${summary.perBidHours!.toFixed(1)} h`}</span>
          <span style={tileL}>per bid with time</span>
        </div>
        <div style={tileStyle}>
          <span style={tileN}><MoneyText text={formatUsdShort(summary.wonValue)} /> won</span>
          <span style={tileL}>of <MoneyText text={formatUsdShort(summary.wonValue + summary.lostValue)} /> decided · {pct(summary.hitRateByValue)} by value</span>
          <span style={{ ...tileL, display: 'block' }}><MoneyText text={formatUsdShort(summary.openValue)} /> still open</span>
        </div>
        <div style={tileStyle}>
          <span style={tileN}>{showDollars ? <MoneyText text={formatUsdShort(summary.lostSpendUsd)} /> : `${Math.round(summary.lostHours)} h`}</span>
          <span style={tileL}>{showDollars ? 'spent on bids we lost' : 'on bids we lost'}</span>
          <span style={{ ...tileL, display: 'block' }}>{showDollars ? `${Math.round(summary.lostHours)} h · ` : ''}{summary.lostBids} bid{summary.lostBids === 1 ? '' : 's'}{summary.lostSpendShare != null ? ` · ${pct(summary.lostSpendShare)} of spend` : ''}</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12, fontSize: '0.8rem' }}>
        {windowSeg}
        {PURSUIT_OUTCOMES.map((o) => {
          const on = filter.outcomes.has(o)
          const c = OUTCOME_COLORS[o]
          return (
            <button key={o} type="button" aria-pressed={on} onClick={() => toggleOutcome(o)} style={{ ...chipBase, color: on ? c.fg : 'var(--text-muted)', background: on ? c.bg : 'none', borderColor: on ? 'transparent' : 'var(--border)', fontWeight: on ? 500 : 400 }}>
              {PURSUIT_OUTCOME_LABELS[o]} · {outcomeCounts[o]}
            </button>
          )
        })}
        <label style={{ color: 'var(--text-muted)', display: 'inline-flex', gap: 4, alignItems: 'center' }}>
          <input type="checkbox" checked={filter.showEmpty} onChange={(e) => setFilter((f) => ({ ...f, showEmpty: e.target.checked }))} /> bids with no time ({emptyCount})
        </label>
        {robotsBox}
        {filter.estimator != null && (
          <button type="button" onClick={() => setFilter((f) => ({ ...f, estimator: null }))} style={{ ...chipBase, borderColor: 'var(--text-link)', color: 'var(--text-link)' }} title="Clear the estimator filter">
            {filter.estimator || 'No estimator'} ×
          </button>
        )}
        {filter.gc != null && (
          <button type="button" onClick={() => setFilter((f) => ({ ...f, gc: null }))} style={{ ...chipBase, borderColor: 'var(--text-link)', color: 'var(--text-link)' }} title="Clear the GC filter">
            {filter.gc || 'No GC'} ×
          </button>
        )}
        <input type="search" value={filter.query} onChange={(e) => setFilter((f) => ({ ...f, query: e.target.value }))} placeholder="Search bids…" aria-label="Search bids" style={{ marginLeft: 'auto', flex: '1 1 180px', minWidth: 180, padding: '4px 10px', border: '1px solid var(--border)', borderRadius: 5, background: 'var(--surface)', color: 'inherit', fontSize: '0.8rem' }} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 250px', gap: 14, alignItems: 'start' }} className="bid-costs-grid">
        <div style={{ border: '1px solid var(--border)', borderRadius: 6, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
            <thead style={{ background: 'var(--bg-subtle)' }}>
              <tr>
                <th style={thStyle}>Bid</th>
                <th style={thStyle}>Estimator</th>
                <th style={thNum}>Time</th>
                {showDollars && <th style={thNum}>Cost to bid</th>}
                {showDollars && anyCards && <th style={thNum}>Card charges</th>}
                {showDollars && anyMaterials && <th style={thNum}>Materials</th>}
                <th style={thNum}>Bid value</th>
                {showDollars && <th style={thNum} title="Pursuit dollars per $1,000 of bid value">$ per $1k bid</th>}
                <th style={thStyle}>Outcome</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 ? (
                <tr><td colSpan={9} style={{ ...cellStyle, padding: 0, whiteSpace: 'normal' }}><EmptyState compact {...tableEmpty} /></td></tr>
              ) : (
                shown.map((r) => (
                  <PursuitRowView key={r.bidId} row={r} showDollars={showDollars} anyCards={anyCards} anyMaterials={anyMaterials} onClick={() => { const b = bidById.get(r.bidId); if (b) onSelectBid(b) }} />
                ))
              )}
              {shown.length > 0 && (
                <tr style={{ background: 'var(--bg-subtle)', fontWeight: 600 }}>
                  <td style={cellStyle}>{shown.length} bid{shown.length === 1 ? '' : 's'}</td>
                  <td style={cellStyle} />
                  <td style={numStyle}>{Math.round(totals.hours)} h</td>
                  {showDollars && <td style={numStyle}><MoneyText text={usd(totals.usd)} /></td>}
                  {showDollars && anyCards && <td style={numStyle}><MoneyText text={usd(totals.card)} /></td>}
                  {showDollars && anyMaterials && <td style={numStyle}><MoneyText text={usd(totals.materials)} /></td>}
                  <td style={numStyle}>{totals.value > 0 ? <MoneyText text={formatUsdShort(totals.value)} /> : '—'}</td>
                  {showDollars && <td style={numStyle}>{totals.value > 0 && totals.usd > 0 ? (totals.usd / (totals.value / 1000)).toFixed(2) : '—'}</td>}
                  <td style={cellStyle} />
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div style={{ border: '1px solid var(--border)', borderRadius: 6, padding: '0.6rem 0.75rem', fontSize: '0.8rem' }}>
          <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontWeight: 600, marginBottom: 6 }}>{showDollars ? 'Spent bidding' : 'Hours bidding'} by estimator · {windowLabel}</div>
          {byEstimator.length === 0 ? (
            <EmptyState compact {...pursuitWindowEmptyWords('No clocked time', filter.window, widenWindow)} />
          ) : (
            byEstimator.map((e) => {
              const on = filter.estimator === e.key
              const share = (showDollars ? e.usd : e.hours) / (showDollars ? maxEstimator : byEstimator[0]!.hours || 1)
              return (
                <button key={e.key} type="button" aria-pressed={on} onClick={() => setFilter((f) => ({ ...f, estimator: on ? null : e.key }))} title={`Only ${e.label}'s bids`} style={{ display: 'block', width: '100%', textAlign: 'left', border: 'none', background: on ? 'var(--bg-subtle)' : 'none', color: 'inherit', padding: '5px 4px', cursor: 'pointer', borderRadius: 4 }}>
                  <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span>{e.label}<span style={subStyle}>{e.bids} bid{e.bids === 1 ? '' : 's'} · {Math.round(e.hours)} h</span></span>
                    <span style={{ fontVariantNumeric: 'tabular-nums' }}>{showDollars ? <MoneyText text={usd(e.usd)} /> : `${Math.round(e.hours)} h`}</span>
                  </span>
                  <span style={{ display: 'block', height: 4, background: 'var(--bg-subtle)', borderRadius: 2, marginTop: 4, overflow: 'hidden' }}>
                    <span style={{ display: 'block', height: '100%', width: `${Math.max(2, Math.round(share * 100))}%`, background: 'var(--text-link)' }} />
                  </span>
                </button>
              )
            })
          )}
          <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontWeight: 600, margin: '14px 0 6px' }}>{showDollars ? 'Spent bidding' : 'Hours bidding'} by outcome · {windowLabel}</div>
          {PURSUIT_OUTCOMES.map((o) => (
            <div key={o} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '4px 4px', borderTop: '1px solid var(--border)' }}>
              <span><OutcomeChip outcome={o} /> <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>{byOutcome[o].bids} bid{byOutcome[o].bids === 1 ? '' : 's'}</span></span>
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>{showDollars ? <MoneyText text={usd(byOutcome[o].usd)} /> : `${Math.round(byOutcome[o].hours)} h`}</span>
            </div>
          ))}
        </div>
      </div>
      </>)}
      <style>{`@media (max-width: 860px) { .bid-costs-grid { grid-template-columns: minmax(0, 1fr) !important; } }`}</style>
    </div>
  )
}

function CostToWinView({ rows, total, group, onGroup, showDollars, windowSeg, robotsBox, windowLabel, onOpen, empty }: {
  rows: CostToWinRow[]
  total: CostToWinRow
  group: CostToWinGroup
  onGroup: (g: CostToWinGroup) => void
  showDollars: boolean
  windowSeg: ReactNode
  robotsBox: ReactNode
  windowLabel: string
  onOpen: (row: CostToWinRow) => void
  /** What the table says when the window holds no bids: Widen the window, or no bids yet at All. */
  empty: EmptyStateWords
}) {
  const decided = total.won + total.lost
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, marginBottom: 14 }}>
        <div style={tileStyle}>
          <span style={tileN}>{showDollars ? (total.usdPerThousandWon != null ? <MoneyText text={`$${total.usdPerThousandWon.toFixed(2)}`} /> : '—') : (total.wonValue > 0 && total.hours > 0 ? `${(total.hours / (total.wonValue / 1000)).toFixed(2)} h` : '—')}</span>
          <span style={tileL}>{showDollars ? 'spent per $1k won' : 'clocked per $1k won'}</span>
          <span style={{ ...tileL, display: 'block' }}>{showDollars ? <MoneyText text={costToWinWords(total)} /> : <MoneyText text={`${Math.round(total.hours)} h · ${formatUsdShort(total.wonValue)} won`} />}</span>
        </div>
        <div style={tileStyle}>
          <span style={tileN}>{pct(total.hitRateByValue)}</span>
          <span style={tileL}>won by value · {total.won} of {decided} decided by count</span>
          <span style={{ ...tileL, display: 'block' }}><MoneyText text={formatUsdShort(total.wonValue)} /> won · <MoneyText text={formatUsdShort(total.lostValue)} /> lost</span>
        </div>
        <div style={tileStyle}>
          <span style={tileN}>{total.bids}</span>
          <span style={tileL}>bids in the window · {total.bidsWithTime} with time</span>
          <span style={{ ...tileL, display: 'block' }}>{total.open} open · {total.unsent} unsent</span>
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12, fontSize: '0.8rem' }}>
        {windowSeg}
        {(['estimator', 'gc'] as const).map((g) => (
          <button key={g} type="button" aria-pressed={group === g} onClick={() => onGroup(g)} style={{ ...chipBase, color: group === g ? 'var(--text-link)' : 'var(--text-muted)', borderColor: group === g ? 'var(--text-link)' : 'var(--border)', fontWeight: group === g ? 600 : 400 }}>
            {COST_TO_WIN_GROUP_LABELS[g]}
          </button>
        ))}
        {robotsBox}
      </div>
      <div style={{ border: '1px solid var(--border)', borderRadius: 6, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
          <thead style={{ background: 'var(--bg-subtle)' }}>
            <tr>
              <th style={thStyle}>{group === 'estimator' ? 'Estimator' : 'GC'}</th>
              <th style={thNum}>Bids</th>
              <th style={thNum}>With time</th>
              <th style={thNum}>Hours</th>
              {showDollars && <th style={thNum}>Spent bidding</th>}
              <th style={thNum}>Won</th>
              <th style={thNum}>Lost</th>
              <th style={thNum}>Open</th>
              <th style={thNum}>Won value</th>
              <th style={thNum} title="won ÷ (won + lost), by value">Hit rate</th>
              {showDollars && <th style={thNum} title="Pursuit dollars per $1,000 of value won">$ per $1k won</th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={11} style={{ ...cellStyle, padding: 0, whiteSpace: 'normal' }}><EmptyState compact {...empty} /></td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.key} onClick={() => onOpen(r)} style={{ cursor: 'pointer' }} title={`Open the ledger for ${r.label}`}>
                  <td style={{ ...cellStyle, whiteSpace: 'normal' }}>{r.label}</td>
                  <td style={numStyle}>{r.bids}</td>
                  <td style={numStyle}>{r.bidsWithTime || '—'}</td>
                  <td style={numStyle}>{r.hours > 0 ? Math.round(r.hours) : '—'}</td>
                  {showDollars && <td style={numStyle}>{r.usd > 0 ? <MoneyText text={usd(r.usd)} /> : '—'}</td>}
                  <td style={numStyle}>{r.won || '—'}</td>
                  <td style={numStyle}>{r.lost || '—'}</td>
                  <td style={numStyle}>{r.open || '—'}</td>
                  <td style={numStyle}>{r.wonValue > 0 ? <MoneyText text={formatUsdShort(r.wonValue)} /> : '—'}</td>
                  <td style={numStyle}>{pct(r.hitRateByValue)}</td>
                  {showDollars && <td style={numStyle}>{r.usdPerThousandWon != null ? r.usdPerThousandWon.toFixed(2) : '—'}</td>}
                </tr>
              ))
            )}
            {rows.length > 0 && (
              <tr style={{ background: 'var(--bg-subtle)', fontWeight: 600 }}>
                <td style={cellStyle}>Everyone · {windowLabel}</td>
                <td style={numStyle}>{total.bids}</td>
                <td style={numStyle}>{total.bidsWithTime}</td>
                <td style={numStyle}>{Math.round(total.hours)}</td>
                {showDollars && <td style={numStyle}><MoneyText text={usd(total.usd)} /></td>}
                <td style={numStyle}>{total.won}</td>
                <td style={numStyle}>{total.lost}</td>
                <td style={numStyle}>{total.open}</td>
                <td style={numStyle}><MoneyText text={formatUsdShort(total.wonValue)} /></td>
                <td style={numStyle}>{pct(total.hitRateByValue)}</td>
                {showDollars && <td style={numStyle}>{total.usdPerThousandWon != null ? total.usdPerThousandWon.toFixed(2) : '—'}</td>}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}

function PursuitRowView({ row: r, showDollars, anyCards, anyMaterials, onClick }: { row: PursuitRow; showDollars: boolean; anyCards: boolean; anyMaterials: boolean; onClick: () => void }) {
  return (
    <tr onClick={onClick} style={{ cursor: 'pointer' }} title="Select this bid across the workflow tabs">
      <td style={{ ...cellStyle, whiteSpace: 'normal' }}>
        {r.label}
        {r.gcName && <span style={subStyle}>{r.gcName}</span>}
      </td>
      <td style={cellStyle}>{r.estimatorName ?? '—'}</td>
      <td style={numStyle}>
        {r.hours > 0 ? formatPursuitHours(r.hours) : '—'}
        {r.people.length > 0 && (r.people.length > 1 || r.people[0]!.name !== r.estimatorName) && <span style={{ ...subStyle, textAlign: 'right' }}>{formatPursuitPeople(r.people)}</span>}
      </td>
      {showDollars && <td style={numStyle}>{r.totalUsd > 0 ? <MoneyText text={usd(r.totalUsd)} /> : '—'}</td>}
      {showDollars && anyCards && <td style={numStyle}>{r.cardUsd > 0 ? <MoneyText text={usd(r.cardUsd)} /> : '—'}</td>}
      {showDollars && anyMaterials && <td style={numStyle}>{r.materialsUsd > 0 ? <MoneyText text={usd(r.materialsUsd)} /> : '—'}</td>}
      <td style={numStyle}>{r.bidValue != null ? <MoneyText text={usd(r.bidValue)} /> : '—'}</td>
      {showDollars && <td style={numStyle}>{r.usdPerThousandBid != null ? r.usdPerThousandBid.toFixed(2) : '—'}</td>}
      <td style={cellStyle}><OutcomeChip outcome={r.outcome} /></td>
    </tr>
  )
}

const READ_COLORS: Record<BidVsActualRead, { fg: string; bg: string }> = {
  'not-costed': { fg: 'var(--text-muted)', bg: 'var(--bg-subtle)' },
  'hours-missing': OUTCOME_COLORS.open,
  outlier: OUTCOME_COLORS.lost,
  over: OUTCOME_COLORS.lost,
  near: OUTCOME_COLORS.won,
  under: { fg: 'var(--text-link)', bg: 'var(--bg-subtle)' },
}

function BidVsActualView({ rows, tiles, loading, showDollars, verdicts, burnLoading, onCostIt, canCostIt }: {
  rows: BidVsActualRow[]
  tiles: ReturnType<typeof bidVsActualTiles>
  loading: boolean
  showDollars: boolean
  /** v2.5046 · each job's Costs verdict (overhead left out) as it lands; 'error' when its read failed. */
  verdicts: ReadonlyMap<string, CostsVerdict | 'error'>
  burnLoading: boolean
  onCostIt: (bidId: string) => void
  canCostIt: (bidId: string) => boolean
}) {
  const hrs = (n: number) => (n > 0 ? Math.round(n).toLocaleString('en-US') : '—')
  const [openRows, setOpenRows] = useState<ReadonlySet<string>>(() => new Set())
  const toggleRow = (jobId: string) =>
    setOpenRows((prev) => {
      const next = new Set(prev)
      if (next.has(jobId)) next.delete(jobId)
      else next.add(jobId)
      return next
    })
  const colCount = showDollars ? 10 : 8
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, marginBottom: 14 }}>
        <div style={tileStyle}>
          <span style={tileN}>{tiles.linked}</span>
          <span style={tileL}>jobs linked to a bid</span>
          <span style={{ ...tileL, display: 'block' }}><Link to={SETTINGS_BACKFILL_HREF} style={{ color: 'var(--text-link)' }}>link more in Settings → Data</Link></span>
        </div>
        <div style={tileStyle}>
          <span style={tileN}>{tiles.withPredictedHours}</span>
          <span style={tileL}>bids with predicted hours</span>
          <span style={{ ...tileL, display: 'block' }}>{tiles.rateSet} with a labor rate set · {tiles.priced} priced on the Workbench</span>
        </div>
        <div style={tileStyle}>
          <span style={tileN}>{hrs(tiles.recordedHours)} h</span>
          <span style={tileL}>recorded on linked jobs</span>
          <span style={{ ...tileL, display: 'block' }}>{tiles.withPredictedHours > 0 ? `${hrs(tiles.recordedHoursWhereAny)} h vs ${hrs(tiles.predictedHoursWhereAny)} h predicted where any` : 'nothing predicted yet'}</span>
        </div>
        <div style={tileStyle}>
          <span style={tileN}>{tiles.notCosted}</span>
          <span style={tileL}>won bids never costed</span>
          <span style={{ ...tileL, display: 'block' }}>{tiles.over + tiles.outliers > 0 ? `${tiles.over} over the book · ${tiles.outliers} to check` : 'Cost it → opens the Labor tab'}</span>
        </div>
      </div>
      <div style={{ border: '1px solid var(--border)', borderRadius: 6, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
          <thead style={{ background: 'var(--bg-subtle)' }}>
            <tr>
              <th style={thStyle}>Job ← Bid</th>
              <th style={thNum}>{showDollars ? 'Cost to bid' : 'Time to bid'}</th>
              <th style={thNum}>Bid value</th>
              <th style={thNum} title="The margin the bid was priced at on the Pricing workbench, kept at send: (price − our cost) ÷ price">Priced</th>
              {showDollars && <th style={thNum} title="The job's direct margin at completion at today's pace, as its Costs tab reads it: the price less spent ÷ % done, overhead left out">Direct</th>}
              <th style={thNum} title="Field hours the bid's count sheet predicted">Predicted h</th>
              <th style={thNum} title="Recorded field hours on the job">Recorded h</th>
              {showDollars && <th style={thNum} title="Direct cost the bid predicted (◆ snapshot at link time)">Predicted direct $</th>}
              <th style={thNum}>Done</th>
              <th style={thStyle}>Read</th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 ? (
              <tr><td colSpan={colCount} style={{ ...cellStyle, color: 'var(--text-muted)' }}>Loading linked jobs…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={colCount} style={{ ...cellStyle, color: 'var(--text-muted)', whiteSpace: 'normal' }}>No job is linked to a bid yet. Link them in <Link to={SETTINGS_BACKFILL_HREF} style={{ color: 'var(--text-link)' }}>Settings → Data → Link jobs to their bids</Link>, or from a won bid's row on the Bid Board.</td></tr>
            ) : (
              rows.map((r) => {
                const c = READ_COLORS[r.read]
                const offer = (r.read === 'not-costed' || r.read === 'hours-missing') && canCostIt(r.bidId)
                const open = openRows.has(r.jobId)
                const verdict = verdicts.get(r.jobId)
                return (
                  <Fragment key={r.jobId}>
                  <tr>
                    <td style={{ ...cellStyle, whiteSpace: 'normal' }}>
                      <button type="button" onClick={() => toggleRow(r.jobId)} aria-expanded={open} aria-label={`${open ? 'Close' : 'Open'} ${r.jobLabel}'s burn`} title={showDollars ? 'By section and by stage' : 'Earned value by stage'} style={{ border: 'none', background: 'none', padding: '0 4px 0 0', cursor: 'pointer', color: 'var(--text-muted)', font: 'inherit' }}>{open ? '▾' : '▸'}</button>
                      <Link to={jobWindowHref(r.jobId)} style={{ color: 'inherit', textDecoration: 'none', fontWeight: 500 }}>{r.jobLabel}</Link>
                      <span style={subStyle}>← {r.bidLabel}{r.estimatorName ? ` · ${r.estimatorName}` : ''}</span>
                    </td>
                    <td style={numStyle}>{showDollars ? (r.pursuitUsd > 0 ? <MoneyText text={usd(r.pursuitUsd)} /> : '—') : (r.pursuitHours > 0 ? formatPursuitHours(r.pursuitHours) : '—')}</td>
                    <td style={numStyle}>{r.revenue > 0 ? <MoneyText text={usd(r.revenue)} /> : '—'}</td>
                    <td style={{ ...numStyle, whiteSpace: 'normal', minWidth: 120 }} data-testid="bva-priced">
                      {r.priced ? pricedMarginPctWords(r.priced) : '—'}
                      <span style={{ ...subStyle, textAlign: 'right' }}>{r.priced ? pricedMarginDetailWords(r.priced) : 'not priced on the Workbench'}</span>
                    </td>
                    {showDollars && (
                      <td style={{ ...numStyle, whiteSpace: 'normal', minWidth: 120 }} data-testid="bva-direct">
                        {verdict == null ? (burnLoading ? '…' : '—') : verdict === 'error' ? <span style={{ ...subStyle, textAlign: 'right' }}>costs not read</span> : (() => {
                          const w = bidVsActualDirectWords(verdict)
                          const vs = verdict.directMargin ? pricedVsDirectWords(verdict.directMargin.pct, r.priced) : null
                          return (
                            <>
                              {w.big}
                              <span style={{ ...subStyle, textAlign: 'right' }}>{w.sub}{vs ? ` · ${vs}` : ''}</span>
                            </>
                          )
                        })()}
                      </td>
                    )}
                    <td style={numStyle}>{r.predictedHours != null ? hrs(r.predictedHours) : '—'}</td>
                    <td style={numStyle}>{hrs(r.recordedHours)}</td>
                    {showDollars && <td style={numStyle}>{r.predictedDirectUsd != null ? <MoneyText text={usd(r.predictedDirectUsd)} /> : '—'}{r.materialsOnly && <span style={{ ...subStyle, textAlign: 'right' }}>materials only</span>}</td>}
                    <td style={numStyle}>{r.pctDone != null ? `${Math.round(r.pctDone)}%` : '—'}</td>
                    <td style={{ ...cellStyle, whiteSpace: 'normal', minWidth: 190 }}>
                      <span style={{ ...chipBase, cursor: 'default', borderWidth: 0, color: c.fg, background: c.bg, fontWeight: 500 }}>{r.read === 'near' || r.read === 'over' || r.read === 'under' ? r.words : BID_VS_ACTUAL_READ_LABELS[r.read]}</span>
                      {offer && (
                        <button type="button" onClick={() => onCostIt(r.bidId)} style={{ ...chipBase, marginLeft: 6, color: 'var(--text-link)', borderColor: 'var(--text-link)' }} title="Select the bid and open its Labor tab">Cost it →</button>
                      )}
                      {(r.detail || r.read === 'outlier') && <span style={subStyle}>{r.read === 'outlier' ? `${r.words} · ${r.detail}` : r.detail}</span>}
                    </td>
                  </tr>
                  {open && (
                    <tr>
                      <td colSpan={colCount} style={{ padding: '0 0.6rem', borderBottom: '1px solid var(--border)', background: 'var(--bg-page)' }}>
                        <BidVsActualRowDetail jobId={r.jobId} bidId={r.bidId} recordedHours={r.recordedHours} verdict={verdict ?? null} showDollars={showDollars} />
                      </td>
                    </tr>
                  )}
                  </Fragment>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
