/**
 * The Sub NDA, job first (punch list #456, step 1): the address's two screens and its picked job, the list's order
 * and its find, and what picking a job does. Every name here is made up.
 */
import { describe, expect, it } from 'vitest'
import type { JobSettingsPaper } from '../jobs/jobPaperSettingsIo'
import type { BookPaperRow, JobRequiredPaper } from '../jobs/jobPapers'
import { plainSentence } from '../valuesInPlace'
import { DOCUMENT_BUILDERS } from './builders'
import {
  JOB_FIRST_NO_LIBRARY,
  JOB_FIRST_STEPS,
  jobFirstCountWords,
  jobFirstDoor,
  jobFirstHead,
  jobFirstJobFromRow,
  jobFirstLine,
  jobFirstScreenFromSearch,
  jobFirstTargetOf,
  jobsMatching,
  jobsNewestFirst,
  libraryBuilds,
  otherJobs,
  otherJobsWords,
  pickOpensWindow,
  pickedJobFromSearch,
  sameHeld,
  setMineFromSearch,
  withJobFirstScreen,
  withPickedJob,
  withSetMine,
  type JobFirstJob,
} from './jobFirst'

const job = (over: Partial<JobFirstJob> = {}): JobFirstJob => ({ id: 'j1', name: 'ZZ Test clubhouse', number: 'J900', address: '200 Example Avenue', gcCustomerId: 'gc-1', gcName: 'Pennywhistle Builders', createdAt: '2026-11-20T15:00:00.000Z', ...over })

const built = (over: Partial<BookPaperRow> = {}): BookPaperRow => ({ id: 'book-1', document_name: 'Sample secrecy paper', book_body_html: null, canonical_document_url: null, form_template_id: null, book_version_date: null, updated_at: null, audience: 'sub', flow_kind: null, settings_def: { topics: [] }, ...over }) as BookPaperRow
const plain = (over: Partial<BookPaperRow> = {}): BookPaperRow => built({ id: 'book-9', document_name: 'Sample site rules', book_body_html: '<p>Words.</p>', settings_def: null, ...over })
const live = (over: Partial<JobRequiredPaper> = {}): JobRequiredPaper => ({ id: 'req-1', paperName: 'Sample secrecy paper', isForm: false, bookDocumentId: 'book-1', ...over })
const set = (over: Partial<JobSettingsPaper> = {}): JobSettingsPaper => ({ requiredPaperId: 'req-1', bookDocumentId: 'book-1', picks: {}, typed: null, basis: null, gcView: 'counts', settingsRevision: 1, bookRevision: 1, signed: 0, ...over }) as JobSettingsPaper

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

  it('keeps Set them myself beside the picked job, and drops it with the job and with the standard words', () => {
    expect(setMineFromSearch('?tab=builder&builder=sub-nda&job=j1')).toBe(false)
    expect(setMineFromSearch('?tab=builder&builder=sub-nda&job=j1&set=mine')).toBe(true)
    // With no job picked the key opens nothing.
    expect(setMineFromSearch('?tab=builder&builder=sub-nda&set=mine')).toBe(false)
    expect(setMineFromSearch('?tab=builder&builder=sub-nda&job=j1&set=other')).toBe(false)
    expect(withSetMine('?tab=builder&builder=sub-nda&job=j1', true).toString()).toBe('tab=builder&builder=sub-nda&job=j1&set=mine')
    expect(withSetMine('?tab=builder&builder=sub-nda&job=j1&set=mine', false).toString()).toBe('tab=builder&builder=sub-nda&job=j1')
    expect(withPickedJob('?tab=builder&builder=sub-nda&job=j1&set=mine', 'j2').toString()).toBe('tab=builder&builder=sub-nda&job=j2')
    expect(withPickedJob('?tab=builder&builder=sub-nda&job=j1&set=mine', null).toString()).toBe('tab=builder&builder=sub-nda')
    expect(withJobFirstScreen('?tab=builder&builder=sub-nda&job=j1&set=mine', 'words').toString()).toBe('tab=builder&builder=sub-nda&words=standard')
  })

  it('round trips each screen', () => {
    for (const screen of ['jobs', 'words'] as const) expect(jobFirstScreenFromSearch(withJobFirstScreen('?tab=builder&builder=sub-nda', screen))).toBe(screen)
  })

  it('marks the Sub NDA, and no other builder, as one that opens on the job', () => {
    expect(DOCUMENT_BUILDERS.filter((b) => b.jobFirst).map((b) => b.id)).toEqual(['sub-nda'])
  })

  it('names four steps, in the order the work goes', () => {
    expect(JOB_FIRST_STEPS.map((s) => `${s.n} ${s.name}`)).toEqual(['1 Which job?', '2 Who sets the levels?', '3 Review the paper', '4 Require it on the job'])
  })
})

describe('the list of jobs', () => {
  it('reads a row with its GC’s name, and the number the office says', () => {
    const names = new Map([['gc-1', 'Pennywhistle Builders']])
    expect(jobFirstJobFromRow({ id: 'j1', job_name: ' ZZ Test clubhouse ', job_address: ' 200 Example Avenue ', hcp_number: '', click_number: 'J900', gc_customer_id: 'gc-1', created_at: '2026-11-20T15:00:00.000Z' }, names)).toEqual(job())
    expect(jobFirstJobFromRow({ id: 'j2', job_name: null, job_address: null, hcp_number: 'H7', click_number: 'J901', gc_customer_id: 'gc-2', created_at: null }, names)).toEqual({ id: 'j2', name: '', number: 'H7', address: '', gcCustomerId: 'gc-2', gcName: '', createdAt: null })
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

describe('what picking a job does', () => {
  it('opens the paper the job already built from settings, to change it, under the name the job says', () => {
    const paper = set()
    expect(jobFirstDoor({ book: [built()], live: [live({ paperName: 'Secrecy paper, this job' })], set: [paper] })).toEqual({ kind: 'window', target: { kind: 'change', paper, paperName: 'Secrecy paper, this job' } })
    // A paper the job's list does not name takes the library's name, and then a plain one.
    expect(jobFirstDoor({ book: [built()], live: [], set: [paper] })).toEqual({ kind: 'window', target: { kind: 'change', paper, paperName: 'Sample secrecy paper' } })
    expect(jobFirstDoor({ book: [], live: [], set: [paper] })).toEqual({ kind: 'window', target: { kind: 'change', paper, paperName: 'This job’s paper' } })
  })

  it('opens the one paper the library can build on a job with none, to require it', () => {
    expect(jobFirstDoor({ book: [built(), plain()], live: [live({ id: 'req-9', paperName: 'Sample site rules', bookDocumentId: 'book-9' })], set: [] })).toEqual({ kind: 'window', target: { kind: 'first', bookDocumentId: 'book-1', paperName: 'Sample secrecy paper' } })
  })

  it('asks which, with more than one paper to build or more than one the job built', () => {
    const two = [built(), built({ id: 'book-2', document_name: 'Sample site paper' })]
    const door = jobFirstDoor({ book: two, live: [], set: [] })
    expect(door).toEqual({ kind: 'choose', papers: [{ bookDocumentId: 'book-1', paperName: 'Sample secrecy paper' }, { bookDocumentId: 'book-2', paperName: 'Sample site paper' }] })
    const a = set()
    const b = set({ requiredPaperId: 'req-2', bookDocumentId: 'book-2' })
    const pick = { book: two, live: [live(), live({ id: 'req-2', paperName: 'Sample site paper', bookDocumentId: 'book-2' })], set: [a, b] }
    expect(jobFirstDoor(pick)).toEqual({ kind: 'choose', papers: [{ bookDocumentId: 'req-1', paperName: 'Sample secrecy paper' }, { bookDocumentId: 'req-2', paperName: 'Sample site paper' }] })
    // The paper picked from the question is the job's own row when the job built it, and the library's entry when not.
    expect(jobFirstTargetOf(pick, { bookDocumentId: 'req-2', paperName: 'Sample site paper' })).toEqual({ kind: 'change', paper: b, paperName: 'Sample site paper' })
    expect(jobFirstTargetOf({ book: two, live: [], set: [] }, { bookDocumentId: 'book-2', paperName: 'Sample site paper' })).toEqual({ kind: 'first', bookDocumentId: 'book-2', paperName: 'Sample site paper' })
  })

  it('holds a pick with nothing to build from, and names the page that makes one', () => {
    expect(jobFirstDoor({ book: [plain()], live: [], set: [] })).toEqual({
      kind: 'held',
      lines: ['No paper in the Contract library is built from settings yet.', 'A controller or a dev builds one in Settings. It needs a paper in the library, its clauses and its settings list.'],
      door: { label: 'Open Contracts and clauses', to: '/settings?tab=settings-clauses' },
    })
  })

  it('opens the window at once only for a job that already requires its paper', () => {
    const paper = set()
    expect(pickOpensWindow(jobFirstDoor({ book: [built()], live: [live()], set: [paper] }))).toBe(true)
    // A job with no paper, a question of which paper and a held pick all show the second step first.
    expect(pickOpensWindow(jobFirstDoor({ book: [built()], live: [], set: [] }))).toBe(false)
    expect(pickOpensWindow(jobFirstDoor({ book: [built(), built({ id: 'book-2', document_name: 'Sample site paper' })], live: [], set: [] }))).toBe(false)
    expect(pickOpensWindow(jobFirstDoor({ book: [], live: [], set: [] }))).toBe(false)
  })

  it('says whether the library holds a paper a job can build from, and knows the library’s own note', () => {
    expect(libraryBuilds([])).toBe(false)
    expect(libraryBuilds([{ audience: 'customer', flow_kind: null }, { audience: 'sub', flow_kind: 'supply' }])).toBe(false)
    expect(libraryBuilds([{ audience: 'customer' }, { audience: 'sub', flow_kind: null }])).toBe(true)
    expect(libraryBuilds([{ audience: null, flow_kind: '' }])).toBe(true)
    const none = jobFirstDoor({ book: [plain()], live: [], set: [] })
    expect(none.kind === 'held' && sameHeld(none, JOB_FIRST_NO_LIBRARY)).toBe(true)
    const onJob = jobFirstDoor({ book: [built()], live: [live({ bookDocumentId: 'book-7' })], set: [] })
    expect(onJob.kind === 'held' && sameHeld(onJob, JOB_FIRST_NO_LIBRARY)).toBe(false)
  })

  it('holds a pick on a job that already requires a paper of the built paper’s name with no settings', () => {
    expect(jobFirstDoor({ book: [built()], live: [live({ bookDocumentId: 'book-7' })], set: [] })).toEqual({
      kind: 'held',
      lines: ['This job already requires Sample secrecy paper, with no settings.', 'Take it off on the job’s Documents tab first.'],
      door: null,
    })
  })
})
