import { useCallback, useEffect, useMemo, useState } from 'react'
import type { JobWithDetails } from '../types/jobWithDetails'
import type { LegalMatterRow } from '../lib/legal/legalMatters'
import { claimAccounts } from '../lib/legal/claimJobs'
import { fetchJobWithDetailsById } from '../lib/fetchJobWithDetailsById'

// The Pipeline cache only guarantees billed jobs here. Load additional
// reviewed IDs under the current viewer's RLS without expanding that cache.
export function useClaimAccounts(viewer: string | null, matters: LegalMatterRow[], collections: JobWithDetails[], givenUp: JobWithDetails[]) {
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt(v => v + 1), [])
  const [result, setResult] = useState<{ key: string; rows: JobWithDetails[] } | null>(null)
  const inBoard = new Set([...collections, ...givenUp].map(j => j.id))
  const ids = viewer ? [...new Set(matters.flatMap(m => m.claim_job_ids ?? []))].filter(id => !inBoard.has(id)).sort().join(',') : ''
  const key = JSON.stringify([viewer, ids, attempt])
  useEffect(() => {
    if (!ids) return
    let cancelled = false
    const tasks = ids.split(',')
    const rows: JobWithDetails[] = []
    const worker = async () => {
      while (!cancelled && tasks.length) {
        const id = tasks.shift()
        if (!id) break
        const job = await fetchJobWithDetailsById(id).catch(() => null)
        if (job) rows.push(job)
      }
    }
    void Promise.all(Array.from({ length: Math.min(4, tasks.length) }, worker)).then(() => {
      if (!cancelled) setResult({ key, rows })
    })
    return () => { cancelled = true }
  }, [ids, key])
  const resolved = useMemo(() => claimAccounts(collections, givenUp, matters, result?.key === key ? result.rows : []),
    [collections, givenUp, matters, key, result])
  return { ...resolved, pending: !!ids && result?.key !== key, retry }
}
