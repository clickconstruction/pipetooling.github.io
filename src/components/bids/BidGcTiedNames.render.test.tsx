// @vitest-environment jsdom
/**
 * Render-smoke tests for the names tied to a GC (punch list #307, PR 7), and for the way into a
 * company's page from a customer's record (punch list #465, step 2): on the customer's own page a
 * name the city lists a permit under is a link to its page on Builders. Over a bid it is plain
 * words, since a link would leave the window. Every name here is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import type { SitePermit } from '../../lib/research/permitPublic'

const { siteIo, io } = vi.hoisted(() => ({
  siteIo: { loadNameAnswers: vi.fn(), onNameAnswered: vi.fn(), recordNameAnswer: vi.fn() },
  io: { loadPermitsOfBuilder: vi.fn(), loadResearchers: vi.fn() },
}))

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../lib/research/bidSiteIo', () => siteIo)
vi.mock('../../lib/research/permitResearchIo', () => io)
vi.mock('../../hooks/usePermitRecordsStart', () => ({ usePermitRecordsStart: () => null }))
vi.mock('./FindNamesSheet', () => ({ FindNamesSheet: () => <div data-testid="find-names" /> }))

import { installDomShims, renderWithProviders } from '../../test/renderSmokeMocks'
import { BidGcTiedNames } from './BidGcTiedNames'

installDomShims()

const permit = (id: string): SitePermit => ({ id, permit_number: `COM-${id}`, permit_type: 'Commercial Building Permit', kind: 'building', stage: 'issued', work_type: 'New commercial', submitted_on: '2026-10-01', issued_on: '2026-10-20', contact: 'Hartwell Interiors', address: '5 FAR RD', declared_value: 100000 })

beforeEach(() => {
  for (const fn of [...Object.values(siteIo), ...Object.values(io)]) fn.mockReset()
  siteIo.onNameAnswered.mockReturnValue(() => {})
  io.loadResearchers.mockResolvedValue([{ id: 'u2', name: 'Eve' }])
  // Someone tied Hartwell Interiors to the customer, on every permit.
  siteIo.loadNameAnswers.mockResolvedValue({ rows: [{ id: 'a1', builder_key: 'hartwellinteriors', customer_id: 'c1', answer: 'works_for', scope: 'all', permit_id: null, name: 'Hartwell Interiors', answered_by: 'u2', answered_at: '2026-11-20T15:00:00Z' }], me: 'u1' })
  // The city lists a permit under the tied name and none under the customer's own.
  io.loadPermitsOfBuilder.mockImplementation(async (city: string, key: string) => (city === 'Austin' && key === 'hartwellinteriors' ? [permit('1')] : []))
})

const rows = async () => within(await screen.findByTestId('bid-gc-tied-names'))

describe('BidGcTiedNames', () => {
  it('on the customer’s own page, a name with a permit is a link to the company’s page on Builders', async () => {
    renderWithProviders(<BidGcTiedNames customerIds={['c1']} customerName="Ridgeway Builders" pageLinks />)
    const list = await rows()
    await waitFor(() => expect(list.getByRole('link', { name: 'Hartwell Interiors' })).toBeTruthy())
    expect(list.getByRole('link', { name: 'Hartwell Interiors' }).getAttribute('href')).toBe('/prospects?tab=permits&view=builders&builder=hartwellinteriors')
    // The customer's own name has no permit on record: no page to open, so plain words.
    expect(list.queryByRole('link', { name: 'Ridgeway Builders' })).toBeNull()
    expect(list.getByText('Ridgeway Builders')).toBeTruthy()
  })

  it('over a bid, the names stay plain words', async () => {
    renderWithProviders(<BidGcTiedNames customerIds={['c1']} customerName="Ridgeway Builders" />)
    const list = await rows()
    await waitFor(() => expect(list.getByText('Hartwell Interiors')).toBeTruthy())
    expect(list.queryByRole('link')).toBeNull()
  })
})
