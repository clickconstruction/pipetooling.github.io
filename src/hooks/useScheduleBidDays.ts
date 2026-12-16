import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLedgerPrefixMap } from '../contexts/LedgerDisplayPrefixContext'
import { formatBidLedgerNumberLabel, resolveBidLedgerPrefix } from '../lib/ledgerDisplayPrefixes'
import { buildScheduleBidDays, scheduleBlockBidDay, type ScheduleBidDay, type ScheduleBidDayRow } from '../lib/schedule/scheduleBidDays'
import { loadScheduleBidDays } from '../lib/schedule/scheduleBidDaysIo'
import { useOverheadOfficeJobId } from './useOverheadOfficeJobId'

/** What a block hands in to ask whether it reads as bids. */
export type ScheduleBidDayAsk = { userId: string | null | undefined; workDate: string | null | undefined; jobId: string | null | undefined }
export type ScheduleBidDayOf = (block: ScheduleBidDayAsk) => ScheduleBidDay | null

/**
 * The bids of the days on a schedule screen (punch list #469, step 6): one read for the days shown, never one a
 * block, and the office job's id once. It answers, for a block, the day's entry when the block sits on the office
 * job and the person kept a list that day, else null and the block reads as its job. A failed read answers null for
 * every block, so the screen reads as it did.
 */
export function useScheduleBidDays(
  fromYmd: string,
  toYmd: string,
  enabled: boolean,
  load: (fromYmd: string, toYmd: string) => Promise<ScheduleBidDayRow[]> = loadScheduleBidDays,
): ScheduleBidDayOf {
  const officeJobId = useOverheadOfficeJobId(enabled)
  const prefixMap = useLedgerPrefixMap()
  const [loaded, setLoaded] = useState<{ key: string; rows: ScheduleBidDayRow[] } | null>(null)
  const key = enabled && officeJobId && fromYmd && toYmd ? `${fromYmd}|${toYmd}` : ''

  useEffect(() => {
    if (!key) return
    let stale = false
    load(fromYmd, toYmd).then(
      (rows) => { if (!stale) setLoaded({ key, rows }) },
      () => { if (!stale) setLoaded({ key, rows: [] }) },
    )
    return () => { stale = true }
  }, [key, fromYmd, toYmd, load])

  const days = useMemo(
    () =>
      buildScheduleBidDays(loaded && loaded.key === key ? loaded.rows : [], (serviceTypeId, bidNumber) =>
        formatBidLedgerNumberLabel(resolveBidLedgerPrefix(serviceTypeId, prefixMap), bidNumber),
      ),
    [loaded, key, prefixMap],
  )
  return useCallback((block: ScheduleBidDayAsk) => scheduleBlockBidDay(days, block, officeJobId), [days, officeJobId])
}
