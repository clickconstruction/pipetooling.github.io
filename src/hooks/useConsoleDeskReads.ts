import { useCallback, useEffect, useMemo, useState } from 'react'
import type { StageFlow } from '../lib/bridge/stageFlow'
import { buildPctPrompt } from '../lib/bridge/pctPrompt'
import type { BillDeskRead, BuildDeskRead, CollectDeskRead, DesksInput, SalesDeskRead } from '../lib/console/consoleDesks'
import type { OnceRead } from '../lib/console/onceRead'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import type { UserRole } from './useAuth'
import { useBridgeReading } from './useBridgeReading'

const FAILED = 'A count from the Bridge’s desks could not be read.'
const NOTHING_SET: ReadonlyMap<string, number> = new Map()

/** A latch: once a band has been open its desk's read stands, so folding it away and back makes no second read. */
function useOpened(open: boolean): boolean {
  const [opened, setOpened] = useState(open)
  useEffect(() => {
    if (open) setOpened(true)
  }, [open])
  return opened
}

/** One of the reading's parts as a line reads it: failed when any read under it failed, answered once it is in. */
function partRead<T>(value: T | null, ...errors: Array<string | null>): OnceRead<T> {
  if (errors.some((e) => e != null)) return { status: 'failed' }
  return value != null ? { status: 'ok', value } : { status: 'reading' }
}

/**
 * The Console's reads for the lines the Bridge's desks work out (punch list #463, step 3, piece 4): the Bridge's
 * own reading, through the hook the Bridge itself reads by (`useBridgeReading`), so the two pages count by the same
 * code. The books and the Collect desk are read once on opening, as the Bridge reads them. The Sales, Build and
 * Bill desks each read their own rows the first time their band is open and not before. The Market desk is not
 * read. Nothing runs on a timer. A read that fails says so on its lines, and `retry` reads the books again.
 */
export function useConsoleDeskReads(input: { enabled: boolean; role: UserRole | null; userId: string | null; salesOpen: boolean; buildOpen: boolean; billOpen: boolean }): { input: DesksInput; flow: OnceRead<StageFlow>; failure: OfflineRecoveryLastError | null; retry: () => void } {
  const { enabled } = input
  const [refreshKey, setRefreshKey] = useState(0)
  const salesOpen = useOpened(input.salesOpen)
  const buildOpen = useOpened(input.buildOpen)
  const billOpen = useOpened(input.billOpen)
  // A reader who may not open the page reads nothing: the hook waits on a role and a user of its own.
  const r = useBridgeReading({ role: enabled ? input.role : null, userId: enabled ? input.userId : null, refreshKey, salesOpen, buildOpen, billOpen, marketOpen: false })

  const sales = useMemo<OnceRead<SalesDeskRead>>(() => partRead<SalesDeskRead>(r.salesDesk, r.error, r.demandError, r.salesError), [r.salesDesk, r.error, r.demandError, r.salesError])
  // The Build desk is whole only once its own reads are in: before them a waiting job still reads as stalled.
  const buildLanded = r.buildDesk != null && r.buildReads != null && r.buildReads.forKey === r.buildReadKey
  const buildTotals = buildLanded ? (r.buildDesk?.totals ?? null) : null
  const build = useMemo<OnceRead<BuildDeskRead>>(() => partRead<BuildDeskRead>(buildTotals, r.error, r.buildError, r.weeksError, r.buildReadError), [buildTotals, r.error, r.buildError, r.weeksError, r.buildReadError])
  const noPercent = useMemo<OnceRead<number>>(() => partRead(r.buildInputs ? (buildPctPrompt(r.buildInputs.openJobs, NOTHING_SET)?.greyCount ?? 0) : null, r.error, r.buildError), [r.buildInputs, r.error, r.buildError])
  const billDesk = r.billDesk?.desk ?? null
  const bill = useMemo<OnceRead<BillDeskRead>>(() => partRead<BillDeskRead>(billDesk, r.error, r.billError, r.billReadsError), [billDesk, r.error, r.billError, r.billReadsError])
  const todayYmd = r.data?.todayYmd ?? null
  const collect = useMemo<OnceRead<CollectDeskRead>>(
    () => partRead<CollectDeskRead>(r.collectDesk && todayYmd ? { cut: r.collectDesk.cut, todayYmd, brokenBills: r.collectDesk.pile.byState.broken.count } : null, r.error, r.fin.error),
    [r.collectDesk, todayYmd, r.error, r.fin.error],
  )

  // Use the same snapshot as the desks. A retry must not keep a stale red band while the books reload.
  const flow = useMemo(() => partRead(r.loading ? null : r.stageFlow, r.error), [r.loading, r.stageFlow, r.error])
  const desks = useMemo<DesksInput>(() => ({ sales, build, noPercent, bill, collect }), [sales, build, noPercent, bill, collect])
  const firstError = r.error ?? r.fin.error ?? r.demandError ?? r.salesError ?? r.buildError ?? r.weeksError ?? r.buildReadError ?? r.billError ?? r.billReadsError
  const failure = useMemo(() => (enabled && firstError ? recoveryFailureFromError(new Error(firstError), FAILED) : null), [enabled, firstError])
  const retry = useCallback(() => {
    if (firstError) setRefreshKey((k) => k + 1)
  }, [firstError])
  return { input: desks, flow, failure, retry }
}
