// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { LienFlowCounsel } from '../../lib/jobs/lienInPlace'
import LienCounselWindow from './LienCounselWindow'

const { keepCounselCalled } = vi.hoisted(() => ({ keepCounselCalled: vi.fn() }))
vi.mock('../../lib/jobs/lienCounselCalledIo', () => ({ keepCounselCalled }))

// Every name, job and day here is made up. Today is 2026-12-02.
const TODAY = '2026-12-02'
const WHO = { id: 'u1', name: 'Alex Rivera' }
const LIEN: LienFlowCounsel = { affidavitId: 'a1203', jobId: 'j1203', jobNumber: '1203', jobName: 'ZZ Test Oak St', suitYmd: '2026-12-19', daysLeft: 17 }
const press = () => document.querySelector('[data-lien-counsel-press]') as HTMLButtonElement | null
const dayBox = () => document.querySelector('[data-lien-counsel-day]') as HTMLInputElement

function open(over: { lien?: LienFlowCounsel | null; who?: typeof WHO | null } = {}) {
  const onClose = vi.fn()
  const onChanged = vi.fn()
  renderWithProviders(<LienCounselWindow lien={over.lien === undefined ? LIEN : over.lien} todayYmd={TODAY} who={over.who === undefined ? WHO : over.who} onClose={onClose} onChanged={onChanged} />)
  return { onClose, onChanged }
}

beforeEach(() => {
  keepCounselCalled.mockReset()
  keepCounselCalled.mockResolvedValue(undefined)
})
afterEach(cleanup)

describe('LienCounselWindow — record the day counsel was called (v2.9207, punch list #472 step 8)', () => {
  it('says the suit day, starts on today, and the press keeps the call with who pressed', async () => {
    const { onClose, onChanged } = open()
    expect(document.querySelector('[data-lien-counsel-sub]')!.textContent).toBe('1203 · ZZ Test Oak St')
    expect(document.querySelector('[data-lien-counsel-line]')!.textContent).toBe('The last day to file suit on this lien is Dec 19. That is 17 days away.')
    expect(dayBox().value).toBe(TODAY)
    expect(press()!.textContent).toBe('Record the call on 1203')
    fireEvent.click(press()!)
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    const [id, call] = keepCounselCalled.mock.calls[0]!
    expect(id).toBe('a1203')
    expect(call).toMatchObject({ ymd: TODAY, by: 'u1', name: 'Alex Rivera' })
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('an earlier day is kept as typed, and a day that has not come holds the press with its reason', async () => {
    open()
    fireEvent.change(dayBox(), { target: { value: '2026-12-05' } })
    expect(press()!.disabled).toBe(true)
    expect(document.querySelector('[data-lien-counsel-problem]')!.textContent).toBe('That day has not come yet. Pick the day counsel was called.')
    fireEvent.change(dayBox(), { target: { value: '' } })
    expect(press()!.disabled).toBe(true)
    fireEvent.change(dayBox(), { target: { value: '2026-11-28' } })
    expect(document.querySelector('[data-lien-counsel-problem]')).toBeNull()
    fireEvent.click(press()!)
    await waitFor(() => expect(keepCounselCalled).toHaveBeenCalledTimes(1))
    expect(keepCounselCalled.mock.calls[0]![1]).toMatchObject({ ymd: '2026-11-28' })
  })

  it('a write that fails leaves the window open and says why', async () => {
    keepCounselCalled.mockRejectedValueOnce(new Error('This lien is no longer on record as filed.'))
    const { onClose, onChanged } = open()
    fireEvent.click(press()!)
    await waitFor(() => expect(screen.getByText(/1203 is as it was: This lien is no longer on record as filed\./)).toBeTruthy())
    expect(onClose).not.toHaveBeenCalled()
    expect(onChanged).not.toHaveBeenCalled()
    expect(press()!.disabled).toBe(false)
  })

  it('someone who is not the office reads and has no press, and a lien counsel is no longer due on says so', () => {
    open({ who: null })
    expect(press()).toBeNull()
    expect(document.querySelector('[data-lien-counsel-day]')).toBeNull()
    expect(document.querySelector('[data-lien-counsel-read-only]')!.textContent).toBe('The office records the call to counsel.')
    cleanup()
    open({ lien: null })
    expect(press()).toBeNull()
    expect(document.querySelector('[data-lien-counsel-gone]')).toBeTruthy()
  })
})
