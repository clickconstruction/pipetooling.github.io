import { describe, expect, it, vi } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import {
  CALL_ANSWERS,
  CALL_ANSWER_WORDS,
  callActOf,
  callFailedWords,
  callLeadRole,
  callLeadWords,
  callLookAgainOn,
  callNoteWords,
  callPressLabel,
  callRetryLabel,
  callSaveLabel,
  CALL_MARKET_SAY,
  callMarketFailedWords,
  callMarketJob,
  callMarketLookAgainOn,
  callMarketWords,
  callMarksMarket,
  callSavedWords,
  callSayWords,
  callSteps,
  pressAnswer,
  runCall,
  type CallWriters,
} from './builderCall'
import type { ProfileJob } from './builderProfile'

/** Every name and street here is made up. */
const job = (id: string, over: Partial<ProfileJob> = {}): ProfileJob => ({ id, title: 'New commercial', money: '$2.4M', address: `${id} Tanner Row`, city: 'Austin', filed: 'applied 6 days ago', standing: { place: 'skim', why: null, words: 'Skim' }, ...over })
const JOBS: ProfileJob[] = [
  job('a'),
  job('b', { standing: { place: 'kept', why: null, words: 'Investigating' } }),
  job('c', { standing: { place: 'pursuing', why: null, words: 'Pursuing' } }),
  job('d', { standing: { place: 'closed', why: 'passed', words: 'Passed: too far' } }),
  job('e', { standing: { place: 'closed', why: 'plumber', words: 'Has a plumber' }, address: 'No address on the permit', title: 'Addition, 900 sq ft' }),
]

const writers = (): { [K in keyof CallWriters]: ReturnType<typeof vi.fn> } => ({
  lead: vi.fn().mockResolvedValue({ prospectId: 'lead-1', made: true }),
  logCall: vi.fn().mockResolvedValue(undefined),
  pursue: vi.fn().mockResolvedValue(undefined),
  close: vi.fn().mockResolvedValue(undefined),
  look: vi.fn().mockResolvedValue(undefined),
  market: vi.fn().mockResolvedValue(undefined),
})

describe('The four answers', () => {
  it('are drawn in the drawing’s order, with its words', () => {
    expect(CALL_ANSWERS.map((a) => CALL_ANSWER_WORDS[a])).toEqual(['Open to us', 'Has a plumber', 'Not out to bid yet', 'Did not come up'])
  })

  it('a press lights an answer, another answer takes its place, and a second press takes it off', () => {
    const one = pressAnswer({}, 'a', 'open')
    expect(one).toEqual({ a: 'open' })
    expect(pressAnswer(one, 'a', 'plumber')).toEqual({ a: 'plumber' })
    expect(pressAnswer(one, 'a', 'open')).toEqual({})
    expect(one).toEqual({ a: 'open' })
  })
})

describe('What an answer does, held to where the job stands', () => {
  const at = (id: string) => JOBS.find((j) => j.id === id)!.standing

  it('open to us pursues every job but one we already pursue', () => {
    expect(['a', 'b', 'c', 'd', 'e'].map((id) => callActOf('open', at(id)))).toEqual(['pursue', 'pursue', 'none', 'pursue', 'pursue'])
  })

  it('has a plumber closes every job but one a plumber already closed', () => {
    expect(['a', 'b', 'c', 'd', 'e'].map((id) => callActOf('plumber', at(id)))).toEqual(['close', 'close', 'close', 'close', 'none'])
  })

  it('not out to bid yet moves a job on the skim or under Investigating, and no other', () => {
    expect(['a', 'b', 'c', 'd', 'e'].map((id) => callActOf('not_yet', at(id)))).toEqual(['look', 'look', 'none', 'none', 'none'])
  })

  it('did not come up moves nothing', () => {
    expect(['a', 'b', 'c', 'd', 'e'].map((id) => callActOf('not_raised', at(id)))).toEqual(['none', 'none', 'none', 'none', 'none'])
  })

  it('the steps follow the page’s order, and an answer on a job that left the page is dropped', () => {
    expect(callSteps(JOBS, { d: 'open', a: 'not_yet', gone: 'open' })).toEqual([
      { jobId: 'a', answer: 'not_yet', act: 'look' },
      { jobId: 'd', answer: 'open', act: 'pursue' },
    ])
  })

  it('a job that is not out to bid yet is looked at again in two weeks, the Investigate press’s own day', () => {
    expect(callLookAgainOn('2026-12-04')).toBe('2026-12-18')
  })
})

describe('The words', () => {
  it('the press counts the jobs', () => {
    expect(callPressLabel(5)).toBe('Call about all 5 jobs')
    expect(callPressLabel(1)).toBe('Call about their job')
  })

  it('the save counts the answers', () => {
    expect(callSaveLabel(0)).toBe('Save the call')
    expect(callSaveLabel(1)).toBe('Save the call and 1 answer')
    expect(callSaveLabel(2)).toBe('Save the call and 2 answers')
    expect(callRetryLabel(1)).toBe('Keep 1 answer')
  })

  it('the line beside the save says what it will do, an effect a sentence', () => {
    expect(callSayWords(JOBS, {})).toBe('Nothing answered yet.')
    expect(plainSentence(callSayWords(JOBS, { a: 'open', b: 'open' }))).toBe('2 jobs are open to us and would go to Pursuing. 3 left with no answer stay where they are.')
    expect(plainSentence(callSayWords(JOBS, { a: 'open', b: 'plumber', d: 'not_raised', c: 'open' }))).toBe('1 job is open to us and would go to Pursuing. 1 has a plumber and would be closed. 2 answers move nothing and are kept in the call’s line. 1 left with no answer stays where it is.')
    expect(plainSentence(callSayWords(JOBS, { a: 'not_yet', b: 'not_yet', c: 'plumber', d: 'plumber', e: 'not_raised' }))).toBe('2 have a plumber and would be closed. 2 are not out to bid yet and would go to Investigating. 1 answer moves nothing and is kept in the call’s line.')
  })

  it('after the save it says what was saved, and where the call went', () => {
    expect(plainSentence(callSavedWords('Sable Creek Construction', 2))).toBe('Saved. One call on Sable Creek Construction, and 2 answers on its jobs.')
    expect(plainSentence(callSavedWords('Sable Creek Construction', 1))).toBe('Saved. One call on Sable Creek Construction, and 1 answer on its jobs.')
    expect(callLeadWords(true, 'Customers')).toBe('A lead was made for them on the Customers deck.')
    expect(callLeadWords(false, 'Jobs to GC')).toBe('It is on their lead on the Jobs to GC deck.')
  })

  it('the call’s line names each answer’s jobs by their street, and counts the ones with no answer', () => {
    expect(callNoteWords(JOBS, { a: 'open', b: 'open', d: 'not_raised', e: 'plumber' })).toBe('Called about 5 jobs. Open to us: a Tanner Row · b Tanner Row. Has a plumber: Addition, 900 sq ft. Did not come up: d Tanner Row. No answer on 1 more.')
    expect(callNoteWords([JOBS[0]!], { a: 'not_yet' })).toBe('Called about their job. Not out to bid yet: a Tanner Row.')
  })

  it('a failed answer is named with its reason', () => {
    expect(callFailedWords(JOBS, [])).toBeNull()
    expect(callFailedWords(JOBS, [{ jobId: 'a', reason: 'no signal' }])).toBe('1 answer could not be kept: a Tanner Row (no signal). The call is logged, and that answer is still lit.')
    expect(callFailedWords(JOBS, [{ jobId: 'a', reason: 'no signal' }, { jobId: 'gone', reason: 'refused' }])).toBe('2 answers could not be kept: a Tanner Row (no signal) · a job (refused). The call is logged, and those answers are still lit.')
  })

  it('the lead’s role follows the kind on the company’s sheet, and is a GC where none is set', () => {
    expect([null, 'gc', 'owner', 'developer', 'architect', 'plumber'].map((kind) => callLeadRole({ kind }))).toEqual(['gc', 'gc', 'owner', 'owner', 'architect', 'gc'])
  })
})

describe('One save', () => {
  it('finds or makes the lead, logs one call, then writes an answer a job in the page’s order', async () => {
    const w = writers()
    const order: string[] = []
    w.lead.mockImplementation(async () => (order.push('lead'), { prospectId: 'lead-1', made: true }))
    w.logCall.mockImplementation(async (id: string) => void order.push(`call ${id}`))
    w.pursue.mockImplementation(async (jobId: string, id: string) => void order.push(`pursue ${jobId} ${id}`))
    w.close.mockImplementation(async (jobId: string) => void order.push(`close ${jobId}`))
    w.look.mockImplementation(async (jobId: string) => void order.push(`look ${jobId}`))
    const out = await runCall(callSteps(JOBS, { a: 'open', b: 'not_yet', c: 'open', d: 'plumber', e: 'not_raised' }), w)
    expect(order).toEqual(['lead', 'call lead-1', 'pursue a lead-1', 'look b', 'close d'])
    expect(out).toEqual({ prospectId: 'lead-1', made: true, written: ['a', 'b', 'd'], failed: [], market: 'a', marketFailed: null })
  })

  it('a call where nothing came up still logs the one call, and touches no job', async () => {
    const w = writers()
    const out = await runCall(callSteps(JOBS, { a: 'not_raised' }), w)
    expect(w.lead).toHaveBeenCalledTimes(1)
    expect(w.logCall).toHaveBeenCalledTimes(1)
    expect(w.pursue).not.toHaveBeenCalled()
    expect(w.close).not.toHaveBeenCalled()
    expect(w.look).not.toHaveBeenCalled()
    expect(out.written).toEqual([])
  })

  it('a job that fails is named with its reason, and the rest go on', async () => {
    const w = writers()
    w.pursue.mockRejectedValueOnce(new Error('Could not put the permit on the lead: no signal'))
    const out = await runCall(callSteps(JOBS, { a: 'open', b: 'open', d: 'plumber' }), w)
    expect(out.written).toEqual(['b', 'd'])
    expect(out.failed).toEqual([{ jobId: 'a', reason: 'Could not put the permit on the lead: no signal' }])
  })

  it('a lead that cannot be found or made stops the save before any job is touched', async () => {
    const w = writers()
    w.lead.mockRejectedValue(new Error('Could not make the lead: refused'))
    await expect(runCall(callSteps(JOBS, { a: 'open' }), w)).rejects.toThrow('Could not make the lead: refused')
    expect(w.logCall).not.toHaveBeenCalled()
    expect(w.pursue).not.toHaveBeenCalled()
  })

  it('a call that cannot be logged stops the save before any job is touched', async () => {
    const w = writers()
    w.logCall.mockRejectedValue(new Error('Could not log the call on the lead: refused'))
    await expect(runCall(callSteps(JOBS, { a: 'open', d: 'plumber' }), w)).rejects.toThrow('Could not log the call on the lead: refused')
    expect(w.pursue).not.toHaveBeenCalled()
    expect(w.close).not.toHaveBeenCalled()
  })

  it('a second press after a failed answer writes the jobs on the same lead and logs no second call', async () => {
    const w = writers()
    const out = await runCall(callSteps(JOBS, { a: 'open' }), w, { prospectId: 'lead-9' })
    expect(w.lead).not.toHaveBeenCalled()
    expect(w.logCall).not.toHaveBeenCalled()
    expect(w.pursue).toHaveBeenCalledWith('a', 'lead-9')
    expect(out).toEqual({ prospectId: 'lead-9', made: false, written: ['a'], failed: [], market: 'a', marketFailed: null })
  })
})

describe('Market’s call list, answered by a call with a job open to us (the owner’s answer of 2026-12-07)', () => {
  it('a call with a job open to us marks the name once, after the jobs, about the first such job and on the call’s lead', async () => {
    const w = writers()
    const order: string[] = []
    w.pursue.mockImplementation(async (jobId: string) => void order.push(`pursue ${jobId}`))
    w.close.mockImplementation(async (jobId: string) => void order.push(`close ${jobId}`))
    w.market.mockImplementation(async (jobId: string, id: string) => void order.push(`market ${jobId} ${id}`))
    const out = await runCall(callSteps(JOBS, { a: 'open', b: 'open', d: 'plumber' }), w)
    expect(order).toEqual(['pursue a', 'pursue b', 'close d', 'market a lead-1'])
    expect(w.market).toHaveBeenCalledTimes(1)
    expect(out.market).toBe('a')
  })

  it('any other call leaves Market’s list alone', async () => {
    const w = writers()
    const out = await runCall(callSteps(JOBS, { a: 'plumber', b: 'not_yet', d: 'not_raised' }), w)
    expect(w.market).not.toHaveBeenCalled()
    expect(out.market).toBeNull()
    expect(out.marketFailed).toBeNull()
  })

  it('a job we already pursue that is still open to us marks the name, though the save moves nothing', async () => {
    const w = writers()
    const out = await runCall(callSteps(JOBS, { c: 'open' }), w)
    expect(w.pursue).not.toHaveBeenCalled()
    expect(w.market).toHaveBeenCalledWith('c', 'lead-1')
    expect(out.market).toBe('c')
  })

  it('a pursue that failed marks nothing, and the next job open to us is the one it is about', async () => {
    const w = writers()
    w.pursue.mockRejectedValueOnce(new Error('no signal'))
    const out = await runCall(callSteps(JOBS, { a: 'open', b: 'open' }), w)
    expect(w.market).toHaveBeenCalledWith('b', 'lead-1')
    expect(out.market).toBe('b')
    const lone = writers()
    lone.pursue.mockRejectedValue(new Error('no signal'))
    const none = await runCall(callSteps(JOBS, { a: 'open' }), lone)
    expect(lone.market).not.toHaveBeenCalled()
    expect(none.market).toBeNull()
    expect(callMarketJob(callSteps(JOBS, { a: 'open' }), [{ jobId: 'a', reason: 'no signal' }])).toBeNull()
  })

  it('the press that keeps a failed answer marks the name then', async () => {
    const w = writers()
    const out = await runCall(callSteps(JOBS, { a: 'open' }), w, { prospectId: 'lead-9' })
    expect(w.market).toHaveBeenCalledWith('a', 'lead-9')
    expect(out.market).toBe('a')
  })

  it('a refusal on Market’s list undoes nothing: the call and its answers stand, and the reason rides back', async () => {
    const w = writers()
    w.market.mockRejectedValue(new Error('Failed to keep the answer: refused'))
    const out = await runCall(callSteps(JOBS, { a: 'open', d: 'plumber' }), w)
    expect(out.written).toEqual(['a', 'd'])
    expect(out.failed).toEqual([])
    expect(out.market).toBeNull()
    expect(out.marketFailed).toBe('Failed to keep the answer: refused')
    expect(callMarketFailedWords(out.marketFailed ?? '')).toBe('Market’s call list could not be marked: Failed to keep the answer: refused')
  })

  it('says it before the save while a job is lit Open to us, and after with the day Market’s own press sets', () => {
    expect(callMarksMarket(callSteps(JOBS, { a: 'open' }))).toBe(true)
    expect(callMarksMarket(callSteps(JOBS, { a: 'plumber', b: 'not_yet' }))).toBe(false)
    expect(CALL_MARKET_SAY).toBe('A job open to us also takes them off Market’s call list, as Pursuing.')
    // A quarter out, the call list's own rule for a pursued name.
    expect(callMarketLookAgainOn('2026-12-07')).toBe('2027-03-07')
    expect(plainSentence(callMarketWords('2026-12-07'))).toBe('Market’s call list reads them as Pursuing. It may offer them again after Mar 7, 2027, once they apply for a new job.')
  })
})
