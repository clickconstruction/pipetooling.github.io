// @vitest-environment jsdom
/**
 * A chip that says why it is there (punch list #523): the reason on hover at a desk, and under the chip after a press
 * on a phone, which cannot hover.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PeopleHoursReasonChip } from './PeopleHoursReasonChip'
import { stubPhoneWidth } from '../../test/phoneWidth'

const REASON = 'Longer than 12 hours. Check before approving.'

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

describe('PeopleHoursReasonChip', () => {
  it('at a desk is the words with the reason on hover, and no press', () => {
    stubPhoneWidth(false)
    render(<PeopleHoursReasonChip reason={REASON} testId="chip">long day</PeopleHoursReasonChip>)
    const chip = screen.getByTestId('chip')
    expect(chip.tagName).toBe('SPAN')
    expect(chip.getAttribute('title')).toBe(REASON)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('note')).toBeNull()
  })

  it('on a phone is a press that draws the reason under it, and a second press puts it away', () => {
    stubPhoneWidth(true)
    render(<PeopleHoursReasonChip reason={REASON} testId="chip">long day</PeopleHoursReasonChip>)
    const press = screen.getByRole('button', { name: 'long day' })
    expect(press.hasAttribute('data-press-in-line')).toBe(true)
    expect(press.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('note')).toBeNull()
    fireEvent.click(press)
    expect(screen.getByRole('note').textContent).toBe(REASON)
    expect(press.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(press)
    expect(screen.queryByRole('note')).toBeNull()
  })

  it('with no reason is words alone on a phone too', () => {
    stubPhoneWidth(true)
    render(<PeopleHoursReasonChip testId="chip">salary</PeopleHoursReasonChip>)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByTestId('chip').textContent).toBe('salary')
  })
})
