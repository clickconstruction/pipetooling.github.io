import { describe, expect, it } from 'vitest'
import type { MyJobLabel, MyJobNote } from '../jobMode/myJobs'
import {
  JOB_THREADS_SORTS,
  NOBODY_TITLE,
  UNNAMED_PERSON,
  crewJobsWords,
  everyJobThreads,
  groupByCrew,
  jobThreadsQuietKey,
  jobThreadsSortOf,
  jobThreadsTabCount,
  myJobThreads,
  quietPressLabel,
  quietPressSaid,
  readJobThreadsQuiet,
  searchJobThreads,
  toggleJobThreadsQuiet,
  withJobThreadsSort,
  writeJobThreadsQuiet,
  type JobThreadPerson,
} from './jobThreads'

// Wednesday. Every note is written at 18:00 UTC, the middle of the day in the app's own zone.
const TODAY = '2026-12-09'
const at = (ymd: string) => `${ymd}T18:00:00.000Z`
const me = { userId: 'u-me', name: 'Rosa Office' }

const note = (jobId: string, ymd: string, by: 'me' | 'other' = 'other'): MyJobNote => ({
  jobId,
  createdAt: at(ymd),
  body: 'The riser is in.',
  authorUserId: by === 'me' ? 'u-me' : 'u-field',
  authorName: by === 'me' ? 'Rosa Office' : 'Sam Field',
})

const label = (number: string, name: string): MyJobLabel => ({ number, name, address: `${number} St` })

const labels: Record<string, MyJobLabel> = {
  'job-a': label('JP100', 'ZZ Test Alder'),
  'job-b': label('JP200', 'ZZ Test Birch'),
  'job-c': label('JP300', 'ZZ Test Cedar'),
  'job-d': label('JP400', 'ZZ Test Dogwood'),
  'job-e': label('JP500', 'ZZ Test Elm'),
}

const notes = [note('job-a', TODAY), note('job-b', '2026-12-08'), note('job-c', '2026-12-07'), note('job-d', TODAY)]
const shared = { viewer: me, looks: {}, quiet: new Set<string>(), todayYmd: TODAY }
const every = (over: Partial<Parameters<typeof everyJobThreads>[0]> = {}) => everyJobThreads({ notes, labels, ...shared, ...over })

describe('the sorts', () => {
  it('names three, in the order they are drawn', () => {
    expect(JOB_THREADS_SORTS.map((s) => s.label)).toEqual(['My jobs', 'By crew', 'Every job'])
  })

  it('reads the one the address asks for, My jobs when it asks for none', () => {
    expect(jobThreadsSortOf(new URLSearchParams('tab=jobs&view=by-crew'))).toBe('crew')
    expect(jobThreadsSortOf(new URLSearchParams('view=every-job'))).toBe('every')
    expect(jobThreadsSortOf(new URLSearchParams('view=tagged'))).toBe('mine')
    expect(jobThreadsSortOf(new URLSearchParams(''))).toBe('mine')
  })

  it('keeps every other word of the address when a sort is picked', () => {
    const before = new URLSearchParams('tab=jobs&thread=c1')
    expect(withJobThreadsSort(before, 'every').toString()).toBe('tab=jobs&thread=c1&view=every-job')
    expect(withJobThreadsSort(new URLSearchParams('tab=jobs&view=by-crew'), 'mine').toString()).toBe('tab=jobs')
    expect(before.toString()).toBe('tab=jobs&thread=c1')
  })
})

describe('myJobThreads', () => {
  const mine = (over: Partial<Parameters<typeof myJobThreads>[0]> = {}) =>
    myJobThreads({ notes: [note('job-a', TODAY), note('job-c', '2026-12-07')], blockJobIds: ['job-a', 'job-e'], labels, ...shared, ...over })

  it('is the phone’s list: a job with a block or a note, a silent one too', () => {
    const rows = mine()
    expect(rows.map((r) => r.jobId)).toEqual(['job-a', 'job-c', 'job-e'])
    expect(rows.map((r) => r.newCount)).toEqual([1, 0, 0])
    expect(rows.every((r) => !r.quiet)).toBe(true)
    expect(jobThreadsTabCount(rows)).toBe(1)
  })

  it('counts nothing on a quiet job and draws it last', () => {
    const rows = mine({ quiet: new Set(['job-a']) })
    expect(rows.map((r) => [r.jobId, r.newCount, r.quiet])).toEqual([
      ['job-c', 0, false],
      ['job-e', 0, false],
      ['job-a', 0, true],
    ])
    expect(jobThreadsTabCount(rows)).toBe(0)
  })

  it('counts nothing the reader has looked at', () => {
    expect(jobThreadsTabCount(mine({ looks: { 'job-a': at('2026-12-10') } }))).toBe(0)
  })
})

describe('everyJobThreads', () => {
  it('lists every job with a note, newest note first', () => {
    expect(every().map((r) => r.jobId)).toEqual(['job-a', 'job-d', 'job-b', 'job-c'])
  })

  it('cuts at the limit, and leaves out a job with no note', () => {
    expect(every({}).slice(0, 2).map((r) => r.jobId)).toEqual(['job-a', 'job-d'])
    expect(everyJobThreads({ notes, labels, ...shared }, 2).map((r) => r.jobId)).toEqual(['job-a', 'job-d'])
    expect(every({ notes: [] })).toEqual([])
  })

  it('draws the quiet jobs after the others', () => {
    expect(every({ quiet: new Set(['job-a']) }).map((r) => r.jobId)).toEqual(['job-d', 'job-b', 'job-c', 'job-a'])
  })
})

describe('groupByCrew', () => {
  const pat: JobThreadPerson = { userId: 'u-pat', name: 'Pat Field' }
  const ana: JobThreadPerson = { userId: 'u-ana', name: 'Ana Field' }
  const people: Record<string, JobThreadPerson[]> = { 'job-a': [pat, ana], 'job-b': [ana], 'job-d': [pat, pat] }

  it('draws a job under each person on it, the people by name, the jobs nobody is on last', () => {
    const crews = groupByCrew(every(), people)
    expect(crews.map((c) => [c.title, c.rows.map((r) => r.jobId), c.newCount])).toEqual([
      ['Ana Field', ['job-a', 'job-b'], 1],
      ['Pat Field', ['job-a', 'job-d'], 2],
      [NOBODY_TITLE, ['job-c'], 0],
    ])
  })

  it('keeps a person with no name the reader can be shown apart from the jobs nobody is on', () => {
    const crews = groupByCrew(every(), { 'job-b': [{ userId: 'u-x', name: null }] })
    expect(crews.map((c) => [c.key, c.title])).toEqual([
      ['u-x', UNNAMED_PERSON],
      ['', NOBODY_TITLE],
    ])
  })

  it('takes a name a later job carries for a person an earlier job could not name', () => {
    const crews = groupByCrew(every(), { 'job-a': [{ userId: 'u-pat', name: null }], 'job-d': [pat] })
    expect(crews[0]).toMatchObject({ key: 'u-pat', title: 'Pat Field' })
  })

  it('answers no crew for no rows, and says how many jobs a crew holds', () => {
    expect(groupByCrew([], people)).toEqual([])
    expect(crewJobsWords(1)).toBe('1 job')
    expect(crewJobsWords(3)).toBe('3 jobs')
  })
})

describe('searchJobThreads', () => {
  it('keeps the rows that hold every word, in the number, the name or the address', () => {
    const rows = every()
    expect(searchJobThreads(rows, 'jp100').map((r) => r.jobId)).toEqual(['job-a'])
    expect(searchJobThreads(rows, 'zz  birch').map((r) => r.jobId)).toEqual(['job-b'])
    expect(searchJobThreads(rows, 'JP300 St').map((r) => r.jobId)).toEqual(['job-c'])
    expect(searchJobThreads(rows, 'oak')).toEqual([])
    expect(searchJobThreads(rows, '  ')).toHaveLength(4)
  })
})

describe('quiet, kept on the device', () => {
  const memory = () => {
    const kept = new Map<string, string>()
    return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), kept }
  }

  it('keeps a person’s quiet jobs and reads them back', () => {
    const storage = memory()
    writeJobThreadsQuiet(storage, 'u-me', new Set(['job-b', 'job-a']))
    expect(storage.kept.get(jobThreadsQuietKey('u-me'))).toBe('["job-a","job-b"]')
    expect([...readJobThreadsQuiet(storage, 'u-me')].sort()).toEqual(['job-a', 'job-b'])
    expect(readJobThreadsQuiet(storage, 'u-other').size).toBe(0)
  })

  it('reads none for no person, no storage, or something that is not a list', () => {
    const storage = memory()
    storage.setItem(jobThreadsQuietKey('u-me'), '{"job-a":true}')
    expect(readJobThreadsQuiet(storage, 'u-me').size).toBe(0)
    storage.setItem(jobThreadsQuietKey('u-me'), 'not json')
    expect(readJobThreadsQuiet(storage, 'u-me').size).toBe(0)
    expect(readJobThreadsQuiet(null, 'u-me').size).toBe(0)
    expect(readJobThreadsQuiet(storage, null).size).toBe(0)
    writeJobThreadsQuiet(storage, null, new Set(['job-a']))
    expect(storage.kept.size).toBe(1)
  })

  it('makes a job quiet and loud again without changing the set it was handed', () => {
    const before = new Set(['job-a'])
    expect([...toggleJobThreadsQuiet(before, 'job-b')].sort()).toEqual(['job-a', 'job-b'])
    expect([...toggleJobThreadsQuiet(before, 'job-a')]).toEqual([])
    expect([...toggleJobThreadsQuiet(before, '')]).toEqual(['job-a'])
    expect([...before]).toEqual(['job-a'])
  })

  it('names the press by what it will do, and says which job', () => {
    expect(quietPressLabel(false)).toBe('Make quiet')
    expect(quietPressLabel(true)).toBe('Count again')
    expect(quietPressSaid({ title: 'JP100 · ZZ Test Alder', quiet: false })).toBe('Make JP100 · ZZ Test Alder quiet')
    expect(quietPressSaid({ title: 'JP100 · ZZ Test Alder', quiet: true })).toBe('Count JP100 · ZZ Test Alder again')
  })
})
