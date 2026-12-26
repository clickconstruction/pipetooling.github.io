// @vitest-environment jsdom
/**
 * People → Vehicles → Wheels on a phone (punch list #519): the two nine-column tables read as rows. A person ends
 * their first line on the fixed rate and keeps the Override box on a line of its own; a truck ends on its rate per
 * field hour. Made-up people, trucks and dollars.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
const cost = (over: Record<string, unknown>) => ({ fuel: 0, insurance: 0, registration: 0, service: 0, wear: 0, hasReplacementValue: false, total: 0, ratePerFieldHour: null, fixedRatePerFieldHour: null, ...over })
const truck = { vehicleId: 'f1', name: '2021 Sample Truck', holderUserId: 'u-a', holderName: 'Ann Sample', holderFieldHours: 8, cost: cost({ fuel: 120, insurance: 600, registration: 60, service: 200, wear: 1800, hasReplacementValue: true, total: 2780, ratePerFieldHour: 347.5, fixedRatePerFieldHour: 332.5 }) }
const person = (over: Record<string, unknown>) => ({ userId: 'u-a', name: 'Ann Sample', arrangement: 'company', truck, fuelUsd: 120, fieldHours: 8, fuelPerFieldHour: 15, allInRate: 347.5, override: null, computedFixedRate: 332.5, fixedRate: 332.5, note: 'The truck’s fixed costs over her field hours.', ...over })
const snapshot = {
  window: { start: '2026-07-12', end: '2026-10-09', days: 90 },
  rows: [person({}), person({ userId: 'u-b', name: 'Ben Sample', arrangement: 'none', truck: null, fuelUsd: 40, fieldHours: 0, fuelPerFieldHour: null, allInRate: null, computedFixedRate: null, fixedRate: null, note: '' })],
  trucks: [truck, { vehicleId: 'f2', name: '2019 Sample Van', holderUserId: 'u-b', holderName: 'Ben Sample', holderFieldHours: 0, cost: cost({ registration: 45, total: 45 }) }],
  fuelTag: null,
  comparison: { ownAvg: null, companyAvg: null },
  unattributedFuelUsd: 0,
  unattributedCards: [],
  offCardFuelFamily: { usd: 0, n: 0, top: [] },
  companyCardSpend: { usd: 0, n: 0, byCard: [] },
  fleet: { fixedUsd: 2705, ratePerFieldHour: 338.13, fieldHours: 8, trucks: 2 },
}
vi.mock('../../lib/people/wheelsData', () => ({ loadWheelsSnapshot: async () => snapshot, saveVehicleRateOverride: vi.fn() }))

import { PeopleVehiclesWheelsSection } from './PeopleVehiclesWheelsSection'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

const rowIn = (table: string, name: string) => within(document.querySelector(`table[${table}]`) as HTMLElement).getByText(name).closest('tr')!

describe('Wheels on a phone', () => {
  it('a person ends their first line on the fixed rate and keeps Override on a line of its own', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<PeopleVehiclesWheelsSection users={[]} />)
    await settle()
    const ann = rowIn('data-wheels-people', 'Ann Sample')
    expect(ann.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    expect(ann.closest('[data-pay-window]')).not.toBeNull()
    expect(ann.querySelector('[data-cell="title"]')!.textContent).toBe('Ann Sample')
    const fixed = ann.querySelector('[data-cell="end"]')!
    expect(fixed.getAttribute('data-label')).toBe('Fixed / field h')
    expect(fixed.textContent).toBe('$332.50')
    expect(ann.querySelector('[data-label="Truck"]')!.textContent).toBe('2021 Sample Truck')
    expect(ann.querySelector('[data-label="Fuel / field h"]')!.textContent).toBe('$15.00')
    const override = ann.querySelector('[data-label="Override"]') as HTMLElement
    expect(override.getAttribute('data-cell')).toBe('whole')
    expect(within(override).getByRole('textbox', { name: 'Manual fixed vehicle rate for Ann Sample, dollars per field hour' })).toBeTruthy()
    // No deal: no truck, no rates, no box and no note, so a phone leaves all five out.
    const ben = rowIn('data-wheels-people', 'Ben Sample')
    expect(ben.querySelectorAll('[data-blank]')).toHaveLength(5)
    expect(ben.querySelector('[data-label="Fuel · 90d"]')!.textContent).toBe('$40.00')
  })

  it('a truck ends its first line on its rate and names its costs', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<PeopleVehiclesWheelsSection users={[]} />)
    await settle()
    const t = rowIn('data-wheels-trucks', '2021 Sample Truck')
    expect(t.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    const rate = t.querySelector('[data-cell="end"]')!
    expect(rate.getAttribute('data-label')).toBe('$ / field h')
    expect(rate.textContent).toBe('$347.50')
    expect(t.querySelector('[data-label="Holder"]')!.textContent).toBe('Ann Sample')
    // Read by the attribute: jsdom's selector engine trips on the plus sign inside a quoted value.
    expect([...t.querySelectorAll('td')].find((td) => td.getAttribute('data-label') === 'Ins + reg')!.textContent).toBe('$660.00')
    expect(t.querySelector('[data-label="Total"]')!.textContent).toBe('$2,780.00')
    const van = rowIn('data-wheels-trucks', '2019 Sample Van')
    expect(van.querySelector('[data-label="Wear"]')!.hasAttribute('data-blank')).toBe(true)
    expect(van.querySelector('[data-cell="end"]')!.hasAttribute('data-blank')).toBe(true)
    expect(screen.getByRole('button', { name: 'Refresh' }).closest('[data-pay-window]')).not.toBeNull()
  })
})
