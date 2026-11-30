/**
 * The reads behind the Sub NDA's **Which job?** (punch list #456, steps 1 and 2): the jobs that name a GC, newest
 * first, any other job the box finds, how far each job's paper has come, and what a picked job's window needs before
 * it opens. Nothing here writes: the job's own settings window does that
 * (`jobPaperSettingsIo.ts`). One interface, so the screen's smoke hands it a fake. Browser io, not pure; the rules
 * are `jobFirst.ts`.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import { mintCustomerPortalLink } from '../portal/mintCustomerPortalLink'
import type { Landed } from './documentBuildersIo'
import { supabaseJobPaperSettingsIo } from '../jobs/jobPaperSettingsIo'
import { supabaseJobPapersIo } from '../jobs/jobPapersIo'
import { buildLeanJobSearchOr, sanitizeLeanSearchTerm } from '../jobs/leanJobSearch'
import { JOB_FIRST_FIND_MIN, jobFirstJobFromRow, jobsNewestFirst, libraryBuilds, type JobFirstJob, type JobFirstJobRow, type JobFirstPick } from './jobFirst'
import type { LiveAsk } from './jobFirstAsk'
import type { SendParty } from './send'
import { builderPartiesFrom, sendBuilder } from './sendIo'
import { builtPapersByJob, jobPaperCountsFromRoster, jobPaperFactsFrom, type BuiltPaperRow, type JobPaperCounts, type JobPaperFacts, type LiveSendRow, type SentCopyRow } from './jobFirstStanding'
import { BUILDER_SEND_SENT_KIND } from './sendWords'

/** The papers' and the sends' tables are younger than the generated types, so the client is cast once here. */
const db = supabase as unknown as SupabaseClient

export type JobFirstIo = {
  /** The jobs that name a GC, newest first. Throws with the reason. */
  readJobs(): Promise<JobFirstJob[]>
  /** One job by its id, for a picked job the list does not hold. Null when it is gone. */
  readJob(jobId: string): Promise<JobFirstJob | null>
  /** Any job the typed words find, with a GC or with none, newest first. Too few letters finds none. */
  findJobs(typed: string): Promise<JobFirstJob[]>
  /** How far each of these jobs' paper has come, by job. `builderKey` is the builder whose sends say a GC was asked. */
  readStandings(builderKey: string, jobs: ReadonlyArray<JobFirstJob>): Promise<Map<string, JobPaperFacts>>
  /** True when the Contract library holds a paper a job can build from settings. With none, no pick opens a window. */
  readLibraryBuilds(): Promise<boolean>
  /** What a picked job's window needs: the library, the job's papers and what it set on those built from settings. */
  readPick(jobId: string): Promise<JobFirstPick>
}

/** How many jobs the list reads. The box finds among them, and past them through every job. */
export const JOB_FIRST_LIMIT = 200
/** How many jobs a find through every job answers. */
export const JOB_FIRST_FOUND_LIMIT = 20
const CHUNK = 150
/** How many rosters are read at once, for who has signed. */
const ROSTERS_AT_ONCE = 4
const JOB_SELECT = 'id, job_name, job_address, hcp_number, click_number, gc_customer_id, created_at'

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
    const rows =
      ((await withSupabaseRetry(
        () => supabase.from('jobs_ledger').select(JOB_SELECT).not('gc_customer_id', 'is', null).order('created_at', { ascending: false }).limit(JOB_FIRST_LIMIT),
        'read the jobs',
      )) as JobFirstJobRow[] | null) ?? []
    return withGcNames(rows)
  },
  async readJob(jobId) {
    const rows = ((await withSupabaseRetry(() => supabase.from('jobs_ledger').select(JOB_SELECT).eq('id', jobId).limit(1), 'read the job')) as JobFirstJobRow[] | null) ?? []
    return (await withGcNames(rows))[0] ?? null
  },
  async findJobs(typed) {
    const term = sanitizeLeanSearchTerm(typed)
    if (term.length < JOB_FIRST_FIND_MIN) return []
    const rows =
      ((await withSupabaseRetry(
        () => supabase.from('jobs_ledger').select(JOB_SELECT).or(buildLeanJobSearchOr(term)).order('created_at', { ascending: false }).limit(JOB_FIRST_FOUND_LIMIT),
        'find the job',
      )) as JobFirstJobRow[] | null) ?? []
    return withGcNames(rows)
  },
  async readStandings(builderKey, jobs) {
    if (jobs.length === 0) return new Map()
    const ids = jobs.map((j) => j.id)
    const built: BuiltPaperRow[] = []
    for (let at = 0; at < ids.length; at += CHUNK) {
      const part = ids.slice(at, at + CHUNK)
      const rows = (await withSupabaseRetry<unknown[]>(() => db.from('job_required_papers').select('id, job_id').in('job_id', part).is('removed_at', null).not('settings', 'is', null), 'read the jobs’ papers')) ?? []
      built.push(...(rows as BuiltPaperRow[]))
    }
    // A dev alone reads the sends. Anyone else reads none, and no job says its GC was asked.
    const sends = ((await withSupabaseRetry<unknown[]>(() => db.from('document_builder_sends').select('id, customer_id, about_job_id, sent_at').eq('builder_key', builderKey).is('sheet_id', null).not('customer_id', 'is', null).is('taken_off_at', null), 'read the sends')) ?? []) as LiveSendRow[]
    // The sent copies of those sends say what each was about when it went. A send that moved to another job keeps the
    // copies of its earlier asks, so the job it left says *Ask moved*. A read that fails leaves that out, never wrong.
    const sendIds = sends.map((s) => s.id).filter((id): id is string => id != null)
    const copies: SentCopyRow[] = sendIds.length === 0 ? [] : (((await withSupabaseRetry<unknown[]>(() => db.from('sent_documents').select('source_id, job_ids, sent_at').eq('kind', BUILDER_SEND_SENT_KIND).eq('source_table', 'document_builder_sends').in('source_id', sendIds), 'read the sent copies').catch(() => null)) ?? []) as SentCopyRow[])
    // Who has signed: one roster for each job that requires the paper, a few at a time. A roster that does not read
    // leaves its count out, and the line still says the paper is required.
    const builtOf = builtPapersByJob(built)
    const counts = new Map<string, JobPaperCounts>()
    const withPaper = [...builtOf.keys()]
    for (let at = 0; at < withPaper.length; at += ROSTERS_AT_ONCE) {
      await Promise.all(
        withPaper.slice(at, at + ROSTERS_AT_ONCE).map(async (jobId) => {
          const roster = await supabaseJobPapersIo.readRoster(jobId).catch(() => null)
          if (roster) counts.set(jobId, jobPaperCountsFromRoster(roster, builtOf.get(jobId) ?? []))
        }),
      )
    }
    return jobPaperFactsFrom({ jobs, built, counts, sends, copies })
  },
  async readLibraryBuilds() {
    const rows = ((await withSupabaseRetry(() => supabase.from('contract_template_documents').select('id, audience, flow_kind').not('settings_def', 'is', null), 'read the Contract library')) as Array<{ audience: string | null; flow_kind: string | null }> | null) ?? []
    return libraryBuilds(rows)
  },
  async readPick(jobId) {
    const [roster, book, set] = await Promise.all([supabaseJobPapersIo.readRoster(jobId), supabaseJobPapersIo.readBook(), supabaseJobPaperSettingsIo.readSettingsPapers(jobId)])
    return { book, live: roster.papers, set }
  },
}

/** A send's columns, as the send's own list reads them (`sendIo.ts`). */
const SEND_SELECT = 'id, company_id, customer_id, about_job_id, contact_name, contact_email, sent_at, sent_revision, times_sent, opened_at, opened_revision'
type GcSendRow = { id: string; company_id: string | null; customer_id: string | null; about_job_id: string | null; contact_name: string; contact_email: string | null; sent_at: string; sent_revision: number; times_sent: number; opened_at: string | null; opened_revision: number | null }

/** A picked job's GC, as the ask reads them: who can be sent to, where their page stands, and their live send. */
export type JobGc = { party: SendParty; live: LiveAsk | null }

/**
 * One GC as the send's list reads them (punch list #456, step 3): the same row `readBuilderParties` builds for every
 * GC, read here for the one a picked job names. Null when the customer is gone. Throws with the reason.
 */
export async function readJobGc(builderKey: string, customerId: string): Promise<JobGc | null> {
  const read = <T,>(run: () => PromiseLike<{ data: unknown; error: unknown }>, what: string) => withSupabaseRetry<unknown[]>(run as never, what).then((rows) => (rows ?? []) as T[])
  const [jobs, customers, people, links, sends] = await Promise.all([
    read<{ id: string; gc_customer_id: string | null; job_name: string | null; hcp_number: string | null; click_number: string | null }>(() => db.from('jobs_ledger').select('id, gc_customer_id, job_name, hcp_number, click_number').eq('gc_customer_id', customerId), 'read the GC’s jobs'),
    read<{ id: string; name: string | null; contact_info: unknown }>(() => db.from('customers').select('id, name, contact_info').eq('id', customerId), 'read the GC'),
    read<{ customer_id: string; name: string | null; email: string | null }>(() => db.from('customer_contact_persons').select('customer_id, name, email').eq('customer_id', customerId), 'read the GC’s people'),
    read<{ customer_id: string; audience: string; revoked_at: string | null }>(() => db.from('customer_portal_links').select('customer_id, audience, revoked_at').eq('customer_id', customerId), 'read the GC’s page'),
    read<GcSendRow>(() => db.from('document_builder_sends').select(SEND_SELECT).eq('builder_key', builderKey).is('sheet_id', null).eq('customer_id', customerId).is('taken_off_at', null), 'read the send'),
  ])
  const party = builderPartiesFrom({ jobs, customers, people, links, sends })[0] ?? null
  if (!party) return null
  const row = sends[0]
  return { party, live: row ? { aboutJobId: row.about_job_id, sentOn: calendarYmdInAppTzFromIso(row.sent_at) } : null }
}

/** Turns a GC's own page on again, as the send list's own press does. Its own press: a send never does it. */
async function turnGcPageOn(customerId: string): Promise<Landed<true>> {
  try {
    await mintCustomerPortalLink(customerId, 'all', false)
    return { ok: true, value: true }
  } catch (e) {
    return { ok: false, error: formatErrorMessage(e, 'Their page was not turned on.') }
  }
}

/** The ask's reads and its send (`JobFirstLevels`). A smoke hands its own in. */
export type JobAskIo = {
  /** The picked job's GC, as the send's list reads them. Null when the customer is gone. */
  readGc: typeof readJobGc
  send: typeof sendBuilder
  turnPageOn: (customerId: string) => Promise<Landed<true>>
}

export const JOB_ASK_IO: JobAskIo = { readGc: readJobGc, send: sendBuilder, turnPageOn: turnGcPageOn }
