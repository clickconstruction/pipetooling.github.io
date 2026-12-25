// @vitest-environment jsdom
/**
 * Render smoke for the Jobs list in a person's ledger window (punch list #520, PR 5). A desk's fixed 64 px and
 * 100 px figure columns left a job's name a third of a phone's panel. A phone gives the name the whole line and
 * stands the two figures under it with their names. Every job and figure here is made up.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { PersonLedgerJobsList } from './PersonLedgerJobsList'

const ROW = {
  hours: 20.5,
  billing: 2050,
  perJob: [
    { kind: 'crew' as const, jobId: 'j1', label: 'J-1041 · Sample Street repipe', hours: 12.5, laborCost: 400, billing: 1250, estimated: false },
    { kind: 'billing-fallback' as const, jobId: 'j2', label: 'J-1077 · Example Avenue water heater', hours: 8, laborCost: 250, billing: 800, estimated: true },
  ],
}
const words = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? ''

afterEach(cleanup)

describe('The Jobs list in a person’s ledger window', () => {
  it('on a phone, gives a job’s name the whole line and names its two figures under it', () => {
    render(<PersonLedgerJobsList row={ROW} narrow />)
    const list = document.querySelector('[data-ledger-jobs="phone"]')!
    const jobs = list.querySelectorAll('[data-ledger-job]')
    expect(jobs).toHaveLength(2)
    expect(words(jobs[0]!)).toBe('J-1041 · Sample Street repipeHours 12.5Billing credit $1,250.00')
    expect(words(jobs[1]!)).toBe('J-1077 · Example Avenue water heater · estimated splitHours 8Billing credit $800.00')
    expect(words(list.querySelector('[data-ledger-jobs-total]'))).toBe('Total (clocked crew labor)Hours 20.5Billing credit $2,050.00')
    // No fixed column is left to squeeze the name.
    expect(list.innerHTML).not.toContain('width: 64px')
    expect(list.innerHTML).not.toContain('width: 100px')
  })

  it('at a desk, keeps the three columns with their header', () => {
    render(<PersonLedgerJobsList row={ROW} narrow={false} />)
    const list = document.querySelector('[data-ledger-jobs="desk"]')!
    expect(document.querySelector('[data-ledger-jobs="phone"]')).toBeNull()
    expect(words(list.firstElementChild)).toBe('JobHoursBilling credit')
    expect(list.innerHTML).toContain('width: 64px')
    expect(list.innerHTML).toContain('width: 100px')
    expect(words(list.lastElementChild)).toBe('Total (clocked crew labor)20.5$2,050.00')
  })
})
