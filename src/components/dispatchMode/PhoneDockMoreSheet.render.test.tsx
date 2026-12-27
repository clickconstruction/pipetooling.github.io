// @vitest-environment jsdom
/**
 * Render smokes for the phone's More sheet (punch list #30): the tap-only door to changing a dock
 * slot (v2.4093 — Taunya's walk on her own iPhone: the press-and-hold never opened for her) and the
 * hold's swap mode, which the parent passes in as `swapIndex`.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../lib/navClickTelemetry', () => ({ recordNavClick: vi.fn() }))

import { PhoneDockMoreSheet, type PhoneDockMoreSheetProps } from './PhoneDockMoreSheet'
import { recordNavClick } from '../../lib/navClickTelemetry'
import { roleDockDefault } from '../../lib/phoneDock'
import { renderWithProviders } from '../../test/renderSmokeMocks'

function mount(overrides: Partial<PhoneDockMoreSheetProps> = {}) {
  const props: PhoneDockMoreSheetProps = {
    open: true,
    swapIndex: null,
    onClose: vi.fn(),
    role: 'assistant',
    userId: 'u-assistant',
    slots: roleDockDefault('assistant')!,
    customized: false,
    onSwap: vi.fn(),
    onReset: vi.fn(),
    modes: [],
    onSignOut: vi.fn(),
    onSignOutThisDevice: vi.fn(),
    ...overrides,
  }
  renderWithProviders(<PhoneDockMoreSheet {...props} />)
  return props
}

describe('PhoneDockMoreSheet', () => {
  it('lists the modes under Modes and the show-or-hide switches under Show, each a switch (v2.8043)', () => {
    const onPin = vi.fn()
    const props = mount({
      modes: [
        { key: 'job', label: 'Job Mode', on: true, onToggle: vi.fn() },
        { key: 'task', label: 'Task Mode', on: false, onToggle: vi.fn() },
        { key: 'pin', label: 'Pin bar', group: 'show', icon: <svg data-testid="pin-icon" />, on: false, onToggle: onPin },
        { key: 'fix', label: 'Tell the dev', group: 'show', on: true, onToggle: vi.fn() },
        { key: 'dark', label: 'Dark Mode', group: 'show', on: false, onToggle: vi.fn() },
      ],
    })
    const modesLabel = screen.getByText('Modes')
    const showLabel = screen.getByText('Show')
    const under = (label: HTMLElement) => Array.from(label.nextElementSibling!.querySelectorAll('[role="switch"]')).map((b) => b.textContent)
    expect(under(modesLabel)).toEqual(['Job Mode✓', 'Task Mode'])
    expect(under(showLabel)).toEqual(['Pin bar', 'Tell the dev✓', 'Dark Mode'])
    // The icon of the thing a switch shows rides its row.
    expect(screen.getByRole('switch', { name: 'Pin bar' }).contains(screen.getByTestId('pin-icon'))).toBe(true)
    expect(screen.getByRole('switch', { name: 'Tell the dev' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('switch', { name: 'Pin bar' }))
    expect(onPin).toHaveBeenCalledTimes(1)
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('uses the gear menu’s four labels, so the two menus name their groups alike (v2.8059)', () => {
    mount({
      modes: [
        { key: 'task', label: 'Task Mode', on: false, onToggle: vi.fn() },
        { key: 'dark', label: 'Dark Mode', group: 'show', on: false, onToggle: vi.fn() },
      ],
    })
    for (const label of ['Pages', 'Modes', 'Show', 'Help and settings']) expect(screen.getByText(label)).toBeTruthy()
    // The last group holds Help and Settings, and its label is no longer a second "Settings".
    expect(screen.getAllByText('Settings')).toHaveLength(1)
  })

  it('draws no Show label with no switch to list, and no Modes label with no mode', () => {
    mount({ modes: [{ key: 'dark', label: 'Dark Mode', group: 'show', on: false, onToggle: vi.fn() }] })
    expect(screen.queryByText('Modes')).toBeNull()
    expect(screen.getByText('Show')).toBeTruthy()
  })

  it('opens on More with the four in The dock row, PO in the third slot (v2.4093)', () => {
    mount()
    expect(screen.getByRole('heading', { name: 'More' })).toBeTruthy()
    const row = screen.getByTestId('phone-dock-slots')
    const labels = Array.from(row.querySelectorAll('button')).map((b) => b.getAttribute('aria-label'))
    expect(labels).toEqual(['Change the Jobs slot', 'Change the Schedule slot', 'Change the PO slot', 'Change the Inbox slot'])
    expect(screen.queryByText('Reset to the role’s four')).toBeNull()
  })

  it('a tap on a slot enters swap mode; a tap on a page swaps it in and closes', () => {
    const props = mount()
    fireEvent.click(screen.getByRole('button', { name: 'Change the Schedule slot' }))
    expect(screen.getByRole('heading', { name: 'Swap Schedule for…' })).toBeTruthy()
    expect(screen.queryByTestId('phone-dock-slots')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Put Supply houses in the Schedule slot' }))
    expect(props.onSwap).toHaveBeenCalledWith(1, 'supplyHouses')
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('‹ Back leaves a tapped swap without closing the sheet', () => {
    const props = mount()
    fireEvent.click(screen.getByRole('button', { name: 'Change the Jobs slot' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back to More' }))
    expect(screen.getByRole('heading', { name: 'More' })).toBeTruthy()
    expect(screen.getByTestId('phone-dock-slots')).toBeTruthy()
    expect(props.onClose).not.toHaveBeenCalled()
  })

  it('opened by the hold (swapIndex) it is already swapping, and Close closes', () => {
    const props = mount({ swapIndex: 2 })
    expect(screen.getByRole('heading', { name: 'Swap PO for…' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Back to More' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('no My logbook row unless the Layout asks for it', () => {
    mount()
    expect(screen.queryByTestId('more-my-logbook')).toBeNull()
  })

  it('asked for: My logbook sits above Help, as in the gear menu, and closes the sheet on its way to /my-logbook', () => {
    const props = mount({ showMyLogbook: true })
    const row = screen.getByTestId('more-my-logbook')
    const settingsRows = Array.from(row.parentElement!.querySelectorAll('button')).map((b) => b.textContent)
    expect(settingsRows.slice(0, 2)).toEqual(['My logbook', 'Help'])
    fireEvent.click(row)
    expect(recordNavClick).toHaveBeenCalledWith('u-assistant', 'assistant', 'more-sheet', '/my-logbook')
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('a device with its own four gets Reset under the row, which resets and closes', () => {
    const props = mount({ customized: true, slots: ['jobs', 'supplyHouses', 'po', 'inbox'] })
    fireEvent.click(screen.getByText('Reset to the role’s four'))
    expect(props.onReset).toHaveBeenCalledTimes(1)
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })
})

describe('PhoneDockMoreSheet: two sign outs (punch list #524)', () => {
  it('ends on Sign out on this device, then Sign out everywhere', () => {
    mount()
    const rows = screen.getAllByRole('button').map((b) => b.textContent)
    expect(rows.slice(-2)).toEqual(['Sign out on this device', 'Sign out everywhere'])
  })

  it('each press closes the sheet and calls its own sign out, never the other', () => {
    const props = mount()
    fireEvent.click(screen.getByTestId('more-sign-out-device'))
    expect(props.onSignOutThisDevice).toHaveBeenCalledTimes(1)
    expect(props.onSignOut).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('more-sign-out-everywhere'))
    expect(props.onSignOut).toHaveBeenCalledTimes(1)
    expect(props.onSignOutThisDevice).toHaveBeenCalledTimes(1)
  })
})

describe('PhoneDockMoreSheet: Messages among the pages', () => {
  it('lists Messages for an assistant, and opens it', () => {
    mount()
    expect(screen.getByRole('button', { name: 'Messages' })).toBeTruthy()
  })

  it('leaves Messages off a primary’s sheet', () => {
    mount({ role: 'primary', userId: 'u-primary', slots: ['jobs', 'schedule', 'po', 'inbox'] })
    expect(screen.queryByRole('button', { name: 'Messages' })).toBeNull()
  })
})

