import type { Json } from '../types/database'

/**
 * One job's share of a bank transaction, as the allocations window and the ledgers hold it. Its home is here,
 * beside the parser that builds one, so a kernel need not read the window (punch list #434: a lower layer reads
 * nothing from one above it, `npm run check:layers`). `src/components/MercuryTransactionAllocationsModal.tsx`
 * exports it again.
 */
export type MercuryJobSplit = {
  job_id: string
  amount: number
  note?: string | null
}

/** Parse job_splits JSON from tally / banking RPC shapes into MercuryJobSplit[]. */
export function parseTallyJobSplitsJson(jobSplits: Json | null | undefined): MercuryJobSplit[] {
  if (jobSplits == null || !Array.isArray(jobSplits)) return []
  const out: MercuryJobSplit[] = []
  for (const item of jobSplits) {
    if (!item || typeof item !== 'object') continue
    const o = item as Record<string, unknown>
    const jobId = o.job_id
    if (typeof jobId !== 'string') continue
    const amt = o.amount
    const amount = typeof amt === 'number' ? amt : Number(amt)
    if (!Number.isFinite(amount)) continue
    const s: MercuryJobSplit = { job_id: jobId, amount }
    const n = o.note
    if (typeof n === 'string' && n.trim() !== '') s.note = n
    out.push(s)
  }
  return out
}
