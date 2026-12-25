// @vitest-environment jsdom
/**
 * People → Feedback on a phone (punch list #519): the filter pills stood 25 to 29 px tall, the gear 19 px wide and
 * the search box 31 px tall. The tab takes the pay windows' rule, which stands each press a fingertip tall, and the
 * deck it deals stays outside the rule. jsdom lays nothing out, so this holds the marks and the styles. Made-up people.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

vi.mock('../../lib/teamFeedback', async (orig) => {
  const actual = await orig<typeof import('../../lib/teamFeedback')>()
  return {
    ...actual,
    fetchTeamFeedbackSettings: () => Promise.resolve({ id: 1, enabled: true, cadence_days: 14, open_prompts: null }),
    fetchAllActiveUsersForTeamFeedbackOverview: () =>
      Promise.resolve([
        { id: 'u-tess', name: 'Tess Rowan', role: 'master_technician' },
        { id: 'u-cal', name: 'Cal Ortiz', role: 'helpers' },
      ]),
    fetchAllTeamFeedbackUserStates: () => Promise.resolve(new Map()),
  }
})

vi.mock('../../lib/supabase', () => {
  const WORDS = [{ id: 's1', created_at: '2026-12-01T15:00:00Z', reviewer_user_id: 'u-cal', open_fix_improve: 'The van needs a second ladder rack.', open_safety_tools: null, open_training: null, open_anything: null }]
  function builder(table: string) {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'order', 'limit', 'update', 'upsert']) b[m] = () => b
    b.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      Promise.resolve({ data: table === 'team_feedback_submissions' ? WORDS : [], error: null }).then(onFulfilled, onRejected)
    return b
  }
  return { supabase: { from: (table: string) => builder(table), rpc: () => Promise.resolve({ data: [{ user_id: 'u-tess' }, { user_id: 'u-cal' }], error: null }) } }
})

vi.mock('./CrewReviewDeck', async (orig) => ({ ...(await orig<typeof import('./CrewReviewDeck')>()), default: () => <div role="dialog" aria-label="The deck" /> }))

import TeamFeedbackDevSettingsBlock from './TeamFeedbackDevSettingsBlock'

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

describe('People → Feedback on a phone', () => {
  it('the tab takes the press rule: pills, the gear, Try the deck and the search box', async () => {
    stubPhoneWidth(true)
    const { container } = renderWithProviders(<TeamFeedbackDevSettingsBlock layout="standalone" />)
    const gear = await screen.findByRole('button', { name: 'Team feedback settings' })
    const tab = container.querySelector('[data-feedback-tab]')!
    expect(tab.hasAttribute('data-pay-window')).toBe(true)
    const css = container.querySelector('style')!.textContent!
    expect(css).toContain('[data-pay-window] button { min-height: 44px !important; }')
    // The search box sets 0.8125rem in its own style. The rule is marked important, so it types at 16 px on a phone.
    expect(css).toContain('font-size: 16px !important')
    // The rule gives a press its height. The gear is one glyph, so it takes its width too.
    expect(gear.style.minWidth).toBe('44px')
    // The four counts' names drew 9.9 px: 11 px on a phone.
    const statNames = [...document.querySelectorAll<HTMLElement>('[data-feedback-stat-name]')]
    expect(statNames).toHaveLength(4)
    for (const name of statNames) expect(name.style.fontSize).toBe('0.6875rem')
    for (const name of [/^Everyone · /, /^Unread · /, 'Try the deck']) expect(tab.contains(screen.getByRole('button', { name }))).toBe(true)
    const search = screen.getByRole('searchbox', { name: 'Search people' })
    expect(tab.contains(search)).toBe(true)
    expect(search.style.flex).toBe('1 1 160px')
    // A name in the feed sits in a line of words: it grows inside the line.
    const name = screen.getAllByRole('button', { name: 'Cal Ortiz' }).find((b) => b.hasAttribute('data-press-in-line'))
    expect(name).toBeTruthy()
  })

  it('the two drawers carry the mark themselves, since they are drawn at the page’s foot, and the deck does not', async () => {
    stubPhoneWidth(true)
    const { container } = renderWithProviders(<TeamFeedbackDevSettingsBlock layout="standalone" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Team feedback settings' }))
    expect(screen.getByRole('dialog', { name: 'Team feedback settings' }).hasAttribute('data-pay-window')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.click(screen.getByRole('button', { name: /^Everyone · / }))
    fireEvent.click(screen.getByRole('button', { name: /Tess Rowan/ }))
    expect(screen.getByRole('dialog', { name: /Tess Rowan/ }).hasAttribute('data-pay-window')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Try the deck' }))
    const deck = await screen.findByRole('dialog', { name: 'The deck' })
    expect(deck.closest('[data-pay-window]')).toBeNull()
    expect(container.querySelector('[data-feedback-tab]')!.contains(deck)).toBe(false)
  })

  it('a desk keeps the gear as it was', async () => {
    renderWithProviders(<TeamFeedbackDevSettingsBlock layout="standalone" />)
    const gear = await screen.findByRole('button', { name: 'Team feedback settings' })
    expect(gear.style.minWidth).toBe('')
    expect(gear.style.padding).toBe('0px 0.25rem')
    expect(screen.getByRole('searchbox', { name: 'Search people' }).style.flex).toBe('')
    for (const name of document.querySelectorAll<HTMLElement>('[data-feedback-stat-name]')) expect(name.style.fontSize).toBe('0.62rem')
  })
})
