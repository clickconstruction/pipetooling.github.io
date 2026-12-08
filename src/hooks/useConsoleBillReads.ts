import { useCallback, useEffect, useMemo, useState } from 'react'
import type { BillInput, GcReviewWeek, HeldStanding } from '../lib/console/consoleBill'
import { fetchGcReviewWeekStatus } from '../lib/gcReviewCertifications'
import { gcReviewWeekStartYmd } from '../lib/jobs/gcReviewCertification'
import { heldBills } from '../lib/materials/lines/heldBills'
import { supabaseHeldBillsIo } from '../lib/materials/lines/heldBillsIo'
import type { OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { useOnceReads, type OnceLoaders } from './useOnceReads'

/** This week's GC review. The read throws when it is refused or fails, and an answer with no counts is a failed read here, never *none*. */
async function loadGcReviewWeek(): Promise<GcReviewWeek> {
  const status = await fetchGcReviewWeekStatus(gcReviewWeekStartYmd())
  if (!status) throw new Error('The week’s GC review came back with no counts.')
  return status
}

const heldIo = supabaseHeldBillsIo()

/** Where the supply-house bills stand, through the reads and the kernel Materials → Supply houses counts by. It pages every bill, so it is the heavy one. */
async function loadHeldStanding(): Promise<HeldStanding> {
  return heldBills(await heldIo.load()).standing
}

// The loaders take nothing from the page, so one object of each serves every visit.
const WEEK_LOADERS: OnceLoaders<{ gcReview: GcReviewWeek }> = { gcReview: loadGcReviewWeek }
const HELD_LOADERS: OnceLoaders<{ held: HeldStanding }> = { held: loadHeldStanding }
const FAILED = 'A count on the Bill band could not be read.'

/**
 * The Console's reads for its Bill band (punch list #463, step 3): this week's GC review, through the read the
 * Dashboard's banner and GC Review make, and the supply-house bills held for a person, through Supply houses' own.
 * The first is read once on opening. The second pages every supply-house bill, so it is read once the first time
 * the Bill band is open (`bandOpen`) and not before, and a fold and an unfold after that read nothing again. None
 * runs on a timer (`useOnceReads`). A read that fails says so on its line, and `retry` reads the failed ones again.
 */
export function useConsoleBillReads(enabled: boolean, bandOpen: boolean): { input: BillInput; failure: OfflineRecoveryLastError | null; retry: () => void } {
  // A latch: once the band has been open the read stands, so folding it away and back makes no second read.
  const [opened, setOpened] = useState(bandOpen)
  useEffect(() => {
    if (bandOpen) setOpened(true)
  }, [bandOpen])
  const week = useOnceReads(enabled, WEEK_LOADERS, FAILED)
  const held = useOnceReads(enabled && opened, HELD_LOADERS, FAILED)
  const input = useMemo<BillInput>(() => ({ gcReview: week.reads.gcReview, held: held.reads.held }), [week.reads, held.reads])
  const retryWeek = week.retry
  const retryHeld = held.retry
  const retry = useCallback(() => {
    retryWeek()
    retryHeld()
  }, [retryWeek, retryHeld])
  return { input, failure: week.failure ?? held.failure, retry }
}
