/**
 * Permits, a company's profile (punch list #465, step 2): one page a name, from rows the tab already
 * reads. The name's row on Builders and its two shares, and its own commercial building permits of
 * twelve months with where each stands with us. No React, no Supabase.
 *
 * Four things the page says the way the app counts them, where the card's drawing guessed:
 *   - A job is open while no plumbing permit sits on it. That is the count in the list's *Open now*
 *     column, so the tile, the list and the column are one rule. An answer of ours does not close it
 *     here: a job we passed is still theirs to talk about, and its chip says where it stands.
 *   - A chip's words are the app's own (`PLACE_WORDS`, `CLOSED_WORDS` and the count's pass reasons).
 *   - *Who they use* is counted on the jobs whose plumbing permit names a plumber, and says how many
 *     those are. A city that never names one has no plumbers to count.
 *   - Builders counts every permit of the name, the ones read back as history among them. The page's
 *     own read is the skim's, which leaves those out. So *Who they use*, the line over the jobs and
 *     the open tile take what the page does not hold from the name's row on Builders: its permits
 *     with a plumbing permit, and its open ones (finding 895). The page's numbers add up to the row.
 *   - *Also files as* is every other spelling of the company on the name's own permits. Two names the
 *     app has not folded are still two profiles.
 */
import { contactParts } from '../../../supabase/functions/_shared/permitLookup'
import { pluralNoun } from '../batchWords'
import { val } from '../valuesInPlace'
import { shareWords, type BuilderShare } from './builderShare'
import { CLOSED_WORDS, PLACE_WORDS, builderName, ourBidsWords, passReasonWords, placeOf, type BuilderRow, type ClosedWhy, type PermitPlace } from './permitBuilders'
import { TIE_MIN_JOBS, plumberKey, plumbersCounted, tieOf, type BuilderTie, type PlumberJobs } from './permitMarketShape'
import { reachDay } from './permitReach'
import { plumbingOnFile, shortMoney, type ResearchPermitRow } from './permitResearch'
import { filedWords, skimTitle } from './permitSkim'

/** What the page reads of a permit. Every field is on the tab's own read. */
export type ProfilePermit = Pick<
  ResearchPermitRow,
  'id' | 'city' | 'stage' | 'project_name' | 'work_type' | 'area_sf' | 'address' | 'filed_on' | 'declared_value' | 'contact' | 'plumber' | 'plumber_permit_on' | 'verdict' | 'verdict_reason_code'
>

const newestFirst = (a: Pick<ProfilePermit, 'filed_on' | 'id'>, b: Pick<ProfilePermit, 'filed_on' | 'id'>): number => (b.filed_on ?? '').localeCompare(a.filed_on ?? '') || a.id.localeCompare(b.id)

// ---------- working on now ----------

/** Where a job stands with us, as its chip says it. */
export type JobStanding = { place: PermitPlace; why: ClosedWhy | null; words: string }

/** "Skim", "Investigating", "Pursuing", "Passed: too far", "Not pursuing: could not reach anyone", "Has a plumber". */
export function jobStanding(row: Pick<ProfilePermit, 'verdict' | 'plumber' | 'plumber_permit_on' | 'verdict_reason_code'>): JobStanding {
  const { place, why } = placeOf(row)
  if (place !== 'closed' || why == null) return { place, why: null, words: PLACE_WORDS[place] }
  if (why === 'plumber') return { place, why, words: CLOSED_WORDS.plumber }
  return { place, why, words: `${CLOSED_WORDS[why]}: ${passReasonWords(row.verdict_reason_code)}` }
}

/** One row of *Working on now*. */
export type ProfileJob = {
  id: string
  /** "New commercial, 6,200 sq ft" or the feed's project name. */
  title: string
  /** "$2.4M", or null when the permit declares nothing. */
  money: string | null
  /** The street, or what stands in for one. */
  address: string
  city: string
  /** "applied 6 days ago". */
  filed: string
  standing: JobStanding
}

/** The name's open jobs: its permits of twelve months with no plumbing permit on file, the newest first. */
export function openJobs(permits: readonly ProfilePermit[], todayYmd: string): ProfileJob[] {
  return permits
    .filter((r) => !plumbingOnFile(r))
    .sort(newestFirst)
    .map((r) => ({
      id: r.id,
      title: skimTitle(r),
      money: shortMoney(r.declared_value),
      address: (r.address ?? '').trim() || 'No address on the permit',
      city: r.city,
      filed: filedWords(r, todayYmd),
      standing: jobStanding(r),
    }))
}

/**
 * The open permits Builders counts for the name that are not jobs on the page (finding 895). The list counts every
 * permit of the name and the page lists the skim's, so a permit the skim never held is open there and not here.
 */
export function openElsewhere(row: Pick<BuilderRow, 'open'>, jobs: number): number {
  return Math.max(0, row.open - jobs)
}

/**
 * Over the list: "5 open jobs in 2 cities", and how many more of the name's permits have a plumbing permit.
 * `elsewhere` is the open permits Builders counts that the page does not list: the line says them, so the page's
 * numbers add up to the name's row on Builders.
 */
export function openJobsWords(jobs: readonly ProfileJob[], permits: number, elsewhere = 0): string {
  const cities = new Set(jobs.map((j) => j.city)).size
  const open = `${val('open', String(jobs.length))} open ${pluralNoun('job', jobs.length)}${cities > 1 ? ` in ${val('cities', String(cities))} cities` : ''}`
  const taken = Math.max(0, permits - jobs.length)
  if (jobs.length === 0) {
    if (elsewhere > 0) return `No job is listed here. Builders counts ${val('elsewhere', String(elsewhere))} ${pluralNoun('permit', elsewhere)} with no plumbing permit${taken > 0 ? ` and ${val('taken', String(taken))} with one` : ''}.`
    return taken === 0 ? 'No permit in the last twelve months.' : `Nothing open now. A plumbing permit is on each of their ${val('taken', String(taken))} ${pluralNoun('permit', taken)}.`
  }
  const more = elsewhere > 0 ? ` Builders counts ${val('elsewhere', String(elsewhere))} more with no plumbing permit, not listed here.` : ''
  return `${taken === 0 ? `${open}. No plumbing permit is on any of them.` : `${open}. ${val('taken', String(taken))} more ${taken === 1 ? 'has' : 'have'} a plumbing permit.`}${more}`
}

// ---------- the names it files under, and who files ----------

const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()

/** How a name is counted on a list of spellings: the most used first, then by the alphabet. */
function counted(names: Iterable<string>): Array<{ name: string; permits: number }> {
  const counts = new Map<string, { name: string; permits: number }>()
  for (const written of names) {
    const name = written.replace(/\s+/g, ' ').trim()
    if (name === '') continue
    const k = name.toLowerCase()
    const c = counts.get(k) ?? { name, permits: 0 }
    counts.set(k, c)
    c.permits += 1
  }
  return [...counts.values()].sort((a, b) => b.permits - a.permits || a.name.localeCompare(b.name))
}

/** The other spellings of the company on the name's own permits, the most used first. Never the page's own name. */
export function filesAs(row: Pick<BuilderRow, 'name' | 'sample_contact' | 'key'>, permits: readonly Pick<ProfilePermit, 'contact'>[]): string[] {
  const own = builderName(row)
  const spelled = permits.map((p) => {
    const { person, company } = contactParts(p.contact)
    return company ?? person ?? ''
  })
  return counted(spelled)
    .map((c) => c.name)
    .filter((n) => !sameName(n, own))
}

/** How many spellings the line names before it counts the rest. */
export const FILES_AS_MAX = 3

/** "also files as Sable Creek Const. LLC · SCC Builders", with "and 2 more" past three. Null when there is one spelling. */
export function filesAsWords(names: readonly string[]): string | null {
  if (names.length === 0) return null
  const more = names.length - FILES_AS_MAX
  return `also files as ${names.slice(0, FILES_AS_MAX).join(' · ')}${more > 0 ? ` and ${more} more` : ''}`
}

/** A person named on the name's permits, and on how many. */
export type ProfileFiler = { name: string; permits: number }

/** The people the name's permits name beside the company, the most permits first. */
export function filers(permits: readonly Pick<ProfilePermit, 'contact'>[]): ProfileFiler[] {
  return counted(
    permits.map((p) => {
      const { person, company } = contactParts(p.contact)
      // A line that is a person alone is the builder itself, not someone who files for it.
      return company ? (person ?? '') : ''
    }),
  )
}

/** "Dana Whitlock, on 4 of the 5." */
export function filerWords(f: ProfileFiler, permits: number): string {
  return `${val('person', f.name)}, on ${val('on', String(f.permits))} of the ${val('of', String(permits))}.`
}

// ---------- who they use ----------

export type ProfilePlumbers = {
  /** The jobs whose plumbing permit names a plumber. */
  named: number
  /** The jobs with a plumbing permit that names nobody the feed can tell from the builder. */
  unnamed: number
  /** Each plumber by its jobs, the most first. */
  list: PlumberJobs[]
  /** Null under three named jobs: too few to judge. */
  tie: BuilderTie | null
  /**
   * The jobs with a plumbing permit that Builders counts for the name and the page's own permits do not hold
   * (finding 895). Nothing without the name's row.
   */
  elsewhere: number
  /** The plumber Builders names for the name, and on how many jobs, where the page's own permits name nobody. */
  listed: PlumberJobs | null
}

/** What *Who they use* reads of the name's row on Builders: its permits, the open ones, and its plumber. */
export type ProfilePlumberRow = Pick<BuilderRow, 'permits' | 'open' | 'plumber' | 'plumber_jobs'>

/**
 * `row` is the name's row on Builders. Its permits less its open ones are the jobs with a plumbing permit by the
 * list's count, which reads history too. What the page's own permits do not hold of those is `elsewhere`, so the
 * page never says *no plumbing permit* beside a list that counts one.
 */
export function plumbersUsed(permits: readonly Pick<ProfilePermit, 'plumber' | 'plumber_permit_on'>[], row?: ProfilePlumberRow): ProfilePlumbers {
  const names = permits.map((p) => (p.plumber ?? '').trim()).filter((n) => n !== '')
  const list = plumbersCounted(names)
  const unnamed = permits.filter((p) => plumbingOnFile(p) && (p.plumber ?? '').trim() === '').length
  const elsewhere = row ? Math.max(0, row.permits - row.open - names.length - unnamed) : 0
  const listedName = (row?.plumber ?? '').trim()
  return {
    named: names.length,
    unnamed,
    list,
    tie: names.length >= TIE_MIN_JOBS ? tieOf(list[0]?.jobs ?? 0, names.length) : null,
    elsewhere,
    listed: names.length === 0 && elsewhere > 0 && listedName !== '' ? { key: plumberKey(listedName), name: listedName, jobs: Math.max(1, row?.plumber_jobs ?? 1) } : null,
  }
}

export const TIE_WORDS: Record<BuilderTie, string> = { uses_one: 'One plumber nearly every time.', leans: 'Leans to one plumber.', shops: 'Shops around.' }

/** How many plumbers the sentence names before it counts the rest. */
export const PLUMBERS_NAMED_MAX = 3

/** "Lone Oak Plumbing on 5 of the 7 jobs that name a plumber. Tri-County Mechanical on 2." The tie's words are the screen's to add. */
export function plumbersUsedWords(p: ProfilePlumbers): string {
  if (p.named === 0) {
    const taken = p.unnamed + p.elsewhere
    if (p.listed) {
      const of = Math.max(taken, p.listed.jobs)
      if (of === 1) return `${val('plumber', p.listed.name)} on the one job with a plumbing permit.`
      return `${val('plumber', p.listed.name)} on ${val('jobs', String(p.listed.jobs))} of the ${val('taken', String(of))} jobs with a plumbing permit.`
    }
    if (taken > 0) return `A plumbing permit is on ${val('unnamed', String(taken))} of their jobs, and none names the plumber.`
    return 'No plumbing permit on any of their jobs yet.'
  }
  const [first, ...rest] = p.list
  if (p.named === 1) return `${val('plumber', first?.name ?? '')} on the one job that names a plumber.`
  const out = [`${val('plumber', first?.name ?? '')} on ${val('jobs', String(first?.jobs ?? 0))} of the ${val('named', String(p.named))} jobs that name a plumber.`]
  for (const next of rest.slice(0, PLUMBERS_NAMED_MAX - 1)) out.push(`${val('plumber', next.name)} on ${val('jobs', String(next.jobs))}.`)
  const others = rest.slice(PLUMBERS_NAMED_MAX - 1)
  if (others.length > 0) out.push(`${val('others', String(others.length))} more on ${val('jobs', String(others.reduce((n, o) => n + o.jobs, 0)))}.`)
  if (p.elsewhere > 0) out.push(`A plumbing permit is on ${val('elsewhere', String(p.elsewhere))} more of their jobs.`)
  return out.join(' ')
}

// ---------- the four tiles ----------

/** "1st", "2nd", "3rd", "4th", "11th", "22nd". */
export function ordinal(n: number): string {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'}`
}

/** One tile: the number, the words under it, and a second line where there is one. */
export type ProfileTile = { key: 'open' | 'share' | 'plumbers' | 'bids'; big: string; words: string; more: string | null }

/**
 * The four numbers at the top. The share tile leads with dollars; a name whose permits declare
 * nothing leads with its permits, and says why.
 */
export function profileTiles(row: Pick<BuilderRow, 'bids'>, share: BuilderShare, jobs: number, plumbers: ProfilePlumbers, elsewhere = 0): ProfileTile[] {
  const permitsLine = `of the permits · ${ordinal(share.permitsRank)}`
  const shareTile: ProfileTile =
    share.dollarsShare == null || share.dollarsRank == null
      ? { key: 'share', big: shareWords(share.permitsShare), words: permitsLine, more: 'No value declared on their permits.' }
      : { key: 'share', big: shareWords(share.dollarsShare), words: `of the dollars declared · ${ordinal(share.dollarsRank)}`, more: `${shareWords(share.permitsShare)} ${permitsLine}` }
  return [
    // The tile counts the jobs the page lists. What Builders counts open beside them is said under it (finding 895).
    { key: 'open', big: String(jobs), words: `${pluralNoun('job', jobs)} open now`, more: elsewhere > 0 ? `${elsewhere} more on Builders, not listed here` : null },
    shareTile,
    plumbers.listed
      ? // The page's own permits name nobody and Builders names one: the tile says the list's count, never *0 plumbers named*.
        { key: 'plumbers', big: String(plumbers.listed.jobs), words: `${pluralNoun('job', plumbers.listed.jobs)} ${plumbers.listed.jobs === 1 ? 'names' : 'name'} ${plumbers.listed.name}`, more: null }
      : { key: 'plumbers', big: String(plumbers.list.length), words: plumbers.named === 0 ? 'plumbers named on their permits' : `${pluralNoun('plumber', plumbers.list.length)} on ${plumbers.named} ${pluralNoun('job', plumbers.named)} that name one`, more: null },
    { key: 'bids', big: String(row.bids), words: `${pluralNoun('bid', row.bids)} from us in two years`, more: null },
  ]
}

// ---------- us and them ----------

/** "No bid in two years." or "5 priced, 3 won in two years, the last on Aug 26." */
export function ourBidsLine(row: Pick<BuilderRow, 'bids' | 'won' | 'last_bid_on'>, todayYmd: string): string {
  if (row.bids === 0) return 'No bid in two years.'
  return `${val('bids', ourBidsWords(row))} in two years${row.last_bid_on ? `, the last on ${val('last', reachDay(row.last_bid_on, todayYmd))}` : ''}.`
}

/** "No mark." or "Marked Good by Dana: pays on time." */
export function markLine(row: Pick<BuilderRow, 'mark' | 'mark_reason' | 'mark_by_name'>): string {
  if (row.mark == null) return 'No mark.'
  const reason = (row.mark_reason ?? '').trim().replace(/[.\s]+$/, '')
  return `Marked ${val('mark', row.mark === 'good' ? 'Good' : 'Avoid')}${row.mark_by_name ? ` by ${row.mark_by_name}` : ''}${reason ? `: ${reason}.` : '.'}`
}
