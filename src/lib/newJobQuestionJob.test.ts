import { describe, expect, it } from 'vitest'
import { newJobQuestionLabel, newJobQuestionNumber } from './newJobQuestionJob'

const PREFIXES = { plumbing: { job: 'JP', bid: 'BP' } }
const JOB = { hcp_number: '9302', click_number: null, job_name: 'ZZ Test job' }

describe('newJobQuestionNumber', () => {
  it("writes the trade's letters when the trade was read", () => {
    expect(newJobQuestionNumber(JOB, 'plumbing', PREFIXES)).toBe('JP9302')
  })

  it('writes the plain letter for a job with no trade, as every other screen does', () => {
    expect(newJobQuestionNumber(JOB, null, PREFIXES)).toBe('J9302')
    expect(newJobQuestionNumber(JOB, 'a trade with no letters set', PREFIXES)).toBe('J9302')
  })

  it('writes the number alone when the row was not read, never a guessed letter', () => {
    expect(newJobQuestionNumber(JOB, undefined, PREFIXES)).toBe('9302')
    expect(newJobQuestionNumber({ hcp_number: null, click_number: null }, undefined, PREFIXES)).toBe('—')
  })

  it("reads the app's own number when the job has no other", () => {
    expect(newJobQuestionNumber({ hcp_number: ' ', click_number: '41' }, 'plumbing', PREFIXES)).toBe('JP41')
  })
})

describe('newJobQuestionLabel', () => {
  it('puts the name after the number', () => {
    expect(newJobQuestionLabel(JOB, 'plumbing', PREFIXES)).toBe('JP9302 · ZZ Test job')
    expect(newJobQuestionLabel(JOB, undefined, PREFIXES)).toBe('9302 · ZZ Test job')
  })

  it('falls back to the name it is handed, then to a dash', () => {
    const unnamed = { ...JOB, job_name: '  ' }
    expect(newJobQuestionLabel(unnamed, 'plumbing', PREFIXES, 'ZZ Test project')).toBe('JP9302 · ZZ Test project')
    expect(newJobQuestionLabel(unnamed, 'plumbing', PREFIXES)).toBe('JP9302 · —')
  })
})
