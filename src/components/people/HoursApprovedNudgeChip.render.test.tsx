// @vitest-environment jsdom
/**
 * The green line across the Hours → Draft Payroll seam: on a phone its × is a fingertip wide (it stood 17 px,
 * punch list #524), and a desk draws it as it was.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { stubPhoneWidth } from '../../test/phoneWidth'
import { HoursApprovedNudgeChip } from './HoursApprovedNudgeChip'

const nudge = { count: 6, week: { start: '2026-08-23', end: '2026-08-29' } }

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

describe('HoursApprovedNudgeChip', () => {
  it('on a phone the × is a fingertip wide and tall', () => {
    stubPhoneWidth(true)
    const onDismiss = vi.fn()
    render(<HoursApprovedNudgeChip nudge={nudge as never} onOpen={() => {}} onDismiss={onDismiss} />)
    const x = screen.getByRole('button', { name: 'Dismiss' })
    expect(x.style.minWidth).toBe('44px')
    expect(x.style.minHeight).toBe('44px')
    fireEvent.click(x)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('at a desk the × is as it was', () => {
    stubPhoneWidth(false)
    render(<HoursApprovedNudgeChip nudge={nudge as never} onOpen={() => {}} onDismiss={() => {}} />)
    expect(screen.getByRole('button', { name: 'Dismiss' }).style.minWidth).toBe('')
  })
})
