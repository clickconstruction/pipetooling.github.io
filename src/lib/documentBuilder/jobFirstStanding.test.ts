/**
 * How far a job's site has come (punch list #456, step 2; card #457): secrecy on, off, or no site, the fact beside
 * each chip, and each job's facts from the sites whose secrecy is on. Every name here is made up.
 */
import { describe, expect, it } from 'vitest'
import type { SiteSecrecyRow } from '../addresses/siteSecrecy'
import { plainSentence } from '../valuesInPlace'
import { NO_JOB_SITE_FACTS, jobSiteFactsFrom, jobSiteStanding, jobSiteStandingKind, type JobSiteFacts } from './jobFirstStanding'

const TODAY = '2026-11-30'
const facts = (over: Partial<JobSiteFacts> = {}): JobSiteFacts => ({ ...NO_JOB_SITE_FACTS, ...over })
const on = (over: Partial<NonNullable<JobSiteFacts['on']>> = {}) => ({ id: 'site-1', since: '2026-11-28', paperName: 'Sample read-in', signed: 3, ...over })
const standing = (over: Partial<JobSiteFacts> = {}) => {
  const s = jobSiteStanding(facts(over), TODAY)
  return { kind: s.kind, tone: s.tone, chip: s.chip, says: plainSentence(s.says) }
}

describe('where a job’s site stands', () => {
  it('is off while no paper is asked at the site', () => {
    expect(standing()).toEqual({ kind: 'secrecy-off', tone: 'wait', chip: 'Secrecy off', says: 'no paper asked at this site' })
  })

  it('is on with the day it was turned on and how many have signed', () => {
    expect(standing({ on: on() })).toEqual({ kind: 'secrecy-on', tone: 'ok', chip: 'Secrecy on', says: 'since Nov 28 · 3 people have signed' })
    expect(standing({ on: on({ signed: 1 }) }).says).toBe('since Nov 28 · 1 person has signed')
    expect(standing({ on: on({ signed: 0 }) }).says).toBe('since Nov 28 · nobody has signed yet')
    // Who signed did not read: the day still shows, and no count is guessed.
    expect(standing({ on: on({ signed: null }) }).says).toBe('since Nov 28')
    // A day in another year names its year.
    expect(standing({ on: on({ since: '2025-12-30', signed: null }) }).says).toBe('since Dec 30, 2025')
  })

  it('marks the day and the count as values', () => {
    expect(jobSiteStanding(facts({ on: on() }), TODAY).says).toBe('since ⟪day|Nov 28⟫ · ⟪count|3 people⟫ have signed')
  })

  it('has no site for a job with no address and no development', () => {
    expect(standing({ hasSite: false })).toEqual({ kind: 'no-site', tone: 'wait', chip: 'No site', says: 'no address on file' })
    expect(jobSiteStandingKind(facts({ hasSite: false, on: on() }))).toBe('secrecy-on')
  })
})

const row = (over: Partial<SiteSecrecyRow> = {}): SiteSecrecyRow => ({ id: 'site-1', development_id: null, address_key: '200 example ave', address: '200 Example Avenue', book_document_id: 'book-1', paper_name: 'Sample read-in', turned_on_at: '2026-11-29T03:30:00.000Z', turned_off_at: null, ...over })

describe('each job’s facts, from the sites whose secrecy is on', () => {
  const jobs = [
    { id: 'j1', developmentId: null, addressKeys: ['200 example avenue', '200 example ave'] },
    { id: 'j2', developmentId: null, addressKeys: ['14 sample lane'] },
    { id: 'j3', developmentId: 'dev-1', addressKeys: ['200 example ave'] },
    { id: 'j4', developmentId: null, addressKeys: [] },
  ]

  it('reads a lone job’s site by any spelling of its address, on the day in the company’s zone', () => {
    const got = jobSiteFactsFrom({ jobs, live: [row()], counts: new Map([['site-1', { jobs: 2, signed: 3 }]]) })
    // 03:30 UTC on the 29th is still the 28th in the company's zone.
    expect(got.get('j1')).toEqual({ hasSite: true, on: { id: 'site-1', since: '2026-11-28', paperName: 'Sample read-in', signed: 3 } })
    expect(got.get('j2')).toEqual({ hasSite: true, on: null })
  })

  it('reads a job in a development by the development’s row, never by an address it shares', () => {
    const got = jobSiteFactsFrom({ jobs, live: [row()], counts: new Map() })
    expect(got.get('j3')?.on).toBeNull()
    const dev = jobSiteFactsFrom({ jobs, live: [row({ id: 'site-2', development_id: 'dev-1', address_key: null, address: null })], counts: new Map() })
    expect(dev.get('j3')?.on).toEqual({ id: 'site-2', since: '2026-11-28', paperName: 'Sample read-in', signed: null })
    // The development's row is not a lone job's site.
    expect(dev.get('j1')?.on).toBeNull()
  })

  it('leaves out a site that was turned off, and says a job with no address has no site', () => {
    const got = jobSiteFactsFrom({ jobs, live: [row({ turned_off_at: '2026-11-30T00:00:00.000Z' })], counts: new Map() })
    expect(got.get('j1')?.on).toBeNull()
    expect(got.get('j4')).toEqual({ hasSite: false, on: null })
  })
})
