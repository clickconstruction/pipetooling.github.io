/**
 * The reads behind the Sub NDA's **Which job?** (punch list #456, step 1): the jobs that name a GC, newest first, and
 * what a picked job's window needs before it opens. Nothing here writes: the job's own settings window does that
 * (`jobPaperSettingsIo.ts`). One interface, so the screen's smoke hands it a fake. Browser io, not pure; the rules
 * are `jobFirst.ts`.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { supabaseJobPaperSettingsIo } from '../jobs/jobPaperSettingsIo'
import { supabaseJobPapersIo } from '../jobs/jobPapersIo'
import { jobFirstJobFromRow, jobsNewestFirst, type JobFirstJob, type JobFirstJobRow, type JobFirstPick } from './jobFirst'

export type JobFirstIo = {
  /** The jobs that name a GC, newest first. Throws with the reason. */
  readJobs(): Promise<JobFirstJob[]>
  /** What a picked job's window needs: the library, the job's papers and what it set on those built from settings. */
  readPick(jobId: string): Promise<JobFirstPick>
}

/** How many jobs the list reads. The box finds among them. */
export const JOB_FIRST_LIMIT = 200
const CHUNK = 150

export const supabaseJobFirstIo: JobFirstIo = {
  async readJobs() {
    const rows =
      ((await withSupabaseRetry(
        () => supabase.from('jobs_ledger').select('id, job_name, job_address, hcp_number, click_number, gc_customer_id, created_at').not('gc_customer_id', 'is', null).order('created_at', { ascending: false }).limit(JOB_FIRST_LIMIT),
        'read the jobs',
      )) as JobFirstJobRow[] | null) ?? []
    const gcIds = [...new Set(rows.map((r) => r.gc_customer_id).filter((id): id is string => id != null))]
    const names = new Map<string, string>()
    // A few GCs at a time, so no address grows too long.
    for (let at = 0; at < gcIds.length; at += CHUNK) {
      const part = gcIds.slice(at, at + CHUNK)
      const customers = ((await withSupabaseRetry(() => supabase.from('customers').select('id, name').in('id', part), 'read the GCs')) as Array<{ id: string; name: string | null }> | null) ?? []
      for (const c of customers) names.set(c.id, (c.name ?? '').trim())
    }
    return jobsNewestFirst(rows.map((r) => jobFirstJobFromRow(r, names)))
  },
  async readPick(jobId) {
    const [roster, book, set] = await Promise.all([supabaseJobPapersIo.readRoster(jobId), supabaseJobPapersIo.readBook(), supabaseJobPaperSettingsIo.readSettingsPapers(jobId)])
    return { book, live: roster.papers, set }
  },
}
