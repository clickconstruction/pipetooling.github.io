// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { LienFlowCounselCalled } from '../../lib/jobs/lienInPlace'
import LienCounselCalledWindow from './LienCounselCalledWindow'

const { keepCounselCalled } = vi.hoisted(() => ({ keepCounselCalled: vi.fn() }))
vi.mock('../../lib/jobs/lienCounselCalledIo', () => ({ keepCounselCalled }))

// Every name, job and day here is made up. Today is 2026-12-02.
const TODAY = '2026-12-02'
const lien = (n: string, ymd: string): LienFlowCounselCalled => ({ affidavitId: `a${n}`, jobId: `j${n}`, jobNumber: n, jobName: `ZZ Test ${n}`, call: { ymd, by: 'u1', name: 'Alex Rivera', at: `${ymd}T15:00:00.000Z` } })
const LIENS = [lien('1187', '2026-11-30'), lien('1203', '2026-12-01')]
const back = (n: string) => document.querySelector(`[data-lien-counsel-take-back="a${n}"]`) as HTMLButtonElement | null
const rows = () => [...document.querySelectorAll('[data-lien-counsel-called-row]')].map((r) => r.querySelector('b')!.textContent + ' / ' + r.querySelector('[data-lien-counsel-called-say]')!.textContent)

function open(over: { liens?: LienFlowCounselCalled[]; canTakeBack?: boolean } = {}) {
  const onClose = vi.fn()
  const onChanged = vi.fn()
  renderWithProviders(<LienCounselCalledWindow liens={over.liens ?? LIENS} todayYmd={TODAY} canTakeBack={over.canTakeBack ?? true} onClose={onClose} onChanged={onChanged} />)
  return { onClose, onChanged }
}

beforeEach(() => {
  keepCounselCalled.mockReset()
  keepCounselCalled.mockResolvedValue(undefined)
})
afterEach(cleanup)

describe('LienCounselCalledWindow — take a recorded call to counsel back (v2.9271, punch list #472 step 8’s rule)', () => {
  it('lists each called lien with its day and who recorded it, and each has its own press', () => {
    open()
    expect(rows()).toEqual(['1187 · ZZ Test 1187 / Called Nov 30. Alex Rivera recorded it.', '1203 · ZZ Test 1203 / Called Dec 1. Alex Rivera recorded it.'])
    expect([back('1187')!.textContent, back('1203')!.textContent]).toEqual(['Take the call back', 'Take the call back'])
    expect(document.querySelector('[data-lien-counsel-called-note]')!.textContent).toBe('Taking a call back files nothing. The lien goes back to To do with Call counsel.')
  })

  it('the press takes the call off that lien alone, tells the desk and stays open for the next one', async () => {
    const { onClose, onChanged } = open()
    fireEvent.click(back('1203')!)
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
    expect(keepCounselCalled.mock.calls).toEqual([['a1203', null]])
    expect(onClose).not.toHaveBeenCalled()
    await waitFor(() => expect(back('1187')!.disabled).toBe(false))
  })

  it('a lien that fails says so, changes nothing on the desk and leaves the other press alive', async () => {
    keepCounselCalled.mockRejectedValueOnce({ message: 'new row violates row-level security policy' })
    const { onChanged } = open()
    fireEvent.click(back('1187')!)
    await waitFor(() => expect(keepCounselCalled).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(back('1203')!.disabled).toBe(false))
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('someone who is not the office reads the list and has no press', () => {
    open({ canTakeBack: false })
    expect(rows()).toHaveLength(2)
    expect(document.querySelectorAll('[data-lien-counsel-take-back]')).toHaveLength(0)
    expect(document.querySelector('[data-lien-counsel-called-note]')!.textContent).toBe('The office can take a call back.')
  })

  it('with every call taken back the list says nothing is waiting, and Escape closes it', () => {
    const { onClose } = open({ liens: [] })
    expect(document.querySelector('[data-lien-counsel-called-none]')!.textContent).toBe('Nothing waiting on a call to take back.')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
