/**
 * The Sub NDA, job first (punch list #456, steps 1 and 2; card #457). The builder opened on its own words: the map,
 * the walk and Publish. It asked for no job and made no paper. The owner's order is the job first, so the builder
 * opens on **Which job?**.
 *
 * What a pick opens changed on 2026-11-30. The company's secrecy papers are three fixed papers in the Contract
 * library (card #457, the owner's answer *Replace it*), not a paper built from levels. So a pick opens the job's
 * **site**: the papers ticked **Secrecy agreement**, secrecy for the site, which our own people sign before a job
 * there opens, and the paper an outside company signs. The site's rules are `lib/addresses/siteSecrecy.ts`, and how
 * far a site has come is `jobFirstStanding.ts`. The levels walk left this screen. It is still on a job's own
 * Documents tab, under **Build one from settings**.
 *
 * The address keeps where the person is, so a reload and the browser's Back land there:
 *
 *   - `?tab=builder&builder=sub-nda` is Which job?
 *   - `?tab=builder&builder=sub-nda&job=<id>` is Which job? with that job picked and its site open under it
 *   - `?tab=builder&builder=sub-nda&words=standard` is the builder's standard words
 *
 * An address that names a side (`side=share`) is the standard words too: a link made before this change opened the
 * builder's Share side, and it still does.
 *
 * Pure: no React, no supabase.
 */
import { jobSecrecyDoor, type SecrecySite } from '../addresses/siteSecrecy'
import { developmentPageHref } from '../developments/developmentWindow'
import { val } from '../valuesInPlace'
import { BUILDER_SIDE_PARAM } from './builderSide'

/** The two screens of a builder that opens on the job. */
export type JobFirstScreen = 'jobs' | 'words'

/** The address's key for the standard words, and the one value that opens them. */
export const BUILDER_WORDS_PARAM = 'words'
export const BUILDER_WORDS_STANDARD = 'standard'
/** The address's key for the job whose window is open. */
export const BUILDER_JOB_PARAM = 'job'

const params = (search: string | URLSearchParams): URLSearchParams => (typeof search === 'string' ? new URLSearchParams(search.startsWith('?') ? search.slice(1) : search) : new URLSearchParams(search))

/** The screen the address asks for. Anything but the standard words' key, or a side, is Which job?. */
export function jobFirstScreenFromSearch(search: string | URLSearchParams): JobFirstScreen {
  const p = params(search)
  return p.get(BUILDER_WORDS_PARAM) === BUILDER_WORDS_STANDARD || p.has(BUILDER_SIDE_PARAM) ? 'words' : 'jobs'
}

/**
 * The address with a screen on it. Which job? drops the standard words' key and the side, so its address has one
 * form. The standard words drop the picked job: its window is not open under them. Every other key is kept.
 */
export function withJobFirstScreen(search: string | URLSearchParams, screen: JobFirstScreen): URLSearchParams {
  const next = params(search)
  if (screen === 'words') {
    next.set(BUILDER_WORDS_PARAM, BUILDER_WORDS_STANDARD)
    next.delete(BUILDER_JOB_PARAM)
  } else {
    next.delete(BUILDER_WORDS_PARAM)
    next.delete(BUILDER_SIDE_PARAM)
  }
  return next
}

/** The job whose window the address opens, or null. Read only on Which job?. */
export function pickedJobFromSearch(search: string | URLSearchParams): string | null {
  if (jobFirstScreenFromSearch(search) !== 'jobs') return null
  const id = (params(search).get(BUILDER_JOB_PARAM) ?? '').trim()
  return id || null
}

/** The address with a job picked, or with none for null. Every other key is kept. */
export function withPickedJob(search: string | URLSearchParams, jobId: string | null): URLSearchParams {
  const next = params(search)
  if (jobId) next.set(BUILDER_JOB_PARAM, jobId)
  else next.delete(BUILDER_JOB_PARAM)
  return next
}

/** The three steps, in the order the work goes. The first is the list, and the other two open under a picked job. */
export const JOB_FIRST_STEPS: ReadonlyArray<{ n: number; name: string; says: string }> = [
  { n: 1, name: 'Which job?', says: 'Pick the job. A job happens at a site.' },
  { n: 2, name: 'Our own people', says: 'Turn secrecy on for the site. Each of our people signs before a job there opens.' },
  { n: 3, name: 'Outside companies', says: 'Send each company the paper it signs, with the site named.' },
]

export const JOB_FIRST_WORDS = {
  step: 'Which job?',
  lead: 'Pick the job. Its site’s secrecy papers open under it.',
  /** Over the steps that open under a picked job. */
  after: 'After you pick a job',
  reading: 'Reading the jobs',
  readFailed: 'The jobs did not read.',
  find: 'Find a job by its address',
  findHint: 'Find a job by its address, name, number or GC',
  /** While the box looks through every job, and when that read fails. */
  finding: 'Looking through every job…',
  findFailed: 'The other jobs did not read.',
  /** When how far each site has come does not read. The list still draws, with no chip. */
  standingFailed: 'Whether secrecy is on for each site did not read.',
  /** The noun of the list, for its empty words. */
  noun: 'jobs',
  /** With no job that names a GC. The press goes where a job gets one. */
  none: 'No job names a GC yet.',
  noneNext: 'Open Jobs',
  noneTail: 'to name the GC on a job.',
  noneTo: '/jobs',
  /** A job whose name is blank. */
  noName: 'A job with no name',
  /** On the picked job's line, and the press that lets it go. */
  picked: 'Picked',
  pickAnother: 'Pick another job',
  pickedReading: 'Reading the job…',
  /** The line over the quiet press at the foot. */
  standardLead: 'The builder’s own walk of levels is kept apart from the three papers.',
  standardPress: 'Change the builder’s standard words',
  /** On the standard words: what they are, and that no job's paper reads them. */
  standardTitle: 'The builder’s standard words',
  standardNote: 'These words are what a GC walks on the builder’s link. They do not reach a job’s paper. The company’s secrecy papers are in the Contract library.',
  /** The way back from the standard words. */
  back: 'Which job?',
} as const

/**
 * The top of the screen while the Contract library holds no paper ticked **Secrecy agreement**: a site's panel then
 * has nothing to list, and no paper can be asked of anyone. It names the press that mends it, since it is the first
 * thing a person reads here.
 */
export const JOB_FIRST_NO_PAPERS = {
  main: 'No paper in the Contract library is ticked Secrecy agreement yet.',
  how: 'Open the Contract library, press Edit on a paper, and tick Secrecy agreement. The site’s panel then lists it.',
  press: 'Open the Contract library',
} as const

/** The second and third steps, under a picked job: our own people, and outside companies. */
export const JOB_FIRST_SITE_WORDS = {
  ours: 'Our own people',
  oursSays: 'Secrecy for the site asks each of our people to sign one paper before a job there opens.',
  /** A job in a development: the development's page is where its secrecy is turned on and off. */
  inDevelopment: 'This job is in a development. Secrecy for the whole development is turned on from its page.',
  openDevelopment: 'Open the development',
  /** A job with no address and no development has no site. */
  noSite: 'This job has no address on file, so it has no site. Type the address on the job first.',
  openJobs: 'Open Jobs',
  outside: 'Outside companies',
  outsideSays: 'A supply house, or a sub that is a company, signs its own paper for the site.',
  /** Over the papers a company can be sent: each is ticked Secrecy agreement. */
  sendLead: 'Send one of these to a company. The send window asks which site it is for.',
  /** The press beside a paper: it opens Send a paper on that paper. */
  send: (paperName: string) => `Send ${paperName}`,
  /** The site to name in the send window, said beside the presses so it can be read off. */
  nameThisSite: 'In the window, press Which site is it for? and pick',
  readFailed: 'The Contract library did not read.',
} as const

/** A job on the list, as the screen reads it. */
export type JobFirstJob = {
  id: string
  name: string
  /** The job's number as the office says it. Empty when it has none. */
  number: string
  address: string
  /** The customer who is the job's GC, or null. */
  gcCustomerId: string | null
  /** The development the job is in, or null. A job in one reads the development's secrecy. */
  developmentId: string | null
  /** The GC's name. Empty when the job names none, or the name did not read. */
  gcName: string
  /** When the job was made, for newest first. */
  createdAt: string | null
}

/** A row of `jobs_ledger`, as far as the list reads it. */
export type JobFirstJobRow = { id: string; job_name: string | null; job_address: string | null; hcp_number: string | null; click_number: string | null; gc_customer_id: string | null; development_id?: string | null; created_at: string | null }

/** A job's row and its GC's name, as the list keeps it. */
export function jobFirstJobFromRow(row: JobFirstJobRow, gcNames: ReadonlyMap<string, string>): JobFirstJob {
  return {
    id: row.id,
    name: (row.job_name ?? '').trim(),
    number: (row.hcp_number ?? '').trim() || (row.click_number ?? '').trim(),
    address: (row.job_address ?? '').trim(),
    gcCustomerId: row.gc_customer_id,
    developmentId: row.development_id ?? null,
    gcName: (row.gc_customer_id ? gcNames.get(row.gc_customer_id) : '') ?? '',
    createdAt: row.created_at,
  }
}

/** Newest first. A job with no date goes last, and two of one date keep a steady order. */
export function jobsNewestFirst(jobs: ReadonlyArray<JobFirstJob>): JobFirstJob[] {
  return [...jobs].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}

const fold = (words: string): string => words.toLowerCase().replace(/\s+/g, ' ').trim()

/** The jobs the box leaves: every typed word is in the job's name, number, address or GC. Nothing typed leaves them all. */
export function jobsMatching(jobs: ReadonlyArray<JobFirstJob>, typed: string): JobFirstJob[] {
  const words = fold(typed).split(' ').filter(Boolean)
  if (words.length === 0) return [...jobs]
  return jobs.filter((j) => {
    const hay = fold(`${j.name} ${j.number} ${j.address} ${j.gcName}`)
    return words.every((w) => hay.includes(w))
  })
}

/**
 * The line over the list: how many jobs it shows, each count marked as a value. A list that read its limit says so,
 * since an older job is not on it.
 */
export function jobFirstCountWords(shown: number, total: number, limit: number, typed: string): string {
  const jobs = (n: number) => (n === 1 ? 'job' : 'jobs')
  if (typed.trim()) return `${val('count', String(shown))} of ${val('count', String(total))} ${jobs(total)} with a GC.`
  if (total >= limit) return `The newest ${val('count', String(total))} jobs with a GC.`
  return `${val('count', String(total))} ${jobs(total)} with a GC, newest first.`
}

/**
 * What a job's line leads with: its address, since a job happens at an address (the owner, 2026-11-30). A job with no
 * address on file leads with its name.
 */
export function jobFirstHead(job: JobFirstJob): string {
  return job.address.trim() || job.name.trim() || JOB_FIRST_WORDS.noName
}

/**
 * The line under it: the job's name when the address leads, its number, its GC, and how far its paper has come.
 * `says` is the site's fact, its values marked with `val`, so the line is drawn with `ValueSentence`.
 */
export function jobFirstLine(job: JobFirstJob, says = ''): string {
  const name = job.address.trim() ? job.name.trim() : ''
  return [name, job.number ? `Job ${job.number}` : '', job.gcName ? `GC: ${job.gcName}` : 'No GC on this job', says].filter(Boolean).join(' · ')
}

/** How many letters the box takes before it looks through every job. */
export const JOB_FIRST_FIND_MIN = 2

/** The jobs a find through every job adds: those the list does not already hold. */
export function otherJobs(found: ReadonlyArray<JobFirstJob>, listed: ReadonlyArray<JobFirstJob>): JobFirstJob[] {
  const have = new Set(listed.map((j) => j.id))
  return found.filter((j) => !have.has(j.id))
}

/** Over the jobs a find added: how many, the count marked as a value. */
export function otherJobsWords(n: number): string {
  return `${val('count', String(n))} other ${n === 1 ? 'job' : 'jobs'}, with no GC or older than the list.`
}

/**
 * What a pick opens: the job's site. A lone job's site is its address, and this screen is a door to its secrecy, as
 * the job's own Documents tab is. A job in a development reads the development's secrecy, and its door is the
 * development's page. A job with neither has no site.
 */
export type JobFirstSite =
  | { kind: 'address'; site: SecrecySite; address: string }
  | { kind: 'development'; site: SecrecySite; href: string }
  | { kind: 'none' }

export function jobFirstSite(job: Pick<JobFirstJob, 'address' | 'developmentId'>): JobFirstSite {
  const door = jobSecrecyDoor({ development_id: job.developmentId, job_address: job.address })
  if (!door) return { kind: 'none' }
  if (job.developmentId) return { kind: 'development', site: door.site, href: developmentPageHref(job.developmentId) }
  return { kind: 'address', site: door.site, address: job.address.trim() }
}
