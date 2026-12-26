// @vitest-environment jsdom
/**
 * The truck ladder on the Bridge (punch list #442, a spike): the Talent card's one line, the ladder behind its press
 * with the rule's two inputs changed in place, and nothing where there is nothing to read. Every figure is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { buildResources } from '../../lib/bridge/resources'
import { buildTruckLadder } from '../../lib/bridge/truckLadder'
import { BridgeResources } from './BridgeResources'
import { BridgeTruckLadder } from './BridgeTruckLadder'

afterEach(cleanup)

const ladder = (sold: number | null) => buildTruckLadder({ soldPerWeekUsd: sold, fieldPeople: 8, peoplePerTruck: 2, weeklyUsdPerTruck: 10_000, unpricedJobs: 0, weeks: 8 })
const resources = buildResources({ linkId: 'bill', pendingHours: 0, pendingSessions: 0, unpricedJobs: 0, noPctJobs: 0, unsortedBankRows: 0, bidsNoValue: 0, bankUsd: 40_000, bankSynced: true, lowestUsd: 30_000, lowestLabel: 'Dec 4', floorUsd: 5_000, clearsFloor: true, fieldPeople: 8, fieldHours7d: 310, billers: 1 })

describe('the Talent card’s truck line', () => {
  it('adds one sentence under the Talent card, on no other card, with its values drawn apart', () => {
    const l = ladder(43_000)
    render(<BridgeResources resources={resources} pickedId={null} onPick={() => {}} truck={{ line: l.line, state: l.state }} />)
    const line = screen.getByTestId('bridge-resource-truck-line')
    expect(line.textContent).toBe('Work sold fills 4 trucks. Truck 5 at $50k a week, $7k to go.')
    expect(screen.getByTestId('bridge-resource-talent').contains(line)).toBe(true)
    expect(screen.getAllByTestId('bridge-resource-truck-line')).toHaveLength(1)
  })

  it('draws no line when the ladder is not read, and the card is as it was', () => {
    render(<BridgeResources resources={resources} pickedId={null} onPick={() => {}} truck={null} />)
    expect(screen.queryByTestId('bridge-resource-truck-line')).toBeNull()
    expect(screen.getByTestId('bridge-resource-gauge-talent').textContent).toBe('8 in the field · 1 billing')
  })
})

describe('the ladder behind the Talent card', () => {
  it('draws the steps from now to the goal, with what each needs a week and the people it takes', () => {
    render(<BridgeTruckLadder ladder={ladder(43_000)} peoplePerTruck={2} weeklyUsdPerTruck={10_000} onPeople={() => {}} onWeekly={() => {}} />)
    const panel = screen.getByTestId('bridge-truck-ladder')
    expect(within(panel).getByTestId('bridge-truck-row-4').textContent).toBe('4 · now$40k8')
    expect(within(panel).getByTestId('bridge-truck-row-5').textContent).toBe('5 · next$50k10 · hire 2')
    expect(within(panel).getByTestId('bridge-truck-row-10').textContent).toBe('10 · goal$100k20')
    expect(within(panel).getByTestId('bridge-truck-foot').textContent).toBe('Sold $43k a week over the last 8 weeks.')
  })

  it('changes the rule’s two inputs in place, and hands each to the page', () => {
    const onPeople = vi.fn()
    const onWeekly = vi.fn()
    render(<BridgeTruckLadder ladder={ladder(43_000)} peoplePerTruck={2} weeklyUsdPerTruck={10_000} onPeople={onPeople} onWeekly={onWeekly} />)
    fireEvent.click(screen.getByRole('button', { name: /people to a truck/i }))
    const box = screen.getByRole('spinbutton')
    fireEvent.change(box, { target: { value: '3' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onPeople).toHaveBeenCalledWith(3)
    expect(onWeekly).not.toHaveBeenCalled()
  })

  it('says so when the work sold is not read, and draws no steps', () => {
    render(<BridgeTruckLadder ladder={ladder(null)} peoplePerTruck={2} weeklyUsdPerTruck={10_000} onPeople={() => {}} onWeekly={() => {}} />)
    expect(screen.getByText('The work sold a week is not read yet, so there is no ladder to draw.')).toBeTruthy()
    expect(screen.queryByTestId('bridge-truck-row-4')).toBeNull()
  })
})
