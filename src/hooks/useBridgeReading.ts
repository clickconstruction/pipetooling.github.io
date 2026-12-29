/**
 * The Bridge's reading (punch list #463): every read the five steps and the four desks stand on, in one hook, so
 * The Bridge and The Console read the same numbers by the same code. These lines were The Bridge's own page until
 * the move, and they moved as they were: the same reads, in the same order, with the same waits. A desk's own
 * reads wait for that desk's window (`billOpen`, `buildOpen`, `marketOpen`, `salesOpen`), and Collect's load
 * with the page. Nothing here toasts, routes or draws.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { todayYmdInAppTz } from '../utils/dateUtils'
import { supabase } from '../lib/supabase'
import { isOwnerOrDev } from '../lib/doorRoles'
import type { UserRole } from './useAuth'
import { useDashboardFinancials } from './useDashboardFinancials'
import { formatErrorMessage } from '../utils/errorHandling'
import { BRIDGE_DAYS_BACK, loadBridgeData, type BridgeData } from '../lib/bridge/loadBridgeData'
import { cashTodayFromAsOf } from '../lib/bridge/netPosition'
import type { MercuryCash } from '../lib/bridge/mercuryCash'
import { buildCashAccounts } from '../lib/bridge/cashAccounts'
import { loadBankRead } from '../lib/bridge/cashAccountsIo'
import { buildCollectDeskFrom, buildReceipts, md } from '../lib/bridge/sheetBuild'
import { loadVectorDaysInputs, type VectorDaysInputs } from '../lib/bridge/loadVectorDays'
import { vectorRangeFor } from '../lib/bridge/vectorDays'
import { buildStageFlow, withFieldPaces } from '../lib/bridge/stageFlow'
import { buildEstimateWins, type EstimateSent } from '../lib/bridge/estimateWins'
import { loadEstimatesSent } from '../lib/bridge/loadEstimateWins'
import { BID_SIZES, buildBidWins, buildMarketWorth, marketWorthInput, type BidSent } from '../lib/bridge/bidWins'
import { loadBidsSent } from '../lib/bridge/loadBidWins'
import { leftOutKey, withLeftOutJobIds, type LeftOutRule } from '../lib/bridge/leftOut'
import { loadLeftOut, loadLeftOutJobIds, type LeftOutRead } from '../lib/bridge/leftOutIo'
import { arRowInvoiceId } from '../lib/bridge/collect/collectBills'
import { loadCollectDeskReads, type CollectDeskReads } from '../lib/bridge/collect/loadCollectDesk'
import { buildBuildPace, type BuildPaceInput } from '../lib/bridge/buildPace'
import { fieldPaceByHours } from '../lib/bridge/fieldPace'
import { loadBuildPaceInputs } from '../lib/bridge/loadBuildPace'
import { billStageInput, buildBillPile, type BillPileJob } from '../lib/bridge/billPile'
import { loadBillPileJobs } from '../lib/bridge/loadBillPile'
import { useZzTestJobsHidden } from '../lib/jobs/zzTestJobSwitch'
import { loadZzTestJobIds } from '../lib/jobs/zzTestJobRows'
import { buildDemand, type DemandInput } from '../lib/bridge/demandPace'
import { loadDemandInputs } from '../lib/bridge/loadDemandPace'
import type { StageFlowInput } from '../lib/bridge/stageFlow'
import { billDeskFacts, buildBillDesk, scorecardStart, shapeBillDeskBills, shapeBillDeskJobs, type BillDeskPageInput } from '../lib/bridge/bill/billDesk'
import { loadBillDeskReads, type BillDeskReads } from '../lib/bridge/bill/loadBillDesk'
import { buildBuildDesk, type BuildDeskReads } from '../lib/bridge/build/buildDesk'
import { loadBuildDeskReads } from '../lib/bridge/build/loadBuildDesk'
import { buildWaitsIo } from '../lib/bridge/build/buildWaitsIo'
import { buildMarketDesk, marketHeader } from '../lib/bridge/market/marketDesk'
import { loadMarketDeskReads, type MarketDeskReads } from '../lib/bridge/market/loadMarketDesk'
import { buildSalesDesk } from '../lib/bridge/sales/salesDesk'
import { loadSalesDeskReads, type SalesDeskReads } from '../lib/bridge/sales/loadSalesDesk'

export type BridgeReadingInput = {
  role: UserRole | null
  userId: string | null
  /** A change reads the books and the bank again. */
  refreshKey: number
  billOpen: boolean
  buildOpen: boolean
  marketOpen: boolean
  salesOpen: boolean
  /** Called with each fresh read of the books, right after it lands. The Bridge fills its cash and floor fields here. */
  onDataRead?: (data: BridgeData) => void
}

export type BridgeReading = ReturnType<typeof useBridgeReading>

export function useBridgeReading({ role, userId, refreshKey, billOpen, buildOpen, marketOpen, salesOpen, onDataRead }: BridgeReadingInput) {
  // The newest callback, held where the read's effect finds it without reading again when the page draws.
  const onDataReadRef = useRef(onDataRead)
  onDataReadRef.current = onDataRead
  const [data, setData] = useState<BridgeData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const daysCacheRef = useRef(new Map<string, VectorDaysInputs>())
  // The top line (v2.5216): the last 13 pay weeks' sessions, the Weeks zoom's own range, through the same cache.
  const [weeksInputs, setWeeksInputs] = useState<VectorDaysInputs | null>(null)
  const [weeksError, setWeeksError] = useState<string | null>(null)
  // Cash on hand from the bank (v2.5218): Mercury's balances, read when the page loads; the typed figure is the fallback.
  const [bank, setBank] = useState<MercuryCash | null>(null)
  // Every account by its Mercury name, and the ones the owner leaves out of cash on hand (v2.6838).
  const [bankNames, setBankNames] = useState<Map<string, string>>(() => new Map())
  const [accountsOut, setAccountsOut] = useState<string[]>([])
  // A choice the save refused holds for the visit: Read again must not put the saved one back over it.
  const accountsOutUnsavedRef = useRef(false)
  const [bankError, setBankError] = useState<string | null>(null)
  const [bankLoading, setBankLoading] = useState(false)
  /** ZZ test jobs leave the Bridge's own reads, the Bill pile and the Bill desk for everyone but a dev who shows them, as on the Dashboard (v2.5834, v2.6807). */
  const hideZz = useZzTestJobsHidden(role)
  // What the Bridge leaves out (punch list #334, PR 2): a list set on the page, of developments, customers and addresses.
  // The jobs it names leave through the same ids as the ZZ test jobs, so they are left out exactly where a test job is.
  const [leftOutRead, setLeftOutRead] = useState<LeftOutRead | null>(null)
  const [leftOutRules, setLeftOutRules] = useState<LeftOutRule[] | null>(null)
  const [leftOutSaved, setLeftOutSaved] = useState(true)
  const [leftOutJobIds, setLeftOutJobIds] = useState<ReadonlySet<string> | null>(null)
  useEffect(() => {
    if (!isOwnerOrDev(role) || !userId) return
    let cancelled = false
    void (async () => {
      try {
        const read = await loadLeftOut(supabase)
        if (cancelled) return
        setLeftOutRead(read)
        setLeftOutRules(read.rules)
        setLeftOutSaved(!read.isDefault)
      } catch {
        // A list that cannot be read leaves nothing out, and the page still loads.
        if (!cancelled) setLeftOutRules([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [role, userId])
  useEffect(() => {
    if (!leftOutRules) return
    let cancelled = false
    void (async () => {
      try {
        const ids = await loadLeftOutJobIds(supabase, leftOutRules)
        if (!cancelled) setLeftOutJobIds(ids)
      } catch {
        if (!cancelled) setLeftOutJobIds(new Set())
      }
    })()
    return () => {
      cancelled = true
    }
  }, [leftOutRules])
  const fin = useDashboardFinancials(isOwnerOrDev(role) && leftOutJobIds != null, refreshKey, role, userId, leftOutJobIds, todayYmdInAppTz())
  /** The ids every Bridge read takes (v2.6813): the ZZ test jobs while they are hidden, and the jobs of whatever the Bridge leaves out. Null keeps every job. */
  const readZzTestJobIds = useCallback(async (): Promise<ReadonlySet<string> | null> => {
    const zz = hideZz ? await loadZzTestJobIds(userId) : null
    return withLeftOutJobIds(zz, leftOutJobIds)
  }, [hideZz, userId, leftOutJobIds])
  /**
   * The viewer's ZZ switch alone, for the won rates. There a set stands for the switch, and a bid on something left
   * out leaves by the list's own rules, so a dev who shows ZZ bids keeps them when the list names something else.
   */
  const readZzSwitchIds = useCallback((): Promise<ReadonlySet<string> | null> => (hideZz ? loadZzTestJobIds(userId) : Promise.resolve(null)), [hideZz, userId])
  const zzKey = `${hideZz ? 'hide' : 'show'}:${leftOutRules ? leftOutKey(leftOutRules) : ''}`
  useEffect(() => {
    // The left-out list is read first, so the page is read once, without the jobs it names.
    if (!isOwnerOrDev(role) || !userId || leftOutJobIds == null) return
    let cancelled = false
    setLoading(true)
    setError(null)
    void (async () => {
      try {
        const zzTestJobIds = await readZzTestJobIds()
        if (cancelled) return
        const d = await loadBridgeData(supabase, { zzTestJobIds })
        if (cancelled) return
        daysCacheRef.current.clear()
        setData(d)
        onDataReadRef.current?.(d)
      } catch (e) {
        if (!cancelled) setError(formatErrorMessage(e))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [role, userId, refreshKey, leftOutJobIds, readZzTestJobIds])

  useEffect(() => {
    if (!isOwnerOrDev(role) || !userId) return
    let cancelled = false
    setBankLoading(true)
    setBankError(null)
    void (async () => {
      try {
        const b = await loadBankRead(supabase)
        if (!cancelled) {
          setBank(b.cash)
          setBankNames(b.names)
          if (!accountsOutUnsavedRef.current) setAccountsOut(b.out)
        }
      } catch (e) {
        if (!cancelled) {
          setBank(null)
          setBankError(formatErrorMessage(e))
        }
      } finally {
        if (!cancelled) setBankLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [role, userId, refreshKey])
  const typedRolled = useMemo(() => {
    if (!data?.cashSetting) return null
    return cashTodayFromAsOf({ cashAsOfUsd: data.cashSetting.usd, asOfYmd: data.cashSetting.asOfYmd, todayYmd: data.todayYmd, bankFlowByDay: data.bankFlowByDay })
  }, [data])
  // Cash on hand is the accounts switched on; `bank` stays the whole bank for the lines that compare it with the ledger.
  const cashAccounts = useMemo(() => (bank ? buildCashAccounts({ bank, names: bankNames, out: accountsOut }) : null), [bank, bankNames, accountsOut])
  const cashToday = useMemo(() => (cashAccounts ? cashAccounts.countedUsd : typedRolled), [cashAccounts, typedRolled])
  const [collectReads, setCollectReads] = useState<{ forKey: string; reads: CollectDeskReads } | null>(null)
  const collectReadKey = fin.data ? `${fin.data.ar.count}:${fin.data.ar.total}:${fin.data.arCollections.count}` : ''
  useEffect(() => {
    // Since v2.5856 the reads load with the page: the Collect card's weeks read the pile kernel too.
    if (!fin.data || !data) return
    if (collectReads && collectReads.forKey === collectReadKey) return
    let cancelled = false
    const items = [...fin.data.ar.items, ...fin.data.arCollections.items]
    const key = collectReadKey
    void (async () => {
      try {
        const reads = await loadCollectDeskReads(supabase, { jobIds: items.map((i) => i.jobId).filter((id): id is string => !!id), invoiceIds: items.map((i) => arRowInvoiceId(i.key)).filter((id): id is string => !!id), canReadTouches: isOwnerOrDev(role) })
        if (!cancelled) setCollectReads({ forKey: key, reads })
      } catch {
        if (!cancelled) setCollectReads({ forKey: key, reads: { payAppJobIds: new Set(), gcPayerIds: new Set(), sentByInvoice: new Map(), touches: null } })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [fin.data, data, role, collectReads, collectReadKey])
  const collectDesk = useMemo(() => (collectReads && collectReads.forKey === collectReadKey ? buildCollectDeskFrom(fin.data, data as BridgeData, collectReads.reads) : null), [fin.data, data, collectReads, collectReadKey])
  // Receipts and the doubtful: the sheet kernel's read (v2.5881), the page's own until then.
  const { receipts, doubtful } = useMemo(() => (data ? buildReceipts({ data, fin: fin.data, collectDesk }) : { receipts: [], doubtful: [] }), [data, fin.data, collectDesk])
  // Build by percent (link PR 3): the open jobs, the percent points and the jobs created, loaded once the Bridge data is in.
  const [buildInputs, setBuildInputs] = useState<BuildPaceInput | null>(null)
  const [buildError, setBuildError] = useState<string | null>(null)
  useEffect(() => {
    if (!data) return
    let cancelled = false
    setBuildInputs(null)
    setBuildError(null)
    void (async () => {
      try {
        const zzTestJobIds = await readZzTestJobIds()
        if (cancelled) return
        const v = await loadBuildPaceInputs(supabase, { windowStart: data.windowStart, todayYmd: data.todayYmd, officeJobLedgerId: data.officeJobLedgerId, zzTestJobIds })
        if (!cancelled) setBuildInputs(v)
      } catch (e) {
        if (!cancelled) setBuildError(formatErrorMessage(e))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [data, readZzTestJobIds])
  const buildPace = useMemo(() => (buildInputs ? buildBuildPace(buildInputs) : null), [buildInputs])
  // The Bill pile (v2.5834): finished work less what is billed on the working and ready-to-bill jobs, read with Build's percent points.
  const [billJobs, setBillJobs] = useState<BillPileJob[] | null>(null)
  const [billError, setBillError] = useState<string | null>(null)
  useEffect(() => {
    if (!data) return
    let cancelled = false
    setBillJobs(null)
    setBillError(null)
    void (async () => {
      try {
        const zzTestJobIds = await readZzTestJobIds()
        if (cancelled) return
        const v = await loadBillPileJobs(supabase, { officeJobLedgerId: data.officeJobLedgerId, zzTestJobIds })
        if (!cancelled) setBillJobs(v)
      } catch (e) {
        if (!cancelled) setBillError(formatErrorMessage(e))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [data, readZzTestJobIds])
  const billPile = useMemo(() => (billJobs && data ? buildBillPile({ jobs: billJobs, points: buildInputs?.points ?? [], todayYmd: data.todayYmd }) : null), [billJobs, buildInputs, data])
  // Market and Sales (link PR 4): the bids and estimates over the window and the awaiting span.
  const [demandInputs, setDemandInputs] = useState<DemandInput | null>(null)
  const [demandError, setDemandError] = useState<string | null>(null)
  useEffect(() => {
    if (!data) return
    let cancelled = false
    setDemandInputs(null)
    setDemandError(null)
    void (async () => {
      try {
        const zzTestJobIds = await readZzTestJobIds()
        if (cancelled) return
        const v = await loadDemandInputs(supabase, { windowStart: data.windowStart, todayYmd: data.todayYmd, zzTestJobIds, hideZzEstimates: hideZz })
        if (!cancelled) setDemandInputs(v)
      } catch (e) {
        if (!cancelled) setDemandError(formatErrorMessage(e))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [data, readZzTestJobIds, hideZz])
  const demand = useMemo(() => (demandInputs ? buildDemand(demandInputs) : null), [demandInputs])
  // Estimates through their won rate (punch list #318): every estimate ever sent, read once the page's data is in.
  // A read that fails leaves the line off the pipe; nothing else on the page waits on it.
  const [estimatesSent, setEstimatesSent] = useState<EstimateSent[] | null>(null)
  useEffect(() => {
    if (!data) return
    let cancelled = false
    void (async () => {
      try {
        // The viewer's ZZ switch, read the way the bids read it: a set leaves the ZZ test estimates out (punch list #334, PR 3).
        const zzTestJobIds = await readZzSwitchIds()
        if (cancelled) return
        const v = await loadEstimatesSent(supabase, { leftOut: leftOutRules ?? [], zzTestJobIds })
        if (!cancelled) setEstimatesSent(v)
      } catch {
        if (!cancelled) setEstimatesSent(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [data, leftOutRules, readZzSwitchIds])
  const estimateWins = useMemo(() => (data && estimatesSent ? buildEstimateWins({ todayYmd: data.todayYmd, windowStart: data.windowStart, estimates: estimatesSent }) : null), [data, estimatesSent])

  // Bids through theirs, the same way: every bid ever sent and the jobs made from them.
  const [bidsSent, setBidsSent] = useState<BidSent[] | null>(null)
  useEffect(() => {
    if (!data) return
    let cancelled = false
    void (async () => {
      try {
        const zzTestJobIds = await readZzSwitchIds()
        if (cancelled) return
        const v = await loadBidsSent(supabase, { zzTestJobIds, leftOut: leftOutRules ?? [] })
        if (!cancelled) setBidsSent(v)
      } catch {
        if (!cancelled) setBidsSent(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [data, readZzSwitchIds, leftOutRules])
  const bidWins = useMemo(() => (data && bidsSent ? buildBidWins({ todayYmd: data.todayYmd, windowStart: data.windowStart, bids: bidsSent }) : null), [data, bidsSent])
  // What Market is worth: both kinds of ask, each through its own won rate. It waits for both reads, so the pipe is sized once.
  const marketWorth = useMemo(() => (bidWins && estimateWins ? buildMarketWorth(bidWins, estimateWins) : null), [bidWins, estimateWins])
  // The Bill desk (punch list #192, v2.5930): the leaks, the fast lane and the scorecard, read once when the window first opens.
  // The kernel memo sits after the stage flow below, since its facts read the Bill card's paces and weeks.
  const [billReads, setBillReads] = useState<{ forKey: string; reads: BillDeskReads } | null>(null)
  const [billReadsError, setBillReadsError] = useState<string | null>(null)
  const billReadKey = data && billPile ? `${data.todayYmd}:${billPile.items.length}:${Math.round(billPile.knownUsd)}:${zzKey}` : ''
  useEffect(() => {
    if (!billOpen || !data || !billPile) return
    if (billReads && billReads.forKey === billReadKey) return
    let cancelled = false
    const key = billReadKey
    setBillReadsError(null)
    void (async () => {
      try {
        const zzTestJobIds = await readZzTestJobIds()
        if (cancelled) return
        const reads = await loadBillDeskReads(supabase, { sinceYmd: scorecardStart(data.todayYmd), pileJobIds: billPile.items.map((i) => i.id), zzTestJobIds })
        if (!cancelled) setBillReads({ forKey: key, reads })
      } catch (e) {
        if (!cancelled) setBillReadsError(formatErrorMessage(e))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [billOpen, data, billPile, billReads, billReadKey, readZzTestJobIds])
  // The Build desk (punch list #192, v2.5929): hours in against work out per open job. The Schedule's blocks and the jobs' lifetime hours are read on the first open; the kernel runs below, once the stage flow is in.
  const [buildReads, setBuildReads] = useState<{ forKey: string; reads: BuildDeskReads } | null>(null)
  const [buildReadError, setBuildReadError] = useState<string | null>(null)
  const buildReadKey = buildInputs && data ? `${data.todayYmd}:${buildInputs.openJobs.map((j) => j.id).join(',')}` : ''
  useEffect(() => {
    if (!buildOpen || !buildInputs || !data) return
    if (buildReads && buildReads.forKey === buildReadKey) return
    let cancelled = false
    const key = buildReadKey
    setBuildReadError(null)
    void (async () => {
      try {
        const reads = await loadBuildDeskReads(supabase, { jobIds: buildInputs.openJobs.map((j) => j.id), todayYmd: data.todayYmd })
        if (!cancelled) setBuildReads({ forKey: key, reads })
      } catch (e) {
        if (!cancelled) {
          setBuildReadError(formatErrorMessage(e))
          setBuildReads({ forKey: key, reads: { blocks: [], names: new Map(), lifetimeHours: new Map() } })
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [buildOpen, buildInputs, data, buildReads, buildReadKey])
  // A wait was marked or lifted on the desk (v2.8723): the waits alone are read again and patched into the reads, so the Schedule's chips stay drawn.
  const reloadBuildWaits = useCallback(() => {
    void (async () => {
      const waits = await buildWaitsIo.loadOpen()
      setBuildReads((r) => (r ? { ...r, reads: { blocks: r.reads.blocks, names: r.reads.names, lifetimeHours: r.reads.lifetimeHours, ...(waits ? { waits } : {}) } } : r))
    })()
  }, [])
  // The Market desk (punch list #192, v2.5931): the intake over the relationship book, read on the first open.
  const [marketReads, setMarketReads] = useState<{ forKey: string; reads: MarketDeskReads } | null>(null)
  const [marketError, setMarketError] = useState<string | null>(null)
  const marketReadKey = data ? `${data.todayYmd}:${demand?.market.bidsInvited ?? 0}:${demand?.market.estimatesRequested ?? 0}:${zzKey}` : ''
  useEffect(() => {
    if (!marketOpen || !data) return
    if (marketReads && marketReads.forKey === marketReadKey) return
    let cancelled = false
    const key = marketReadKey
    setMarketError(null)
    void (async () => {
      try {
        const zzTestJobIds = await readZzTestJobIds()
        if (cancelled) return
        const reads = await loadMarketDeskReads(supabase, { todayYmd: data.todayYmd, zzTestJobIds, hideZzEstimates: hideZz })
        if (!cancelled) setMarketReads({ forKey: key, reads })
      } catch (e) {
        if (!cancelled) setMarketError(formatErrorMessage(e))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [marketOpen, data, marketReads, marketReadKey, readZzTestJobIds, hideZz])
  // The Sales desk (punch list #192, v2.5932): the pile in expected dollars, read when the window first opens.
  const [salesReads, setSalesReads] = useState<{ forKey: string; reads: SalesDeskReads } | null>(null)
  const [salesError, setSalesError] = useState<string | null>(null)
  const salesReadKey = data && demand ? `${data.todayYmd}:${demand.sales.awaiting.bids}:${demand.sales.awaiting.bidsUsd}:${demand.sales.awaiting.estimates}:${demand.sales.awaiting.estimatesUsd}:${zzKey}` : ''
  useEffect(() => {
    if (!salesOpen || !data || !demand) return
    if (salesReads && salesReads.forKey === salesReadKey) return
    let cancelled = false
    const key = salesReadKey
    setSalesError(null)
    void (async () => {
      try {
        const zzTestJobIds = await readZzTestJobIds()
        if (cancelled) return
        const reads = await loadSalesDeskReads(supabase, { todayYmd: data.todayYmd, zzTestJobIds, hideZzEstimates: hideZz })
        if (!cancelled) setSalesReads({ forKey: key, reads })
      } catch (e) {
        if (!cancelled) setSalesError(formatErrorMessage(e))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [salesOpen, data, demand, salesReads, salesReadKey, readZzTestJobIds, hideZz])
  const salesDesk = useMemo(() => {
    if (!data || !demand || !salesReads || salesReads.forKey !== salesReadKey) return null
    // An asker with few marked bids is read at the won rate for bids the size of each ask, and the estimates at their own won rate (punch list #318).
    const bidSizeRates = bidWins ? BID_SIZES.map((size, i) => ({ underUsd: size.underUsd, rate: bidWins.sizes[i]?.usedRate ?? null })) : null
    return buildSalesDesk({ ...salesReads.reads, todayYmd: data.todayYmd, fallbackRate: bidWins?.coefficient ?? null, bidSizeRates, estimateShare: estimateWins?.coefficient ?? null })
  }, [data, demand, salesReads, salesReadKey, bidWins, estimateWins])
  // The top line's weeks (the eight-week grid on recorded and approved time), read here because the stage cards take the field's pace from it.
  const weeksRange = useMemo(() => (data ? vectorRangeFor('weeks', data.todayYmd) : null), [data])
  useEffect(() => {
    if (!data || !weeksRange) return
    const key = `${weeksRange.start}:${weeksRange.end}:${zzKey}`
    const cached = daysCacheRef.current.get(key)
    if (cached) {
      setWeeksInputs(cached)
      setWeeksError(null)
      return
    }
    let cancelled = false
    setWeeksInputs(null)
    setWeeksError(null)
    void (async () => {
      try {
        const zzTestJobIds = await readZzTestJobIds()
        if (cancelled) return
        const v = await loadVectorDaysInputs(supabase, { start: weeksRange.start, end: weeksRange.end, todayYmd: data.todayYmd, officeJobLedgerId: data.officeJobLedgerId, zzTestJobIds })
        if (cancelled) return
        daysCacheRef.current.set(key, v)
        setWeeksInputs(v)
      } catch (e) {
        if (!cancelled) setWeeksError(formatErrorMessage(e))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [data, weeksRange, zzKey, readZzTestJobIds])
  // The field's pace by hours (follow-up A): earned per week on recorded time, the way the top line reads it; approved-only reads low while hours wait.
  const fieldPace = useMemo(() => (data && weeksInputs ? fieldPaceByHours({ sessions: weeksInputs.sessions, ratePerHourByJob: weeksInputs.ratePerHourByJob, approvedRatePerHourByJob: weeksInputs.approvedRatePerHourByJob, windowStart: data.windowStart, todayYmd: data.todayYmd, weeks: BRIDGE_DAYS_BACK / 7 }) : null), [data, weeksInputs])
  // The weakest link (link PR 1): Bill and Collect from what the page already reads — the piles from the finance hook, the paces from the window's flows by day.
  const stageInput = useMemo<StageFlowInput | null>(() => {
    if (!data) return null
    const weeks = BRIDGE_DAYS_BACK / 7
    const sumWindow = (m: Map<string, number>): number => {
      let s = 0
      for (const [ymd, usd] of m) if (ymd >= data.windowStart && ymd <= data.todayYmd) s += usd
      return s
    }
    const billedPerWeek = sumWindow(data.invoicesSentByDay) / weeks
    const paidPerWeek = sumWindow(data.paymentsReceivedByDay) / weeks
    const lateCount = receipts.filter((r) => r.basis === 'late').length + doubtful.length
    // Build's pace is the larger of built-by-percent and earned-by-hours; Bill's in-rate is what the field earned on recorded time.
    const build = buildPace ? withFieldPaces(buildPace.stageInput, fieldPace?.earnedPerWeekUsd ?? null) : null
    const finishedPerWeek = fieldPace?.earnedPerWeekUsd ?? data.totals.earnedUsd / weeks
    return {
      // Market reads at what the asks are worth at the won rates (punch list #318), once both are read.
      market: demand ? { ...demand.market, worth: marketWorthInput(marketWorth, bidWins, estimateWins) } : null,
      sales: demand ? { ...demand.sales, soldPerWeekUsd: buildPace?.soldPerWeekUsd ?? null } : null,
      fieldPerWeekUsd: build?.outPerWeekUsd ?? null,
      bill: billPile ? billStageInput(billPile, finishedPerWeek, billedPerWeek) : null,
      // v2.5856: Collect's weeks read the bills past their day by each payer's own pace (the Collect desk's pile); what is not yet due is grey. The Dashboard's AR total stands in until the pile is read.
      collect: collectDesk
        ? { pileUsd: collectDesk.pile.byState.late.usd + collectDesk.pile.byState.broken.usd + collectDesk.pile.byState.doubtful.usd, notDueUsd: collectDesk.pile.byState.notdue.usd + collectDesk.pile.byState.promised.usd, pileCount: collectDesk.pile.pastDueCount, inPerWeekUsd: billedPerWeek, outPerWeekUsd: paidPerWeek, lateCount: collectDesk.pile.pastDueCount }
        : fin.data
          ? { pileUsd: fin.data.ar.total, pileCount: fin.data.ar.count, inPerWeekUsd: billedPerWeek, outPerWeekUsd: paidPerWeek, lateCount }
          : null,
      build,
      // No call holds a step for the week (punch list #334, PR 7): the red follows today's reading.
      heldLinkId: null,
      // "reading…" on Market and Sales while their loader is in flight; the error line below the cards is the failure state.
      demandLoading: !demand && !demandError,
    }
  }, [data, fin.data, receipts, doubtful, buildPace, demand, demandError, fieldPace, billPile, collectDesk, marketWorth, bidWins, estimateWins])
  const stageFlow = useMemo(() => (stageInput ? buildStageFlow(stageInput) : null), [stageInput])
  // The Bill desk's kernel (v2.5930): the facts the page knows at once, and the rows once the desk's own reads land.
  const billDesk = useMemo(() => {
    if (!billOpen || !data || !billPile || !billJobs || !stageInput?.bill) return null
    const weeks = BRIDGE_DAYS_BACK / 7
    const sumWindow = (m: Map<string, number>): number => {
      let s = 0
      for (const [ymd, usd] of m) if (ymd >= data.windowStart && ymd <= data.todayYmd) s += usd
      return s
    }
    const page: BillDeskPageInput = {
      todayYmd: data.todayYmd,
      windowStart: data.windowStart,
      pile: { knownUsd: billPile.knownUsd, readyUsd: billPile.items.filter((i) => i.source === 'ready').reduce((s, i) => s + i.usd, 0) },
      pace: { inPerWeekUsd: stageInput.bill.inPerWeekUsd, outPerWeekUsd: stageInput.bill.outPerWeekUsd, weeks: stageFlow?.stages.find((s) => s.id === 'bill')?.weeks ?? null, windowWeeks: weeks },
      flows: { billedUsd: sumWindow(data.invoicesSentByDay), paidUsd: sumWindow(data.paymentsReceivedByDay), arTotalUsd: fin.data?.ar.total ?? null },
      companyPaceDays: data.paySpeeds?.company?.medianDays ?? null,
      cashTodayUsd: cashToday ?? null,
    }
    const facts = billDeskFacts(page)
    if (!billReads || billReads.forKey !== billReadKey) return { facts, desk: null }
    const r = billReads.reads
    const jobs = shapeBillDeskJobs({ pile: billPile, jobs: billJobs, points: buildInputs?.points ?? [], sessions: weeksInputs?.sessions ?? [], labels: r.labels, readyDaysByJob: r.readyDaysByJob, invoices: r.invoices, windowStart: data.windowStart, todayYmd: data.todayYmd })
    const bills = shapeBillDeskBills({ invoices: r.invoices, labels: r.labels, readyDaysByJob: r.readyDaysByJob, todayYmd: data.todayYmd })
    return { facts, desk: buildBillDesk({ ...page, jobs, bills, dayLabel: md }) }
  }, [billOpen, data, billPile, billJobs, stageInput, stageFlow, fin.data, billReads, billReadKey, buildInputs, weeksInputs, cashToday])
  // The Build desk's reading (v2.5929): the kernel over the page's Build reads, the top line's 13 weeks of sessions, the card's paces and the desk's own reads.
  const buildDesk = useMemo(() => {
    if (!buildInputs || !weeksInputs || !weeksRange || !data) return null
    const reads = buildReads && buildReads.forKey === buildReadKey ? buildReads.reads : null
    const spanWeeks = Math.max(1, Math.round((Date.parse(`${weeksRange.end}T00:00:00Z`) - Date.parse(`${weeksRange.start}T00:00:00Z`) + 86_400_000) / (7 * 86_400_000)))
    const b = stageInput?.build
    return buildBuildDesk({ openJobs: buildInputs.openJobs, points: buildInputs.points, sessions: weeksInputs.sessions, spanWeeks, todayYmd: data.todayYmd, reads, paces: b?.paces ?? null, outPerWeekUsd: b?.outPerWeekUsd ?? null, weeks: stageFlow?.stages.find((s) => s.id === 'build')?.weeks ?? null })
  }, [buildInputs, weeksInputs, weeksRange, data, buildReads, buildReadKey, stageInput, stageFlow])
  // The Market desk's kernel and header (v2.5931) sit after the stage input because they read the field's pace from it.
  const marketHeaderNow = useMemo(() => (demand ? marketHeader({ askedPerWeekUsd: (demand.market.bidsInvitedUsd + demand.market.estimatesRequestedUsd) / Math.max(1, demand.market.weeks), winShare: null, fieldPerWeekUsd: stageInput?.fieldPerWeekUsd ?? null }) : null), [demand, stageInput])
  const marketDesk = useMemo(() => {
    if (!data || !marketReads || marketReads.forKey !== marketReadKey) return null
    const r = marketReads.reads
    return buildMarketDesk({ todayYmd: data.todayYmd, windowStart: data.windowStart, bids: r.bids, estimates: r.estimates, gcNames: r.gcNames, firstBidYmdByGc: r.firstBidYmdByGc, lifetimeByGc: r.lifetimeByGc, winShare: null, fieldPerWeekUsd: stageInput?.fieldPerWeekUsd ?? null, dayLabel: md })
  }, [data, marketReads, marketReadKey, stageInput])

  return {
    daysCacheRef, accountsOutUnsavedRef, hideZz, fin, readZzTestJobIds, zzKey, typedRolled, cashAccounts, cashToday, collectDesk, buildPace,
    billPile, demand, estimateWins, bidWins, marketWorth, buildReadKey, reloadBuildWaits, salesDesk, weeksRange, fieldPace, stageInput, stageFlow,
    billDesk, buildDesk, marketHeaderNow, marketDesk, data, setData, error, setError, loading, weeksInputs, weeksError, bank, accountsOut,
    setAccountsOut, bankError, bankLoading, leftOutRead, leftOutRules, setLeftOutRules, leftOutSaved, setLeftOutSaved, leftOutJobIds,
    setCollectReads, buildInputs, setBuildInputs, buildError, billError, demandError, estimatesSent, bidsSent, billReadsError, buildReads,
    buildReadError, marketError, salesError, receipts, doubtful,
  }
}
