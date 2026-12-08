// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { PaperReadBox } from './PaperReadBox'

const BOX = { maxHeight: 420, overflow: 'auto' } as const

function mount(lang?: 'en' | 'es') {
  return render(
    <div>
      <PaperReadBox paperName="ZZ Test Agreement" lang={lang} boxStyle={BOX} testId="paper">
        <p data-testid="words">The paper's own words.</p>
      </PaperReadBox>
      <button type="button">Accept document</button>
    </div>,
  )
}

// The scroll lock puts the page back where it was when the window closes, and jsdom has no scrollTo.
beforeEach(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
})

describe('PaperReadBox: the paper over the whole window (v2.9279)', () => {
  it('draws the paper in its box with Full screen over it, and no window yet', () => {
    mount()
    expect(screen.getByRole('button', { name: 'Full screen' })).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Back to signing' })).toBeNull()
    expect(screen.getByTestId('paper-paper').style.maxHeight).toBe('420px')
  })

  it('draws Full screen as the icon alone in the box\'s corner, on no row of its own (finding 1046)', () => {
    mount()
    const press = screen.getByRole('button', { name: 'Full screen' })
    // The icon alone: no words drawn, and the name is kept for a screen reader and a pointer.
    expect(press.textContent).toBe('')
    expect(press.getAttribute('aria-label')).toBe('Full screen')
    expect(press.getAttribute('title')).toBe('Full screen')
    expect(press.querySelector('svg')).not.toBeNull()
    // Over the box's top right corner, a fingertip's square, so it takes no room of its own over the box.
    expect([press.style.position, press.style.top, press.style.right]).toEqual(['absolute', '0px', '0px'])
    expect([press.style.width, press.style.height]).toEqual(['44px', '44px'])
    const wrap = screen.getByTestId('paper')
    expect(wrap.style.position).toBe('relative')
    // Nothing stands between the wrap's top and the paper's box but the floating press.
    expect(Array.from(wrap.children)).toEqual([press, screen.getByTestId('paper-window')])
    // The icon stands on a surface of its own, from the theme.
    expect((press.firstElementChild as HTMLElement).style.background).toBe('var(--surface)')
    // The words keep room for it at their top right, and give the room back in the full window.
    const room = screen.getByTestId('paper-open-room')
    expect(room.style.float).toBe('right')
    expect(screen.getByTestId('paper-paper').firstElementChild).toBe(room)
    fireEvent.click(press)
    expect(screen.queryByTestId('paper-open-room')).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Back to signing' })).toHaveLength(2)
  })

  it('Full screen opens the same paper over the whole window, named for the paper', () => {
    mount()
    const words = screen.getByTestId('words')
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
    const win = screen.getByRole('dialog', { name: 'ZZ Test Agreement, full screen' })
    expect(win.style.position).toBe('fixed')
    expect(win.getAttribute('aria-modal')).toBe('true')
    // The same words, never a second copy: what is read in the window is the paper that is signed.
    expect(screen.getAllByTestId('words')).toHaveLength(1)
    expect(screen.getByTestId('words')).toBe(words)
    expect(win.contains(words)).toBe(true)
    // The window's top keeps clear of a phone's status bar, and its head stands over the box that scrolls.
    expect(win.style.paddingTop).toBe('var(--app-top-chrome, 0px)')
    expect(screen.getByTestId('paper-paper').style.overflow).toBe('auto')
    // A press at the head and one at the foot, and the cursor on the head's.
    expect(screen.getAllByRole('button', { name: 'Back to signing' })).toHaveLength(2)
    expect(document.activeElement).toBe(screen.getByTestId('paper-back'))
  })

  it('Back to signing closes it, from the head and from the foot, and the cursor returns to Full screen', () => {
    mount()
    for (const press of ['paper-back', 'paper-back-foot']) {
      fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
      fireEvent.click(screen.getByTestId(press))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.getByTestId('paper-paper').style.position).toBe('')
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Full screen' }))
    }
  })

  it('Escape closes it', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByTestId('words')).toBeTruthy()
  })

  it('Tab stays inside the window while it is open', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
    const head = screen.getByTestId('paper-back')
    const foot = screen.getByTestId('paper-back-foot')
    foot.focus()
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(head)
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(foot)
  })

  it("keeps the reader's place going in and coming back", () => {
    mount()
    const box = screen.getByTestId('paper-paper')
    // The box is 420 tall over 1,420 of words. The window is 900 tall, and wider, so the same words run 1,700.
    const isFull = () => document.querySelector('[data-paper-full]') !== null
    let top = 250
    Object.defineProperty(box, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = v } })
    Object.defineProperty(box, 'scrollHeight', { configurable: true, get: () => (isFull() ? 1700 : 1420) })
    Object.defineProperty(box, 'clientHeight', { configurable: true, get: () => (isFull() ? 900 : 420) })
    // A quarter of the way down the box is a quarter of the way down the window.
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
    expect(screen.getByTestId('paper-paper')).toBe(box)
    expect(top).toBe(200)
    // Read on to half way in the window, and come back half way down the box.
    top = 400
    fireEvent.click(screen.getByTestId('paper-back'))
    expect(top).toBe(500)
  })

  it('reads in Spanish for a paper read in Spanish', () => {
    mount('es')
    fireEvent.click(screen.getByRole('button', { name: 'Pantalla completa' }))
    expect(screen.getByRole('dialog', { name: 'ZZ Test Agreement, pantalla completa' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Volver a firmar' })).toHaveLength(2)
  })
})
