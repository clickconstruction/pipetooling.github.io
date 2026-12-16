import { describe, expect, it } from 'vitest'
import {
  MY_JOBS_NO_NOTE_LINE,
  MY_JOBS_UNNAMED,
  buildMyJobs,
  jobsWithNew,
  myJobRowSaid,
  myJobTitle,
  myJobsSpan,
  newCountWords,
  noteIsNewToViewer,
  unnamedWriterIds,
  withWriterNames,
  type MyJobNote,
} from './myJobs'

// Wednesday. Every note is written at 18:00 UTC, the middle of the day in the app's own zone.
const TODAY = '2026-12-09'
const at = (ymd: string) => `${ymd}T18:00:00.000Z`
const me = { userId: 'u-me', name: 'Sam Field' }

const note = (jobId: string, ymd: string, by: 'me' | 'other', body = 'The riser is in.'): MyJobNote => ({
  jobId,
  createdAt: at(ymd),
  body,
  authorUserId: by === 'me' ? 'u-me' : 'u-other',
  authorName: by === 'me' ? 'Sam Field' : 'Rosa Office',
})

const labels = {
  'job-a': { number: 'JP100', name: 'ZZ Test Alder', address: '1 Alder St' },
  'job-b': { number: 'JP200', name: 'ZZ Test Birch', address: '2 Birch St' },
  'job-c': { number: null, name: 'ZZ Test Cedar', address: null },
}

describe('myJobsSpan', () => {
  it('reads blocks from last week’s Monday through two weeks ahead, and notes of two weeks', () => {
    expect(myJobsSpan(TODAY)).toEqual({ blocksFrom: '2026-11-30', blocksTo: '2026-12-23', notesFrom: '2026-11-25' })
  })

  it('starts on last week’s Monday from a Monday and from a Sunday too', () => {
    expect(myJobsSpan('2026-12-07').blocksFrom).toBe('2026-11-30')
    expect(myJobsSpan('2026-12-13').blocksFrom).toBe('2026-11-30')
  })
})

describe('myJobTitle', () => {
  it('names a job as the app does', () => {
    expect(myJobTitle(labels['job-a'])).toBe('JP100 · ZZ Test Alder')
    expect(myJobTitle(labels['job-c'])).toBe('ZZ Test Cedar')
    expect(myJobTitle({ number: ' JP9 ', name: '', address: null })).toBe('JP9')
  })

  it('says A job for one the reader cannot be shown', () => {
    expect(myJobTitle(undefined)).toBe(MY_JOBS_UNNAMED)
    expect(myJobTitle({ number: null, name: '  ', address: null })).toBe(MY_JOBS_UNNAMED)
  })
})

describe('noteIsNewToViewer', () => {
  it('counts another person’s note newer than the look', () => {
    expect(noteIsNewToViewer(note('job-a', '2026-12-08', 'other'), me, at('2026-12-07'), TODAY)).toBe(true)
    expect(noteIsNewToViewer(note('job-a', '2026-12-06', 'other'), me, at('2026-12-07'), TODAY)).toBe(false)
  })

  it('never counts the reader’s own note', () => {
    expect(noteIsNewToViewer(note('job-a', TODAY, 'me'), me, null, TODAY)).toBe(false)
    expect(noteIsNewToViewer(note('job-a', TODAY, 'me'), me, at('2026-12-01'), TODAY)).toBe(false)
  })

  it('with no look kept, counts only a note written today', () => {
    expect(noteIsNewToViewer(note('job-a', TODAY, 'other'), me, null, TODAY)).toBe(true)
    expect(noteIsNewToViewer(note('job-a', '2026-12-08', 'other'), me, null, TODAY)).toBe(false)
  })

  it('counts nothing for a note with no time', () => {
    expect(noteIsNewToViewer({ ...note('job-a', TODAY, 'other'), createdAt: 'never' }, me, null, TODAY)).toBe(false)
  })
})

describe('buildMyJobs', () => {
  it('lists a job for a note and a job for a block, each once', () => {
    const rows = buildMyJobs({
      notes: [note('job-a', '2026-12-08', 'other'), note('job-a', '2026-12-05', 'me')],
      blockJobIds: ['job-a', 'job-b', 'job-b'],
      labels,
      viewer: me,
      looks: {},
      todayYmd: TODAY,
    })
    expect(rows.map((r) => r.jobId)).toEqual(['job-a', 'job-b'])
    expect(rows[0]).toMatchObject({ title: 'JP100 · ZZ Test Alder', where: '1 Alder St', newCount: 0, newestAt: at('2026-12-08') })
    expect(rows[0]?.line).toBe('Rosa Office, Tue: The riser is in.')
    expect(rows[1]).toMatchObject({ title: 'JP200 · ZZ Test Birch', line: MY_JOBS_NO_NOTE_LINE, newCount: 0, newestAt: null })
  })

  it('counts what is new since the look, by job', () => {
    const rows = buildMyJobs({
      notes: [
        note('job-a', '2026-12-08', 'other'),
        note('job-a', '2026-12-07', 'other'),
        note('job-a', '2026-12-04', 'other'),
        note('job-b', '2026-12-08', 'other'),
      ],
      blockJobIds: [],
      labels,
      viewer: me,
      looks: { 'job-a': at('2026-12-05'), 'job-b': at('2026-12-08') },
      todayYmd: TODAY,
    })
    expect(rows.find((r) => r.jobId === 'job-a')?.newCount).toBe(2)
    expect(rows.find((r) => r.jobId === 'job-b')?.newCount).toBe(0)
    expect(jobsWithNew(rows)).toBe(1)
  })

  it('draws the jobs with something new first, then the newest note, then the silent jobs by name', () => {
    const rows = buildMyJobs({
      notes: [note('job-b', '2026-12-08', 'other'), note('job-a', '2026-12-02', 'other'), note('job-d', TODAY, 'me')],
      blockJobIds: ['job-c', 'job-e'],
      labels: { ...labels, 'job-d': { number: 'JP400', name: 'ZZ Test Dogwood', address: null }, 'job-e': { number: 'JP050', name: 'ZZ Test Elm', address: null } },
      viewer: me,
      looks: { 'job-a': at('2026-12-01'), 'job-b': at('2026-12-08') },
      todayYmd: TODAY,
    })
    expect(rows.map((r) => r.jobId)).toEqual(['job-a', 'job-d', 'job-b', 'job-e', 'job-c'])
  })

  it('takes the later of two notes written at one instant as the newest', () => {
    const rows = buildMyJobs({
      notes: [note('job-a', '2026-12-08', 'other', 'First.'), note('job-a', '2026-12-08', 'other', 'Second.')],
      blockJobIds: [],
      labels,
      viewer: me,
      looks: {},
      todayYmd: TODAY,
    })
    expect(rows[0]?.line).toBe('Rosa Office, Tue: Second.')
  })

  it('leaves out a note with no job or no time, and names a job it has no label for', () => {
    const rows = buildMyJobs({
      notes: [{ ...note('', TODAY, 'other') }, { ...note('job-z', TODAY, 'other'), createdAt: '' }, note('job-y', TODAY, 'other')],
      blockJobIds: [''],
      labels: {},
      viewer: me,
      looks: {},
      todayYmd: TODAY,
    })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ jobId: 'job-y', title: MY_JOBS_UNNAMED, where: '', newCount: 1 })
  })

  it('lists nothing for a person on no job', () => {
    expect(buildMyJobs({ notes: [], blockJobIds: [], labels: {}, viewer: me, looks: {}, todayYmd: TODAY })).toEqual([])
  })
})

describe('the words', () => {
  it('writes the count, and nothing at zero', () => {
    expect(newCountWords(3)).toBe('3 new')
    expect(newCountWords(1)).toBe('1 new')
    expect(newCountWords(0)).toBe('')
  })

  it('says a row for a screen reader', () => {
    expect(myJobRowSaid({ jobId: 'job-a', title: 'JP100 · ZZ Test Alder', where: '', line: 'Rosa Office, Tue: The riser is in.', newCount: 2, newestAt: null })).toBe(
      'JP100 · ZZ Test Alder. 2 new. Rosa Office, Tue: The riser is in.',
    )
    expect(myJobRowSaid({ jobId: 'job-b', title: 'JP200', where: '', line: MY_JOBS_NO_NOTE_LINE, newCount: 0, newestAt: null })).toBe(`JP200. ${MY_JOBS_NO_NOTE_LINE}`)
  })
})

describe('a writer the read left bare (finding 1103)', () => {
  const bare = (jobId: string, by: string | null, name: string | null = null): MyJobNote => ({ jobId, createdAt: at(TODAY), body: 'The riser is in.', authorUserId: by, authorName: name })

  it('lists each bare writer once, and no writer the read named', () => {
    const notes = [bare('job-a', 'u-office'), bare('job-b', 'u-office'), bare('job-a', 'u-dev', '  '), bare('job-a', 'u-me', 'Sam Field'), bare('job-a', null)]
    expect(unnamedWriterIds(notes)).toEqual(['u-office', 'u-dev'])
    expect(unnamedWriterIds([bare('job-a', 'u-me', 'Sam Field')])).toEqual([])
  })

  it('puts the names function’s name on a bare note and leaves a named one alone', () => {
    const notes = [bare('job-a', 'u-office'), bare('job-a', 'u-me', 'Sam Field'), bare('job-b', 'u-gone')]
    const out = withWriterNames(notes, [{ id: 'u-office', name: ' Rosa Office ' }, { id: 'u-me', name: 'Someone Else' }, { id: 'u-gone', name: '' }])
    expect(out.map((n) => n.authorName)).toEqual(['Rosa Office', 'Sam Field', null])
    expect(notes[0]!.authorName).toBeNull()
  })

  it('makes the row’s line open on the writer’s name', () => {
    const notes = withWriterNames([bare('job-a', 'u-office')], [{ id: 'u-office', name: 'Rosa Office' }])
    const before = buildMyJobs({ notes: [bare('job-a', 'u-office')], blockJobIds: [], labels, viewer: me, looks: {}, todayYmd: TODAY })
    const after = buildMyJobs({ notes, blockJobIds: [], labels, viewer: me, looks: {}, todayYmd: TODAY })
    expect(before[0]!.line.startsWith('today')).toBe(true)
    expect(after[0]!.line.startsWith('Rosa')).toBe(true)
  })
})
