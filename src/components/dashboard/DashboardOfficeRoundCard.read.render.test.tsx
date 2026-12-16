// @vitest-environment jsdom
/**
 * The office's round and its own read (finding 1041). A read that fails is said as a failure with its reason, and
 * with Retry when reading again can help, and never as a week of missed rounds. A read that holds and finds no mark still draws the week, which is
 * the control: empty and failed are two answers.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { DashboardOfficeRoundCard } from './DashboardOfficeRoundCard'

const db = vi.hoisted(() => ({
  result: { data: [] as unknown, error: null as unknown },
  reads: 0,
}))

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => {
      const builder = {
        select: () => builder,
        gte: () => builder,
        order: () => builder,
        limit: () => {
          db.reads += 1
          return Promise.resolve(db.result)
        },
      }
      return builder
    },
  },
}))

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'assistant' })
})

afterEach(() => {
  cleanup()
  db.result = { data: [], error: null }
  db.reads = 0
})

describe("DashboardOfficeRoundCard · the round's own read", () => {
  it('a read the database refuses says so with its reason and no Retry, and draws no missed day', async () => {
    db.result = { data: null, error: { message: 'permission denied for table quickfill_section_mark_events', code: '42501' } }
    renderWithProviders(<DashboardOfficeRoundCard enabled />)
    const card = await screen.findByTestId('dashboard-office-round')
    expect(card.getAttribute('data-round-read')).toBe('failed')
    expect(card.textContent).toContain("The office's round")
    expect(card.textContent).toContain("Couldn't read the office's round. You don't have access to this record.")
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull()
    expect(card.textContent).not.toContain('missed')
    expect(card.querySelector('[data-round-day]')).toBeNull()
    expect(card.querySelector('[data-round-press]')).toBeNull()
  })

  it('a lost signal offers Retry, which reads again, and the week draws once the read holds', async () => {
    db.result = { data: null, error: { message: 'Failed to fetch' } }
    renderWithProviders(<DashboardOfficeRoundCard enabled />)
    const failed = await screen.findByTestId('dashboard-office-round')
    expect(failed.getAttribute('data-round-read')).toBe('failed')
    expect(failed.querySelector('[data-round-day]')).toBeNull()
    db.result = { data: [], error: null }
    fireEvent.click(screen.getByRole('button', { name: /retry/i }))
    await waitFor(() => expect(screen.getByTestId('dashboard-office-round').getAttribute('data-round-tone')).not.toBeNull())
    expect(db.reads).toBe(2)
    expect(screen.getByTestId('dashboard-office-round').getAttribute('data-round-read')).toBeNull()
  })

  it('the control: a read that holds and finds no mark draws the week', async () => {
    renderWithProviders(<DashboardOfficeRoundCard enabled />)
    const card = await screen.findByTestId('dashboard-office-round')
    expect(card.getAttribute('data-round-read')).toBeNull()
    expect(card.querySelectorAll('[data-round-day]')).toHaveLength(6)
    expect(card.querySelector('[data-round-press]')).not.toBeNull()
  })

  it('a read that throws is a failure too', async () => {
    db.result = Promise.reject(new TypeError('Failed to fetch')) as never
    renderWithProviders(<DashboardOfficeRoundCard enabled />)
    const card = await screen.findByTestId('dashboard-office-round')
    expect(card.getAttribute('data-round-read')).toBe('failed')
    expect(card.querySelector('[data-round-day]')).toBeNull()
  })
})
