import { describe, expect, it } from 'vitest'
import type { MyJobNote } from '../jobMode/myJobs'
import {
  NO_LEAD_TITLE,
  TEAM_SORTS,
  everyTeamThreads,
  groupByCrew,
  myTeamThreads,
  quietPressLabel,
  readTeamQuiet,
  searchTeamThreads,
  teamNewCount,
  teamQuietKey,
  teamSortOf,
  toggleTeamQuiet,
  writeTeamQuiet,
  type TeamThreadJob,
  type TeamThreadsInput,
} from './teamThreads'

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

const job = (number: string, name: string, leadUserId: string | null, leadName: string | null): TeamThreadJob => ({ number, name, address: `${number} St`, leadUserId, leadName })

const jobs: Record<string, TeamThreadJob> = {
  'job-a': job('JP100', 'ZZ Test Alder', 'u-lead-1', 'Pat Lead'),
  'job-b': job('JP200', 'ZZ Test Birch', 'u-lead-2', 'Ana Lead'),
  'job-c': job('JP300', 'ZZ Test Cedar', null, null),
  'job-d': job('JP400', 'ZZ Test Dogwood', 'u-lead-1', 'Pat Lead'),
}

const input = (over: Partial<TeamThreadsInput> = {}): TeamThreadsInput => ({
  notes: [note('job-a', TODAY), note('job-b', '2026-12-08'), note('job-c', '2026-12-07'), note('job-d', TODAY)],
  jobs,
  myJobIds: ['job-a', 'job-c'],
  viewer: me,
  looks: {},
  quiet: new Set(),
  todayYmd: TODAY,
  ...over,
})

describe('the sorts', () => {
  it('names three, and reads the one a word asks for', () => {
    expect(TEAM_SORTS.map((s) => s.label)).toEqual(['My jobs', 'By crew', 'Every job'])
    expect(teamSortOf('crew')).toBe('crew')
    expect(teamSortOf(' every ')).toBe('every')
    expect(teamSortOf('mine')).toBe('mine')
    expect(teamSortOf('anything')).toBe('mine')
    expect(teamSortOf(null)).toBe('mine')
  })
})

describe('myTeamThreads', () => {
  it('lists only the jobs the reader is on, a silent one too', () => {
    const rows = myTeamThreads(input({ myJobIds: ['job-a', 'job-c', 'job-e'], jobs: { ...jobs, 'job-e': job('JP500', 'ZZ Test Elm', null, null) } }))
    expect(rows.map((r) => r.jobId)).toEqual(['job-a', 'job-c', 'job-e'])
    expect(rows.map((r) => r.newCount)).toEqual([1, 0, 0])
    expect(rows.every((r) => !r.quiet)).toBe(true)
  })

  it('counts nothing on a quiet job and draws it last', () => {
    const rows = myTeamThreads(input({ quiet: new Set(['job-a']) }))
    expect(rows.map((r) => [r.jobId, r.newCount, r.quiet])).toEqual([
      ['job-c', 0, false],
      ['job-a', 0, true],
    ])
    expect(teamNewCount(rows)).toBe(0)
  })
})

describe('everyTeamThreads', () => {
  it('lists every job with a note, newest note first', () => {
    const rows = everyTeamThreads(input())
    expect(rows.map((r) => r.jobId)).toEqual(['job-a', 'job-d', 'job-b', 'job-c'])
    expect(teamNewCount(rows)).toBe(2)
  })

  it('cuts at the limit, and leaves out a job with no note', () => {
    expect(everyTeamThreads(input(), 2).map((r) => r.jobId)).toEqual(['job-a', 'job-d'])
    expect(everyTeamThreads(input({ notes: [] }))).toEqual([])
  })

  it('draws the quiet jobs after the others', () => {
    expect(everyTeamThreads(input({ quiet: new Set(['job-a']) })).map((r) => r.jobId)).toEqual(['job-d', 'job-b', 'job-c', 'job-a'])
  })
})

describe('groupByCrew', () => {
  it('groups the rows under each job’s lead, by name, with the jobs nobody leads last', () => {
    const crews = groupByCrew(everyTeamThreads(input()), jobs)
    expect(crews.map((c) => [c.title, c.rows.map((r) => r.jobId), c.newCount])).toEqual([
      ['Ana Lead', ['job-b'], 0],
      ['Pat Lead', ['job-a', 'job-d'], 2],
      [NO_LEAD_TITLE, ['job-c'], 0],
    ])
  })

  it('keeps a lead with no name the reader can be shown apart from the jobs nobody leads', () => {
    const crews = groupByCrew(everyTeamThreads(input()), { ...jobs, 'job-b': job('JP200', 'ZZ Test Birch', 'u-lead-2', null) })
    expect(crews.map((c) => c.key)).toEqual(['u-lead-2', 'u-lead-1', ''])
    expect(crews[0]?.title).toBe(NO_LEAD_TITLE)
  })

  it('answers no crew for no rows', () => {
    expect(groupByCrew([], jobs)).toEqual([])
  })
})

describe('searchTeamThreads', () => {
  it('keeps the rows that hold every word, in the number, the name or the address', () => {
    const rows = everyTeamThreads(input())
    expect(searchTeamThreads(rows, 'jp100').map((r) => r.jobId)).toEqual(['job-a'])
    expect(searchTeamThreads(rows, 'zz  birch').map((r) => r.jobId)).toEqual(['job-b'])
    expect(searchTeamThreads(rows, 'JP300 St').map((r) => r.jobId)).toEqual(['job-c'])
    expect(searchTeamThreads(rows, 'oak')).toEqual([])
    expect(searchTeamThreads(rows, '  ')).toHaveLength(4)
  })
})

describe('quiet, kept on the device', () => {
  const memory = () => {
    const kept = new Map<string, string>()
    return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), kept }
  }

  it('keeps a person’s quiet jobs and reads them back', () => {
    const storage = memory()
    writeTeamQuiet(storage, 'u-me', new Set(['job-b', 'job-a']))
    expect(storage.kept.get(teamQuietKey('u-me'))).toBe('["job-a","job-b"]')
    expect([...readTeamQuiet(storage, 'u-me')].sort()).toEqual(['job-a', 'job-b'])
    expect(readTeamQuiet(storage, 'u-other').size).toBe(0)
  })

  it('reads none for no person, no storage, or something that is not a list', () => {
    const storage = memory()
    storage.setItem(teamQuietKey('u-me'), '{"job-a":true}')
    expect(readTeamQuiet(storage, 'u-me').size).toBe(0)
    storage.setItem(teamQuietKey('u-me'), 'not json')
    expect(readTeamQuiet(storage, 'u-me').size).toBe(0)
    expect(readTeamQuiet(null, 'u-me').size).toBe(0)
    expect(readTeamQuiet(storage, null).size).toBe(0)
    writeTeamQuiet(storage, null, new Set(['job-a']))
    expect(storage.kept.size).toBe(1)
  })

  it('makes a job quiet and loud again without changing the set it was handed', () => {
    const before = new Set(['job-a'])
    expect([...toggleTeamQuiet(before, 'job-b')].sort()).toEqual(['job-a', 'job-b'])
    expect([...toggleTeamQuiet(before, 'job-a')]).toEqual([])
    expect([...toggleTeamQuiet(before, '')]).toEqual(['job-a'])
    expect([...before]).toEqual(['job-a'])
  })

  it('names the press by what it will do', () => {
    expect(quietPressLabel(false)).toBe('Make this job quiet')
    expect(quietPressLabel(true)).toBe('Count this job again')
  })
})
