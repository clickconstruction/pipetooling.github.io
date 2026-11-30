/**
 * How far a job's Sub NDA has come (punch list #456, step 2): the five states and which wins, the fact beside each
 * chip, the list's order, who has signed off a roster, and each job's facts from the rows that were read. Every name
 * here is made up.
 */
import { describe, expect, it } from 'vitest'
import type { JobPaperPerson, JobPapersRoster } from '../jobs/jobPapers'
import { plainSentence } from '../valuesInPlace'
import { NO_JOB_PAPER_FACTS, builtPapersByJob, jobPaperCountsFromRoster, jobPaperFactsFrom, jobPaperStanding, jobPaperStandingKind, jobsWaitingFirst, type JobPaperFacts } from './jobFirstStanding'

const TODAY = '2026-11-30'
const facts = (over: Partial<JobPaperFacts> = {}): JobPaperFacts => ({ ...NO_JOB_PAPER_FACTS, ...over })
const standing = (over: Partial<JobPaperFacts> = {}) => {
  const s = jobPaperStanding(facts(over), TODAY)
  return { kind: s.kind, tone: s.tone, chip: s.chip, says: plainSentence(s.says) }
}

describe('where a job’s paper stands', () => {
  it('is not started with no paper and no send', () => {
    expect(standing()).toEqual({ kind: 'not-started', tone: 'wait', chip: 'Not started', says: 'no secrecy paper yet' })
  })

  it('is asked once the builder went to the job’s GC, with the day', () => {
    expect(standing({ askedOn: '2026-11-29' })).toEqual({ kind: 'asked', tone: 'wait', chip: 'Asked the GC', says: 'asked Nov 29' })
    // A day in another year names its year.
    expect(standing({ askedOn: '2025-12-30' }).says).toBe('asked Dec 30, 2025')
  })

  it('is required once the job requires the paper, with how many signed', () => {
    expect(standing({ paper: { counts: { signed: 2, people: 3 } } })).toEqual({ kind: 'required', tone: 'ok', chip: 'Required', says: '2 of 3 signed' })
    expect(standing({ paper: { counts: { signed: 3, people: 3 } } }).says).toBe('all 3 signed')
    expect(standing({ paper: { counts: { signed: 0, people: 0 } } }).says).toBe('nobody to sign yet')
    // Who has signed did not read: the chip still says the paper is required, and no count is guessed.
    expect(standing({ paper: { counts: null } }).says).toBe('required on the job')
  })

  it('marks each count and each day as a value', () => {
    expect(jobPaperStanding(facts({ paper: { counts: { signed: 2, people: 3 } } }), TODAY).says).toBe('⟪count|2⟫ of ⟪count|3⟫ signed')
    expect(jobPaperStanding(facts({ askedOn: '2026-11-29' }), TODAY).says).toBe('asked ⟪day|Nov 29⟫')
  })

  it('lets a required paper win over a send, and kept levels win over a send', () => {
    expect(jobPaperStandingKind(facts({ askedOn: '2026-11-29', paper: { counts: null } }))).toBe('required')
    expect(standing({ askedOn: '2026-11-29', levelsSetOn: '2026-11-30' })).toEqual({ kind: 'levels-set', tone: 'ok', chip: 'Levels set', says: 'levels set Nov 30' })
  })

  it('says the ask moved on a job whose GC’s one send went to another job, and names that job when it can', () => {
    expect(standing({ askMoved: { on: '2026-11-30', to: 'ZZ Test annex' } })).toEqual({ kind: 'ask-moved', tone: 'wait', chip: 'Ask moved', says: 'the GC’s ask moved to ZZ Test annex Nov 30' })
    expect(standing({ askMoved: { on: '2026-11-30', to: null } }).says).toBe('the GC’s ask moved to another job Nov 30')
    expect(jobPaperStanding(facts({ askMoved: { on: '2026-11-30', to: 'ZZ Test annex' } }), TODAY).says).toBe('the GC’s ask moved to ⟪job|ZZ Test annex⟫ ⟪day|Nov 30⟫')
    // A job asked again, or one that requires its paper, says that and not that an ask once moved.
    expect(jobPaperStandingKind(facts({ askedOn: '2026-11-30', askMoved: { on: '2026-11-29', to: null } }))).toBe('asked')
    expect(jobPaperStandingKind(facts({ paper: { counts: null }, askMoved: { on: '2026-11-29', to: null } }))).toBe('required')
  })

  it('puts a GC’s waiting levels over every other state, in amber', () => {
    expect(standing({ askedOn: '2026-11-27', gcLevelsSentOn: '2026-11-28', levelsSetOn: '2026-11-20', paper: { counts: { signed: 1, people: 2 } } })).toEqual({ kind: 'gc-waits', tone: 'warn', chip: 'The GC’s levels wait on you', says: 'sent their levels Nov 28' })
  })
})

describe('the list’s order', () => {
  it('puts a job whose GC waits on the reader first, and keeps the order it was handed for the rest', () => {
    const jobs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
    const read = new Map([['c', facts({ gcLevelsSentOn: '2026-11-28' })], ['b', facts({ paper: { counts: null } })], ['d', facts({ gcLevelsSentOn: '2026-11-29' })]])
    expect(jobsWaitingFirst(jobs, read).map((j) => j.id)).toEqual(['c', 'd', 'a', 'b'])
    expect(jobsWaitingFirst(jobs, new Map()).map((j) => j.id)).toEqual(['a', 'b', 'c', 'd'])
  })
})

const person = (key: string, cells: Array<{ id: string; status: 'none' | 'signed'; asked?: boolean }>): JobPaperPerson => ({
  key,
  personId: key,
  userId: null,
  name: `ZZ Test ${key}`,
  role: 'helpers',
  ways: ['crew'],
  hasLogin: true,
  linked: true,
  papers: cells.map((c) => ({ requiredPaperId: c.id, documentId: null, status: c.status, signedAt: c.status === 'signed' ? '2026-11-29' : null, ...(c.asked === false ? { asked: false } : {}) })),
})

describe('who has signed, off a job’s roster', () => {
  const roster = (people: JobPaperPerson[]): JobPapersRoster => ({ jobNumber: 'J900', papers: [], people })

  it('counts the people asked the built paper, and those who signed it', () => {
    expect(jobPaperCountsFromRoster(roster([person('a', [{ id: 'req-1', status: 'signed' }]), person('b', [{ id: 'req-1', status: 'none' }]), person('c', [])]), ['req-1'])).toEqual({ signed: 1, people: 3 })
  })

  it('leaves out a person who is not asked the paper, and a paper that is not built from settings', () => {
    const people = [person('a', [{ id: 'req-1', status: 'signed' }, { id: 'req-9', status: 'none' }]), person('sub', [{ id: 'req-1', status: 'none', asked: false }])]
    expect(jobPaperCountsFromRoster(roster(people), ['req-1'])).toEqual({ signed: 1, people: 1 })
  })

  it('counts a person as signed only once every built paper they are asked is signed', () => {
    const people = [person('a', [{ id: 'req-1', status: 'signed' }, { id: 'req-2', status: 'none' }]), person('b', [{ id: 'req-1', status: 'signed' }, { id: 'req-2', status: 'signed' }])]
    expect(jobPaperCountsFromRoster(roster(people), ['req-1', 'req-2'])).toEqual({ signed: 1, people: 2 })
  })
})

describe('each job’s facts, from the rows that were read', () => {
  const jobs = [
    { id: 'j1', gcCustomerId: 'gc-1' },
    { id: 'j2', gcCustomerId: 'gc-1' },
    { id: 'j3', gcCustomerId: 'gc-2' },
    { id: 'j4', gcCustomerId: null },
  ]

  it('groups the built papers by job', () => {
    expect(builtPapersByJob([{ id: 'r1', job_id: 'j1' }, { id: 'r2', job_id: 'j1' }, { id: 'r3', job_id: 'j3' }])).toEqual(new Map([['j1', ['r1', 'r2']], ['j3', ['r3']]]))
  })

  it('reads a required paper with its counts, and one whose counts did not read', () => {
    const got = jobPaperFactsFrom({ jobs, built: [{ id: 'r1', job_id: 'j1' }, { id: 'r3', job_id: 'j3' }], counts: new Map([['j1', { signed: 2, people: 3 }]]), sends: [] })
    expect(got.get('j1')?.paper).toEqual({ counts: { signed: 2, people: 3 } })
    expect(got.get('j3')?.paper).toEqual({ counts: null })
    expect(got.get('j2')).toEqual(NO_JOB_PAPER_FACTS)
  })

  it('says a job’s GC was asked by a send about that job, on the day in the company’s zone', () => {
    // 03:30 UTC on the 30th is still the 29th in the company's zone.
    const got = jobPaperFactsFrom({ jobs, built: [], counts: new Map(), sends: [{ customer_id: 'gc-1', about_job_id: 'j1', sent_at: '2026-11-30T03:30:00.000Z' }] })
    expect(got.get('j1')?.askedOn).toBe('2026-11-29')
    // The GC's other job was not asked about: the send names one job.
    expect(got.get('j2')?.askedOn).toBeNull()
    expect(got.get('j3')?.askedOn).toBeNull()
  })

  it('says every job of a GC was asked by a send about all their jobs, and a job with no GC by none', () => {
    const got = jobPaperFactsFrom({ jobs, built: [], counts: new Map(), sends: [{ customer_id: 'gc-1', about_job_id: null, sent_at: '2026-11-28T18:00:00.000Z' }, { customer_id: null, about_job_id: null, sent_at: '2026-11-28T18:00:00.000Z' }] })
    expect(got.get('j1')?.askedOn).toBe('2026-11-28')
    expect(got.get('j2')?.askedOn).toBe('2026-11-28')
    expect(got.get('j3')?.askedOn).toBeNull()
    expect(got.get('j4')?.askedOn).toBeNull()
  })

  it('knows a job that lost its ask: its GC’s one send is about another job now, and an earlier email of it was about this one', () => {
    const named = [{ id: 'j1', gcCustomerId: 'gc-1', name: 'ZZ Test clubhouse' }, { id: 'j2', gcCustomerId: 'gc-1', name: 'ZZ Test annex' }, { id: 'j3', gcCustomerId: 'gc-2', name: 'ZZ Test duplex' }]
    // The send went about j1 on the 28th, then again about j2 on the 30th: one row, two sent copies.
    const sends = [{ id: 's1', customer_id: 'gc-1', about_job_id: 'j2', sent_at: '2026-11-30T18:00:00.000Z' }]
    const copies = [{ source_id: 's1', job_ids: ['j1'], sent_at: '2026-11-28T18:00:00.000Z' }, { source_id: 's1', job_ids: ['j2'], sent_at: '2026-11-30T18:00:00.000Z' }]
    const got = jobPaperFactsFrom({ jobs: named, built: [], counts: new Map(), sends, copies })
    expect(got.get('j1')?.askedOn).toBeNull()
    expect(got.get('j1')?.askMoved).toEqual({ on: '2026-11-30', to: 'ZZ Test annex' })
    expect(got.get('j2')?.askedOn).toBe('2026-11-30')
    expect(got.get('j2')?.askMoved).toBeNull()
    // Another GC's job never lost anything.
    expect(got.get('j3')?.askMoved).toBeNull()
  })

  it('counts an email about all a GC’s jobs as an ask each of them lost, and names no job the list does not hold', () => {
    const sends = [{ id: 's1', customer_id: 'gc-1', about_job_id: 'j8', sent_at: '2026-11-30T18:00:00.000Z' }]
    const copies = [{ source_id: 's1', job_ids: [], sent_at: '2026-11-20T18:00:00.000Z' }, { source_id: 's1', job_ids: ['j8'], sent_at: '2026-11-30T18:00:00.000Z' }]
    const got = jobPaperFactsFrom({ jobs, built: [], counts: new Map(), sends, copies })
    expect(got.get('j1')?.askMoved).toEqual({ on: '2026-11-30', to: null })
    expect(got.get('j2')?.askMoved).toEqual({ on: '2026-11-30', to: null })
    expect(got.get('j3')?.askMoved).toBeNull()
  })

  it('says nothing moved when the sent copies did not read, or the send never was about the job', () => {
    const sends = [{ id: 's1', customer_id: 'gc-1', about_job_id: 'j2', sent_at: '2026-11-30T18:00:00.000Z' }]
    expect(jobPaperFactsFrom({ jobs, built: [], counts: new Map(), sends }).get('j1')?.askMoved).toBeNull()
    expect(jobPaperFactsFrom({ jobs, built: [], counts: new Map(), sends, copies: [{ source_id: 's1', job_ids: ['j2'], sent_at: '2026-11-30T18:00:00.000Z' }] }).get('j1')?.askMoved).toBeNull()
  })

  it('leaves the two facts of a GC’s levels for the review to fill', () => {
    const got = jobPaperFactsFrom({ jobs, built: [], counts: new Map(), sends: [] })
    for (const job of jobs) expect([got.get(job.id)?.gcLevelsSentOn, got.get(job.id)?.levelsSetOn]).toEqual([null, null])
  })
})
