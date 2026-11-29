import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { JOB_NOT_FOUND_WORDS, jobNotFoundOffersCheck } from './jobNotFound'

describe('the job window that cannot read a job (finding 12)', () => {
  it('offers the check to the people the database holds, on the not-found line alone', () => {
    for (const role of ['helpers', 'subcontractor', 'superintendent', 'estimator']) expect(jobNotFoundOffersCheck(JOB_NOT_FOUND_WORDS.line, role)).toBe(true)
    for (const role of ['dev', 'master_technician', 'assistant', 'controller', 'primary', null, '']) expect(jobNotFoundOffersCheck(JOB_NOT_FOUND_WORDS.line, role)).toBe(false)
    expect(jobNotFoundOffersCheck('The read failed.', 'helpers')).toBe(false)
    expect(jobNotFoundOffersCheck(null, 'helpers')).toBe(false)
  })
  it('its words pass the plain-words rules', () => {
    for (const words of [JOB_NOT_FOUND_WORDS.hint, JOB_NOT_FOUND_WORDS.again]) expect(plainWordsFailures(words), words).toEqual([])
  })
})
