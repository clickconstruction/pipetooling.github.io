// @vitest-environment jsdom
/**
 * The modal shell's dismissal (v2.3723): a press that begins on a control inside the panel and
 * ends over the backdrop — the panel reflowed under the pointer, as the filing sheet does when
 * its link field commits on blur — is not a request to close. Only a press that began on the
 * backdrop is.
 *
 * The full-screen toggle (v2.4045): given a `fullScreenKey`, the title bar carries a button that
 * flips the panel between its window and the whole screen, names the other state, and remembers
 * the choice per key; without the key there is no button.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import ResponsiveModalShell from './ResponsiveModalShell'
import { setTellTheDevListening } from '../lib/tellTheDev/openBox'
import { modalFullScreenStorageKey } from '../lib/modalFullScreen'

// The wrench reads whether an answer waits; nothing waits here.
vi.mock('../hooks/useUnreadDevAnswers', () => ({ useUnreadDevAnswers: () => 0 }))

beforeEach(() => {
  setTellTheDevListening(false)
  // jsdom has no matchMedia; the shell asks it whether this is a phone (≤640px). Desktop here.
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }))
  window.localStorage.clear()
})

describe('ResponsiveModalShell', () => {
  it('starts its own lines when drawn inside a row that does not wrap (v2.6464)', () => {
    // The job window's Customer Contract row keeps its value on one line, and the Contract window is drawn inside it.
    render(
      <span style={{ whiteSpace: 'nowrap' }}>
        <ResponsiveModalShell title="Warranty · J1088" onRequestClose={() => undefined}>
          <p>The labor is warranted for one year from the day the work is finished.</p>
        </ResponsiveModalShell>
      </span>,
    )
    expect(screen.getByRole('dialog').style.whiteSpace).toBe('normal')
  })

  it('closes on a click that began on the backdrop, and ignores one that began inside the panel', () => {
    const onClose = vi.fn()
    render(
      <ResponsiveModalShell title="File a signed contract" onRequestClose={onClose}>
        <button type="button">Record as signed</button>
      </ResponsiveModalShell>,
    )
    const overlay = screen.getByRole('dialog')
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Record as signed' }))
    fireEvent.click(overlay)
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.mouseDown(overlay)
    fireEvent.click(overlay)
    expect(onClose).toHaveBeenCalledTimes(1)
    // An Escape a window inside already took (its handler called preventDefault) is not a request to close (#140 PR 6).
    const closes = onClose.mock.calls.length
    const taken = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    taken.preventDefault()
    window.dispatchEvent(taken)
    expect(onClose).toHaveBeenCalledTimes(closes)
    // Escape still closes.
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
    // No key, no toggle.
    expect(screen.queryByTestId('modal-full-screen-toggle')).toBeNull()
  })

  it('the full-screen toggle flips the panel, names the other state, hands children the state, and remembers the choice (v2.4045)', () => {
    const onClose = vi.fn()
    const { unmount } = render(
      <ResponsiveModalShell title="Contract sweep" onRequestClose={onClose} fullScreenKey="contract-sweep" maxWidthDesktop={1100}>
        {({ fullScreen }) => <div data-testid="body">{fullScreen ? 'three columns' : 'two columns'}</div>}
      </ResponsiveModalShell>,
    )
    const panel = screen.getByRole('dialog').firstElementChild as HTMLElement
    expect(panel.className).toBe('respModalPanel')
    expect(panel.style.width).toBe('min(1100px, 100%)')
    expect(screen.getByTestId('body').textContent).toBe('two columns')

    const toggle = screen.getByRole('button', { name: 'Full screen' })
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(toggle)
    expect(panel.className).toBe('respModalPanel respModalPanelFull')
    expect(panel.style.width).toBe('100%')
    expect(screen.getByTestId('body').textContent).toBe('three columns')
    expect(screen.getByRole('button', { name: 'Back to a window' }).getAttribute('aria-pressed')).toBe('true')
    expect(window.localStorage.getItem(modalFullScreenStorageKey('contract-sweep'))).toBe('1')
    // Escape closes — it does not leave full screen.
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(panel.className).toBe('respModalPanel respModalPanelFull')

    // Opened again, it comes back the way it was left.
    unmount()
    render(
      <ResponsiveModalShell title="Contract sweep" onRequestClose={onClose} fullScreenKey="contract-sweep">
        <div>again</div>
      </ResponsiveModalShell>,
    )
    expect(screen.getByRole('button', { name: 'Back to a window' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to a window' }))
    expect(window.localStorage.getItem(modalFullScreenStorageKey('contract-sweep'))).toBeNull()
    expect(screen.getByRole('button', { name: 'Full screen' })).toBeTruthy()
  })
})

/**
 * The head's Tell the dev wrench (punch list #380, finding 466). On a phone every window of this shell carries it
 * beside the ×. It stood 29 by 40 at 375 px. It is a thumb's square now, and its margins give back what it grew by,
 * so the title keeps its room and the head its height.
 */
describe('ResponsiveModalShell: the head’s wrench on a phone', () => {
  const asPhone = () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({ matches: query === '(max-width: 640px)', media: query, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }))
  }
  const draw = () =>
    render(
      <ResponsiveModalShell title="Build a paper from settings" onRequestClose={() => undefined}>
        <p>Made-up words.</p>
      </ResponsiveModalShell>,
    )

  it('is a thumb’s square, drawn level with the ×, and takes no more of the title’s room than it did', () => {
    asPhone()
    setTellTheDevListening(true)
    draw()
    const wrench = screen.getByRole('button', { name: 'Tell the dev' })
    expect(wrench.style.minWidth).toBe('44px')
    expect(wrench.style.minHeight).toBe('44px')
    expect(wrench.style.justifyContent).toBe('center')
    // The ×'s own lift, and 7.5 px back at each side: 44 less the 29 it was drawn at, halved.
    expect(wrench.style.margin).toBe('-0.5rem -7.5px 0px')
    expect(screen.getByRole('button', { name: 'Close' }).style.minHeight).toBe('44px')
  })

  it('is not drawn at a desk, or while no box is there to answer', () => {
    setTellTheDevListening(true)
    draw()
    expect(screen.queryByRole('button', { name: 'Tell the dev' })).toBeNull()
    setTellTheDevListening(false)
    asPhone()
    draw()
    expect(screen.queryByRole('button', { name: 'Tell the dev' })).toBeNull()
  })

  it('one Escape closes one window: only the shell opened last answers the key (finding 1108)', () => {
    const closeUnder = vi.fn()
    const closeOver = vi.fn()
    function Stack({ over }: { over: boolean }) {
      return (
        <ResponsiveModalShell title="Job photos" onRequestClose={closeUnder}>
          <div>the grid</div>
          {over ? (
            <ResponsiveModalShell title="A photo" onRequestClose={closeOver}>
              <div>the photo</div>
            </ResponsiveModalShell>
          ) : null}
        </ResponsiveModalShell>
      )
    }
    const { rerender, unmount } = render(<Stack over={false} />)
    // A photo is opened over the window, as a tile's press opens the viewer.
    rerender(<Stack over />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(closeOver).toHaveBeenCalledTimes(1)
    expect(closeUnder).not.toHaveBeenCalled()
    // The photo closes. The next Escape is the window's own.
    rerender(<Stack over={false} />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(closeOver).toHaveBeenCalledTimes(1)
    expect(closeUnder).toHaveBeenCalledTimes(1)
    unmount()
  })
})
