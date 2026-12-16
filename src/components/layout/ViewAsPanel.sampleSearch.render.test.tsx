// @vitest-environment jsdom
/**
 * The View as window's search and the sample accounts (finding 550, a walk as the dev). Typing *Sample* answered
 * *No people match ‘Sample’*: the sample accounts are the eight presses under Roles, named by their role alone, and
 * the search read the roster only. The search now lists the sample accounts that match. Every account is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const SAMPLES = vi.hoisted(() => [
  { id: 's-assistant', name: 'Sample assistant', email: 'sample-assistant@samples.pipetooling.local', role: 'assistant', read_only: false, estimator_prospects_access: false, team_prospects_access: false },
  { id: 's-estimator', name: 'Sample estimator', email: 'sample-estimator@samples.pipetooling.local', role: 'estimator', read_only: false, estimator_prospects_access: false, team_prospects_access: false },
])
const PEOPLE = vi.hoisted(() => [{ id: 'p-wendi', name: 'Wendi Park', email: 'wendi@example.com', role: 'assistant', read_only: false, estimator_prospects_access: false, team_prospects_access: false }])
const READ = vi.hoisted(() => ({ fail: null as { message: string } | Error | null }))
vi.mock('../../lib/supabase', () => {
  function makeBuilder(): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'is', 'order', 'limit']) builder[m] = () => builder
    builder.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => Promise.resolve(READ.fail ? { data: null, error: READ.fail } : { data: SAMPLES, error: null }).then(f, r)
    return builder
  }
  return { supabase: { from: () => makeBuilder() } }
})
vi.mock('../../lib/people/fetchActiveUsers', () => ({ activeUsersQuery: () => Promise.resolve({ data: PEOPLE, error: null }) }))
vi.mock('../../lib/loginAsUser', () => ({ loginAsUser: vi.fn(() => Promise.resolve()) }))

import { VIEW_AS_NO_SIGNAL, ViewAsPanel } from './ViewAsPanel'
import { loginAsUser } from '../../lib/loginAsUser'

afterEach(cleanup)

const people = () => within(screen.getByTestId('view-as-people'))
const search = (words: string) => fireEvent.change(screen.getByLabelText('Search people'), { target: { value: words } })

describe('ViewAsPanel · the search finds the sample accounts (finding 550)', () => {
  it('typing Sample lists the sample accounts, marked, and a press views as one', async () => {
    render(<ViewAsPanel onClose={vi.fn()} />)
    await waitFor(() => expect(people().getByText('Wendi Park')).toBeTruthy())
    // With nothing typed the list is the roster: the samples stand under Roles.
    expect(people().queryByText('Sample assistant')).toBeNull()
    search('Sample')
    expect(people().queryByText(/No people match/)).toBeNull()
    const rows = people().getAllByRole('button')
    expect(rows.map((b) => b.textContent)).toEqual(['Sample assistantAssistantsample account', 'Sample estimatorEstimatorsample account'])
    fireEvent.click(rows[1]!)
    expect(loginAsUser).toHaveBeenCalledWith({ email: 'sample-estimator@samples.pipetooling.local', role: 'estimator' })
  })

  it('a role finds its people and then its sample account', async () => {
    render(<ViewAsPanel onClose={vi.fn()} />)
    await waitFor(() => expect(people().getByText('Wendi Park')).toBeTruthy())
    search('assistant')
    expect(people().getAllByRole('button').map((b) => b.textContent)).toEqual(['Wendi ParkAssistant', 'Sample assistantAssistantsample account'])
  })

  it('words that match nobody still say so, and offer to clear them', async () => {
    render(<ViewAsPanel onClose={vi.fn()} />)
    await waitFor(() => expect(people().getByText('Wendi Park')).toBeTruthy())
    search('zzz')
    expect(people().getByText(/No people match/)).toBeTruthy()
    expect(people().getByRole('button', { name: 'Clear the search' })).toBeTruthy()
  })
  it('a lost signal on the read says the accounts could not be read, never that nothing was saved', async () => {
    READ.fail = new TypeError('Failed to fetch')
    render(<ViewAsPanel onClose={vi.fn()} />)
    const failed = await screen.findByTestId('view-as-read-failed')
    expect(failed.textContent).toContain(VIEW_AS_NO_SIGNAL)
    expect(failed.textContent).not.toContain('saved')
    READ.fail = null
  })

  it('a read that fails says why in plain words, calls no sample missing, and reads again on a press (finding 974)', async () => {
    READ.fail = { message: 'AbortError: Lock was stolen by another request' }
    render(<ViewAsPanel onClose={vi.fn()} />)
    const failed = await screen.findByTestId('view-as-read-failed')
    expect(failed.textContent).toContain('busy renewing your sign-in')
    expect(failed.textContent).not.toContain('AbortError')
    const roles = screen.getByTestId('view-as-roles')
    expect(roles.textContent).not.toContain('no sample yet')
    expect(roles.textContent).not.toContain('No sample accounts yet')
    expect(within(roles).getAllByRole('button')[0]!.textContent).toContain('not read')
    expect(people().queryByText('Nobody on the roster yet.')).toBeNull()
    expect(people().queryByText('Reading the roster…')).toBeNull()
    READ.fail = null
    fireEvent.click(within(failed).getByRole('button', { name: 'Read again' }))
    await waitFor(() => expect(people().getByText('Wendi Park')).toBeTruthy())
    expect(screen.queryByTestId('view-as-read-failed')).toBeNull()
    expect(roles.textContent).not.toContain('not read')
  })
})
