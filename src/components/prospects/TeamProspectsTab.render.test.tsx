// @vitest-environment jsdom
/**
 * Render smoke for the Hiring tab's Try-out stage (v2.3627): Try out is offered in a helper
 * column only, and a card on a try-out sits in its own stage with Hire and Pass.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import TeamProspectsTab from './TeamProspectsTab'

// The door to a candidate's Messages thread (punch list #450): stubbed, so a press reads back as the card it was on.
const thread = vi.hoisted(() => ({ opened: [] as string[], refuses: null as string | null }))
vi.mock('../../lib/hiring/candidateThreadIo', () => ({
  openCandidateThread: async (id: string) => {
    if (thread.refuses) throw new Error(thread.refuses)
    thread.opened.push(id)
    return 'ct-9'
  },
}))

/** The address as the router holds it. */
function Where() {
  const loc = useLocation()
  return <span data-testid="where">{loc.pathname + loc.search}</span>
}

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  const stub = makeSupabaseStub() as { from: (table: string) => unknown }
  const base = { master_user_id: 'm1', created_by: 'm1', phone_number: null, trade: null, source: null, notes: null, last_contact: null, created_at: '2026-09-01', updated_at: null, rating_ability: null, rating_drive: null, rating_integrity: null, links: [] }
  const tables: Record<string, unknown[]> = {
    team_prospect_roles: [
      { id: 'helper', name: 'Helper', position: 1, created_at: null },
      { id: 'office', name: 'Office Manager', position: 2, created_at: null },
    ],
    team_prospects: [
      { ...base, id: 'c1', name: 'Austin Helper', email: 'austin@example.com', status: 'active', rank_order: 1, role_id: 'helper' },
      { ...base, id: 'c2', name: 'Olive Office', email: 'olive@example.com', status: 'active', rank_order: 1, role_id: 'office' },
      { ...base, id: 'c3', name: 'Bryan Trial', email: 'bryan@example.com', status: 'trial', rank_order: 2, role_id: 'helper', trial_user_id: 'u9', trial_started_at: '2026-09-13T01:30:00Z' },
    ],
    // v2.3802: the Helper column is shared with Maria; the users read feeds both the sharer's name and Share with…'s list.
    team_prospect_role_shares: [{ role_id: 'helper', user_id: 'maria', shared_by: 'todd', created_at: '2026-09-18T20:00:00Z' }],
    users: [
      { id: 'todd', name: 'Todd Kline', role: 'master_technician', team_prospects_access: true },
      { id: 'maria', name: 'Maria Lopez', role: 'assistant', team_prospects_access: false },
      { id: 'full', name: 'William Full', role: 'assistant', team_prospects_access: true },
    ],
  }
  // v2.3715: the Try-out tally — two leaders said no, so the card nudges to pass and offers Keep trying.
  const tally = [
    {
      prospect_id: 'c3',
      helper_user_id: 'u9',
      deferred_at: null,
      deferred_by: null,
      deferred_by_name: null,
      days: [
        { work_date: '2026-09-15', clocked: true, open: false, job_id: 'j1', hcp_number: '258', click_number: null, job_name: 'Oak St', customer_name: null, leaders: [{ user_id: 'mike', name: 'Mike Ortiz', role: 'master_technician' }] },
        { work_date: '2026-09-16', clocked: true, open: false, job_id: 'j1', hcp_number: '258', click_number: null, job_name: 'Oak St', customer_name: null, leaders: [{ user_id: 'jake', name: 'Jake Sub', role: 'subcontractor' }] },
      ],
      verdicts: [
        { leader_user_id: 'mike', leader_name: 'Mike Ortiz', leader_role: 'master_technician', work_date: '2026-09-15', verdict: 'no', note: 'late twice', updated_at: '2026-09-15T23:00:00Z' },
        { leader_user_id: 'jake', leader_name: 'Jake Sub', leader_role: 'subcontractor', work_date: '2026-09-16', verdict: 'no', note: null, updated_at: '2026-09-16T23:00:00Z' },
      ],
    },
  ]
  ;(stub as unknown as { rpc: unknown }).rpc = () => ({
    then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve({ data: tally, error: null }).then(ok, ko),
  })
  const realFrom = stub.from.bind(stub)
  stub.from = (table: string) => {
    const rows = tables[table]
    if (!rows) return realFrom(table)
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'order', 'eq', 'in', 'is']) builder[m] = () => builder
    builder.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null, count: rows.length }).then(ok)
    return builder
  }
  return { supabase: stub }
})

afterEach(cleanup)

describe('TeamProspectsTab — Try-out stage', () => {
  it('offers Try out in a helper column only, and keeps a trial card off the Screen board', async () => {
    renderWithProviders(<TeamProspectsTab authUserId="m1" isDev={false} resolveMasterId={async () => 'm1'} />)
    await waitFor(() => expect(screen.getByText('Austin Helper')).toBeTruthy())
    expect(screen.getByText('Olive Office')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Try out' })).toHaveLength(1)
    expect(screen.queryByText('Bryan Trial')).toBeNull()
  })

  // Empty states (punch list #184, sweep C): an empty stage offers the stage its cards come from.
  it('an empty Interview offers Screen, and an empty Hire offers Interview', async () => {
    renderWithProviders(<TeamProspectsTab authUserId="m1" isDev={false} resolveMasterId={async () => 'm1'} />)
    await waitFor(() => expect(screen.getByText('Austin Helper')).toBeTruthy())
    fireEvent.click(screen.getByRole('tab', { name: /Interview/ }))
    expect(document.querySelector('[data-empty-state]')?.textContent).toBe('No one in Interview yet. Screen is where you Advance a candidate.')
    fireEvent.click(screen.getByRole('button', { name: 'Screen' }))
    expect(screen.getByRole('tab', { name: /Screen/ }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('Austin Helper')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: /Hire/ }))
    expect(document.querySelector('[data-empty-state]')?.textContent).toBe('No hires yet. Interview is where you Advance a good fit.')
    fireEvent.click(screen.getByRole('button', { name: 'Interview' }))
    expect(screen.getByRole('tab', { name: /Interview/ }).getAttribute('aria-selected')).toBe('true')
  })

  it('shows the trial card on the Try-out stage with Hire and Pass, dated by the company calendar', async () => {
    renderWithProviders(<TeamProspectsTab authUserId="m1" isDev={false} resolveMasterId={async () => 'm1'} />)
    await waitFor(() => expect(screen.getByText('Austin Helper')).toBeTruthy())
    fireEvent.click(screen.getByRole('tab', { name: /Try-out/ }))
    expect(screen.getByText('Bryan Trial')).toBeTruthy()
    expect(screen.getByText('on trial since Sep 12')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hire' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pass' })).toBeTruthy()
  })

  it('shows the tally by name, the nudge, and Keep trying when the nudge asks (v2.3715)', async () => {
    renderWithProviders(<TeamProspectsTab authUserId="m1" isDev={false} resolveMasterId={async () => 'm1'} />)
    await waitFor(() => expect(screen.getByText('Austin Helper')).toBeTruthy())
    fireEvent.click(screen.getByRole('tab', { name: /Try-out/ }))
    await waitFor(() => expect(screen.getByTestId('trial-tally')).toBeTruthy())
    expect(screen.getByText('2 days worked · 2 leaders')).toBeTruthy()
    expect(screen.getByText('Mike Ortiz')).toBeTruthy()
    expect(screen.getByText('“late twice”')).toBeTruthy()
    expect(screen.getByText('sub')).toBeTruthy()
    expect(screen.getByText('2 said no — pass?')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Keep trying' })).toBeTruthy()
  })
})

describe('TeamProspectsTab — the column share (v2.3802)', () => {
  it('wears the shared-with chip and opens Share with… from the column menu', async () => {
    renderWithProviders(<TeamProspectsTab authUserId="m1" isDev={false} resolveMasterId={async () => 'm1'} />)
    await waitFor(() => expect(screen.getByText('Austin Helper')).toBeTruthy())
    expect(screen.getByText('shared with 1')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Column menu Helper' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Share with…' }))
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Share Helper with' })).toBeTruthy())
    await waitFor(() => expect(screen.getByText('Maria Lopez')).toBeTruthy())
    expect((screen.getByRole('checkbox', { name: /Maria Lopez/ }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText('shared by Todd Kline, Sep 18')).toBeTruthy()
    // A full holder is not listed.
    expect(screen.queryByText('William Full')).toBeNull()
  })
})

describe('TeamProspectsTab — a column-share holder (v2.3805)', () => {
  it('shows three stages, the shared intro, no Add role, no column menu, no Passed, and a Try-out card with no office buttons', async () => {
    renderWithProviders(<TeamProspectsTab authUserId="maria" isDev={false} resolveMasterId={async () => 'm1'} shared />)
    await waitFor(() => expect(screen.getByText('Austin Helper')).toBeTruthy())
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(expect.arrayContaining([expect.stringContaining('Screen'), expect.stringContaining('Interview'), expect.stringContaining('Try-out')]))
    expect(screen.getAllByRole('tab')).toHaveLength(3)
    expect(screen.getByText(/Two columns were shared with you/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: '+ Add role' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Column menu/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Passed' })).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Advance' }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: 'Try out' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('tab', { name: /Try-out/ }))
    expect(screen.getByText('Bryan Trial')).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('trial-tally')).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'Hire' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Pass' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Keep trying' })).toBeNull()
  })
})

describe('TeamProspectsTab: Open their thread (punch list #450)', () => {
  it('a Try-out card opens the candidate’s Messages thread', async () => {
    thread.opened = []
    thread.refuses = null
    renderWithProviders(
      <>
        <TeamProspectsTab authUserId="m1" isDev={false} resolveMasterId={async () => 'm1'} />
        <Where />
      </>,
    )
    await waitFor(() => expect(screen.getByText('Austin Helper')).toBeTruthy())
    fireEvent.click(screen.getByRole('tab', { name: /Try-out/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Open their thread' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/messages?thread=ct-9'))
    expect(thread.opened).toEqual(['c3'])
  })

  it('a door that refuses says why and stays on the board', async () => {
    thread.opened = []
    thread.refuses = 'Only the office can open a candidate’s thread.'
    renderWithProviders(
      <>
        <TeamProspectsTab authUserId="m1" isDev={false} resolveMasterId={async () => 'm1'} />
        <Where />
      </>,
    )
    await waitFor(() => expect(screen.getByText('Austin Helper')).toBeTruthy())
    fireEvent.click(screen.getByRole('tab', { name: /Try-out/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Open their thread' }))
    expect(await screen.findByText('Only the office can open a candidate’s thread.')).toBeTruthy()
    expect(screen.getByTestId('where').textContent).not.toContain('/messages')
    expect(screen.getByRole('button', { name: 'Open their thread' })).toBeTruthy()
  })

  it('is not drawn for a shared column, whose holder may not read a candidate’s lines', async () => {
    renderWithProviders(<TeamProspectsTab authUserId="maria" isDev={false} resolveMasterId={async () => 'm1'} shared />)
    await waitFor(() => expect(screen.getByText('Austin Helper')).toBeTruthy())
    fireEvent.click(screen.getByRole('tab', { name: /Try-out/ }))
    expect(screen.getByText('Bryan Trial')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Open their thread' })).toBeNull()
  })
})
