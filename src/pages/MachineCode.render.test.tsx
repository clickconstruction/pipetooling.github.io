// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { Link, Route, Routes } from 'react-router-dom'
import { renderWithProviders } from '../test/renderSmokeMocks'
import MachineCode from './MachineCode'

const { auth, read, templates } = vi.hoisted(() => ({
  auth: { role: 'helpers', user: { id: 'reader' }, profileName: 'Lee', readOnly: false },
  read: vi.fn(),
  templates: vi.fn(),
}))
vi.mock('../hooks/useAuth', () => ({ useAuth: () => auth }))
vi.mock('../lib/machines/checksIo', () => ({ loadMachineForCheck: read, loadTemplates: templates }))
vi.mock('../components/machines/MachinesSection', () => ({ AddMachine: () => <div>Add machine</div> }))
vi.mock('../components/machines/MachineCheckSheet', () => ({
  MachineCheckSheet: ({ jobId, kind }: { jobId: string; kind: string }) => <div>{kind} on {jobId}</div>,
}))

function scan() {
  renderWithProviders(
    <Routes>
      <Route path="/m/:code" element={<><Link to="/m/D34AB123">Next scan</Link><MachineCode /></>} />
    </Routes>,
    { route: '/m/e12-kx040' },
  )
}

describe('a scanned machine label', () => {
  beforeEach(() => {
    auth.role = 'helpers'
    auth.readOnly = false
    read.mockReset().mockResolvedValue(null)
    templates.mockReset().mockResolvedValue([{ id: 't1' }])
  })

  it('opens a visible machine on its job and clears it while another label loads', async () => {
    read.mockResolvedValueOnce({
      machine: { id: 'm1', unitLabel: 'E-12', make: 'Sample', model: 'Demo', jobId: 'j1' },
      checks: [], questions: [],
    }).mockImplementationOnce(() => new Promise(() => {}))
    scan()
    expect(await screen.findByText('pre on j1')).toBeTruthy()
    expect(read).toHaveBeenCalledWith({ code: 'E12KX040' })
    fireEvent.click(screen.getByText('Next scan'))
    expect(screen.queryByText('pre on j1')).toBeNull()
    expect(screen.getByText('Reading the label…')).toBeTruthy()
  })

  it.each(['helpers', 'subcontractor', 'primary', 'superintendent', 'estimator'])('directs %s to Dispatch when the machine is unavailable', async (role) => {
    auth.role = role
    scan()
    expect(await screen.findByText(/Ask Dispatch/)).toBeTruthy()
    expect(templates).not.toHaveBeenCalled()
    expect(screen.queryByText('Add machine')).toBeNull()
  })

  it('keeps the office form for a new rental', async () => {
    auth.role = 'assistant'
    scan()
    expect(await screen.findByText('Add machine')).toBeTruthy()
  })

  it('does not offer a new machine to a read-only office user', async () => {
    auth.role = 'assistant'
    auth.readOnly = true
    scan()
    expect(await screen.findByText(/Ask Dispatch/)).toBeTruthy()
    expect(templates).not.toHaveBeenCalled()
  })
})
