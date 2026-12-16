// @vitest-environment jsdom
/**
 * Render smoke for the list of fixtures whose bundle price is not in use (punch list #474, step 2): the quiet row,
 * the list with both figures, a press on one row, the batch press and what it holds, a row that failed, and a sent
 * bid. Every fixture, assembly, supply house and price is made up. Nothing here writes.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { TakeoffBundleNotInUse } from './TakeoffBundleNotInUse'
import type { NotInUseRow } from '../../lib/bids/bundlePriceNotInUse'

afterEach(() => cleanup())

const north = { supplyHouseId: 'h1', supplyHouseName: 'North Yard Supply', price: 2544.6 }
const cedar = { supplyHouseId: 'h2', supplyHouseName: 'Cedar Pipe Co', price: 498 }
const rows: NotInUseRow[] = [
  { countRowId: 'r1', fixture: 'EWC-1', count: 2, partLineCount: 4, partsEach: 2410.69, unpricedLines: 1, assemblyId: 'a1', assemblyName: 'EWC-1 - Maple Clinic', prices: [north], only: north },
  { countRowId: 'r2', fixture: 'MS-1', count: 1, partLineCount: 3, partsEach: 512.2, unpricedLines: 0, assemblyId: 'a2', assemblyName: 'MS-1 - Maple Clinic', prices: [cedar], only: cedar },
  {
    countRowId: 'r3',
    fixture: 'L-2',
    count: 1,
    partLineCount: 5,
    partsEach: 388.1,
    unpricedLines: 0,
    assemblyId: 'a3',
    assemblyName: 'L-2 - Maple Clinic',
    prices: [{ supplyHouseId: 'h2', supplyHouseName: 'Cedar Pipe Co', price: 395.5 }, { supplyHouseId: 'h1', supplyHouseName: 'North Yard Supply', price: 410 }],
    only: null,
  },
]

function draw(over: Partial<Parameters<typeof TakeoffBundleNotInUse>[0]> = {}) {
  const onUse = vi.fn()
  const onUseReady = vi.fn()
  render(<TakeoffBundleNotInUse rows={rows} lock="open" sentDay={null} busy={false} failures={[]} headOverFailures={null} onUse={onUse} onUseReady={onUseReady} {...over} />)
  return { onUse, onUseReady }
}
const panel = () => screen.getByRole('region', { name: 'Bundle prices not in use' })
const openList = () => fireEvent.click(screen.getByRole('button', { name: 'See the 3 fixtures' }))

describe('TakeoffBundleNotInUse', () => {
  it('draws nothing when no fixture qualifies', () => {
    draw({ rows: [] })
    expect(screen.queryByRole('region', { name: 'Bundle prices not in use' })).toBeNull()
  })

  it('is one quiet row until it is opened', () => {
    draw()
    expect(panel().textContent).toContain('3 fixtures have a bundle price that is not in use.')
    expect(screen.queryByTestId('not-in-use-r1')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Use / })).toBeNull()
  })

  it('lists each fixture with both figures and a press that names its price', () => {
    const { onUse } = draw()
    openList()
    const ewc = within(screen.getByTestId('not-in-use-r1'))
    expect(screen.getByTestId('not-in-use-r1').textContent).toContain('4 part lines add up to $2,410.69')
    expect(screen.getByTestId('not-in-use-r1').textContent).toContain('1 has no price yet')
    expect(screen.getByTestId('not-in-use-r1').textContent).toContain('2 on the bid, priced each')
    expect(screen.getByTestId('not-in-use-r1').textContent).toContain('North Yard Supply quotes $2,544.60 · $133.91 more than the part lines')
    expect(screen.getByTestId('not-in-use-r2').textContent).toContain('$14.20 less than the part lines')
    fireEvent.click(ewc.getByRole('button', { name: 'Use $2,544.60' }))
    expect(onUse).toHaveBeenCalledWith(rows[0], north)
  })

  it('holds a fixture two houses quote from the batch, and gives each price its own press', () => {
    const { onUse, onUseReady } = draw()
    openList()
    const l2 = within(screen.getByTestId('not-in-use-r3'))
    expect(screen.getByTestId('not-in-use-r3').textContent).toContain('Held from the batch.')
    fireEvent.click(l2.getByRole('button', { name: 'Use $410.00' }))
    expect(onUse).toHaveBeenCalledWith(rows[2], rows[2]!.prices[1])
    fireEvent.click(screen.getByRole('button', { name: 'Use 2 bundle prices · 1 has more than one price ▸' }))
    expect(onUseReady).toHaveBeenCalledTimes(1)
    expect(panel().textContent).toContain('1 fixture is held. It stays here for you to pick its price.')
  })

  it('has a dead batch press when every fixture is held', () => {
    draw({ rows: rows.slice(2) })
    fireEvent.click(screen.getByRole('button', { name: 'See the fixture' }))
    expect(screen.getByRole('button', { name: 'Use ▸' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: 'Use $395.50' })).toHaveProperty('disabled', false)
  })

  it('keeps a row that failed on the list with its reason', () => {
    draw({ failures: [{ countRowId: 'r2', reason: 'The bundle line was not saved' }], headOverFailures: '1 fixture did not change. It stays here with the reason.' })
    openList()
    expect(within(screen.getByTestId('not-in-use-r2')).getByRole('alert').textContent).toBe('The bundle line was not saved')
    expect(panel().textContent).toContain('1 fixture did not change.')
  })

  it('makes every press wait while one is in flight', () => {
    draw({ busy: true })
    openList()
    expect(screen.getByRole('button', { name: 'Working…' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: 'Use $498.00' })).toHaveProperty('disabled', true)
  })

  it('shows the figures on a sent bid, with no press', () => {
    draw({ lock: 'locked', sentDay: 'Jul 7' })
    openList()
    expect(panel().textContent).toContain('Sent Jul 7. Press Revise on Pricing to use one.')
    expect(screen.queryByRole('button', { name: /^Use / })).toBeNull()
    expect(screen.getByTestId('not-in-use-r1').textContent).toContain('North Yard Supply quotes $2,544.60')
  })
})
