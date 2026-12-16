import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { withSupabaseRetry } from '../utils/errorHandling'
import { chunkIds, fetchAllRowsChunkedIn } from '../lib/supabasePaging'
import { calendarYmdInAppTzFromIso } from '../utils/dateUtils'
import type { BilledLienClockJob, BilledLienClock } from '../lib/jobs/billedLienClock'
import { billedLienFilingFacts, type BilledLienFilingFacts, type BilledLienFilingRow } from '../lib/jobs/billedLienFilingFacts'

/** A billed job as the lien clock reads it, and its clock. The types live in `src/lib/jobs/billedLienClock.ts`, so the lien calendar's kernel can name them without reading this hook (punch list #434). */
export type { BilledLienClockJob, BilledLienClock }

/** A record and the job list it was read for. */
export type BilledLienClocksRead = { key: string; byJob: Record<string, BilledLienClock> }

/**
 * What the hook answers for the list `key` (v2.4321). A record read for an
 * earlier list stays up while the new list reads, so a refresh never blanks
 * the Pipeline's runways. An empty record does not: an empty list's `{}`, or a
 * failed read's, would tell the Lien desk's Calendar that nothing billed is on
 * a clock when the billed jobs have only just loaded. It answers null, still
 * reading, instead.
 */
export function billedLienClocksFor(read: BilledLienClocksRead | null, key: string): Record<string, BilledLienClock> | null {
  if (!read) return null
  if (read.key !== key && Object.keys(read.byJob).length === 0) return null
  return read.byJob
}

/**
 * The lien-clock facts the Pipeline's Billed and Collections rows need for
 * their runway (v2.4051): each job's property kind (the residential clock is
 * a month shorter), whether an affidavit or a release is already on file,
 * which months a sub job's § 53.056 notices cover (v2.4096), and which months
 * a sub job was worked (v2.4308 — the sessions `last_work_date` counts, so the
 * notice date is the earliest month still owed). Three small reads, chunked; null while loading
 * (`billedLienClocksFor`), empty on error so the rows simply draw no runway. Keyed on the job ids
 * so a re-rendered but unchanged list does not refetch.
 */
export function useBilledLienClocks(jobs: ReadonlyArray<BilledLienClockJob> | null, refreshKey = 0): Record<string, BilledLienClock> | null {
  const [read, setRead] = useState<BilledLienClocksRead | null>(null)
  const key = jobs ? jobs.map((j) => `${j.id}:${j.customer_address_id ?? ''}:${j.gc_customer_id ?? ''}`).join('|') : ''

  useEffect(() => {
    if (!jobs || jobs.length === 0) {
      setRead(jobs ? { key, byJob: {} } : null)
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const jobIds = [...new Set(jobs.map((j) => j.id))]
        const addressIds = [...new Set(jobs.map((j) => j.customer_address_id).filter((v): v is string => Boolean(v)))]
        const kindById = new Map<string, string>()
        for (const chunk of chunkIds(addressIds)) {
          if (chunk.length === 0) continue
          const rows = await withSupabaseRetry(
            () => supabase.from('customer_addresses').select('id, property_kind').in('id', chunk),
            'lien runway: property kind',
          )
          for (const r of (rows ?? []) as { id: string; property_kind: string | null }[]) kindById.set(r.id, r.property_kind ?? '')
        }
        // Each job's affidavit and release rows, read lien by lien once they are all in (`billedLienFilingFacts`, finding 976).
        const filingRowsByJob = new Map<string, BilledLienFilingRow[]>()
        const noticedByJob = new Map<string, Set<string>>()
        const noticeOnFile = new Set<string>()
        // v2.5522: the notices printed and in the mail (the desk's In the mail pile): approved, printed, not yet recorded.
        const mailedByJob = new Map<string, Set<string>>()
        for (const chunk of chunkIds(jobIds)) {
          if (chunk.length === 0) continue
          try {
            const items = await withSupabaseRetry(
              () =>
                supabase
                  .from('job_lien_desk_items')
                  .select('job_id, kind, months, status, printed_at, sent_at, voided_at')
                  .in('job_id', chunk)
                  .in('status', ['approved'])
                  .not('printed_at', 'is', null)
                  .is('sent_at', null)
                  .is('voided_at', null),
              'lien runway: notices in the mail',
            )
            for (const it of (items ?? []) as { job_id: string; kind: string; months: string[] | null }[]) {
              if (it.kind !== 'notice_53_056') continue
              const set = mailedByJob.get(it.job_id) ?? new Set<string>()
              for (const m of it.months ?? []) set.add(m.slice(0, 7))
              mailedByJob.set(it.job_id, set)
            }
          } catch {
            /* the mark is a courtesy: with the read down the months read as owed, as before */
          }
        }
        for (const chunk of chunkIds(jobIds)) {
          if (chunk.length === 0) continue
          const rows = await withSupabaseRetry(
            () =>
              supabase
                .from('job_lien_filings')
                .select('id, job_id, kind, filed_at, created_at, months_covered, served_at, serve_due, recording_number, fields')
                .in('job_id', chunk)
                .in('kind', ['affidavit', 'release_of_record', 'notice_53_056'])
                .is('voided_at', null),
            'lien runway: filings',
          )
          for (const r of (rows ?? []) as (BilledLienFilingRow & { months_covered: string[] | null })[]) {
            if (r.kind === 'notice_53_056') {
              noticeOnFile.add(r.job_id)
              const set = noticedByJob.get(r.job_id) ?? new Set<string>()
              for (const m of r.months_covered ?? []) set.add(m.slice(0, 7))
              noticedByJob.set(r.job_id, set)
              continue
            }
            const list = filingRowsByJob.get(r.job_id) ?? []
            list.push(r)
            filingRowsByJob.set(r.job_id, list)
          }
        }
        // filed_at, served_at and serve_due are `date` columns; an affidavit without a filing day dates from the day it was made, in the company calendar.
        const filingFactsByJob = new Map<string, BilledLienFilingFacts>()
        for (const [jobId, list] of filingRowsByJob) filingFactsByJob.set(jobId, billedLienFilingFacts(list, calendarYmdInAppTzFromIso))
        // The months each sub job was worked (v2.4308): the same approved sessions `last_work_date` counts.
        // A failed read leaves them unknown — the runway then counts the last month alone, as before.
        let workedByJob: Map<string, Set<string>> | null = new Map()
        try {
          const subIds = [...new Set(jobs.filter((j) => j.gc_customer_id).map((j) => j.id))]
          const sessions = await fetchAllRowsChunkedIn<{ job_ledger_id: string | null; work_date: string }, string>(
            subIds,
            (chunk, from, to) =>
              supabase
                .from('clock_sessions')
                .select('job_ledger_id, work_date')
                .in('job_ledger_id', chunk)
                .not('approved_at', 'is', null)
                .is('rejected_at', null)
                .is('revoked_at', null)
                .order('job_ledger_id', { ascending: true })
                .order('work_date', { ascending: true })
                .order('id', { ascending: true })
                .range(from, to),
            'lien runway: work months',
          )
          for (const s of sessions) {
            const month = (s.work_date ?? '').slice(0, 7)
            if (!s.job_ledger_id || !/^\d{4}-\d{2}$/.test(month)) continue
            const set = workedByJob.get(s.job_ledger_id) ?? new Set<string>()
            set.add(month)
            workedByJob.set(s.job_ledger_id, set)
          }
        } catch {
          workedByJob = null
        }
        if (cancelled) return
        const next: Record<string, BilledLienClock> = {}
        for (const j of jobs) {
          next[j.id] = {
            propertyKind: j.customer_address_id ? kindById.get(j.customer_address_id) ?? '' : '',
            filedYmd: filingFactsByJob.get(j.id)?.filedYmd ?? null,
            servedYmd: filingFactsByJob.get(j.id)?.servedYmd ?? null,
            serveDueYmd: filingFactsByJob.get(j.id)?.serveDueYmd ?? null,
            releasedYmd: filingFactsByJob.get(j.id)?.releasedYmd ?? null,
            noticedMonths: [...(noticedByJob.get(j.id) ?? [])].sort(),
            noticeOnFile: noticeOnFile.has(j.id),
            mailedMonths: [...(mailedByJob.get(j.id) ?? [])].filter((m) => !(noticedByJob.get(j.id)?.has(m))).sort(),
            workMonths: workedByJob ? [...(workedByJob.get(j.id) ?? [])].sort() : null,
          }
        }
        setRead({ key, byJob: next })
      } catch {
        if (!cancelled) setRead({ key, byJob: {} })
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // v2.4153: a bump refetches for the same list — the Lien calendar's pen wrote a property kind.
  }, [key, refreshKey])

  return billedLienClocksFor(read, key)
}
