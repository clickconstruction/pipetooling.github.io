/**
 * The reads behind the Job Mode card's *1 part running low* (`runningLowDoor.ts`, punch list #503). At most five,
 * and for most jobs two of its own: the job's live boxes, then its Used rows of the last two weeks. The office's
 * marks are one short read shared by every list of the visit (`readLowMarksShared`). A job with no live box, or with
 * too few Used rows for any pace and no marked part in the book, answers none without reading further. Only then
 * come the job's lines, summed by the database (`on_site_job_summary`), and the one Settings number. Every read is
 * under the reader's own RLS. A throw is the caller's to keep quiet about. The marks never hold the count back: a
 * read of them that fails counts by the pace alone.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import type { ServerSummary } from './onSiteServerSummary'
import { CONTAINER_COLS, MOVEMENT_COLS, containerOf, movementOf } from './onSiteStore'
import { marksByKey } from './lowMark'
import { readLowMarksShared } from './lowMarkIo'
import { LOW_UNDER_DAYS } from './runningLow'
import { jobCouldRunLow, jobLowCount, usedSince } from './runningLowDoor'
import { fetchRunningLowDays } from './runningLowSettingIo'

const db = supabase as unknown as SupabaseClient

/** One page is the most Used rows read. A job that pressed Used more often in two weeks still has its newest. */
const USED_ROWS_READ = 1000

/** The office's marks as the kernel takes them. No mark when the read fails. */
async function sharedMarks(): Promise<Map<string, number>> {
  const r = await readLowMarksShared()
  return marksByKey(r.parts)
}

export async function fetchJobLowCount(jobId: string, now: Date = new Date(), client: SupabaseClient = db, lowDays: () => Promise<number> = fetchRunningLowDays, lowMarks: () => Promise<ReadonlyMap<string, number>> = sharedMarks): Promise<number> {
  const boxes = await client.from('job_containers').select(CONTAINER_COLS).eq('job_id', jobId).is('retired_at', null)
  if (boxes.error) throw boxes.error
  const containers = ((boxes.data ?? []) as unknown as Array<Parameters<typeof containerOf>[0]>).map(containerOf)
  if (containers.length === 0) return 0
  const usedRead = await client.from('job_material_movements').select(MOVEMENT_COLS).eq('job_id', jobId).eq('reason', 'used').gt('at', usedSince(now)).order('at', { ascending: false }).limit(USED_ROWS_READ)
  if (usedRead.error) throw usedRead.error
  const used = ((usedRead.data ?? []) as unknown as Array<Parameters<typeof movementOf>[0]>).map(movementOf)
  const marks = await lowMarks().catch(() => new Map<string, number>())
  if (!jobCouldRunLow(used, marks)) return 0
  const [summary, lowUnderDays] = await Promise.all([
    client.rpc('on_site_job_summary', { p_job_id: jobId }),
    // The Settings number never holds the count back: a read that fails counts under seven days.
    lowDays().catch(() => LOW_UNDER_DAYS),
  ])
  if (summary.error) throw summary.error
  const s = summary.data as unknown as ServerSummary | null
  if (!s || !Array.isArray(s.lines)) return 0
  return jobLowCount({ jobId, containers, summary: s, used, now, lowUnderDays, marks })
}
