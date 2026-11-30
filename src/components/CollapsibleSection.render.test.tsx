// @vitest-environment jsdom
/**
 * The shared folding section (finding 615): People → Hours' *Pending sessions*, *Approved Sessions* and *Rejected
 * Sessions* said open or shut by an arrow alone. The header now says it to a screen reader, and the arrow is hidden
 * from one.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CollapsibleSection } from './CollapsibleSection'

afterEach(() => cleanup())

describe('CollapsibleSection', () => {
  it('its header says whether it is open, and the arrow is not read', () => {
    const { rerender } = render(<CollapsibleSection title="Pending sessions" count={3} open={false} onToggle={() => {}}><p>rows</p></CollapsibleSection>)
    const header = screen.getByRole('button', { name: 'Pending sessions (3)' })
    expect(header.getAttribute('aria-expanded')).toBe('false')
    expect(header.querySelector('[aria-hidden]')!.textContent).toBe('▶')
    expect(screen.queryByText('rows')).toBeNull()
    rerender(<CollapsibleSection title="Pending sessions" count={3} open onToggle={() => {}}><p>rows</p></CollapsibleSection>)
    expect(screen.getByRole('button', { name: 'Pending sessions (3)' }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('rows')).toBeTruthy()
  })

  it('a press on the header asks to fold or open', () => {
    const onToggle = vi.fn()
    render(<CollapsibleSection title="Rejected Sessions" open onToggle={onToggle}><p>rows</p></CollapsibleSection>)
    fireEvent.click(screen.getByRole('button', { name: 'Rejected Sessions' }))
    expect(onToggle).toHaveBeenCalledTimes(1)
  })
})
