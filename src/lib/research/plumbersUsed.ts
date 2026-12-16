/**
 * Permits, who plumbs for a name (punch lists #405 and #465; gathered here for punch list #464, step 4):
 * the plumbers a list of jobs names, counted, how tied a builder is to one, and the words a profile's
 * *Who they use* says. Market, a company's profile and the morning's research note all count through
 * this file, so the three cannot disagree. It reads nothing of Market's, so the edge can hold it.
 * Pure: no React, no Supabase, no browser.
 */
import { plumberKey } from '../../../supabase/functions/_shared/scoreboardMonth'
import { val } from '../valuesInPlace'
import type { BuilderRow } from './permitBuilders'
import { plumbingOnFile, type ResearchPermitRow } from './permitResearch'

/** The spelling a name is written in most, the first seen on a tie. */
function mostUsed(names: ReadonlyMap<string, number>): string {
  let best = ''
  let n = 0
  for (const [name, count] of names) {
    if (count > n) {
      best = name
      n = count
    }
  }
  return best
}

export type PlumberJobs = { key: string; name: string; jobs: number }

/**
 * Plumbers by the permits that name them, the most first, the whole list. Two spellings of one keyed
 * name are one plumber, under the spelling written most. The Market's top five and the Scoreboard's
 * whole list (punch list #466) both count through this, so the two pages cannot disagree.
 */
export function plumbersCounted(plumbers: Iterable<string | null | undefined>): PlumberJobs[] {
  const byKey = new Map<string, { names: Map<string, number>; jobs: number }>()
  for (const written of plumbers) {
    const plumber = (written ?? '').trim()
    if (plumber === '') continue
    const key = plumberKey(plumber)
    const p = byKey.get(key) ?? { names: new Map<string, number>(), jobs: 0 }
    byKey.set(key, p)
    p.jobs += 1
    p.names.set(plumber, (p.names.get(plumber) ?? 0) + 1)
  }
  return [...byKey.entries()].map(([key, p]) => ({ key, name: mostUsed(p.names), jobs: p.jobs })).sort((x, y) => y.jobs - x.jobs || x.name.localeCompare(y.name))
}

/** How tied a builder is to one plumber. */
export type BuilderTie = 'uses_one' | 'leans' | 'shops'

/** A builder is judged from this many jobs with a named plumber. */
export const TIE_MIN_JOBS = 3

/** One plumber on three in four of a builder's named jobs uses one, on half leans, on fewer shops around. */
export function tieOf(topJobs: number, namedJobCount: number): BuilderTie {
  if (topJobs * 4 >= namedJobCount * 3) return 'uses_one'
  return topJobs * 2 >= namedJobCount ? 'leans' : 'shops'
}

// ---------- a name's own plumbers ----------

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
export function plumbersUsed(permits: readonly Pick<ResearchPermitRow, 'plumber' | 'plumber_permit_on'>[], row?: ProfilePlumberRow): ProfilePlumbers {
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
