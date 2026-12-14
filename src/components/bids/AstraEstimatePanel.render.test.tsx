// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { astraLine, type AstraFleet, type AstraRow } from '../../lib/bids/astraFleet'
import type { AstraEstimate } from '../../lib/bids/astraBid'
import { AstraBidPanel } from './AstraBidPanel'

const estimate: AstraEstimate = {
  sheets: ['P1 · Level two'], hours: 17, crew: 2, scheduled: false, days: 2,
  miles: 12.5, travelRate: 1.4, travel: 35, building: 790, total: 825, basis: 'Fixture labor and layout',
  assumptions: 'Occupied space', exclusions: 'Existing piping', uncertainty: 'Confirm access', noExtras: '',
  sealedAt: '2026-01-01T00:00:00Z', items: [
    { section: 'fixture', item: 'Sink', qty: 2, unit: 'ea', entry: 'Sink', amount: 240,
      rate: 120, source: 'P1 west', page: 1, method: 'counted', match: 'direct', hours: 7 },
    { section: 'pipe', item: 'Hot water', qty: 25, unit: 'ft', entry: 'ft of Hot Water', amount: 550,
      rate: 22, source: 'P1 west run', page: 1, method: 'modeled', match: 'proxy', hours: 10 },
  ],
}
const props = { busy: false, problem: '', read: vi.fn(), bidId: 'practice' }
it('compares in place and never sends or saves the estimator amount', () => {
  renderWithProviders(<AstraBidPanel {...props} comparisonValue={900}
    view={{ state: 'review', event: 'a', enabled: false, closed: true, result: {
      kind: 'draft', estimate, assumptions: '', exclusions: '', uncertainty: '', lines: [],
    } }} />)
  expect(screen.getByText('$825.00')).toBeTruthy()
  expect(screen.getByText('Astra is $75.00 lower.')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Compare with your total'), { target: { value: '800' } })
  expect(screen.getByText('Astra is $25.00 higher.')).toBeTruthy()
  fireEvent.click(screen.getByText(/Pipe & runs/))
  expect(screen.getByText('P1 west run')).toBeTruthy()
  expect(screen.getByText(/Substitute rate/)).toBeTruthy()
  expect(screen.queryByText('Approve internal draft')).toBeNull()
  expect(props.read).not.toHaveBeenCalled()
})
it('shows the right stage and no amount on the public bars', () => {
  const f = { checker: 'enabled', asOf: '' } as AstraFleet
  const r = { state: 'running', mine: true, step: 'takeoff' } as AstraRow
  expect(astraLine(f, r).bar).toEqual(['done','done','now','todo','todo'])
  expect(astraLine(f,{...r,step:'pricing'}).bar?.[3]).toBe('now')
  expect(astraLine(f,{...r,state:'waiting'}).bar?.[2]).toBe('question')
  const complete = astraLine(f,{...r,state:'review',priced:true,hidden:true})
  expect(complete.bar).toEqual(['done','done','done','done','done'])
  expect(complete.head).toContain('hidden')
  expect(JSON.stringify(complete)).not.toContain('$')
})

it('offers the verified plan page for takeoff items and the sheet index without running an action', () => {
  const read = vi.fn()
  renderWithProviders(<AstraBidPanel {...props} read={read}
    view={{ state: 'review', event: 'draft', enabled: true, result: {
      kind: 'draft', estimate, planDigest: 'a'.repeat(64), assumptions: '', exclusions: '', uncertainty: '', lines: [],
    } }} />)
  fireEvent.click(screen.getByText(/Pipe & runs/))
  expect(screen.getByRole('button', { name: /PDF page 1 · P1 west run/ })).toBeTruthy()
  fireEvent.click(screen.getByText('Sheets checked'))
  expect(screen.getByRole('button', { name: /PDF page 1 · P1 · Level two/ })).toBeTruthy()
  expect(read).not.toHaveBeenCalled()
})
