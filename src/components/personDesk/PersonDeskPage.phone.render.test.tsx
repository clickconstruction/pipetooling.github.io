// @vitest-environment jsdom
/**
 * People → Person on a phone (punch list #519): the list of names is how a phone picks a person, so each name is a
 * line a fingertip tall, a name that needs you says why in words, and the hint says where the list is at each width.
 * jsdom lays nothing out, so this holds the styles and the marks. Made-up people.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { renderWithProviders, useAuthModuleMock } from '../../test/renderSmokeMocks'

type Row = Record<string, unknown>
const H = vi.hoisted(() => ({ users: [] as Row[], people: [] as Row[] }))

vi.mock('../../lib/supabase', () => {
  function builder(table: string) {
    const rows = () => (table === 'users' ? H.users : table === 'people' ? H.people : [])
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'neq', 'is', 'in', 'not', 'order', 'limit']) b[m] = () => b
    b.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) => Promise.resolve({ data: rows(), error: null }).then(onFulfilled, onRejected)
    return b
  }
  return { supabase: { from: (table: string) => builder(table) } }
})
vi.mock('../../hooks/useAuth', () => useAuthModuleMock())
vi.mock('../../hooks/usePeopleAccess', () => ({
  usePeopleAccess: () => ({ canAccessHours: true, canAccessPay: true, canAccessContracts: true, canAccessLicenses: true }),
}))
vi.mock('../../lib/people/loadRailFacts', () => ({
  loadRailFacts: () => Promise.resolve({ pendingByUserId: {}, unsentDocsByName: { 'Tess Rowan': 2 }, expiringByName: {}, expiredByName: {} }),
}))
vi.mock('./PersonDeskBody', () => ({ PersonDeskBody: () => <div data-testid="desk-body" /> }))

import { PersonDeskPage } from './PersonDeskPage'

function setWidth(px: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: px })
}

describe('People → Person on a phone', () => {
  beforeEach(() => {
    H.users = [
      { id: 'u-tess', name: 'Tess Rowan', role: 'master_technician', archived_at: null, is_digital_twin: false, login_attached_at: '2026-01-05T00:00:00Z' },
      { id: 'u-cal', name: 'Cal Ortiz', role: 'helpers', archived_at: null, is_digital_twin: false, login_attached_at: '2026-01-05T00:00:00Z' },
      { id: 'u-old', name: 'Wren Abbott', role: 'helpers', archived_at: '2026-03-01T00:00:00Z', is_digital_twin: false, login_attached_at: '2026-01-05T00:00:00Z' },
    ]
    H.people = [
      { id: 'p-tess', name: 'Tess Rowan', kind: 'master_technician', archived_at: null, account_user_id: 'u-tess' },
      { id: 'p-cal', name: 'Cal Ortiz', kind: 'helpers', archived_at: null, account_user_id: 'u-cal' },
      { id: 'p-old', name: 'Wren Abbott', kind: 'helpers', archived_at: '2026-03-01T00:00:00Z', account_user_id: 'u-old' },
    ]
  })
  afterEach(() => {
    cleanup()
    setWidth(1024)
  })

  it('each name is a line a fingertip tall, and a name that needs you says why under it', async () => {
    setWidth(375)
    const { container } = renderWithProviders(<PersonDeskPage />, { route: '/people?tab=person' })
    await screen.findAllByText('Cal Ortiz')
    const lines = container.querySelectorAll<HTMLButtonElement>('button[data-rail-person]')
    expect(lines.length).toBeGreaterThanOrEqual(2)
    for (const line of lines) {
      expect(line.style.minHeight).toBe('44px')
      expect(line.style.width).toBe('100%')
      // A phone has no hover, so the line carries no hover words.
      expect(line.getAttribute('title')).toBeNull()
    }
    const tess = Array.from(lines).find((l) => l.textContent?.includes('Tess Rowan'))!
    expect(tess.querySelector('[data-rail-why]')?.textContent).toBe('2 contracts never sent')
    const cal = Array.from(lines).find((l) => l.textContent?.includes('Cal Ortiz') && !l.querySelector('[data-rail-why]'))
    expect(cal).toBeTruthy()
  })

  it('the hint stands over the list and says the list is below', async () => {
    setWidth(375)
    const { container } = renderWithProviders(<PersonDeskPage />, { route: '/people?tab=person' })
    await screen.findAllByText('Cal Ortiz')
    const hint = container.querySelector('[data-person-hint]')!
    expect(hint.textContent).toMatch(/^Pick a person below\. Dots: amber needs you/)
    expect(container.textContent).not.toContain('on the left')
    const rail = container.querySelector('[data-person-rail]')!
    expect(hint.compareDocumentPosition(rail) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The rail takes the phone rule: its search box types at 16 px and stands a fingertip tall, by the shared rule.
    expect(rail.hasAttribute('data-pay-window')).toBe(true)
    expect(container.querySelector('style')?.textContent).toContain('[data-pay-window] button { min-height: 44px !important; }')
  })

  it('the fold of archived people and the way back are a fingertip tall', async () => {
    setWidth(375)
    const first = renderWithProviders(<PersonDeskPage />, { route: '/people?tab=person' })
    const fold = await screen.findByRole('button', { name: /Archived \(1\)/ })
    expect(fold.style.minHeight).toBe('44px')
    fireEvent.click(fold)
    expect(screen.getAllByText('Wren Abbott').length).toBeGreaterThan(0)
    first.unmount()

    renderWithProviders(<PersonDeskPage />, { route: '/people?tab=person&id=u:11111111-2222-4333-8444-555555555555' })
    const back = await screen.findByRole('button', { name: '‹ All people' })
    expect(back.style.minHeight).toBe('44px')
    expect(screen.getByTestId('desk-body')).toBeTruthy()
  })

  it('a desk keeps its rail on the left, its small lines and its hover words', async () => {
    setWidth(1024)
    const { container } = renderWithProviders(<PersonDeskPage />, { route: '/people?tab=person' })
    await screen.findAllByText('Cal Ortiz')
    expect(container.querySelector('[data-person-page]')).toBeNull()
    expect(container.querySelector('button[data-rail-person]')).toBeNull()
    expect(container.textContent).toContain('Pick a person on the left. Dots: amber needs you')
    const tess = screen.getAllByTitle('2 contracts never sent')[0]!
    expect(tess.style.minHeight).toBe('')
    expect(tess.style.padding).toBe('0.22rem 0.4rem')
  })
})
