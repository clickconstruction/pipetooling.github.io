/**
 * How far a job's site has come, on its line of **Which job?** (punch list #456, step 2; card #457). The company's
 * secrecy papers are three fixed papers, so a job's line no longer says how far a paper built from levels has come.
 * It says whether secrecy is on for the job's site:
 *
 *   - **Secrecy off**: no paper is asked of anyone at the site.
 *   - **Secrecy on**: the site asks our own people to sign its paper before a job there opens. The line says since
 *     when, and how many have signed.
 *   - **No site**: the job has no address and is in no development, so there is nothing to turn on.
 *
 * Two jobs at one address read the same, since the site is the address. That is why a line leads with it.
 *
 * Pure: no React, no supabase. The site's own rules are `lib/addresses/siteSecrecy.ts`.
 */
import { dayWithItsYear } from '../dayWithItsYear'
import { countWords, type SecrecyCounts, type SiteSecrecyRow } from '../addresses/siteSecrecy'
import { val } from '../valuesInPlace'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import type { BuilderChipTone } from './builders'

export type JobSiteStandingKind = 'secrecy-on' | 'secrecy-off' | 'no-site'

/** What is known of one job's site. */
export type JobSiteFacts = {
  /** False when the job has no address and is in no development. */
  hasSite: boolean
  /**
   * The site's secrecy while it is on: the day it was turned on (`YYYY-MM-DD`, the company's zone), its paper by
   * name, and how many people have signed. `signed` is null when that count did not read.
   */
  on: { id: string; since: string; paperName: string; signed: number | null } | null
}

export const NO_JOB_SITE_FACTS: JobSiteFacts = { hasSite: true, on: null }

export type JobSiteStanding = {
  kind: JobSiteStandingKind
  tone: BuilderChipTone
  /** The chip at the end of the line. */
  chip: string
  /** The fact beside it, its values marked with `val`: *since Nov 28 · 3 people have signed*. */
  says: string
}

export const JOB_SITE_STANDING_CHIPS: Record<JobSiteStandingKind, { tone: BuilderChipTone; chip: string }> = {
  'secrecy-on': { tone: 'ok', chip: 'Secrecy on' },
  'secrecy-off': { tone: 'wait', chip: 'Secrecy off' },
  'no-site': { tone: 'wait', chip: 'No site' },
}

export function jobSiteStandingKind(facts: JobSiteFacts): JobSiteStandingKind {
  if (facts.on) return 'secrecy-on'
  return facts.hasSite ? 'secrecy-off' : 'no-site'
}

const PERSON = ['person', 'people'] as const

/** Where a job's site stands: its chip, and the fact beside it. `today` gives a day in another year its year. */
export function jobSiteStanding(facts: JobSiteFacts, today: string): JobSiteStanding {
  const kind = jobSiteStandingKind(facts)
  let says = 'no address on file'
  if (kind === 'secrecy-off') says = 'no paper asked at this site'
  if (facts.on) {
    const since = `since ${val('day', dayWithItsYear(facts.on.since, today))}`
    const signed = facts.on.signed == null ? '' : facts.on.signed === 0 ? 'nobody has signed yet' : `${val('count', countWords(facts.on.signed, PERSON))} ${facts.on.signed === 1 ? 'has' : 'have'} signed`
    says = [since, signed].filter(Boolean).join(' · ')
  }
  return { kind, ...JOB_SITE_STANDING_CHIPS[kind], says }
}

/** A job, as far as its site is read: its development, and the keys its address reads as, every spelling kept as one place. */
export type JobSiteKeys = { id: string; developmentId: string | null; addressKeys: ReadonlyArray<string> }

/**
 * Each job's facts, from the sites whose secrecy is on. A job in a development reads the development's row. A lone
 * job reads the row of its address, by any spelling answered as the same place. `counts` holds who signed, by the
 * site's row, for the rows whose count read.
 */
export function jobSiteFactsFrom(input: { jobs: ReadonlyArray<JobSiteKeys>; live: ReadonlyArray<SiteSecrecyRow>; counts: ReadonlyMap<string, SecrecyCounts> }): Map<string, JobSiteFacts> {
  const on = input.live.filter((r) => r.turned_off_at == null)
  const out = new Map<string, JobSiteFacts>()
  for (const job of input.jobs) {
    const row = job.developmentId ? on.find((r) => r.development_id === job.developmentId) : on.find((r) => !r.development_id && r.address_key != null && job.addressKeys.includes(r.address_key))
    out.set(job.id, {
      hasSite: job.developmentId != null || job.addressKeys.length > 0,
      on: row ? { id: row.id, since: calendarYmdInAppTzFromIso(row.turned_on_at), paperName: row.paper_name, signed: input.counts.get(row.id)?.signed ?? null } : null,
    })
  }
  return out
}
