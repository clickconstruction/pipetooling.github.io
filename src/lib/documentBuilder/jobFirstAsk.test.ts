/**
 * Who sets the levels? (punch list #456, step 3): what the ask offers for a picked job, and the question before an
 * ask that moves a GC's one send off another job. Every name here is made up.
 */
import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { askMovesConfirm, askPressLabel, jobAsk, type LiveAsk } from './jobFirstAsk'
import type { SendParty, SendRecord } from './send'

const TODAY = '2026-11-30'
const JOB = { id: 'j1', gcCustomerId: 'gc-1' }
const send = (over: Partial<SendRecord> = {}): SendRecord => ({ id: 's1', contactName: 'Dana Whitlock', contactEmail: 'dana@example.com', about: null, sentOn: '2026-11-29', sentRevision: 2, timesSent: 1, openedOn: null, openedRevision: null, ...over })
const party = (over: Partial<SendParty> = {}): SendParty => ({ id: 'gc-1', name: 'Pennywhistle Builders', sub: '2 jobs with you', page: { state: 'on' }, contacts: [{ name: 'Dana Whitlock', email: 'dana@example.com' }], jobs: [{ id: 'j1', label: 'ZZ Test clubhouse' }, { id: 'j2', label: 'ZZ Test annex' }], send: null, ...over })
const live = (over: Partial<LiveAsk> = {}): LiveAsk => ({ aboutJobId: 'j1', sentOn: '2026-11-29', ...over })

describe('what the ask offers for a picked job', () => {
  it('has nobody to ask on a job that names no GC, or whose GC did not read', () => {
    expect(jobAsk({ id: 'j1', gcCustomerId: null }, null, null, 2, TODAY)).toEqual({ kind: 'no-gc' })
    expect(jobAsk(JOB, null, null, 2, TODAY)).toEqual({ kind: 'no-gc' })
  })

  it('asks a GC who holds no send, and nothing moves', () => {
    expect(jobAsk(JOB, party(), null, 2, TODAY)).toEqual({ kind: 'ask', leaves: null })
  })

  it('says a GC was asked about this job, with the day and the second press', () => {
    const got = jobAsk(JOB, party({ send: send({ about: 'ZZ Test clubhouse' }) }), live(), 2, TODAY)
    expect(got.kind).toBe('asked')
    if (got.kind !== 'asked') return
    expect(got.about).toBe('job')
    expect(plainSentence(got.says)).toBe('Asked Nov 29, about this job.')
    expect(got.says).toContain('⟪day|Nov 29⟫')
    expect(got.again).toEqual({ why: 'again', label: 'Send it again' })
  })

  it('offers Tell them it changed once a newer revision is published than the one they opened', () => {
    const got = jobAsk(JOB, party({ send: send({ about: 'ZZ Test clubhouse', sentRevision: 1, openedOn: '2026-11-29', openedRevision: 1 }) }), live(), 2, TODAY)
    expect(got.kind === 'asked' && got.again).toEqual({ why: 'changed', label: 'Tell them it changed' })
  })

  it('counts a send about all their jobs as an ask about this one', () => {
    const got = jobAsk(JOB, party({ send: send() }), live({ aboutJobId: null }), 2, TODAY)
    expect(got.kind === 'asked' && got.about).toBe('all')
    expect(got.kind === 'asked' && plainSentence(got.says)).toBe('Asked Nov 29, about all their jobs with you.')
  })

  it('still asks when their one send is about another job, and says which job it leaves', () => {
    expect(jobAsk(JOB, party({ send: send({ about: 'ZZ Test annex' }) }), live({ aboutJobId: 'j2' }), 2, TODAY)).toEqual({ kind: 'ask', leaves: 'ZZ Test annex' })
  })
})

describe('the question before an ask that moves a send', () => {
  it('asks nothing when nothing moves', () => {
    expect(askMovesConfirm('Pennywhistle Builders', 'ZZ Test clubhouse', null)).toBeNull()
  })

  it('names the GC, the job asked about and the job the send leaves, and its press names the act', () => {
    const q = askMovesConfirm('Pennywhistle Builders', 'ZZ Test clubhouse', 'ZZ Test annex')
    expect(q?.title).toBe('Ask Pennywhistle Builders about ZZ Test clubhouse?')
    expect(q?.message).toContain('under ZZ Test annex now')
    expect(q?.message).toContain('The line of ZZ Test annex will then read Ask moved.')
    expect(q?.confirmLabel).toBe('Move it and ask')
  })

  it('names the GC on the press, and falls back when the name did not read', () => {
    expect(askPressLabel('Pennywhistle Builders')).toBe('Ask Pennywhistle Builders')
    expect(askPressLabel('')).toBe('Ask the GC')
  })
})
