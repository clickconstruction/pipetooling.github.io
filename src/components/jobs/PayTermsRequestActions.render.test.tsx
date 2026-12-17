// @vitest-environment jsdom
/**
 * Render-smoke tests for the Dispatch row's presses on pay terms an estimator sent on their own
 * (punch list #323): the office opens the Pay calendar on the bid's job, filled in, and a save
 * closes the row; *Not a calendar payer* closes it with that answer; a reader who cannot set a
 * calendar gets neither press. Every name is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'

const { io, opener } = vi.hoisted(() => ({
  io: {
    loadJobAndPayerForBid: vi.fn(),
    loadPayerPayCalendars: vi.fn(),
    loadPayerReceipts: vi.fn(),
    loadPayCalendarJobs: vi.fn(),
    savePayCalendar: vi.fn(),
    dispatchPayCalendarChanged: vi.fn(),
  },
  opener: { openPayCalendar: vi.fn(), closePayCalendar: vi.fn() },
}))

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../lib/jobs/draftPayTermsIo', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../lib/jobs/draftPayTermsIo')>()), loadJobAndPayerForBid: io.loadJobAndPayerForBid }))
vi.mock('../../lib/jobs/payCalendarIo', () => io)
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ role: 'assistant' }) }))
vi.mock('../../contexts/PayCalendarModalContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../contexts/PayCalendarModalContext')>()
  // Only the standalone row tests use the spy. Mounted rows use the provider's real opener.
  return { ...actual, usePayCalendarModal: () => actual.usePayCalendarModal() ?? opener }
})

import { installDomShims, renderWithProviders } from '../../test/renderSmokeMocks'
import PayTermsRequestActions from './PayTermsRequestActions'
import { PayCalendarModalProvider, type PayCalendarOpenOptions } from '../../contexts/PayCalendarModalContext'

installDomShims()

const CAL = { cutoffDay: 25, payDay: 10, monthsAfter: 1, payWhenPaid: false, clause: '§ 5.2', words: '' }
const FOUND = { job: { id: 'job-2', label: '1502 · Larkfield Medical Office', developmentId: null, developmentName: null }, payer: { id: 'payer-1', name: 'Larkfield Construction' } }

function draw(role: string) {
  const onCloseRequestWithNote = vi.fn()
  renderWithProviders(<PayTermsRequestActions requestId="req-1" bidId="bid-1" terms={{ scope: 'job', calendar: CAL }} from="Dana Whitfield" role={role} onCloseRequestWithNote={onCloseRequestWithNote} />)
  return { onCloseRequestWithNote }
}

beforeEach(() => {
  io.loadJobAndPayerForBid.mockReset().mockResolvedValue(FOUND)
  opener.openPayCalendar.mockReset()
  io.loadPayerPayCalendars.mockReset().mockResolvedValue([])
  io.loadPayerReceipts.mockReset().mockResolvedValue([])
  io.loadPayCalendarJobs.mockReset().mockResolvedValue(new Map())
  io.savePayCalendar.mockReset().mockResolvedValue(undefined)
})

describe('PayTermsRequestActions', () => {
  it('opens the pay calendar on the bid’s job, filled in, and a save closes the row', async () => {
    const { onCloseRequestWithNote } = draw('assistant')
    fireEvent.click(screen.getByRole('button', { name: 'Open the pay calendar' }))
    await waitFor(() => expect(opener.openPayCalendar).toHaveBeenCalled())
    const [payer, options] = opener.openPayCalendar.mock.calls[0]! as [unknown, PayCalendarOpenOptions]
    expect(payer).toEqual(FOUND.payer)
    expect(options.job).toEqual(FOUND.job)
    expect(options.initial).toEqual({ calendar: CAL, scope: 'job', from: 'Dana Whitfield’s read' })
    options.onSaved!()
    expect(onCloseRequestWithNote).toHaveBeenCalledWith('req-1', 'The pay calendar is set.')
  })

  it('Not a calendar payer closes the row with that answer', () => {
    const { onCloseRequestWithNote } = draw('controller')
    fireEvent.click(screen.getByRole('button', { name: 'Not a calendar payer' }))
    expect(onCloseRequestWithNote).toHaveBeenCalledWith('req-1', 'Not a calendar payer. No pay calendar was set.')
  })

  it('says what is missing when the bid has no job to set it on, and opens nothing', async () => {
    io.loadJobAndPayerForBid.mockResolvedValue(null)
    draw('dev')
    fireEvent.click(screen.getByRole('button', { name: 'Open the pay calendar' }))
    await waitFor(() => expect(io.loadJobAndPayerForBid).toHaveBeenCalled())
    expect(opener.openPayCalendar).not.toHaveBeenCalled()
  })

  it.each(['estimator', 'primary', 'superintendent', 'subcontractor', 'helpers'])('gives %s neither press', (role) => {
    draw(role)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each(['dev', 'master_technician', 'assistant', 'controller'])('gives %s both', (role) => {
    draw(role)
    expect(screen.getAllByRole('button')).toHaveLength(2)
  })
})

describe('Dispatch requests sharing the Pay calendar window', () => {
  function deferred<T>() {
    let resolve!: (value: T) => void
    const promise = new Promise<T>((done) => { resolve = done })
    return { promise, resolve }
  }

  const row = (id: string, close: (id: string, note: string) => void) => (
    <PayTermsRequestActions requestId={id} bidId={`bid-${id}`} terms={{ scope: 'job', calendar: CAL }} from={null} role="assistant" onCloseRequestWithNote={close} />
  )

  it.each(['different payer', 'same payer', 'same payer reopened'])('keeps a late save with its originating request (%s)', async (scenario) => {
    const a = deferred<typeof FOUND>()
    const b = deferred<typeof FOUND>()
    const save = deferred<void>()
    const close = vi.fn()
    const payer = scenario === 'different payer' ? { id: 'payer-2', name: 'Birch Construction' } : FOUND.payer
    const second = { payer, job: { ...FOUND.job, id: 'job-3', label: 'Birch shop' } }
    io.loadJobAndPayerForBid.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise)
    io.savePayCalendar.mockReturnValueOnce(save.promise)
    renderWithProviders(<PayCalendarModalProvider>{row('A', close)}{row('B', close)}</PayCalendarModalProvider>)
    const requests = () => screen.getAllByRole('button', { name: 'Open the pay calendar' })
    fireEvent.click(requests()[0]!)
    fireEvent.click(requests()[1]!)
    await act(async () => { a.resolve(FOUND) })
    fireEvent.click(await screen.findByRole('button', { name: 'Save for this job' }))
    expect(io.savePayCalendar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ payerId: FOUND.payer.id, jobId: FOUND.job.id }))

    io.loadPayerReceipts.mockRejectedValueOnce(new Error('History unavailable'))
    await act(async () => { b.resolve(second) })
    await screen.findByRole('alert')
    if (scenario === 'same payer reopened') {
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      io.loadJobAndPayerForBid.mockResolvedValueOnce(second)
      io.loadPayerReceipts.mockRejectedValueOnce(new Error('History unavailable'))
      fireEvent.click(requests()[1]!)
      await screen.findByRole('alert')
    }
    const dialog = screen.getByRole('dialog', { name: `Pay calendar · ${payer.name}` })
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save pay calendar' }).disabled).toBe(true)
    expect(close).not.toHaveBeenCalled()
    await act(async () => { save.resolve() })
    expect(io.savePayCalendar).toHaveBeenCalledTimes(1)
    expect(close.mock.calls).toEqual([['A', 'The pay calendar is set.']])
    expect(screen.getByRole('dialog')).toBe(dialog)
    expect(screen.getByRole('alert').textContent).toContain('History unavailable')
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save pay calendar' }).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('radio', { name: 'Only Birch shop' })).toBeTruthy()
  })

  it('keeps the Dispatch callback when the payer window reopens on a child job', async () => {
    const close = vi.fn()
    const job = { ...FOUND.job, id: 'job-3', label: 'Birch shop' }
    io.loadPayerPayCalendars.mockResolvedValue([{ jobId: job.id, calendar: CAL, off: false }])
    io.loadPayCalendarJobs.mockResolvedValue(new Map([[job.id, { job, payerIdNow: FOUND.payer.id }]]))
    renderWithProviders(<PayCalendarModalProvider>{row('A', close)}</PayCalendarModalProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'Open the pay calendar' }))
    fireEvent.click(await screen.findByRole('radio', { name: 'Every job Larkfield Construction pays' }))
    fireEvent.click(await screen.findByRole('button', { name: job.label }))
    fireEvent.click(await screen.findByRole('button', { name: 'Save for this job' }))
    await waitFor(() => expect(close.mock.calls).toEqual([['A', 'The pay calendar is set.']]))
    expect(io.savePayCalendar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ jobId: job.id }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
