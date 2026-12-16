/**
 * The Sub NDA, job first (punch list #456; card #457): the address's two screens and its picked job, the list's order
 * and its find, and the site a pick opens. Every name here is made up.
 */
import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { DOCUMENT_BUILDERS } from './builders'
import {
  JOB_FIRST_NO_PAPERS,
  JOB_FIRST_SITE_WORDS,
  JOB_FIRST_STEPS,
  jobFirstCountWords,
  jobFirstHead,
  jobFirstJobFromRow,
  jobFirstLine,
  jobFirstScreenFromSearch,
  jobFirstSite,
  jobsMatching,
  jobsNewestFirst,
  otherJobs,
  otherJobsWords,
  pickedJobFromSearch,
  withJobFirstScreen,
  withPickedJob,
  type JobFirstJob,
} from './jobFirst'

const job = (over: Partial<JobFirstJob> = {}): JobFirstJob => ({ id: 'j1', name: 'ZZ Test clubhouse', number: 'J900', address: '200 Example Avenue', gcCustomerId: 'gc-1', developmentId: null, gcName: 'Pennywhistle Builders', createdAt: '2026-11-20T15:00:00.000Z', ...over })


describe('the address of a builder that opens on the job', () => {
  it('opens Which job? on the builder’s own address', () => {
    for (const search of ['', '?tab=builder&builder=sub-nda', 'tab=builder&builder=sub-nda&job=j1', '?words=', '?words=other']) expect(jobFirstScreenFromSearch(search)).toBe('jobs')
  })

  it('opens the standard words on their key, and on a side from a link made before this change', () => {
    expect(jobFirstScreenFromSearch('?tab=builder&builder=sub-nda&words=standard')).toBe('words')
    expect(jobFirstScreenFromSearch('?tab=builder&builder=sub-nda&side=share')).toBe('words')
    expect(jobFirstScreenFromSearch(new URLSearchParams('words=standard&side=share'))).toBe('words')
  })

  it('writes the standard words’ key, drops the picked job under it, and keeps every other key', () => {
    expect(withJobFirstScreen('?tab=builder&builder=sub-nda&job=j1', 'words').toString()).toBe('tab=builder&builder=sub-nda&words=standard')
    expect(withJobFirstScreen('?tab=builder&builder=sub-nda&side=share', 'words').toString()).toBe('tab=builder&builder=sub-nda&side=share&words=standard')
  })

  it('goes back to Which job? on one form of address: no key for the words and no side', () => {
    expect(withJobFirstScreen('?tab=builder&builder=sub-nda&words=standard&side=share', 'jobs').toString()).toBe('tab=builder&builder=sub-nda')
    expect(withJobFirstScreen('?tab=builder&builder=sub-nda', 'jobs').toString()).toBe('tab=builder&builder=sub-nda')
  })

  it('reads and writes the picked job, and reads none under the standard words', () => {
    expect(pickedJobFromSearch('?tab=builder&builder=sub-nda')).toBeNull()
    expect(pickedJobFromSearch('?tab=builder&builder=sub-nda&job=%20')).toBeNull()
    expect(pickedJobFromSearch('?tab=builder&builder=sub-nda&job=j1')).toBe('j1')
    expect(pickedJobFromSearch('?tab=builder&builder=sub-nda&job=j1&words=standard')).toBeNull()
    expect(withPickedJob('?tab=builder&builder=sub-nda', 'j1').toString()).toBe('tab=builder&builder=sub-nda&job=j1')
    expect(withPickedJob('?tab=builder&builder=sub-nda&job=j1', null).toString()).toBe('tab=builder&builder=sub-nda')
  })

  it('round trips each screen', () => {
    for (const screen of ['jobs', 'words'] as const) expect(jobFirstScreenFromSearch(withJobFirstScreen('?tab=builder&builder=sub-nda', screen))).toBe(screen)
  })

  it('marks the Sub NDA, and no other builder, as one that opens on the job', () => {
    expect(DOCUMENT_BUILDERS.filter((b) => b.jobFirst).map((b) => b.id)).toEqual(['sub-nda'])
  })

  it('names three steps, in the order the work goes', () => {
    expect(JOB_FIRST_STEPS.map((s) => `${s.n} ${s.name}`)).toEqual(['1 Which job?', '2 Our own people', '3 Outside companies'])
  })
})

describe('the list of jobs', () => {
  it('reads a row with its GC’s name, and the number the office says', () => {
    const names = new Map([['gc-1', 'Pennywhistle Builders']])
    expect(jobFirstJobFromRow({ id: 'j1', job_name: ' ZZ Test clubhouse ', job_address: ' 200 Example Avenue ', hcp_number: '', click_number: 'J900', gc_customer_id: 'gc-1', created_at: '2026-11-20T15:00:00.000Z' }, names)).toEqual(job())
    expect(jobFirstJobFromRow({ id: 'j2', job_name: null, job_address: null, hcp_number: 'H7', click_number: 'J901', gc_customer_id: 'gc-2', development_id: 'dev-9', created_at: null }, names)).toEqual({ id: 'j2', name: '', number: 'H7', address: '', gcCustomerId: 'gc-2', developmentId: 'dev-9', gcName: '', createdAt: null })
  })

  it('is newest first, with an undated job last and a steady order for two of one date', () => {
    const jobs = [job({ id: 'a', createdAt: null }), job({ id: 'b', createdAt: '2026-11-01T00:00:00Z' }), job({ id: 'c', name: 'ZZ Test duplex', createdAt: '2026-11-20T00:00:00Z' }), job({ id: 'd', name: 'ZZ Test annex', createdAt: '2026-11-20T00:00:00Z' })]
    expect(jobsNewestFirst(jobs).map((j) => j.id)).toEqual(['d', 'c', 'b', 'a'])
  })

  it('finds a job by its name, number, address or GC, every typed word at once', () => {
    const jobs = [job(), job({ id: 'j2', name: 'ZZ Test duplex, lot 4', number: 'J901', address: '14 Sample Lane', gcName: 'Quillfeather Homes' })]
    expect(jobsMatching(jobs, '').map((j) => j.id)).toEqual(['j1', 'j2'])
    expect(jobsMatching(jobs, '  ').map((j) => j.id)).toEqual(['j1', 'j2'])
    expect(jobsMatching(jobs, 'DUPLEX').map((j) => j.id)).toEqual(['j2'])
    expect(jobsMatching(jobs, 'j900').map((j) => j.id)).toEqual(['j1'])
    expect(jobsMatching(jobs, 'sample  lane').map((j) => j.id)).toEqual(['j2'])
    expect(jobsMatching(jobs, 'pennywhistle example').map((j) => j.id)).toEqual(['j1'])
    expect(jobsMatching(jobs, 'pennywhistle lane')).toEqual([])
  })

  it('leads a line with the job’s address, and with its name when no address is on file', () => {
    expect(jobFirstHead(job())).toBe('200 Example Avenue')
    expect(jobFirstHead(job({ address: ' ' }))).toBe('ZZ Test clubhouse')
    expect(jobFirstHead(job({ address: '', name: '' }))).toBe('A job with no name')
  })

  it('says the job’s name, number and GC under the address, then how far its paper has come', () => {
    expect(jobFirstLine(job())).toBe('ZZ Test clubhouse · Job J900 · GC: Pennywhistle Builders')
    expect(jobFirstLine(job(), 'asked ⟪day|Nov 29⟫')).toBe('ZZ Test clubhouse · Job J900 · GC: Pennywhistle Builders · asked ⟪day|Nov 29⟫')
    // The name leads when there is no address, so the line under it does not say it twice.
    expect(jobFirstLine(job({ address: '' }))).toBe('Job J900 · GC: Pennywhistle Builders')
    expect(jobFirstLine(job({ number: '', address: ' ', gcName: '' }))).toBe('No GC on this job')
  })

  it('adds the jobs a find through every job brought that the list does not hold', () => {
    const listed = [job(), job({ id: 'j2' })]
    expect(otherJobs([job({ id: 'j2' }), job({ id: 'j9', gcCustomerId: null, gcName: '' })], listed).map((j) => j.id)).toEqual(['j9'])
    expect(otherJobs([], listed)).toEqual([])
    expect(plainSentence(otherJobsWords(1))).toBe('1 other job, with no GC or older than the list.')
    expect(plainSentence(otherJobsWords(3))).toBe('3 other jobs, with no GC or older than the list.')
  })

  it('counts the list, the find and a list that read its limit', () => {
    expect(plainSentence(jobFirstCountWords(3, 3, 200, ''))).toBe('3 jobs with a GC, newest first.')
    expect(plainSentence(jobFirstCountWords(1, 1, 200, ''))).toBe('1 job with a GC, newest first.')
    expect(plainSentence(jobFirstCountWords(2, 14, 200, 'lane'))).toBe('2 of 14 jobs with a GC.')
    expect(plainSentence(jobFirstCountWords(200, 200, 200, ''))).toBe('The newest 200 jobs with a GC.')
    expect(jobFirstCountWords(3, 3, 200, '')).toContain('⟪count|3⟫')
  })
})

describe('what a pick opens: the job’s site', () => {
  it('opens a lone job’s address as its site, and this screen is a door to it', () => {
    expect(jobFirstSite(job())).toEqual({ kind: 'address', site: { address: '200 Example Avenue' }, address: '200 Example Avenue' })
  })

  it('opens the development’s secrecy for a job in one, with the way to the development’s page', () => {
    expect(jobFirstSite(job({ developmentId: 'dev-1' }))).toEqual({ kind: 'development', site: { developmentId: 'dev-1' }, href: '/developments/dev-1' })
  })

  it('has no site for a job with no address and no development', () => {
    expect(jobFirstSite(job({ address: ' ', developmentId: null }))).toEqual({ kind: 'none' })
  })

  it('says, where no paper is ticked Secrecy agreement, what is missing and the press that mends it', () => {
    expect(JOB_FIRST_NO_PAPERS.main).toBe('No paper in the Contract library is ticked Secrecy agreement yet.')
    expect(JOB_FIRST_NO_PAPERS.how).toContain('press Edit on a paper, and tick Secrecy agreement')
    expect(JOB_FIRST_NO_PAPERS.press).toBe('Open the Contract library')
    expect(JOB_FIRST_SITE_WORDS.send('Sample vendor paper')).toBe('Send Sample vendor paper')
  })
})
