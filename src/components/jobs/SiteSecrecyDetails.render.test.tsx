// @vitest-environment jsdom
/**
 * A site's code name and contact on its panel (punch list #457, step 2), against a fake: the three values and their
 * presses for the office, a change of one keeping the other two, a value too long refused before any write, a reader
 * who sets nothing, and nothing at all before the database keeps them. Made-up names and a 555-01xx number.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { SiteDetails } from '../../lib/addresses/siteDetails'
import { SiteSecrecyDetails, type SiteDetailsIo } from './SiteSecrecyDetails'

afterEach(cleanup)

const SET: SiteDetails = { codeName: 'Sample Site A', contactName: 'Jo Ferris', contactPhone: '512-555-0142' }

function draw(start: SiteDetails | null, canSet = true) {
  const io: SiteDetailsIo = { read: vi.fn(async () => start), save: vi.fn(async (_id: string, d: SiteDetails) => d) }
  renderWithProviders(<SiteSecrecyDetails siteSecrecyId="s1" canSet={canSet} io={io} />)
  return io
}

describe('SiteSecrecyDetails', () => {
  it('draws the three values as presses for the office, and a press to set one that is empty', async () => {
    draw({ ...SET, contactPhone: '' })
    expect(await screen.findByRole('button', { name: /Sample Site A/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Jo Ferris/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Set a phone/ })).toBeTruthy()
    expect(screen.getByText('Code name')).toBeTruthy()
    expect(screen.getByText('Site contact')).toBeTruthy()
  })

  it('keeps a change of one value with the other two as they were', async () => {
    const io = draw(SET)
    fireEvent.click(await screen.findByRole('button', { name: /Jo Ferris/ }))
    const field = screen.getByRole('textbox')
    fireEvent.change(field, { target: { value: '  Lena   Park ' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => expect(io.save).toHaveBeenCalledWith('s1', { codeName: 'Sample Site A', contactName: 'Lena Park', contactPhone: '512-555-0142' }))
    expect(await screen.findByRole('button', { name: /Lena Park/ })).toBeTruthy()
  })

  it('refuses a value too long before anything is written, in words', async () => {
    const io = draw(SET)
    fireEvent.click(await screen.findByRole('button', { name: /Sample Site A/ }))
    const field = screen.getByRole('textbox')
    fireEvent.change(field, { target: { value: 'x'.repeat(121) } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(await screen.findByText('Code name holds 120 characters at most.')).toBeTruthy()
    expect(io.save).not.toHaveBeenCalled()
  })

  it('shows a reader who sets nothing what is set, with no press, and nothing when nothing is set', async () => {
    draw(SET, false)
    expect(await screen.findByText('Sample Site A')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
    cleanup()
    const io = draw({ codeName: '', contactName: '', contactPhone: '' }, false)
    await waitFor(() => expect(io.read).toHaveBeenCalled())
    expect(document.querySelector('[data-site-details]')).toBeNull()
  })

  it('draws nothing before the database keeps these values', async () => {
    const io = draw(null)
    await waitFor(() => expect(io.read).toHaveBeenCalled())
    expect(document.querySelector('[data-site-details]')).toBeNull()
  })
})
