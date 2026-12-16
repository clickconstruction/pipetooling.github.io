import { describe, expect, it, vi } from 'vitest'
import type { MyJobNote } from '../jobMode/myJobs'

vi.mock('../supabase', () => ({ supabase: { from: () => ({}) } }))

import { newestJobIds, peopleByJob } from './jobThreadsIo'

const note = (jobId: string, hour: number): MyJobNote => ({ jobId, createdAt: `2026-12-09T${String(hour).padStart(2, '0')}:00:00.000Z`, body: 'ZZ Test', authorUserId: 'u-1', authorName: 'Sam Field' })

describe('newestJobIds', () => {
  it('names each job once, in the order its newest note came, and cuts at the limit', () => {
    const notes = [note('job-a', 18), note('job-b', 17), note('job-a', 16), note('job-c', 15)]
    expect(newestJobIds(notes)).toEqual(['job-a', 'job-b', 'job-c'])
    expect(newestJobIds(notes, 2)).toEqual(['job-a', 'job-b'])
    expect(newestJobIds([])).toEqual([])
  })
})

describe('peopleByJob', () => {
  it('lists each person once a job, from a crew row or a schedule block', () => {
    const people = peopleByJob([
      { jobId: 'job-a', userId: 'u-pat', name: 'Pat Field' },
      { jobId: 'job-a', userId: 'u-ana', name: 'Ana Field' },
      { jobId: 'job-a', userId: 'u-pat', name: 'Pat Field' },
      { jobId: 'job-b', userId: 'u-ana', name: 'Ana Field' },
    ])
    expect(people).toEqual({
      'job-a': [
        { userId: 'u-pat', name: 'Pat Field' },
        { userId: 'u-ana', name: 'Ana Field' },
      ],
      'job-b': [{ userId: 'u-ana', name: 'Ana Field' }],
    })
  })

  it('keeps a name a later row carries, and leaves out a row with no job or no person', () => {
    const people = peopleByJob([
      { jobId: 'job-a', userId: 'u-pat', name: null },
      { jobId: 'job-a', userId: 'u-pat', name: 'Pat Field' },
      { jobId: null, userId: 'u-ana', name: 'Ana Field' },
      { jobId: 'job-b', userId: null, name: null },
    ])
    expect(people).toEqual({ 'job-a': [{ userId: 'u-pat', name: 'Pat Field' }] })
  })
})
