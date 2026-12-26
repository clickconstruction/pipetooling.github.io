// @vitest-environment jsdom
/**
 * Align hours at a phone's width (punch list #523, PR 3): the window carries the pay windows' mark, a note is drawn
 * whole, and a schedule pick says the hours a desk reads on its hover. A desk draws it as it did. Every name is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'
import type { ClockSessionRow } from '../../types/clockSessions'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('../../lib/jobScheduleBlocks', async (orig) => {
  const actual = await orig<typeof import('../../lib/jobScheduleBlocks')>()
  return {
    ...actual,
    fetchDispatchScheduledJobsForAssigneesOnDay: async () => ({
      data: new Map([
        [
          'ada',
          [
            {
              jobId: 'job-1',
              hcp_number: '1042',
              job_name: 'Example Lofts rough in',
              job_address: '1 Made Up Way',
              service_type_id: null,
              click_number: null,
              windowSpans: [],
              windowsLabel: '7:00 AM–11:00 AM',
              scheduledMinutes: 240,
              earliestStartMinutes: 420,
            },
          ],
        ],
      ]),
      error: null,
    }),
  }
})

import { PeopleHoursAlignModal } from './PeopleHoursAlignModal'

const NOTE = 'Waited on the inspector, then finished the second floor rough in and cleaned up the yard'

const session = {
  id: 's1',
  user_id: 'ada',
  clocked_in_at: '2026-09-28T13:00:00Z',
  clocked_out_at: '2026-09-28T17:00:00Z',
  work_date: '2026-09-28',
  notes: NOTE,
  job_ledger_id: null,
  bid_id: null,
  origin: 'app',
  approved_at: null,
  approved_by: null,
  rejected_at: null,
  rejected_by: null,
  revoked_at: null,
  revoked_by: null,
  users: { name: 'Ada Example' },
} as unknown as ClockSessionRow

async function draw() {
  renderWithProviders(<PeopleHoursAlignModal sessions={[session]} authUserId="viewer" onOpenDayEditor={() => {}} onClose={() => {}} />)
  await screen.findByRole('button', { name: /Example Lofts rough in/ })
  await settle()
}

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

describe('Align hours on a phone', () => {
  it('carries the mark, draws the note whole and says a schedule pick’s hours', async () => {
    stubPhoneWidth(true)
    await draw()
    expect(screen.getByRole('dialog').hasAttribute('data-pay-window')).toBe(true)
    const note = screen.getByText(`“${NOTE}”`)
    expect(note.style.textOverflow).toBe('')
    expect(note.style.maxWidth).toBe('')
    expect(screen.getByRole('button', { name: /Example Lofts rough in/ }).textContent).toBe('1042 · Example Lofts rough in · 7:00 AM–11:00 AM')
    expect(document.body.textContent).toContain('A schedule pick says its hours.')
  })

  it('a desk draws it as it did: the note cut short, the hours on hover', async () => {
    stubPhoneWidth(false)
    await draw()
    const note = screen.getByText(`“${NOTE}”`)
    expect(note.style.textOverflow).toBe('ellipsis')
    expect(note.style.maxWidth).toBe('420px')
    const pick = screen.getByRole('button', { name: /Example Lofts rough in/ })
    expect(pick.textContent).toBe('1042 · Example Lofts rough in')
    expect(pick.getAttribute('title')).toBe('7:00 AM–11:00 AM')
    expect(document.body.textContent).not.toContain('A schedule pick says its hours.')
  })
})
