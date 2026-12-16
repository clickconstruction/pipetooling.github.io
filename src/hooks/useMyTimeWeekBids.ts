import { useEffect, useMemo, useState } from 'react'
import { loadJobsOpenedFromBids } from '../lib/bids/bidJobsOpenedIo'
import { bidBoardJobLinkLabel } from '../lib/bids/bidBoardJobLinks'
import { fetchBidLabelNames, fetchKeptBidDays, type BidDayBidNameRow, type BidDayKeptDbRow } from '../lib/clock/bidDayLabelsIo'
import { weekOfficeRowBids, type WeekKeptRow, type WeekOfficeRowBids } from '../lib/dashboard/myTimeWeekBids'
import { formatBidLedgerNumberLabel, formatBidLedgerShortLine, resolveBidLedgerPrefix, type LedgerPrefixMap } from '../lib/ledgerDisplayPrefixes'
import { fetchOverheadOfficeJobLedgerIdFromAppSettings } from '../lib/overheadOfficeJobSettings'

type Week = { start: string; end: string }
type Loaded = { key: string; officeJobId: string; rows: BidDayKeptDbRow[]; names: BidDayBidNameRow[]; jobs: Map<string, string> }

export type MyTimeWeekBids = {
  /** The office job's row of the week that starts on this day, reading as its bids, or null to leave it as the job. */
  rowOf: (weekStart: string) => WeekOfficeRowBids | null
  /** The bids of these weeks as an old clock out's list named them, to leave that list out of a note. */
  listNames: string[]
}

const NONE: MyTimeWeekBids = { rowOf: () => null, listNames: [] }

/**
 * The kept lists behind My time's week rows (punch list #469). One read of the office job's id, then, only when a
 * session of these weeks sits on it, one read of the person's kept rows for the weeks and the names of their bids.
 * The rule is `lib/dashboard/myTimeWeekBids.ts`. A read that fails leaves every row as its job.
 */
export function useMyTimeWeekBids(opts: {
  enabled: boolean
  userId: string
  sessions: ReadonlyArray<{ work_date: string; job_ledger_id: string | null }> | null
  /** The weeks whose rows are drawn: this week and last week. */
  weeks: readonly Week[]
  prefixMap: LedgerPrefixMap
}): MyTimeWeekBids {
  const { enabled, userId, sessions, weeks, prefixMap } = opts
  const from = weeks.reduce((min, w) => (min === '' || w.start < min ? w.start : min), '')
  const to = weeks.reduce((max, w) => (w.end > max ? w.end : max), '')
  const onAJob = useMemo(() => !!sessions?.some((s) => s.job_ledger_id && s.work_date >= from && s.work_date <= to), [sessions, from, to])

  /** undefined until read; null when the company has no office job set. */
  const [officeJobId, setOfficeJobId] = useState<string | null | undefined>(undefined)
  const needsOffice = enabled && onAJob && officeJobId === undefined
  useEffect(() => {
    if (!needsOffice) return
    let stale = false
    void fetchOverheadOfficeJobLedgerIdFromAppSettings()
      .then((id) => {
        if (!stale) setOfficeJobId(id ?? null)
      })
      .catch(() => {
        if (!stale) setOfficeJobId(null)
      })
    return () => {
      stale = true
    }
  }, [needsOffice])

  const onOffice = useMemo(
    () => !!officeJobId && !!sessions?.some((s) => s.job_ledger_id === officeJobId && s.work_date >= from && s.work_date <= to),
    [sessions, officeJobId, from, to],
  )
  const key = enabled && onOffice && officeJobId && from && to ? `${userId}|${officeJobId}|${from}|${to}` : ''
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  useEffect(() => {
    if (!key || !officeJobId) return
    let stale = false
    void (async () => {
      try {
        const rows = await fetchKeptBidDays([userId], from, to)
        if (stale) return
        if (rows.length === 0) {
          setLoaded({ key, officeJobId, rows, names: [], jobs: new Map() })
          return
        }
        const bidIds = [...new Set(rows.map((r) => r.bid_id))]
        const [names, opened] = await Promise.all([fetchBidLabelNames(bidIds), loadJobsOpenedFromBids(bidIds).catch(() => [])])
        if (stale) return
        const jobs = new Map<string, string>()
        // Newest first: a bid that opened two jobs shows the newest.
        for (const j of opened) if (!jobs.has(j.bidId)) jobs.set(j.bidId, bidBoardJobLinkLabel(j.hcpNumber))
        setLoaded({ key, officeJobId, rows, names, jobs })
      } catch {
        /* no labels: every row reads as its job, as it always has */
      }
    })()
    return () => {
      stale = true
    }
  }, [key, officeJobId, userId, from, to])

  return useMemo(() => {
    if (!loaded || loaded.key !== key || loaded.rows.length === 0 || !sessions) return NONE
    const nameRow = new Map(loaded.names.map((b) => [b.id, b]))
    const nameOf = (bidId: string) => {
      const b = nameRow.get(bidId)
      if (!b) return { number: 'A bid', name: 'you cannot open', jobLabel: loaded.jobs.get(bidId) ?? null }
      return {
        number: formatBidLedgerNumberLabel(resolveBidLedgerPrefix(b.service_type_id, prefixMap), b.bid_number),
        name: (b.project_name ?? '').trim() || '—',
        jobLabel: loaded.jobs.get(bidId) ?? null,
      }
    }
    const kept: WeekKeptRow[] = loaded.rows.map((r) => ({
      workDate: r.work_date,
      bidId: r.bid_id,
      state: r.state === 'off' ? 'off' : 'kept',
      source: r.source === 'person' ? 'person' : 'app',
      seenSeconds: r.seen_seconds,
      tabs: r.tabs ?? [],
      changes: r.changes ?? 0,
    }))
    const byWeek = new Map<string, WeekOfficeRowBids | null>()
    for (const w of weeks) byWeek.set(w.start, weekOfficeRowBids({ officeJobId: loaded.officeJobId, sessions, kept, weekStart: w.start, weekEnd: w.end, nameOf }))
    const listNames = loaded.names.map((b) => formatBidLedgerShortLine(prefixMap, b.service_type_id, b.bid_number, b.project_name))
    return { rowOf: (weekStart: string) => byWeek.get(weekStart) ?? null, listNames }
  }, [loaded, key, sessions, weeks, prefixMap])
}
