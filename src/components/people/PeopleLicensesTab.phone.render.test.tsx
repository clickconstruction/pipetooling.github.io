// @vitest-environment jsdom
/**
 * People → Licenses on a phone (punch list #519): the two strips, a person's licenses and a license's cost lines
 * each read as rows, and Edit and Delete are on a line of their own. Made-up people, licenses and costs.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import PeopleLicensesTab from './PeopleLicensesTab'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'
import { todayYmdInAppTz, ymdAddDays } from '../../utils/dateUtils'

vi.mock('../../lib/supabase', () => {
  function makeBuilder(rows: () => unknown[]): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'upsert', 'delete', 'eq', 'in', 'order', 'range', 'limit', 'single', 'maybeSingle']) builder[m] = () => builder
    builder.then = (ok?: (v: unknown) => unknown, no?: (e: unknown) => unknown) => Promise.resolve({ data: rows(), error: null }).then(ok, no)
    return builder
  }
  return {
    supabase: {
      from: (table: string) => makeBuilder(() => (table === 'person_licenses' ? LICENSES : [])),
      rpc: () => Promise.resolve({ data: null, error: null }),
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
    },
  }
})

const TODAY = todayYmdInAppTz()
const LICENSES = [
  { id: 'l-hal', person_name: 'Hal Sample', license_type: 'Master Plumber #1001', note: null, date_of_expiry: ymdAddDays(TODAY, -232), created_at: null, person_license_cost_lines: [{ id: 'c1', person_license_id: 'l-hal', amount: 150, note: 'Renewal', date: '2026-01-05', created_at: null }] },
  { id: 'l-pat', person_name: 'Pat Sample', license_type: 'Journeyman #2002', note: 'Card on file', date_of_expiry: ymdAddDays(TODAY, 10), created_at: null, person_license_cost_lines: [] },
]
const person = (id: string, name: string) => ({ id, master_user_id: 'm1', kind: 'helper', name, email: null, phone: null, notes: null })
const PEOPLE = [person('p-hal', 'Hal Sample'), person('p-pat', 'Pat Sample')]

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

const strip = (id: string) => document.querySelector(`[data-license-strip-row="${id}"]`) as HTMLElement

describe('Licenses on a phone', () => {
  it('a strip row leads with the person and ends on the days, and names the rest', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<PeopleLicensesTab people={PEOPLE} users={[]} />)
    await screen.findByRole('heading', { name: '1 expired license' })
    const hal = strip('l-hal')
    expect(hal.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    expect(hal.closest('[data-pay-window]')).not.toBeNull()
    expect(within(hal.querySelector('[data-cell="title"]') as HTMLElement).getByRole('button', { name: 'Hal Sample' })).toBeTruthy()
    const days = hal.querySelector('[data-cell="end"]')!
    expect(days.getAttribute('data-label')).toBe('Lapsed')
    expect(days.textContent).toBe('232 days ago')
    expect(hal.querySelector('[data-label="License and #"]')!.textContent).toBe('Master Plumber #1001')
    expect(hal.querySelector('[data-label="Cost to Company"]')!.hasAttribute('data-blank')).toBe(false)
    const pat = strip('l-pat')
    expect(pat.querySelector('[data-cell="end"]')!.getAttribute('data-label')).toBe('Days left')
    expect(pat.querySelector('[data-label="Cost to Company"]')!.hasAttribute('data-blank')).toBe(true)
  })

  it('a person opens to their licenses as rows, with the presses on lines of their own', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<PeopleLicensesTab people={PEOPLE} users={[]} />)
    await screen.findByRole('heading', { name: '1 expired license' })
    await settle()
    const personRow = document.querySelector('[data-license-person="Hal Sample"]') as HTMLElement
    expect(personRow.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    // Closed, the presses' cell is empty, so the rule leaves it out.
    expect(personRow.querySelector('[data-cell="whole"]')!.childNodes).toHaveLength(0)
    fireEvent.click(personRow)
    await settle()
    expect(within(personRow.querySelector('[data-cell="whole"]') as HTMLElement).getByRole('button', { name: '+ Add license' })).toBeTruthy()

    const license = document.querySelector('[data-license-row="l-hal"]') as HTMLElement
    expect(license.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    expect(license.querySelector(':scope > [data-cell="title"]')!.textContent).toBe('Master Plumber #1001')
    expect(license.querySelector(':scope > [data-label="Note"]')!.hasAttribute('data-blank')).toBe(true)
    const wholes = [...license.querySelectorAll(':scope > [data-cell="whole"]')] as HTMLElement[]
    expect(wholes).toHaveLength(2)
    expect(wholes[0]!.getAttribute('data-label')).toBe('Cost to Company')
    expect([...wholes[1]!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Edit', 'Delete'])

    // The cost opens its lines, which are rows too.
    const fold = within(wholes[0]!).getByRole('button', { expanded: false })
    expect(fold.style.minHeight).toBe('44px')
    fireEvent.click(fold)
    const line = within(wholes[0]!).getByText('Renewal').closest('tr')!
    expect(line.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    expect(line.querySelector('[data-cell="end"]')!.textContent).toBe('2026-01-05')
  })

  it('the windows are no wider than the phone', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<PeopleLicensesTab people={PEOPLE} users={[]} />)
    await screen.findByRole('heading', { name: '1 expired license' })
    await settle()
    fireEvent.click(document.querySelector('[data-license-person="Pat Sample"]') as HTMLElement)
    fireEvent.click(screen.getByRole('button', { name: '+ Add license' }))
    const win = screen.getByRole('dialog')
    expect(win.hasAttribute('data-pay-window')).toBe(true)
    expect(win.style.minWidth).toBe('0')
    expect(win.style.boxSizing).toBe('border-box')
  })

  it('a desk keeps its widths', async () => {
    renderWithProviders(<PeopleLicensesTab people={PEOPLE} users={[]} />)
    await screen.findByRole('heading', { name: '1 expired license' })
    await settle()
    fireEvent.click(document.querySelector('[data-license-person="Hal Sample"]') as HTMLElement)
    const license = document.querySelector('[data-license-row="l-hal"]') as HTMLElement
    expect(license.style.borderTop).toContain('1px solid')
    expect(within(license).getByRole('button', { expanded: false }).style.minHeight).toBe('')
    fireEvent.click(screen.getByRole('button', { name: '+ Add license' }))
    expect(screen.getByRole('dialog').style.minWidth).toBe('320px')
  })
})
