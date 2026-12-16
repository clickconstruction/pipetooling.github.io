import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContactHistory, ResearchPermitRow } from '../research/permitResearch'

// Every name, street and number here is made up.
const io = vi.hoisted(() => ({ loadWaitingPermits: vi.fn(), loadContactHistory: vi.fn() }))
vi.mock('../research/permitResearchIo', () => io)
vi.mock('../officeAddressSettings', () => ({ resolveOfficeAnchor: vi.fn(async () => ({ lat: 29.42, lng: -98.49, source: 'office_address', label: '1 Sample Plaza' })) }))
vi.mock('../supabase', () => ({ supabase: {} }))

import { loadPermitBandCounts } from './funnelOverviewIo'

function row(id: string, over: Partial<ResearchPermitRow> = {}): ResearchPermitRow {
  return { id, city: 'San Antonio', source: 'sa', permit_number: `COM-${id}`, permit_type: 'Commercial', stage: 'applied', residential: false, work_type: 'New commercial', project_name: null, address: '100 SAMPLE ST', zip: '78245', lat: 29.5, lng: -98.6, submitted_on: '2026-11-06', issued_on: null, filed_on: '2026-11-06', declared_value: 2_100_000, area_sf: 18_400, contact: 'Ridgeway Builders', plumber: null, plumber_permit_on: null, verdict: null, verdict_reason: null, verdict_look_again_on: null, verdict_prospect_id: null, verdict_by: null, verdict_by_name: null, verdict_at: null, ...over }
}
const won: ContactHistory = { key: 'ridgewaybuilders', bids: 5, won: 3, last_bid_on: '2026-06-01', on_deck: false }

describe("the Overview's read of the skim's wait by band (punch list #464, step 1)", () => {
  beforeEach(() => {
    io.loadWaitingPermits.mockReset()
    io.loadContactHistory.mockReset()
    io.loadContactHistory.mockResolvedValue(new Map([[won.key, won]]))
  })

  it('reads every city, reads each permit as the deck does, and sums three counts that add up', async () => {
    io.loadWaitingPermits.mockImplementation(async (city: string) =>
      city === 'San Antonio'
        ? [row('a'), row('b', { work_type: 'Commercial remodel' }), row('c', { work_type: 'Commercial site work' })]
        : city === 'Austin'
          ? [row('d', { city: 'Austin', lat: 30.27, lng: -97.74, contact: 'Sable Creek Construction' })]
          : [],
    )
    const counts = await loadPermitBandCounts('2026-11-10')
    // Austin is a long drive from this office, so its miles stay off the band and the new builder lands it in Acceptable.
    expect(counts).toEqual({ want: 1, acceptable: 2, not_fit: 1 })
    expect(io.loadWaitingPermits.mock.calls.map((c) => c[0])).toEqual(['San Antonio', 'Austin', 'New Braunfels', 'San Marcos', 'Seguin'])
    expect(io.loadWaitingPermits.mock.calls.every((c) => c[1] === 25_000)).toBe(true)
    // Our history is read once for each city that has permits waiting, and for no other.
    expect(io.loadContactHistory).toHaveBeenCalledTimes(2)
  })

  it('answers nothing when a city cannot be read, so the page never draws a sum that leaves one out', async () => {
    io.loadWaitingPermits.mockImplementation(async (city: string) => (city === 'Austin' ? null : [row('a')]))
    expect(await loadPermitBandCounts('2026-11-10')).toBeNull()
  })

  it('still counts when our history cannot be read', async () => {
    io.loadWaitingPermits.mockImplementation(async (city: string) => (city === 'San Antonio' ? [row('a')] : []))
    io.loadContactHistory.mockRejectedValue(new Error('no'))
    expect(await loadPermitBandCounts('2026-11-10')).toEqual({ want: 0, acceptable: 1, not_fit: 0 })
  })
})
