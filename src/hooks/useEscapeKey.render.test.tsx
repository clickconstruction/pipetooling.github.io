// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, renderHook } from '@testing-library/react'
import { useEscapeKey } from './useEscapeKey'

afterEach(() => cleanup())

describe('useEscapeKey', () => {
  it('calls the newest handler on Escape while the window is open, and on no other key', () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender } = renderHook(({ on }) => useEscapeKey(true, on), { initialProps: { on: first } })
    fireEvent.keyDown(document, { key: 'Enter' })
    expect(first).not.toHaveBeenCalled()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(first).toHaveBeenCalledTimes(1)
    rerender({ on: second })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('hears nothing while the window is shut, and stops when it shuts', () => {
    const on = vi.fn()
    const { rerender, unmount } = renderHook(({ open }) => useEscapeKey(open, on), { initialProps: { open: false } })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(on).not.toHaveBeenCalled()
    rerender({ open: true })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(on).toHaveBeenCalledTimes(1)
    rerender({ open: false })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(on).toHaveBeenCalledTimes(1)
    unmount()
  })

  it('leaves a press another handler already took', () => {
    const on = vi.fn()
    renderHook(() => useEscapeKey(true, on))
    const field = document.createElement('input')
    document.body.appendChild(field)
    field.addEventListener('keydown', (e) => e.preventDefault())
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(on).not.toHaveBeenCalled()
    field.remove()
  })
})
