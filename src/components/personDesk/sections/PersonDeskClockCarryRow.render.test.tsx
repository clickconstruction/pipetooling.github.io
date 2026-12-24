// @vitest-environment jsdom
/**
 * Render smoke for the Person desk's "clock carries past midnight" switch: the office turns it on and off and the
 * words under it say what the night then does, a person reads their own and cannot press it, a dev presses their
 * own, a database without the switch draws no row, and a refusal is said in the database's own words.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../../test/renderSmokeMocks'
import type { PersonDeskViewer } from '../../../lib/people/personDeskGates'
import PersonDeskClockCarryRow from './PersonDeskClockCarryRow'

afterEach(() => cleanup())

function viewer(p: Partial<PersonDeskViewer> = {}): PersonDeskViewer {
  return { role: 'assistant', isDev: false, canAccessPay: false, canAccessHours: true, canAccessVehicles: true, canAccessLicenses: true, canAccessContracts: true, readOnly: false, ...p }
}

function io(over: Partial<{ read: () => Promise<boolean | null>; write: () => Promise<void> }> = {}) {
  return { read: vi.fn(over.read ?? (async () => false)), write: vi.fn(over.write ?? (async () => {})) }
}

const box = () => screen.findByLabelText('Clock carries past midnight') as Promise<HTMLInputElement>

describe('PersonDeskClockCarryRow', () => {
  it('lets the office turn it on, and says what the night then does', async () => {
    const calls = io()
    renderWithProviders(<PersonDeskClockCarryRow userId="u-nora" viewer={viewer()} viewerUserId="u-ines" io={calls} />)
    const check = await box()
    expect(check.checked).toBe(false)
    expect(check.disabled).toBe(false)
    expect(screen.getByTestId('clock-carry-hint').textContent).toContain('the clock stops')
    fireEvent.click(check)
    await waitFor(() => expect(calls.write).toHaveBeenCalledWith('u-nora', true))
    expect((await screen.findByRole('status')).textContent).toBe('Their clock now carries past midnight.')
    expect(screen.getByTestId('clock-carry-hint').textContent).toContain('a new one starts at 12:00 AM')
    expect((await box()).checked).toBe(true)
  })

  it('turns it off again', async () => {
    const calls = io({ read: async () => true })
    renderWithProviders(<PersonDeskClockCarryRow userId="u-nora" viewer={viewer({ role: 'controller' })} viewerUserId="u-cora" io={calls} />)
    fireEvent.click(await box())
    await waitFor(() => expect(calls.write).toHaveBeenCalledWith('u-nora', false))
    expect((await screen.findByRole('status')).textContent).toBe('Their clock stops at 11:59 PM again.')
  })

  it('shows a person their own and does not let them press it', async () => {
    renderWithProviders(<PersonDeskClockCarryRow userId="u-ines" viewer={viewer()} viewerUserId="u-ines" io={io({ read: async () => true })} />)
    const check = await box()
    expect(check.checked).toBe(true)
    expect(check.disabled).toBe(true)
    expect(screen.getByTitle(/Nobody changes this on their own account/)).toBeTruthy()
  })

  it('lets a dev press their own', async () => {
    renderWithProviders(<PersonDeskClockCarryRow userId="u-dee" viewer={viewer({ role: 'dev', isDev: true })} viewerUserId="u-dee" io={io()} />)
    expect((await box()).disabled).toBe(false)
  })

  it('draws no row on a database without the switch, or when the read fails', async () => {
    const none = io({ read: async () => null })
    const { container, unmount } = renderWithProviders(<PersonDeskClockCarryRow userId="u-nora" viewer={viewer()} viewerUserId="u-ines" io={none} />)
    await waitFor(() => expect(none.read).toHaveBeenCalled())
    expect(container.querySelector('input')).toBeNull()
    unmount()
    const broken = io({
      read: async () => {
        throw { message: 'Failed to fetch' }
      },
    })
    const second = renderWithProviders(<PersonDeskClockCarryRow userId="u-nora" viewer={viewer()} viewerUserId="u-ines" io={broken} />)
    await waitFor(() => expect(broken.read).toHaveBeenCalled())
    expect(second.container.querySelector('input')).toBeNull()
  })

  it('says the database’s reason when the press is refused, and leaves the switch where it was', async () => {
    const calls = io({
      write: async () => {
        throw { message: "Only the office can change whether someone's clock carries past midnight" }
      },
    })
    renderWithProviders(<PersonDeskClockCarryRow userId="u-nora" viewer={viewer()} viewerUserId="u-ines" io={calls} />)
    fireEvent.click(await box())
    expect((await screen.findByRole('alert')).textContent).toContain('Only the office can change')
    expect((await box()).checked).toBe(false)
  })
})
