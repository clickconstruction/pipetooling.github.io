// @vitest-environment jsdom
/**
 * The Job window's house line (v2.8782): the same door as a bid's. The press closes the Job window
 * and asks for the Development window. On the development's own page it only closes the Job window.
 * With no host listening it goes to the page. The phone layout's line is the same press.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import { onDevelopmentWindowAsk } from '../../lib/developments/developmentWindowDoor'
import { renderWithProviders } from '../../test/renderSmokeMocks'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'assistant' })
})
vi.mock('../customers/CustomerPortalGlobeButton', () => ({ default: () => null }))

import { DetailJobModalCustomerPanel } from './DetailJobModal'
import { JobWindowWho } from './JobWindowPhoneSections'

function Address() {
  return <span data-testid="address">{useLocation().pathname}</span>
}

function drawPanel(route: string, onLeave: () => void) {
  renderWithProviders(
    <>
      <DetailJobModalCustomerPanel customerName="Lee Park" customerPhone={null} customerEmail={null} developmentName="Pretend Acres" developmentId="dev-7" onLeave={onLeave} />
      <Address />
    </>,
    { route },
  )
  return screen.getByTestId('job-detail-development-door')
}

afterEach(cleanup)

describe('the Job window’s house line', () => {
  it('closes the Job window and asks for the Development window, and stays on the page it was on', () => {
    const asked: string[] = []
    const stop = onDevelopmentWindowAsk((ask) => asked.push(`${ask.id}:${ask.name}`))
    const onLeave = vi.fn()
    const door = drawPanel('/jobs', onLeave)
    expect(door.getAttribute('title')).toBe('Open Pretend Acres: its bids and jobs, the counts and what changed last')
    expect(door.getAttribute('data-nav')).toBe('development-window')
    fireEvent.click(door)
    stop()
    expect(onLeave).toHaveBeenCalledTimes(1)
    expect(asked).toEqual(['dev-7:Pretend Acres'])
    expect(screen.getByTestId('address').textContent).toBe('/jobs')
  })

  it('on the development’s own page it only closes the Job window', () => {
    const asked: string[] = []
    const stop = onDevelopmentWindowAsk((ask) => asked.push(ask.id))
    const onLeave = vi.fn()
    fireEvent.click(drawPanel('/developments/dev-7', onLeave))
    stop()
    expect(onLeave).toHaveBeenCalledTimes(1)
    expect(asked).toEqual([])
    expect(screen.getByTestId('address').textContent).toBe('/developments/dev-7')
  })

  it('with no host listening it goes to the page, as it did before', () => {
    const onLeave = vi.fn()
    fireEvent.click(drawPanel('/jobs', onLeave))
    expect(onLeave).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('address').textContent).toBe('/developments/dev-7')
  })

  it('a development with no id stays plain words', () => {
    renderWithProviders(<DetailJobModalCustomerPanel customerName="Lee Park" customerPhone={null} customerEmail={null} developmentName="Pretend Acres" developmentId={null} />)
    expect(screen.queryByTestId('job-detail-development-door')).toBeNull()
    expect(screen.getByTitle('Development for this job').textContent).toContain('Pretend Acres')
  })

  it('the phone layout’s line is a press with the same click-log key, and plain words with no door', () => {
    const onOpenDevelopment = vi.fn()
    renderWithProviders(<JobWindowWho name="Lee Park" phone="" email="" customerId={null} gcName="" developmentName="Pretend Acres" onOpenDevelopment={onOpenDevelopment} links={[]} />)
    const door = screen.getByTestId('job-window-development-door')
    expect(door.getAttribute('data-nav')).toBe('development-window')
    fireEvent.click(door)
    expect(onOpenDevelopment).toHaveBeenCalledTimes(1)
    cleanup()
    renderWithProviders(<JobWindowWho name="Lee Park" phone="" email="" customerId={null} gcName="" developmentName="Pretend Acres" links={[]} />)
    expect(screen.queryByTestId('job-window-development-door')).toBeNull()
    expect(screen.getByText('Pretend Acres')).toBeTruthy()
  })
})
