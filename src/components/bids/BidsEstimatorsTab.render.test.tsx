// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { todayYmdInAppTz } from '../../utils/dateUtils'

const today = todayYmdInAppTz()
const tables = vi.hoisted(() => ({ rows: {} as Record<string, unknown[]>, rpcs: {} as Record<string, unknown>, hoursFail: false }))

vi.mock('../../lib/supabase', () => {
  const query = (table: string) => {
    const answer = { data: tables.rows[table] ?? [], error: null }
    const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve(answer).then(ok) }
    for (const m of ['select', 'is', 'in', 'eq', 'gte', 'lte', 'order', 'range']) q[m] = () => q
    return q
  }
  return {
    supabase: {
      from: query,
      rpc: (name: string) =>
        Promise.resolve(name === 'list_bid_hours' && tables.hoursFail ? { data: null, error: { message: 'permission denied', code: '42501' } } : { data: tables.rpcs[name] ?? [], error: null }),
    },
  }
})

import { BidsEstimatorsTab } from './BidsEstimatorsTab'

const person = (id: string, name: string, role: string, more = {}) => ({ id, name, role, archived_at: null, is_digital_twin: false, is_sample: false, is_walk_tester: false, ...more })

beforeEach(() => {
  tables.hoursFail = false
  tables.rows = {
    users: [
      person('u1', 'Avery Assistant', 'assistant'),
      person('u2', 'Quinn Estimator', 'estimator'),
      person('u3', 'Sample estimator', 'estimator', { is_sample: true }),
      person('u4', 'Robot One', 'estimator', { is_digital_twin: true }),
    ],
    bid_estimators_extra_users: [],
    bid_day_entries: [{ user_id: 'u1', work_date: today, bid_id: 'b1', seen_seconds: 2100 }],
    bids: [{ id: 'b1', bid_number: '900', service_type_id: null, project_name: 'Ridgeway Medical Office', bid_value: 40000, customers: { name: 'Example Builders' }, bids_gc_builders: null }],
  }
  tables.rpcs = { list_bid_hours: [{ kind: 'split', bid_id: 'b1', user_id: 'u1', person_name: 'Avery Assistant', work_date: today, seconds: 11_400, basis: 'timed' }] }
})

const draw = (role: 'assistant' | 'dev' | 'estimator' = 'assistant', onOpen = vi.fn()) => {
  renderWithProviders(<BidsEstimatorsTab active viewerRole={role} onOpenBidPreview={onOpen} />)
  return onOpen
}

describe('BidsEstimatorsTab', () => {
  it('draws whoever worked on a bid with the hours, folds a quiet estimator and leaves robots and samples out', async () => {
    const onOpen = draw()
    const block = await screen.findByRole('region', { name: 'Avery Assistant' })
    expect(within(block).getAllByText('3 h 10 min')).toHaveLength(2)
    fireEvent.click(within(block).getByRole('button', { name: /900/ }))
    expect(onOpen).toHaveBeenCalledWith('b1')
    expect(screen.queryByRole('region', { name: 'Quinn Estimator' })).toBeNull()
    expect(screen.getByText('Quinn Estimator')).toBeTruthy()
    expect(screen.queryByText('Sample estimator')).toBeNull()
    expect(screen.getByRole('link', { name: 'Robot Board' })).toBeTruthy()
  })

  it('says the hours are missing, with the reason, and falls back to the time seen', async () => {
    tables.hoursFail = true
    draw()
    expect(await screen.findByText('seen 35 min')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('The clock hours are missing')
  })

  it('finds a bid by its GC and says so when nothing matches', async () => {
    draw()
    await screen.findByRole('region', { name: 'Avery Assistant' })
    const box = screen.getByRole('searchbox')
    fireEvent.change(box, { target: { value: 'example build' } })
    expect(screen.getByRole('region', { name: 'Avery Assistant' })).toBeTruthy()
    fireEvent.change(box, { target: { value: 'zebra' } })
    expect(screen.queryByRole('region', { name: 'Avery Assistant' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(screen.getByRole('region', { name: 'Avery Assistant' })).toBeTruthy()
  })

  it('offers Cost mode to the owner’s side alone, and Always show to the office', async () => {
    draw('estimator')
    await screen.findByRole('region', { name: 'Avery Assistant' })
    expect(screen.queryByText('Cost mode')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Always show…' })).toBeNull()
  })

  it('goes back a week and returns', async () => {
    draw()
    await screen.findByRole('region', { name: 'Avery Assistant' })
    fireEvent.click(screen.getByRole('button', { name: 'The week before' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Back to this week' }))
    expect(await screen.findByRole('region', { name: 'Avery Assistant' })).toBeTruthy()
    expect(screen.getByText('This week')).toBeTruthy()
  })
})
