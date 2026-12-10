import { useEffect, useState } from 'react'
import type { TradeRecord } from '../lib/gc/schedule/likelyFinish'
import { fetchTradeRecord } from '../lib/gc/tradeRecordIo'

const NONE: TradeRecord[] = []

/**
 * Each company's weeks on the jobs we have finished, read once for the page (punch list #505, PR 3): what a likely
 * finish reads beside the job's own weeks.
 *
 * A read that fails is read as no record. The range then stands on the job's own weeks, which is what it read
 * before the record was built, so no error is drawn for it.
 */
export function useTradeRecord(on: boolean): TradeRecord[] {
  const [record, setRecord] = useState<TradeRecord[]>(NONE)
  useEffect(() => {
    if (!on) return
    let alive = true
    fetchTradeRecord().then(
      (rows) => {
        if (alive) setRecord(rows)
      },
      () => {
        if (alive) setRecord(NONE)
      },
    )
    return () => {
      alive = false
    }
  }, [on])
  return on ? record : NONE
}
