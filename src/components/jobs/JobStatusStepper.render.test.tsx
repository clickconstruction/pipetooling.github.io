// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import JobStatusStepper from './JobStatusStepper'
import { settle } from '../../test/renderSmokeMocks'

const io = vi.hoisted(() => ({ previewResolution: vi.fn(), applyResolution: vi.fn() }))
vi.mock('../../lib/jobs/collectionsResolutionIo', () => io)
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
})

vi.mock('../../lib/supabase', () => ({ supabase: { rpc: vi.fn(), from: vi.fn() } }))
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }))
vi.mock('../../contexts/ToastContext', () => ({ useToastContext: () => ({ showToast: vi.fn() }) }))

const job = (status: string, collections_at: string | null = null) => ({
  id: 'j1',
  status,
  collections_at,
  hcp_number: '523',
  click_number: null,
  job_name: 'Mission Flats',
  revenue: 1000,
  payments_made: 0,
})

const stateOf = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^(←|→|\\d)?\\s*${name}$`) }).getAttribute('data-state')

describe('JobStatusStepper (rail)', () => {
  it('a Working job: Waiting and Ready to bill are reachable, Billed and Paid are locked, Working is current', async () => {
    render(<JobStatusStepper job={job('working')} authRole="dev" onChanged={() => {}} />)
    await settle()
    expect(screen.getByText('Status')).toBeTruthy()
    expect(stateOf('Waiting')).toBe('reachable')
    expect(stateOf('Working')).toBe('current')
    expect(stateOf('Ready to bill')).toBe('reachable')
    expect(stateOf('Billed')).toBe('locked')
    expect(stateOf('Paid')).toBe('locked')
    // A locked stage explains itself under the rail instead of only in a tooltip.
    fireEvent.click(screen.getByRole('button', { name: /Billed$/ }))
    expect(screen.getByRole('status').textContent).toBe('Mark the job Ready to bill first')
    expect(screen.getByRole('button', { name: 'Collections' }).getAttribute('aria-pressed')).toBe('false')
  })
  it('shows the active queue and allows recording payment on a billed job', () => {
    render(<JobStatusStepper job={job('billed', '2026-09-01')} authRole="controller" onChanged={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Collections' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('In Collections')).toBeTruthy()
    expect(stateOf('Paid')).toBe('reachable')
    expect(stateOf('Billed')).toBe('locked')
    expect(stateOf('Waiting')).toBe('locked')
  })
  it.each(['primary', 'estimator', 'subcontractor', 'helpers', 'superintendent'])('hides the office control from %s', (role) => {
    render(<JobStatusStepper job={job('working')} authRole={role} onChanged={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Collections' })).toBeNull()
  })
  it.each(['dev', 'assistant', 'controller', 'master_technician'])(
    'requires a choice and explicit confirmation for %s',
    async (role) => {
      const changed = vi.fn()
      const preview = { ...job('working'), invoices: [{ id: 'b', job_id: 'j1', amount: 500, status: 'billed' }], payments: [] }
      io.previewResolution.mockResolvedValue(preview)
      io.applyResolution.mockClear().mockResolvedValue('dispute')
      render(<JobStatusStepper job={job('working')} authRole={role} onChanged={changed} />)
      const button = screen.getByRole('button', { name: 'Collections' })
      fireEvent.click(button)
      expect(await screen.findByText('$500 open')).toBeTruthy()
      expect(screen.queryByText('Start payment follow-up')).toBeNull()
      expect(screen.getByRole('button', { name: 'Confirm move' }).hasAttribute('disabled')).toBe(true)
      fireEvent.click(screen.getByText('Start lien or bond review'))
      fireEvent.click(screen.getByText('Cancel'))
      expect(io.applyResolution).not.toHaveBeenCalled()
      fireEvent.click(button)
      fireEvent.click(await screen.findByText('Open a dispute'))
      expect(io.applyResolution).not.toHaveBeenCalled()
      fireEvent.click(screen.getByText('Move & open dispute'))
      await waitFor(() => expect(changed).toHaveBeenCalledTimes(1))
      expect(io.applyResolution).toHaveBeenCalledWith(preview, 'dispute', '')
      expect(button.getAttribute('aria-pressed')).toBe('true')
      expect(screen.queryByRole('dialog')).toBeNull()
    },
  )
  it('makes the user review an updated balance and choose again after a stale confirmation', async () => {
    const changed = vi.fn()
    io.previewResolution
      .mockResolvedValueOnce({ ...job('billed'), invoices: [], payments: [] })
      .mockResolvedValueOnce({ ...job('billed'), payments_made: 300, invoices: [], payments: [] })
    io.applyResolution.mockRejectedValueOnce(new Error('Billing changed'))
    render(<JobStatusStepper job={job('billed')} authRole="assistant" onChanged={changed} />)
    fireEvent.click(screen.getByRole('button', { name: 'Collections' }))
    fireEvent.click(await screen.findByText('Start payment follow-up'))
    fireEvent.click(screen.getByText('Move & start follow-up'))
    fireEvent.click(await screen.findByText('Refresh job'))
    expect(await screen.findByText('$700 open')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Confirm move' }).hasAttribute('disabled')).toBe(true)
    expect(changed).not.toHaveBeenCalled()
  })
})
