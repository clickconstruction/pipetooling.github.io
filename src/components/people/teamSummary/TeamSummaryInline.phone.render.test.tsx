// @vitest-environment jsdom
/**
 * People → Review's Team Summary table on a phone (punch list #519): thirteen columns scrolled sideways in their own
 * frame. The table carries the phone-stack marks now, so each person is a row with the name first, Profit ending the
 * line and every other figure after its column's name. A phone leaves the header row out, so the sort the headers
 * give is a **Sort by** pick. A desk draws what it drew. Made-up people.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'

vi.mock('../../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

import { TeamSummaryInline } from './TeamSummaryInline'
import type { OverheadRateDecomp, TeamSummaryBreakdown } from './types'
import { renderWithProviders } from '../../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../../test/phoneWidth'

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

function person(idx: number, name: string, over: Partial<TeamSummaryBreakdown>): TeamSummaryBreakdown {
  return {
    idx, name, payConfigSource: 'hourly', totalHours: 40, overheadHours: 0, overheadLaborCost: 0, overheadBurden: null,
    fieldHours: 40, gross: 5000, net: 3000, profitAfterOverhead: 2000, revPerHour: 125, netPerHour: 75, profitPerHourAfterOverhead: 50,
    ...over,
  } as unknown as TeamSummaryBreakdown
}

const ROWS = [
  person(0, 'Calla Vance', { profitAfterOverhead: 2000 }),
  person(1, 'Bram Okoro', { profitAfterOverhead: 900, totalHours: 52, overheadHours: 4, overheadLaborCost: -120 }),
  person(2, 'Dee Park', { profitAfterOverhead: 100, totalHours: 10 }),
]

function draw(rows: TeamSummaryBreakdown[] = ROWS) {
  return renderWithProviders(
    <TeamSummaryInline
      breakdowns={rows}
      overheadRate={null}
      overheadRateLoading={false}
      overheadDecomp={{ fieldHours90d: 0, officeParts90d: 0 } as unknown as OverheadRateDecomp}
      periodLabel="Last 30 days"
      selectedPersonName={null}
      onTogglePerson={() => {}}
    />,
  )
}

const names = () => [...document.querySelectorAll('.team-summary-person-name-btn .person-name-text')].map((n) => n.textContent)

describe('Team Summary on a phone', () => {
  it('the table says what each cell is, so the shared rule draws each person as a row', () => {
    stubPhoneWidth(true)
    const { container } = draw()
    const root = container.querySelector('[data-team-summary]')!
    expect(root.hasAttribute('data-pay-window')).toBe(true)
    expect(root.querySelector('style')!.textContent).toContain('table[data-phone-stack] > thead { display: none; }')
    const table = container.querySelector('table.team-summary-table')!
    expect(table.hasAttribute('data-phone-stack')).toBe(true)

    const row = table.querySelectorAll('tbody tr')[1]!
    const cells = [...row.querySelectorAll('td')]
    expect(cells[0]!.getAttribute('data-label')).toBe('#')
    expect(cells[1]!.getAttribute('data-cell')).toBe('title')
    expect(cells[1]!.textContent).toContain('Bram Okoro')
    expect(cells.slice(2).map((c) => (c.hasAttribute('data-blank') ? '—' : c.getAttribute('data-label')))).toEqual([
      'Hours', 'Overhead hours', 'Overhead labor', '—', 'Field hrs', 'Gross revenue', 'Net revenue', 'Profit', 'Gross/hr', 'Net/hr', 'Profit/hr',
    ])
    // Profit is the figure a person looks for: it ends the row's first line.
    expect(row.querySelector('td[data-cell="end"]')!.getAttribute('data-label')).toBe('Profit')
    // A figure is still the press for its breakdown.
    expect(screen.getByRole('button', { name: /Hours breakdown for Bram Okoro/ }).getAttribute('data-label')).toBe('Hours')

    const foot = [...table.querySelectorAll('tfoot td')]
    expect(foot[1]!.getAttribute('data-cell')).toBe('title')
    expect(foot[2]!.getAttribute('data-label')).toBe('Hours')
    expect(table.querySelector('tfoot td[data-cell="end"]')!.getAttribute('data-label')).toBe('Profit')
  })

  it('a person with no profit yet still ends the first line on Profit, so the other figures stay under the name', () => {
    stubPhoneWidth(true)
    const { container } = draw([person(0, 'Dee Park', { profitAfterOverhead: null })])
    const end = container.querySelector('tbody td[data-cell="end"]')!
    expect(end.getAttribute('data-label')).toBe('Profit')
    expect(end.textContent).toBe('—')
    expect(end.hasAttribute('data-blank')).toBe(false)
  })

  it('Sort by stands in for the header row a phone leaves out', () => {
    stubPhoneWidth(true)
    draw()
    expect(names()).toEqual(['Calla Vance', 'Bram Okoro', 'Dee Park'])
    const pick = screen.getByLabelText('Sort by') as HTMLSelectElement
    expect(pick.value).toBe('profitAfterOverhead')
    expect([...pick.options].map((o) => o.textContent)).toContain('Overhead hours')
    fireEvent.change(pick, { target: { value: 'totalHours' } })
    expect(names()).toEqual(['Bram Okoro', 'Calla Vance', 'Dee Park'])
    fireEvent.click(screen.getByRole('button', { name: 'Smallest first' }))
    expect(names()).toEqual(['Dee Park', 'Calla Vance', 'Bram Okoro'])
    expect(screen.getByRole('button', { name: 'Largest first' })).toBeTruthy()
    fireEvent.change(pick, { target: { value: 'name' } })
    expect(names()).toEqual(['Bram Okoro', 'Calla Vance', 'Dee Park'])
    expect(screen.getByRole('button', { name: 'Z to A' })).toBeTruthy()
  })

  it('a desk keeps its header sort and gets no Sort by', () => {
    draw()
    expect(screen.queryByLabelText('Sort by')).toBeNull()
    expect(names()).toEqual(['Calla Vance', 'Bram Okoro', 'Dee Park'])
    fireEvent.click(document.querySelector('th[data-sort="totalHours"]')!)
    expect(names()).toEqual(['Bram Okoro', 'Calla Vance', 'Dee Park'])
  })
})
