// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { AstraFixtureDraft } from './AstraFixtureDraft'
import { AstraNote } from './AstraSource'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { functions: { invoke } } }))
const line = { name: 'Lavatory', count: 2, page: 4, source: 'P1, Detail 01, Fixtures. Room 101 and Room 103.', rate: 2, amount: 4, book: null }

it('reads the assigned PDF only on demand and blocks a changed sheet', async () => {
  const proto = HTMLDialogElement.prototype
  const savedShow = proto.showModal
  const savedClose = proto.close
  proto.showModal = function () { this.open = true }
  proto.close = function () { this.open = false }
  try {
    invoke.mockResolvedValueOnce({ data: new Blob(['changed']), response: { headers: new Headers({ 'X-Plan-Parts': '2' }) } })
    const { unmount } = render(<AstraFixtureDraft bid="test-bid" result={{ kind: 'draft', lines: [line],
      planDigest: 'a'.repeat(64), assumptions: 'Alternate at Room 103.', exclusions: '', uncertainty: 'Check height' }} />)
    expect(invoke).not.toHaveBeenCalled()
    expect(screen.getByText('Assumptions and exclusions').parentElement?.hasAttribute('open')).toBe(false)
    expect(screen.getByRole('button', { name: /PDF page 4 · P1, Detail 01/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Room 101' }))
    const warning = await screen.findByRole('alert')
    expect(warning.textContent).toContain('does not match')
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(invoke).toHaveBeenCalledWith('plan-fetch', expect.objectContaining({ body: { bid: 'test-bid' } }))
    fireEvent.click(screen.getByRole('button', { name: 'Close plan preview' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    unmount()
  } finally {
    proto.showModal = savedShow
    proto.close = savedClose
  }
})

it('keeps a reference as text when more than one sheet mentions it', () => {
  const { rerender } = render(<AstraNote text="Room 101" bid="b" digest="hash" lines={[line, { ...line, page: 2 }]} />)
  expect(screen.queryByRole('button')).toBeNull()
  rerender(<AstraNote text="Room 101" bid="b" digest="hash" lines={[line, line]} />)
  expect(screen.getByRole('button', { name: 'Room 101' })).toBeTruthy()
})
