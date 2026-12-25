// @vitest-environment jsdom
/** The words a desk hovers for, drawn for a phone (punch list #520): a line, or a fold a thumb can open. */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PhoneWords } from './PhoneWords'

afterEach(cleanup)

describe('PhoneWords', () => {
  it('draws nothing when it is not shown, so a desk is as it was', () => {
    const { container } = render(<PhoneWords show={false}>Hidden</PhoneWords>)
    expect(container.innerHTML).toBe('')
  })
  it('draws short words as a line', () => {
    render(<PhoneWords show>Why this is off.</PhoneWords>)
    const line = screen.getByText('Why this is off.')
    expect(line.tagName).toBe('SPAN')
    expect(line.hasAttribute('data-phone-words')).toBe(true)
  })
  it('draws long words under a fold a fingertip tall, shut until it is pressed', () => {
    render(<PhoneWords show fold="What this counts">The long rule.</PhoneWords>)
    const fold = screen.getByText('What this counts')
    expect(fold.tagName).toBe('SUMMARY')
    expect(fold.style.minHeight).toBe('44px')
    expect((fold.closest('details') as HTMLDetailsElement).open).toBe(false)
    expect(fold.closest('details')!.textContent).toContain('The long rule.')
  })
})
