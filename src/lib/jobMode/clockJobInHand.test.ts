import { describe, expect, it } from 'vitest'
import { clockJobHasNoNumber, clockJobInHand, type ClockJobInHand } from './clockJobInHand'

const job = (over: Partial<ClockJobInHand> = {}): ClockJobInHand => ({ id: 'job-1', hcp_number: '2391', click_number: null, job_name: 'Sample rough-in', job_address: '12 Sample Street', service_type_id: null, ...over })
const none: ReadonlySet<string> = new Set()

describe('the job a person is clocked in to', () => {
  it('is the job as read while nothing locks it', () => {
    expect(clockJobInHand(job(), 'job-1', none)).toEqual(job())
  })
  it('keeps its number and loses its name and address when it is locked', () => {
    expect(clockJobInHand(job(), 'job-1', new Set(['job-1']))).toEqual(job({ job_name: null, job_address: null }))
  })
  it('is still a job in hand when its row could not be read because it is locked', () => {
    const inHand = clockJobInHand(null, 'job-1', new Set(['job-1']))
    expect(inHand).toEqual({ id: 'job-1', hcp_number: null, click_number: null, job_name: null, job_address: null, service_type_id: null })
    expect(clockJobHasNoNumber(inHand!)).toBe(true)
  })
  it('is nothing when the row could not be read and nothing locks the job, or the clock names no job', () => {
    expect(clockJobInHand(null, 'job-1', none)).toBeNull()
    expect(clockJobInHand(null, null, new Set(['job-1']))).toBeNull()
    expect(clockJobInHand(null, '  ', new Set(['job-1']))).toBeNull()
  })
  it('a job with a number says so', () => {
    expect(clockJobHasNoNumber(job())).toBe(false)
    expect(clockJobHasNoNumber(job({ hcp_number: ' ', click_number: 'C12' }))).toBe(false)
  })
})
