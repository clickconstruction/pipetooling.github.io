// @vitest-environment jsdom
/** The **Individual contractor** tick on a sub's People file (punch list #457, call A). */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IndividualContractorTick } from './IndividualContractorTick'

afterEach(cleanup)

describe('the Individual contractor tick', () => {
  it('reads by its name with what it means under it, and hands a press on', () => {
    const onChange = vi.fn()
    render(<IndividualContractorTick checked={false} onChange={onChange} />)
    const tick = screen.getByLabelText('Individual contractor') as HTMLInputElement
    expect(tick.checked).toBe(false)
    expect(screen.getByText('Tick this when the sub is one person working for themselves, not a worker of a company.')).toBeTruthy()
    expect(tick.getAttribute('aria-describedby')).toBe('p-individual-contractor-hint')
    fireEvent.click(tick)
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('opens as the file has it, and holds still while a save runs', () => {
    render(<IndividualContractorTick checked onChange={() => {}} disabled />)
    const tick = screen.getByLabelText('Individual contractor') as HTMLInputElement
    expect(tick.checked).toBe(true)
    expect(tick.disabled).toBe(true)
  })
})
