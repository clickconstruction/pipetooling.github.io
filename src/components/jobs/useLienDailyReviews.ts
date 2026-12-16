import { useEffect, useState } from 'react'
import { requireReviewed } from '../../lib/jobs/lienPaperReviewIo'
import type { LienAffidavitFields } from '../../lib/jobsDocuments/lienAffidavitFieldsType'
import { formatErrorMessage } from '../../utils/errorHandling'

type Paper = { jobId: string; fields: LienAffidavitFields }

// One review per current form. A failure on one job never clears or blocks a different paper.
export function useLienDailyReviews(source: unknown, papers: Paper[]) {
  const key = JSON.stringify(papers.map(({ jobId, fields }) => ({ jobId, fields })))
  const [result, setResult] = useState<{ source: unknown; key: string; holds: Map<string, string> }>()
  useEffect(() => {
    if (key === '[]') return
    let stale = false
    const list = JSON.parse(key) as Paper[]
    void (async () => {
      const holds = new Map<string, string>()
      for (let at = 0; at < list.length && !stale; at += 4) {
        await Promise.all(list.slice(at, at + 4).map(async (p) => {
          try { await requireReviewed(p.jobId, p.fields) }
          catch (e) { holds.set('affidavit:' + p.jobId, formatErrorMessage(e, 'Affidavit review incomplete.')) }
        }))
      }
      if (!stale) setResult({ key, source, holds })
    })()
    return () => { stale = true }
  }, [key, source])
  if (key === '[]') return new Map<string, string>()
  return result && result.key === key && result.source === source ? result.holds : null
}
