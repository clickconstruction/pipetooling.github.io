// @vitest-environment jsdom
/**
 * Render smoke for the offset form's width (punch list #520, PR 5). The form took a least width of 320 px and no
 * most, so with its padding it stood wider than a 320 px phone. A phone caps it to the screen and lets a tall form
 * scroll inside itself. A desk keeps the form it had. The name here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PersonOffsetFormModal } from './PersonOffsetFormModal'
import { stubPhoneWidth } from '../../test/phoneWidth'

vi.mock('../../lib/supabase', () => ({ supabase: { from: () => ({}) } }))

const form = () =>
  render(<PersonOffsetFormModal open onClose={() => {}} editingOffset={null} personNameOptions={['Ann Sample']} onSaved={() => {}} />)
const panel = () => screen.getByRole('dialog')

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

describe('The offset form', () => {
  it('on a phone, never stands wider than the screen and scrolls inside itself', () => {
    stubPhoneWidth(true)
    form()
    expect(panel().getAttribute('data-offset-form')).toBe('phone')
    expect(panel().style.width).toBe('calc(100vw - 1rem)')
    expect(panel().style.maxWidth).toBe('420px')
    expect(panel().style.minWidth).toBe('')
    expect(panel().style.boxSizing).toBe('border-box')
    expect(panel().style.overflowY).toBe('auto')
    // The pay tabs' phone rule finds it, so its presses stand a fingertip tall and its boxes type at 16 px.
    expect(panel().hasAttribute('data-pay-window')).toBe(true)
    expect(screen.getByText('Add offset')).toBeTruthy()
  })

  it('at a desk, keeps the form it had', () => {
    form()
    expect(panel().getAttribute('data-offset-form')).toBe('desk')
    expect(panel().style.minWidth).toBe('320px')
    expect(panel().style.width).toBe('')
    expect(panel().style.padding).toBe('1.5rem')
  })
})
