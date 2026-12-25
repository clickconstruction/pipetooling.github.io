// @vitest-environment jsdom
/**
 * People → Day book, the Month view on a phone (punch list #519): 31 days do not fit one line at 375 px, so each kind
 * of work draws its month as weeks, seven days across and Monday first. A desk keeps the one-line grid. Made-up people.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import PeopleDayBookMonthGrid from './PeopleDayBookMonthGrid'
import type { RhythmCell, RhythmGrid } from '../../lib/people/dayBookRhythm'
import { stubPhoneWidth } from '../../test/phoneWidth'

// September 2026 opens on a Tuesday, so one empty place stands before the 1st.
const days = Array.from({ length: 30 }, (_, i) => `2026-09-${String(i + 1).padStart(2, '0')}`)
const today = '2026-09-10'
const cellsFor = (done: Record<string, string>): RhythmCell[] =>
  days.map((day) => {
    const initials = done[day]
    if (day > today) return { day, state: 'future', who: [] }
    if (day === today) return { day, state: 'today', who: [] }
    if (initials) return { day, state: 'done', who: [{ initials, name: initials === 'TR' ? 'Tess Rowan' : 'Cal Ortiz', count: 2 }] }
    if (day === '2026-09-05' || day === '2026-09-06') return { day, state: 'closed', who: [] }
    return { day, state: day >= '2026-09-07' ? 'gap' : 'none', who: [] }
  })
const grid: RhythmGrid = {
  from: days[0]!,
  to: days[29]!,
  days,
  workingDays: 8,
  rows: [
    { chip: 'billing', label: 'Billing', kinds: [], cells: cellsFor({ '2026-09-01': 'TR', '2026-09-02': 'CO' }), doneDays: 2, longestGap: 3 },
    { chip: 'deposits', label: 'Deposits', kinds: [], cells: cellsFor({ '2026-09-03': 'TR' }), doneDays: 1, longestGap: 0 },
  ],
  legend: [
    { initials: 'TR', name: 'Tess Rowan' },
    { initials: 'CO', name: 'Cal Ortiz' },
  ],
}

describe('the Day book’s Month view', () => {
  afterEach(() => {
    cleanup()
    stubPhoneWidth(false)
  })

  it('on a phone, each kind of work draws its month as weeks, and no part asks for more than the screen', () => {
    stubPhoneWidth(true)
    render(<PeopleDayBookMonthGrid grid={grid} today={today} onOpenDay={vi.fn()} />)
    const table = screen.getByRole('table', { name: 'Month rhythm' })
    expect(table.getAttribute('data-layout')).toBe('weeks')
    // The desk's 560 px floor is gone.
    expect(table.style.minWidth).toBe('')
    const rows = screen.getAllByRole('row')
    expect(rows.map((r) => r.querySelector('[role="rowheader"]')!.firstChild!.textContent)).toEqual(['Billing', 'Deposits'])
    expect(rows[0]!.querySelector('[role="rowheader"]')!.textContent).toContain('billed on 2 of 8 working days · longest gap 3 days')
    const week = rows[0]!.lastElementChild as HTMLElement
    expect(week.style.gridTemplateColumns).toBe('repeat(7, minmax(0, 1fr))')
    // Seven heads, one empty place before Tuesday the 1st, then the month's thirty days.
    expect(Array.from(week.children).slice(0, 7).map((c) => c.textContent)).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S'])
    expect(week.children[7]!.tagName).toBe('SPAN')
    expect(week.children[7]!.getAttribute('role')).toBeNull()
    expect(week.querySelectorAll('[role="cell"]')).toHaveLength(30)
    expect(week.children).toHaveLength(7 + 1 + 30)
  })

  it('on a phone, a day is a fingertip tall, carries its date, and opens its day', () => {
    stubPhoneWidth(true)
    const onOpenDay = vi.fn()
    render(<PeopleDayBookMonthGrid grid={grid} today={today} onOpenDay={onOpenDay} />)
    const cells = screen.getAllByRole('row')[0]!.querySelectorAll<HTMLButtonElement>('[role="cell"]')
    expect(cells[0]!.style.minHeight).toBe('44px')
    expect(cells[0]!.querySelector('[data-day-number]')!.textContent).toBe('1')
    expect(cells[0]!.textContent).toBe('1TR')
    expect(cells[0]!.getAttribute('data-state')).toBe('done')
    expect(cells[0]!.getAttribute('aria-label')).toContain('Tess Rowan · 2')
    // A closed day, an amber day and today keep the desk's marks under their dates.
    expect(cells[4]!.textContent).toBe('5·')
    expect(cells[6]!.textContent).toBe('7—')
    expect(cells[6]!.getAttribute('data-state')).toBe('gap')
    expect(cells[9]!.getAttribute('data-state')).toBe('today')
    expect(cells[9]!.querySelector<HTMLElement>('[data-day-number]')!.style.fontWeight).toBe('700')
    // A day still to come shows its date and cannot be pressed.
    expect(cells[10]!.textContent).toBe('11')
    expect(cells[10]!.disabled).toBe(true)
    fireEvent.click(cells[1]!)
    expect(onOpenDay).toHaveBeenCalledWith('2026-09-02')
  })

  it('at a desk, the month stays one line of days under one head row', () => {
    render(<PeopleDayBookMonthGrid grid={grid} today={today} onOpenDay={vi.fn()} />)
    const table = screen.getByRole('table', { name: 'Month rhythm' })
    expect(table.getAttribute('data-layout')).toBeNull()
    expect(table.style.minWidth).toBe('560px')
    expect(screen.getAllByRole('columnheader')).toHaveLength(31)
    expect(screen.queryAllByRole('row')).toHaveLength(0)
    const cells = screen.getAllByRole('cell') as HTMLButtonElement[]
    expect(cells).toHaveLength(60)
    expect(cells[0]!.textContent).toBe('TR')
    expect(cells[0]!.style.minHeight).toBe('30px')
    expect(cells[0]!.querySelector('[data-day-number]')).toBeNull()
  })

  it('draws the legend at both widths', () => {
    stubPhoneWidth(true)
    render(<PeopleDayBookMonthGrid grid={grid} today={today} onOpenDay={vi.fn()} />)
    expect(screen.getByText('Tess Rowan')).toBeTruthy()
    expect(screen.getByText('nobody clocked in')).toBeTruthy()
  })
})
