// @vitest-environment jsdom
/**
 * Render smoke for State roll → Screen (punch list #450, PR 10): the press on a person's sheet that carries a
 * licensed plumber onto the Hiring board. The read and the write are stubbed; the kernel has its own tests.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import type { EveryoneRow } from '../../lib/licenseRoll/everyone'

const io = vi.hoisted(() => ({
  card: null as { id: string; status: string } | null,
  readFails: false,
  addFails: null as string | null,
  added: [] as Array<{ license: string; userId: string }>,
}))

vi.mock('../../lib/licenseRoll/rollToScreenIo', () => ({
  readRollCard: async () => {
    if (io.readFails) throw new Error('refused')
    return io.card
  },
  addRollToScreen: async (row: { license_number: string }, userId: string) => {
    if (io.addFails) throw new Error(io.addFails)
    io.added.push({ license: row.license_number, userId })
    return { id: 'tp-new', status: 'active' }
  },
}))

import { StateRollToScreen } from './StateRollToScreen'
import { installDomShims, renderWithProviders } from '../../test/renderSmokeMocks'

/** A made-up row: no person or number here is off the state's file. */
const row = (over: Partial<EveryoneRow> = {}): EveryoneRow => ({
  id: 'r1',
  source: 'tsbpe',
  license_class: 'journeyman',
  license_number: '90001',
  status: 'current',
  licensed_on: '2015-04-02',
  expires_on: '2027-09-30',
  last_name: 'SAMPLE',
  first_name: 'JORDAN',
  middle_name: '',
  suffix: '',
  name_key: 'sample|jordan',
  zip: '78155',
  county: 'GUADALUPE',
  endorsements: [],
  company: '',
  insurance_ends_on: null,
  ours: false,
  first_seen_on: '2026-11-21',
  gone_on: null,
  business_address: '',
  business_city: '',
  business_state: '',
  business_phone: '',
  ...over,
})

beforeEach(() => {
  installDomShims()
  io.card = null
  io.readFails = false
  io.addFails = null
  io.added = []
})
afterEach(() => cleanup())

describe('StateRollToScreen', () => {
  it('offers Add to Screen for a person with no card, makes the card, then says where it is with a door to Screen', async () => {
    renderWithProviders(<StateRollToScreen row={row()} authUserId="u1" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add to Screen' }))
    await waitFor(() => expect(io.added).toEqual([{ license: '90001', userId: 'u1' }]))
    expect(await screen.findByText(/On the Hiring board already, on Screen\./)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open Screen' }).getAttribute('href')).toBe('/prospects?tab=team&stage=screen')
    expect(screen.queryByRole('button', { name: 'Add to Screen' })).toBeNull()
  })

  it('a person with a card already gets no press, and reads where the card stands', async () => {
    io.card = { id: 'tp-1', status: 'calling' }
    renderWithProviders(<StateRollToScreen row={row()} authUserId="u1" />)
    expect(await screen.findByText(/On the Hiring board already, in Interview\./)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Add to Screen' })).toBeNull()
  })

  it('draws nothing for one of our own licenses', async () => {
    const { container } = renderWithProviders(<StateRollToScreen row={row({ ours: true })} authUserId="u1" />)
    await waitFor(() => expect(container.querySelector('[data-roll-to-screen]')).toBeNull())
    expect(screen.queryByRole('button', { name: 'Add to Screen' })).toBeNull()
  })

  it('keeps the press when the board cannot be read, and a write that fails says why and makes nothing', async () => {
    io.readFails = true
    io.addFails = 'Could not add them to Screen: new row violates row-level security policy'
    renderWithProviders(<StateRollToScreen row={row()} authUserId="u1" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add to Screen' }))
    expect(await screen.findByText(/new row violates row-level security policy/)).toBeTruthy()
    expect(io.added).toEqual([])
    expect(screen.getByRole('button', { name: 'Add to Screen' })).toBeTruthy()
  })
})
