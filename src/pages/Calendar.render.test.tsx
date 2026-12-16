// @vitest-environment jsdom
import { describe, it, vi, expect } from 'vitest'
import { screen, fireEvent } from '@testing-library/react'
import { renderWithProviders, SMOKE_AUTH_USER_ID } from '../test/renderSmokeMocks'
import Calendar from './Calendar'

vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'helpers' })
})
vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  const base = makeSupabaseStub()
  const from = (name: string) => {
    if (!['users', 'people_pay_config', 'salary_work_schedule_templates'].includes(name)) return base.from()
    const row = {
      select: () => row,
      eq: () => row,
      single: async () => ({ data: { name: 'Alex Reed', role: 'helpers' } }),
      maybeSingle: async () => ({ data: name === 'people_pay_config' ? { is_salary: true } : { exclude_weekends: false } }),
    }
    return row
  }
  return { supabase: { ...base, from } }
})

describe('Calendar month controls', () => {
  it('keeps the start day in the workday label and the three toggles independent', async () => {
    const workKey = 'calendar_show_my_workday_' + SMOKE_AUTH_USER_ID
    const recordedKey = 'calendar_show_recorded_time_' + SMOKE_AUTH_USER_ID
    try {
      renderWithProviders(<Calendar />)
      const workday = await screen.findByRole('checkbox', { name: /Workday · hours from tomorrow/ })
      const recorded = screen.getByRole('checkbox', { name: 'Recorded time' })
      const weekends = screen.getByRole('checkbox', { name: 'Weekends' })
      fireEvent.click(workday)
      expect(localStorage.getItem(workKey)).toBe('true')
      expect(localStorage.getItem(recordedKey)).toBeNull()
      fireEvent.click(recorded)
      fireEvent.click(weekends)
      expect(localStorage.getItem(recordedKey)).toBe('true')
      expect(localStorage.getItem(workKey)).toBe('true')
      expect((weekends as HTMLInputElement).checked).toBe(false)
    } finally {
      localStorage.removeItem(workKey)
      localStorage.removeItem(recordedKey)
    }
  })
})
