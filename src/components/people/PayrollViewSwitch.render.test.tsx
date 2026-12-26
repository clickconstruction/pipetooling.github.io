// @vitest-environment jsdom
/**
 * Render smoke for the switch between Pay run, Balances and Payments (punch list #470). On a phone each part is a
 * thumb's 44 px tall (punch list #520: the parts stood 36 px). A computer's parts keep the line short.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PayrollViewSwitch } from './PayrollViewSwitch'

afterEach(cleanup)

const parts = () => screen.getAllByRole('tab') as HTMLElement[]

describe('PayrollViewSwitch', () => {
  it('draws the three parts 44 px tall on a phone', () => {
    render(<PayrollViewSwitch view="reports" tall onPick={() => {}} />)
    expect(parts().map((p) => p.textContent)).toEqual(['Pay run', 'Balances', 'Payments'])
    for (const p of parts()) expect(p.style.minHeight).toBe('44px')
  })

  it('leaves a computer’s parts with no least height', () => {
    render(<PayrollViewSwitch view="reports" onPick={() => {}} />)
    for (const p of parts()) expect(p.style.minHeight).toBe('')
  })

  it('lights the open view and reports a press on another', () => {
    const onPick = vi.fn()
    render(<PayrollViewSwitch view="ledger" tall onPick={onPick} />)
    expect(screen.getByRole('tab', { name: 'Balances' }).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(screen.getByRole('tab', { name: 'Payments' }))
    expect(onPick).toHaveBeenCalledWith('payments')
  })
})
