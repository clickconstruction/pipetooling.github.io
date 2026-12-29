// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { PlumbingHistoryContext } from '../../hooks/usePlumbingHistory'
import { boardPermit, boardWins } from '../../lib/research/boardPermitShare'
import { buildHistory } from '../../lib/research/plumbingHistory'
import { BoardPermitShare } from './BoardPermitShare'

afterEach(cleanup)
const permit = { declared: 100000, city: 'Example', number: 'F1', day: null, stage: 'issued', confirmed: true }
const rows = ['one', 'two', 'three', 'four'].map((id, i) => ({
  id, bid_number: null, project_name: 'Clinic remodel', address: null, bid_date_sent: '2026-01-01',
  bid_value: [9000, 3000, 5000, 6000][i]!, outcome: i === 3 ? 'lost' : 'won',
}))
const history = buildHistory(rows, new Map(rows.map(row => [row.id, null])), new Map(), rows.map(row => ({
  id: row.id, category: 'Healthcare', work: 'Remodel', number: row.id, source: 'Issued', declared: permit.declared,
})))

it('only admits positive amounts and confirmed or reviewed issued matches inside the comparison map', () => {
  const profile = history.profiles.get('one')!
  expect(boardPermit(undefined, profile, 9000)).toBeNull()
  expect(boardPermit(null, profile, 9000)?.share).toBe('9.00%')
  for (const source of ['State estimate', 'Application']) {
    expect(boardPermit(null, { ...profile, reviewed: { ...profile.reviewed!, source } }, 9000)).toBeNull()
  }
  for (const match of [null, { ...permit, stage: 'applied' }, { ...permit, confirmed: false }, { ...permit, declared: 0 }]) {
    expect(boardPermit(match, undefined, 9000)).toBeNull()
  }
  for (const amount of [null, 0, -1, NaN, Infinity]) expect(boardPermit(permit, undefined, amount)).toBeNull()
})

it('omits the median without both labels or wins and excludes the current bid and filing', () => {
  const profile = history.profiles.get('one')!
  expect(boardWins(history, 'one')).toEqual({ count: 2, rate: '4.00%' })
  expect(boardWins({ ...history, samples: history.samples.filter(s => !s.won) }, 'one')).toBeNull()
  for (const change of [{ work: '' }, { category: '' }]) {
    expect(boardWins({ ...history, profiles: new Map([['one', { ...profile, ...change }]]) }, 'one')).toBeNull()
  }
  expect(boardWins({ ...history, profiles: new Map([['one', { ...profile, key: 'two' }]]) }, 'one')?.rate).toBe('5.00%')
})

it('shows the won median by default and opens a private trial without opening the row', () => {
  const row = vi.fn()
  const dialog = HTMLDialogElement.prototype
  const show = Object.getOwnPropertyDescriptor(dialog, 'showModal')
  const close = Object.getOwnPropertyDescriptor(dialog, 'close')
  Object.defineProperty(dialog, 'showModal', { configurable: true, value(this: HTMLDialogElement) { this.open = true } })
  Object.defineProperty(dialog, 'close', { configurable: true, value(this: HTMLDialogElement) { this.open = false } })
  try {
    renderWithProviders(<PlumbingHistoryContext.Provider value={{ history, failed: false, retry: vi.fn() }}>
      <div onClick={row}><BoardPermitShare id="one" name="Clinic" comparison={boardPermit(permit, undefined, 9000)!} /></div>
    </PlumbingHistoryContext.Provider>)
    const button = screen.getByRole('button', { name: /Clinic.*9.00%.*Won median 4.00% from 2 bids/ })
    expect(button.textContent).toContain('Won 4.00%')
    fireEvent.click(button)
    const panel = screen.getByRole('dialog', { name: 'Permit comparison' })
    expect(panel.textContent).toContain('Lost · 1 bid')
    fireEvent.change(within(panel).getByRole('slider'), { target: { value: '5.25' } })
    expect(panel.textContent).toContain('$5,250')
    fireEvent.click(within(panel).getByRole('button', { name: 'Close comparison' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(button.textContent).toContain('9.00%')
    expect(row).not.toHaveBeenCalled()
  } finally {
    cleanup()
    if (show) Object.defineProperty(dialog, 'showModal', show)
    else Reflect.deleteProperty(dialog, 'showModal')
    if (close) Object.defineProperty(dialog, 'close', close)
    else Reflect.deleteProperty(dialog, 'close')
  }
})
