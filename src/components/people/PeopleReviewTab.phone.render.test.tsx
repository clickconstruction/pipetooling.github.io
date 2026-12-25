// @vitest-environment jsdom
/**
 * People → Review's controls on a phone (punch list #519): the range pick typed at 14 px, Ranked and Table stood
 * 29 px tall and the tick was a 13 px box. The block carries the pay windows' mark now, so the shared rule stands
 * each press 44 px tall and the tick's press is its whole label. Nobody is on the roster here: the controls draw
 * either way.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})

import PeopleReviewTab from './PeopleReviewTab'
import { NO_ARCHIVED_ROSTER } from '../../lib/people/rosterPeople'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'

afterEach(cleanup)

type Props = ComponentProps<typeof PeopleReviewTab>

const props: Props = {
  payConfig: {},
  archived: NO_ARCHIVED_ROSTER,
  payRoster: null,
  authUser: null,
  isDev: true,
  users: [],
  people: [],
  onOpenDayEditor: () => {},
  onDrilldownOpenChange: () => {},
  teamSummaryInlineRef: { current: null },
  teamSummaryDataCacheRef: { current: null },
  teamSummaryModalOpenRef: { current: false },
  teamSummaryRefreshPendingRef: { current: false },
  reviewHoursReopenAfterLoadRef: { current: null },
  teamSummaryDrainTick: 0,
  getDaysInRange: () => [],
}

describe('People → Review controls on a phone', () => {
  it('the range pick, the tick and the view switch stand inside the phone rule', async () => {
    const { container } = renderWithProviders(<PeopleReviewTab {...props} />)
    await settle()
    const block = container.querySelector('[data-review-controls]')!
    expect(block.hasAttribute('data-pay-window')).toBe(true)
    const css = container.querySelector('style')!.textContent!
    expect(css).toContain('[data-pay-window] button { min-height: 44px !important; }')
    expect(css).toContain('[data-pay-window] label:has(input[type="checkbox"])')
    expect(css).toContain('[data-pay-window] select { box-sizing: border-box; height: 44px !important; }')

    expect(block.contains(screen.getByRole('combobox'))).toBe(true)
    for (const name of ['Ranked', 'Table']) expect(block.contains(screen.getByRole('button', { name }))).toBe(true)
    // The tick's label wraps the box, so the label's 44 px is the press.
    const tick = screen.getByRole('checkbox', { name: 'Only Count Jobs Marked Paid in Full' })
    expect(tick.closest('label')).toBeTruthy()
    expect(block.contains(tick)).toBe(true)
  })
})
