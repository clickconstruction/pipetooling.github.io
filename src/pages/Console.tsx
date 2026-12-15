import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useConsoleBillReads } from '../hooks/useConsoleBillReads'
import { useConsoleBuildReads } from '../hooks/useConsoleBuildReads'
import { useConsoleCollectReads } from '../hooks/useConsoleCollectReads'
import { useConsoleDeskReads } from '../hooks/useConsoleDeskReads'
import { useConsoleMarketReads } from '../hooks/useConsoleMarketReads'
import { useConsoleSalesReads } from '../hooks/useConsoleSalesReads'
import { useFunnelCounts } from '../hooks/useFunnelCounts'
import { useIsNarrowScreen } from '../hooks/useIsNarrowScreen'
import { BRIDGE_PATH } from '../lib/devBridgeLanding'
import { isOwnerOrDev } from '../lib/doorRoles'
import { useZzTestJobsHidden } from '../lib/jobs/zzTestJobSwitch'
import { canAccessProspectPipeline } from '../lib/prospects/prospectConversion'
import { FUNNEL_PARTS, ensureFunnelPart, readFunnelPart } from '../lib/prospects/funnelCountsStore'
import type { OverviewDoors, OverviewPart } from '../lib/prospects/funnelOverview'
import { canResearchPermits } from '../lib/research/permitResearch'
import { pageGate } from '../lib/roleGate'
import { todayYmdInAppTz } from '../utils/dateUtils'
import OfflineRetryPanel from '../components/OfflineRetryPanel'
import { ValueSentence, WorkedOutValue } from '../components/valuesInPlace/ValuesInPlace'
import { ConsoleChart } from '../components/console/ConsoleChart'
import type { ConsoleBandKey } from '../lib/console/consoleChain'
import { FUNNEL_READERS, funnelSides } from '../lib/console/consoleFunnels'
import { countSaid, peopleTileWords, robotsTileWords } from '../lib/console/consoleLoad'
import { BILL_READERS, billSides } from '../lib/console/consoleBill'
import { BUILD_READERS, buildSides } from '../lib/console/consoleBuild'
import { COLLECT_READERS, collectSides } from '../lib/console/consoleCollect'
import { DESK_READERS, deskSides } from '../lib/console/consoleDesks'
import { MARKET_READERS, marketSides } from '../lib/console/consoleMarket'
import { SALES_READERS, salesSides } from '../lib/console/consoleSales'
import { CONSOLE_FOLDED_KEY, allFolded, consoleView, firstWaitingStep, parseFolded, readHereWords, toggleFolded } from '../lib/console/consoleView'

/**
 * The Console (punch list #463, step 3): the company's chain as one long flowchart, from Prospects to Paid. Eight
 * bands and forty-eight steps, each with a side for robots and a side for people. A side says how many wait
 * there, and a person's side has one press, named for the page where the work is done.
 *
 * The page reads and never writes. Step 3 gives the chain's lines their reads a band at a time. Today it reads
 * the Prospects, Hires and Subs bands, through the counts Prospects → Overview holds (`funnelCountsStore`), and
 * two lines each of the Market and Build bands, three each of the Sales and Collect bands and two of the Bill band, each through the
 * read its own page makes (the `useConsole…Reads` hooks), so no two pages can disagree. Eleven more lines of the Sales, Build, Bill
 * and Collect bands are the Bridge's desks' own working out, read through the Bridge's one reading (`useConsoleDeskReads` over
 * `useBridgeReading`). A line it does not read yet says so and keeps its press. The owner and a
 * dev open it, as they open the Bridge. The rules are `lib/console`.
 *
 * That reading also supplies the weekly amounts and the narrowest step on the bands and third tile.
 * The desks’ top lines, more people and robot counts and the tab in the Bridge’s row are separate work.
 */

const WIRED: ReadonlySet<string> = new Set<string>([...FUNNEL_READERS, ...MARKET_READERS, ...SALES_READERS, ...BUILD_READERS, ...BILL_READERS, ...COLLECT_READERS, ...DESK_READERS])

const tile: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', minWidth: 0 }
const tileLabel: CSSProperties = { fontSize: '0.625rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }
const tileBig: CSSProperties = { display: 'block', fontSize: '1.25rem', lineHeight: 1.15 }
const tileSmall: CSSProperties = { fontSize: '0.72rem', color: 'var(--text-600)' }
const small: CSSProperties = { fontSize: '0.82rem', lineHeight: 1.45, margin: '0.2rem 0 0' }

function Tile({ label, edge, word, testId, children }: { label: string; edge: string; word: string; testId: string; children: ReactNode }) {
  return (
    <div style={{ ...tile, borderTop: `3px solid ${edge}` }} data-testid={testId}>
      <div style={{ ...tileLabel, color: word }}>{label}</div>
      {children}
    </div>
  )
}

function readFolded(): ConsoleBandKey[] {
  try {
    return parseFolded(window.localStorage.getItem(CONSOLE_FOLDED_KEY))
  } catch {
    return []
  }
}

export default function Console() {
  const { user, role, loading: authLoading, estimatorProspectsAccess, teamProspectsAccess } = useAuth()
  const phone = useIsNarrowScreen()
  const hideZz = useZzTestJobsHidden(role)
  const todayYmd = useMemo(() => todayYmdInAppTz(), [])
  const userId = user?.id ?? null
  const allowed = isOwnerOrDev(role) && !!userId

  // The reader's own doors on Prospects, the ones the Overview reads by. A step behind a closed door is words alone.
  const doors = useMemo<OverviewDoors>(
    () => ({
      deck: !!userId && canAccessProspectPipeline(role, estimatorProspectsAccess),
      permits: canResearchPermits(role),
      hiring: teamProspectsAccess,
      hiringWhole: teamProspectsAccess,
      roll: teamProspectsAccess,
      report: false,
    }),
    [userId, role, estimatorProspectsAccess, teamProspectsAccess],
  )
  const partsHeld = useMemo<OverviewPart[]>(() => {
    const out: OverviewPart[] = []
    if (doors.permits) out.push('permits')
    if (doors.deck) out.push('deck')
    if (doors.roll) out.push('roll')
    if (doors.hiring) out.push('hiring')
    return out
  }, [doors])

  // One read of each part on opening, and none after: a part Prospects read a moment ago is not read again.
  useEffect(() => {
    if (!allowed || !userId) return
    for (const part of partsHeld) ensureFunnelPart(part, { userId, hideZz })
  }, [allowed, userId, hideZz, partsHeld])

  // What the reader folded, kept on the device. It stands above the band reads, since the Bill band's heavy read waits for its band to be open.
  const [folded, setFolded] = useState<ConsoleBandKey[]>(readFolded)

  const snapshot = useFunnelCounts()
  const failedParts = useMemo(() => FUNNEL_PARTS.filter((part) => partsHeld.includes(part) && snapshot.parts[part].failure != null), [snapshot, partsHeld])
  // The Market, Sales, Build, Bill and Collect bands' own reads: one of each on opening, through the read each line's own page makes.
  const market = useConsoleMarketReads(allowed)
  const sales = useConsoleSalesReads(allowed)
  const build = useConsoleBuildReads(allowed)
  const bill = useConsoleBillReads(allowed, !folded.includes('bill'))
  const collect = useConsoleCollectReads(allowed, hideZz, userId)
  // The lines the Bridge's desks work out, through the Bridge's own reading. A desk's rows are read once its band is open.
  const desks = useConsoleDeskReads({ enabled: allowed, role, userId, salesOpen: !folded.includes('sales'), buildOpen: !folded.includes('build'), billOpen: !folded.includes('bill') })
  const failure = (failedParts.length > 0 ? snapshot.parts[failedParts[0]!].failure : null) ?? market.failure ?? sales.failure ?? build.failure ?? bill.failure ?? collect.failure ?? desks.failure
  const retryMarket = market.retry
  const retrySales = sales.retry
  const retryBuild = build.retry
  const retryBill = bill.retry
  const retryCollect = collect.retry
  const retryDesks = desks.retry
  const retry = useCallback(() => {
    retryMarket()
    retrySales()
    retryBuild()
    retryBill()
    retryCollect()
    retryDesks()
    if (!userId) return
    for (const part of failedParts) void readFunnelPart(part, { userId, hideZz })
  }, [failedParts, userId, hideZz, retryMarket, retrySales, retryBuild, retryBill, retryCollect, retryDesks])

  const view = useMemo(() => {
    const sides = funnelSides(snapshot.counts, doors, Date.now(), new Set(failedParts))
    const bands = [sides, marketSides(market.input), salesSides(sales.input), buildSides(build.input), billSides(bill.input), collectSides(collect.input), deskSides(desks.input)]
    return consoleView({ flow: desks.flow, reads: new Map(bands.flatMap((b) => [...b.reads])), wired: WIRED, ratios: sides.ratios, closed: new Map(bands.flatMap((b) => [...b.closed])) })
  }, [snapshot.counts, doors, failedParts, market.input, sales.input, build.input, bill.input, collect.input, desks.input, desks.flow])

  const keep = useCallback((next: ConsoleBandKey[]) => {
    setFolded(next)
    try {
      window.localStorage.setItem(CONSOLE_FOLDED_KEY, JSON.stringify(next))
    } catch {
      // A device that keeps nothing still folds for this visit.
    }
  }, [])

  // A hard load waits for the role before it decides (`pageGate`), as the Bridge does.
  const gate = pageGate({ loading: authLoading, user, role }, (r) => isOwnerOrDev(r))
  if (gate === 'wait') return null
  if (gate === 'away') return <Navigate to="/dashboard" replace />

  const { tiles, stuck } = view
  const readHere = readHereWords(view.lines)
  const firstPending = firstWaitingStep(view.bands)
  const jumpToWaiting = () => {
    if (!firstPending) return
    if (folded.includes(firstPending.bandKey)) keep(toggleFolded(folded, firstPending.bandKey))
    requestAnimationFrame(() => {
      const step = document.getElementById('waiting-step-' + firstPending.key)
      step?.scrollIntoView({ block: 'center' })
      step?.focus({ preventScroll: true })
    })
  }
  return (
    <div style={{ padding: '0.25rem 0 3rem' }} data-testid="console-page">
      <h1 style={{ margin: '0 0 0.15rem', fontSize: '1.25rem' }}>The Console</h1>
      <p style={{ ...small, color: 'var(--text-muted)', margin: '0 0 0.7rem' }}>The company’s chain from Prospects to Paid. Each step says what waits on a robot and what waits on a person.</p>

      <OfflineRetryPanel surface="console" failure={failure} onRetry={retry} idempotent />

      <div style={{ display: 'grid', gridTemplateColumns: phone ? '1fr' : 'repeat(3, minmax(0, 1fr))', gap: 8, marginBottom: 10 }}>
        <Tile label="Robots" edge="#6d28d9" word="var(--text-violet-700)" testId="console-tile-robots">
          <span style={tileBig}>
            <WorkedOutValue>{countSaid(tiles.robots.inLine)}</WorkedOutValue> in line
          </span>
          <span style={tileSmall}>
            <ValueSentence text={robotsTileWords(tiles.robots, todayYmd)} />
          </span>
        </Tile>
        <Tile label="People" edge="#b45309" word="var(--text-amber-700)" testId="console-tile-people">
          <span style={tileBig}>
            <WorkedOutValue>{countSaid(tiles.people.waiting)}</WorkedOutValue> waiting
          </span>
          <span style={tileSmall}>
            <ValueSentence text={peopleTileWords(tiles.people, todayYmd)} />
          </span>
          {firstPending ? (
            <button
              type="button"
              onClick={jumpToWaiting}
              style={{
                display: 'block', marginTop: 6, color: 'var(--text-link)', fontFamily: 'inherit', fontSize: '0.8125rem',
                fontWeight: 600, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer',
              }}
            >
              Go to {firstPending.name} <span aria-hidden="true">↓</span>
            </button>
          ) : null}
        </Tile>
        <Tile label="Where it is stuck" edge="#b91c1c" word="var(--text-red-700)" testId="console-tile-stuck">
          <div role="status">
            <strong style={tileBig}>{stuck.title}</strong>
            {stuck.detail ? <span style={tileSmall}>The narrowest step. <WorkedOutValue>{stuck.detail}</WorkedOutValue></span> : null}
          </div>
          <Link style={{ ...tileSmall, color: 'var(--text-link)', textDecoration: 'underline' }} to={BRIDGE_PATH}>Open the Bridge</Link>
        </Tile>
      </div>

      {readHere ? (
        <p style={{ ...small, color: 'var(--text-600)', margin: '0 0 0.5rem' }} data-testid="console-read-here">
          <ValueSentence text={readHere} />
        </p>
      ) : null}

      <ConsoleChart bands={view.bands} folded={folded} onToggle={(key) => keep(toggleFolded(folded, key))} onFoldAll={(fold) => keep(fold ? allFolded() : [])} phone={phone} todayYmd={todayYmd} />
    </div>
  )
}
