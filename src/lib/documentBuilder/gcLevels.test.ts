/**
 * Where a GC's levels for a job stand (punch list #456, step 4), its kernel: the rows read loosely, each job's
 * newest picks with the answer that stands, and the words. Every name is made up.
 */
import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import {
  GC_LEVELS_DECLINE_WORDS,
  gcLevelsAnswerFrom,
  gcLevelsByJob,
  gcLevelsDecidedWords,
  gcLevelsDeclineWhy,
  gcLevelsPicksFrom,
  gcLevelsStandingWords,
  gcLevelsStateOf,
  waitingGcLevels,
  type GcLevelsAnswer,
  type GcLevelsPicks,
} from './gcLevels'

const SETTINGS = { off: false, basis: 'gov', topics: { photos: 'gov' } }
const SEND = { builderKey: 'sub-nda', customerName: ' Tumblebrook Construction ' }

const picks = (over: Partial<GcLevelsPicks> = {}): GcLevelsPicks => ({ id: 'p1', jobId: 'job-a', builderKey: 'sub-nda', customerName: 'Tumblebrook Construction', revision: 1, settings: SETTINGS, sentAt: '2026-11-28T18:00:00Z', ...over })
const answer = (over: Partial<GcLevelsAnswer> = {}): GcLevelsAnswer => ({ id: 'a1', picksId: 'p1', jobId: 'job-a', answer: 'kept', bookDocumentId: 'book-1', picks: { photos: 'none' }, basis: 'gov', declineWhy: '', decidedByName: 'Dana Example', decidedAt: '2026-11-30T15:12:00Z', undoneAt: null, ...over })

describe('the rows, read loosely', () => {
  it('reads picks made for a job, with who sent them', () => {
    expect(gcLevelsPicksFrom({ id: 'p1', about_job_id: 'job-a', revision: 2, settings: SETTINGS, sent_at: '2026-11-28T18:00:00Z' }, SEND)).toEqual({ id: 'p1', jobId: 'job-a', builderKey: 'sub-nda', customerName: 'Tumblebrook Construction', revision: 2, settings: SETTINGS, sentAt: '2026-11-28T18:00:00Z' })
  })

  it('reads picks that name no job as none: they wait on no job', () => {
    expect(gcLevelsPicksFrom({ id: 'p1', about_job_id: null, revision: 1, settings: SETTINGS, sent_at: '2026-11-28T18:00:00Z' }, SEND)).toBeNull()
  })

  it('never half reads picks', () => {
    expect(gcLevelsPicksFrom({ id: 'p1', about_job_id: 'job-a', revision: 1, settings: [], sent_at: '2026-11-28T18:00:00Z' }, SEND)).toBeNull()
    expect(gcLevelsPicksFrom(null, SEND)).toBeNull()
  })

  it('keeps picks whose send could not be read, with no builder and no name', () => {
    expect(gcLevelsPicksFrom({ id: 'p1', about_job_id: 'job-a', revision: 1, settings: SETTINGS, sent_at: '2026-11-28T18:00:00Z' }, null)).toMatchObject({ builderKey: '', customerName: '' })
  })

  it('reads a keep with its levels', () => {
    expect(gcLevelsAnswerFrom({ id: 'a1', picks_id: 'p1', job_id: 'job-a', answer: 'kept', book_document_id: 'book-1', settings: { photos: 'none', bad: 3 }, basis: 'gov', decided_by_name: ' Dana Example ', decided_at: '2026-11-30T15:12:00Z', undone_at: null })).toEqual(answer())
  })

  it('reads a decline with why', () => {
    expect(gcLevelsAnswerFrom({ id: 'a2', picks_id: 'p1', job_id: 'job-a', answer: 'declined', settings: null, decline_why: ' Too loose. ', decided_by_name: 'Dana Example', decided_at: '2026-11-30T15:12:00Z', undone_at: '2026-11-30T16:00:00Z' })).toMatchObject({ answer: 'declined', picks: null, basis: null, declineWhy: 'Too loose.', undoneAt: '2026-11-30T16:00:00Z', bookDocumentId: null })
  })

  it('reads no answer from a keep with no levels, or an answer it does not know', () => {
    expect(gcLevelsAnswerFrom({ id: 'a1', picks_id: 'p1', job_id: 'job-a', answer: 'kept', settings: null, decided_at: '2026-11-30T15:12:00Z' })).toBeNull()
    expect(gcLevelsAnswerFrom({ id: 'a1', picks_id: 'p1', job_id: 'job-a', answer: 'maybe', decided_at: '2026-11-30T15:12:00Z' })).toBeNull()
  })
})

describe('gcLevelsByJob', () => {
  it('reads a job with picks and no answer as waiting', () => {
    const by = gcLevelsByJob([picks()], [], 'sub-nda')
    expect(gcLevelsStateOf(by, 'job-a')).toBe('waiting')
    expect(gcLevelsStateOf(by, 'job-b')).toBe('none')
  })

  it('takes the newest picks of a job, and the same instant goes to the later id', () => {
    const by = gcLevelsByJob([picks({ id: 'p1' }), picks({ id: 'p3', sentAt: '2026-11-29T18:00:00Z' }), picks({ id: 'p2', sentAt: '2026-11-29T18:00:00Z' })], [], 'sub-nda')
    expect(by.get('job-a')!.picks.id).toBe('p3')
  })

  it('waits again when the GC sends newer picks after a keep', () => {
    const by = gcLevelsByJob([picks({ id: 'p1' }), picks({ id: 'p2', sentAt: '2026-11-30T20:00:00Z' })], [answer({ picksId: 'p1' })], 'sub-nda')
    expect(by.get('job-a')).toMatchObject({ state: 'waiting', answer: null })
  })

  it('reads the standing answer', () => {
    expect(gcLevelsStateOf(gcLevelsByJob([picks()], [answer()], 'sub-nda'), 'job-a')).toBe('kept')
    expect(gcLevelsStateOf(gcLevelsByJob([picks()], [answer({ answer: 'declined', picks: null })], 'sub-nda'), 'job-a')).toBe('declined')
  })

  it('reads an undone answer as history: the picks wait again', () => {
    const by = gcLevelsByJob([picks()], [answer({ undoneAt: '2026-11-30T16:00:00Z' })], 'sub-nda')
    expect(by.get('job-a')).toMatchObject({ state: 'waiting', answer: null })
  })

  it('takes the answer that stands when an older one was undone', () => {
    const by = gcLevelsByJob([picks()], [answer({ id: 'a1', undoneAt: '2026-11-30T16:00:00Z' }), answer({ id: 'a2', answer: 'declined', picks: null })], 'sub-nda')
    expect(by.get('job-a')!.answer!.id).toBe('a2')
  })

  it('leaves out picks from another builder', () => {
    expect(gcLevelsByJob([picks({ builderKey: 'insurance' })], [], 'sub-nda').size).toBe(0)
  })

  it('lists the jobs that wait, the longest wait first', () => {
    const by = gcLevelsByJob([picks({ id: 'p1', jobId: 'job-a', sentAt: '2026-11-29T18:00:00Z' }), picks({ id: 'p2', jobId: 'job-b', sentAt: '2026-11-27T18:00:00Z' }), picks({ id: 'p3', jobId: 'job-c' })], [answer({ picksId: 'p3', jobId: 'job-c' })], 'sub-nda')
    expect(waitingGcLevels(by).map((j) => j.jobId)).toEqual(['job-b', 'job-a'])
  })
})

describe('the words', () => {
  it('says who set the levels and when', () => {
    const by = gcLevelsByJob([picks()], [], 'sub-nda')
    expect(gcLevelsStandingWords(by.get('job-a')!, 1)).toEqual({ who: 'Tumblebrook Construction', sentDay: 'Nov 28', head: 'Step 2 is done. Tumblebrook Construction set the levels.', answered: '', why: '', older: '' })
  })

  it('says the GC when the name could not be read', () => {
    expect(gcLevelsStandingWords(gcLevelsByJob([picks({ customerName: '' })], [], 'sub-nda').get('job-a')!, 1).head).toBe('Step 2 is done. The GC set the levels.')
  })

  it('says a keep with who and when', () => {
    expect(gcLevelsStandingWords(gcLevelsByJob([picks()], [answer()], 'sub-nda').get('job-a')!, 1).answered).toBe('Kept by Dana Example on Nov 30.')
  })

  it('says a decline with why', () => {
    const words = gcLevelsStandingWords(gcLevelsByJob([picks()], [answer({ answer: 'declined', picks: null, declineWhy: 'Too loose.', decidedByName: '' })], 'sub-nda').get('job-a')!, 1)
    expect(words.answered).toBe('Declined on Nov 30.')
    expect(words.why).toBe('Too loose.')
  })

  it('says picks made on an older revision of the builder', () => {
    expect(gcLevelsStandingWords(gcLevelsByJob([picks()], [], 'sub-nda').get('job-a')!, 3).older).toBe('Picked on revision 1. The builder is on revision 3 now.')
  })

  it('cuts the why, and reads an empty one as none', () => {
    expect(gcLevelsDeclineWhy('  Too loose.  ')).toBe('Too loose.')
    expect(gcLevelsDeclineWhy('   ')).toBeNull()
    expect(gcLevelsDeclineWhy(null)).toBeNull()
    expect(gcLevelsDeclineWhy('x'.repeat(600))).toHaveLength(500)
  })

  it('are plain', () => {
    const said = [GC_LEVELS_DECLINE_WORDS.line, GC_LEVELS_DECLINE_WORDS.needWhy, gcLevelsDecidedWords('kept'), gcLevelsDecidedWords('declined'), 'Step 2 is done. Tumblebrook Construction set the levels.', 'Kept by Dana Example on Nov 30.']
    for (const words of said) expect(plainWordsFailures(words), words).toEqual([])
  })
})
