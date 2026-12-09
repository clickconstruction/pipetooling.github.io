import { useEffect, useMemo, useState } from 'react'
import { gcDeskChangeOrderLines, type GcDeskChangeOrderLine, type GcDeskSeat } from '../lib/changeOrders/gcDeskChangeOrders'
import { readGcDeskChangeOrders, type GcDeskChangeOrdersRead } from '../lib/changeOrders/gcDeskChangeOrdersIo'

/**
 * The GC desk's change orders on one job (punch list #491, PR 6), for the job window. Read once for a reader on
 * the GC office team, and never for anyone else: a job that no GC project bills answers with none. The read is
 * soft, so a failure leaves the window whole and hands back its reason.
 */
export function useJobGcDeskChangeOrders(jobId: string | null, seat: GcDeskSeat | null): { lines: GcDeskChangeOrderLine[]; error: string | null } {
  const [read, setRead] = useState<{ jobId: string; seat: GcDeskSeat; got: GcDeskChangeOrdersRead } | null>(null)

  useEffect(() => {
    if (!jobId || !seat) {
      setRead(null)
      return
    }
    let live = true
    void readGcDeskChangeOrders([jobId], seat === 'money').then((got) => {
      if (live) setRead({ jobId, seat, got })
    })
    return () => {
      live = false
    }
  }, [jobId, seat])

  const mine = read && read.jobId === jobId && read.seat === seat ? read.got : null
  const lines = useMemo(() => (mine ? gcDeskChangeOrderLines({ projects: mine.projects, rows: mine.rows, money: seat === 'money' }) : []), [mine, seat])
  return { lines, error: mine?.error ?? null }
}
