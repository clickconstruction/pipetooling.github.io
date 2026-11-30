/**
 * The reads behind the Sub NDA's **Which job?** (punch list #456, steps 1 and 2; card #457): the jobs that name a GC,
 * newest first, any other job the box finds, whether secrecy is on for each job's site, and the Contract library's
 * papers ticked **Secrecy agreement**. Nothing here writes: the site's own panel and the send window do. One
 * interface, so the screen's smoke hands it a fake. Browser io, not pure; the rules are `jobFirst.ts` and
 * `jobFirstStanding.ts`.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { readAnswers } from '../addresses/placeAnswersIo'
import type { PlaceAnswer } from '../addresses/lookAlikes'
import { SITE_SECRECY_SELECT, secrecyNotThereYet, secrecyPapers, type SecrecyCounts, type SiteSecrecyRow } from '../addresses/siteSecrecy'
import { supabaseSiteSecrecyIo } from '../addresses/siteSecrecyIo'
import { siteKeysToRead } from '../addresses/sitePapers'
import { buildLeanJobSearchOr, sanitizeLeanSearchTerm } from '../jobs/leanJobSearch'
import { JOB_FIRST_FIND_MIN, jobFirstJobFromRow, jobsNewestFirst, type JobFirstJob, type JobFirstJobRow } from './jobFirst'
import { jobSiteFactsFrom, type JobSiteFacts } from './jobFirstStanding'

/** A paper ticked **Secrecy agreement**, as the screen lists it: its name, and whether it has words to sign. */
export type JobFirstPaper = { bookDocumentId: string; paperName: string; hasWords: boolean }

export type JobFirstIo = {
  /** The jobs that name a GC, newest first. Throws with the reason. */
  readJobs(): Promise<JobFirstJob[]>
  /** One job by its id, for a picked job the list does not hold. Null when it is gone. */
  readJob(jobId: string): Promise<JobFirstJob | null>
  /** Any job the typed words find, with a GC or with none, newest first. Too few letters finds none. */
  findJobs(typed: string): Promise<JobFirstJob[]>
  /** Whether secrecy is on for each of these jobs' sites, by job. */
  readStandings(jobs: ReadonlyArray<JobFirstJob>): Promise<Map<string, JobSiteFacts>>
  /** The Contract library's papers ticked **Secrecy agreement**. With none, a site's panel has nothing to list. */
  readSecrecyPapers(): Promise<JobFirstPaper[]>
}

/** How many jobs the list reads. The box finds among them, and past them through every job. */
export const JOB_FIRST_LIMIT = 200
/** How many jobs a find through every job answers. */
export const JOB_FIRST_FOUND_LIMIT = 20
const CHUNK = 150
/** How many sites' counts are read at once. */
const COUNTS_AT_ONCE = 4
const JOB_SELECT = 'id, job_name, job_address, hcp_number, click_number, gc_customer_id, development_id, created_at'

/** The rows as the list's jobs, each with its GC's name. A few GCs are read at a time, so no address grows too long. */
async function withGcNames(rows: ReadonlyArray<JobFirstJobRow>): Promise<JobFirstJob[]> {
  const gcIds = [...new Set(rows.map((r) => r.gc_customer_id).filter((id): id is string => id != null))]
  const names = new Map<string, string>()
  for (let at = 0; at < gcIds.length; at += CHUNK) {
    const part = gcIds.slice(at, at + CHUNK)
    const customers = ((await withSupabaseRetry(() => supabase.from('customers').select('id, name').in('id', part), 'read the GCs')) as Array<{ id: string; name: string | null }> | null) ?? []
    for (const c of customers) names.set(c.id, (c.name ?? '').trim())
  }
  return jobsNewestFirst(rows.map((r) => jobFirstJobFromRow(r, names)))
}

export const supabaseJobFirstIo: JobFirstIo = {
  async readJobs() {
    const rows = ((await withSupabaseRetry(() => supabase.from('jobs_ledger').select(JOB_SELECT).not('gc_customer_id', 'is', null).order('created_at', { ascending: false }).limit(JOB_FIRST_LIMIT), 'read the jobs')) as JobFirstJobRow[] | null) ?? []
    return withGcNames(rows)
  },
  async readJob(jobId) {
    const rows = ((await withSupabaseRetry(() => supabase.from('jobs_ledger').select(JOB_SELECT).eq('id', jobId).limit(1), 'read the job')) as JobFirstJobRow[] | null) ?? []
    return (await withGcNames(rows))[0] ?? null
  },
  async findJobs(typed) {
    const term = sanitizeLeanSearchTerm(typed)
    if (term.length < JOB_FIRST_FIND_MIN) return []
    const rows = ((await withSupabaseRetry(() => supabase.from('jobs_ledger').select(JOB_SELECT).or(buildLeanJobSearchOr(term)).order('created_at', { ascending: false }).limit(JOB_FIRST_FOUND_LIMIT), 'find the job')) as JobFirstJobRow[] | null) ?? []
    return withGcNames(rows)
  },
  async readStandings(jobs) {
    if (jobs.length === 0) return new Map()
    // Every site whose secrecy is on. Few, and most days none, so the common answer is this one read.
    const answer = (await supabase.from('site_secrecy' as never).select(SITE_SECRECY_SELECT).is('turned_off_at', null).limit(200)) as unknown as { data: SiteSecrecyRow[] | null; error: unknown }
    // Before the site's table is there, no site is on.
    if (answer.error && !secrecyNotThereYet(answer.error)) throw answer.error
    const live = answer.error ? [] : (answer.data ?? [])
    // Two spellings of one place are one site, by the answers the app keeps. Without them an address reads by itself.
    const answers = live.some((r) => !r.development_id) ? await readAnswers().catch(() => [] as PlaceAnswer[]) : []
    const keyed = jobs.map((j) => ({ id: j.id, developmentId: j.developmentId, addressKeys: siteKeysToRead({ job_address: j.address, development_id: null }, answers) }))
    // Who signed, for each site that is on, a few at a time. A count that does not read is left out, never guessed.
    const counts = new Map<string, SecrecyCounts>()
    for (let at = 0; at < live.length; at += COUNTS_AT_ONCE) {
      await Promise.all(
        live.slice(at, at + COUNTS_AT_ONCE).map(async (row) => {
          const got = await supabaseSiteSecrecyIo.readCounts(row.id).catch(() => null)
          if (got) counts.set(row.id, got)
        }),
      )
    }
    return jobSiteFactsFrom({ jobs: keyed, live, counts })
  },
  async readSecrecyPapers() {
    const book = await supabaseSiteSecrecyIo.readBook()
    return secrecyPapers(book, 'site-company').map((p) => ({ bookDocumentId: p.bookDocumentId, paperName: p.paperName, hasWords: p.hasWords }))
  },
}
