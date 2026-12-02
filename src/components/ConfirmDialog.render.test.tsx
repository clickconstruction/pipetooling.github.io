// @vitest-environment jsdom
/**
 * The older confirm component (v2.8429): its plain window's two presses stand 44 px tall at a
 * phone's width and keep the desk look at a desk, the size the shared confirm took in v2.8397
 * (`confirmPressSize`). The `keep` window's three presses keep their own 44 px at both widths.
 *
 * `details` (v2.9205): content a caller hands in is drawn under the body and over the presses. A window that hands
 * in none draws what it always drew, piece for piece.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import ConfirmDialog from './ConfirmDialog'

/** A matchMedia that answers the phone query `(max-width: 640px)` as `narrow` says. */
function stubWidth(narrow: boolean) {
  const mq = (query: string) => ({ matches: narrow && query.includes('max-width: 640px'), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false })
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: mq })
}

const noop = () => undefined

function plain() {
  render(<ConfirmDialog title="Remove this row?" body="It leaves the list." confirmLabel="Remove the row" onConfirm={noop} onCancel={noop} />)
}

function withKeep() {
  render(
    <ConfirmDialog
      title="Leave this page?"
      body="The row has words nobody saved."
      confirmLabel="Leave without saving"
      keep={{ label: 'Save and leave', onPress: noop }}
      onConfirm={noop}
      onCancel={noop}
    />,
  )
}

afterEach(() => {
  cleanup()
})

describe('ConfirmDialog · the plain window', () => {
  it('stands its two presses 44 px tall at a phone width, so a thumb lands on them', () => {
    stubWidth(true)
    plain()
    for (const name of ['Cancel', 'Remove the row']) {
      const press = screen.getByRole('button', { name })
      expect(press.style.minHeight).toBe('44px')
      expect(press.style.boxSizing).toBe('border-box')
      expect(press.style.padding).toBe('0.5rem 1rem')
    }
  })

  it('keeps the desk look at a desk width: the same padding and no floor', () => {
    stubWidth(false)
    plain()
    for (const name of ['Cancel', 'Remove the row']) {
      const press = screen.getByRole('button', { name })
      expect(press.style.minHeight).toBe('')
      expect(press.style.boxSizing).toBe('')
      expect(press.style.padding).toBe('0.5rem 1rem')
    }
  })

  it('keeps its colours, its words and its order at both widths', () => {
    for (const narrow of [true, false]) {
      stubWidth(narrow)
      plain()
      expect(screen.getAllByRole('button').map((press) => press.textContent)).toEqual(['Cancel', 'Remove the row'])
      const cancel = screen.getByRole('button', { name: 'Cancel' })
      const act = screen.getByRole('button', { name: 'Remove the row' })
      expect(cancel.style.background).toBe('var(--surface)')
      expect(act.style.background).toBe('rgb(220, 38, 38)')
      expect(act.style.color).toBe('white')
      cleanup()
    }
  })
})

describe('ConfirmDialog · the keep window', () => {
  it('keeps all three presses 44 px tall and stacked, at a phone width and at a desk', () => {
    for (const narrow of [true, false]) {
      stubWidth(narrow)
      withKeep()
      const order: Record<string, string> = { 'Save and leave': '1', 'Leave without saving': '2', Cancel: '3' }
      for (const name of Object.keys(order)) {
        const press = screen.getByRole('button', { name })
        expect(press.style.minHeight).toBe('44px')
        expect(press.style.padding).toBe('0.5rem 1rem')
        expect(press.style.order).toBe(order[name])
      }
      expect(screen.getByRole('button', { name: 'Cancel' }).parentElement!.style.flexDirection).toBe('column')
      cleanup()
    }
  })
})

describe('ConfirmDialog · details under the body', () => {
  /** The window's own pieces, in order, by tag. */
  const pieces = () => [...screen.getByRole('alertdialog').firstElementChild!.children].map((el) => el.tagName)

  it('a window with no details draws its title, its body and its presses and nothing more', () => {
    stubWidth(false)
    plain()
    expect(pieces()).toEqual(['H3', 'P', 'DIV'])
    expect(document.querySelector('[data-confirm-details]')).toBeNull()
    const drawn = screen.getByRole('alertdialog').outerHTML
    cleanup()
    // Nothing handed in, in every way a caller can hand in nothing, is the same window to the letter.
    for (const nothing of [undefined, null, false, '']) {
      render(<ConfirmDialog title="Remove this row?" body="It leaves the list." details={nothing} confirmLabel="Remove the row" onConfirm={noop} onCancel={noop} />)
      expect(screen.getByRole('alertdialog').outerHTML.replace(/id="[^"]*"|aria-labelledby="[^"]*"/g, '')).toBe(drawn.replace(/id="[^"]*"|aria-labelledby="[^"]*"/g, ''))
      cleanup()
    }
  })

  it('details are drawn once, between the body and the presses', () => {
    stubWidth(false)
    render(
      <ConfirmDialog
        title="Remove this row?"
        body="It leaves the list."
        details={
          <ul aria-label="What goes with it">
            <li>A made-up line</li>
          </ul>
        }
        confirmLabel="Remove the row"
        onConfirm={noop}
        onCancel={noop}
      />,
    )
    expect(pieces()).toEqual(['H3', 'P', 'DIV', 'DIV'])
    const window = screen.getByRole('alertdialog').firstElementChild!
    expect(window.children[2]!.hasAttribute('data-confirm-details')).toBe(true)
    expect(screen.getByRole('list', { name: 'What goes with it' }).textContent).toBe('A made-up line')
    // The presses are the ones the window always had, in their order, and the safe one still opens with the cursor.
    expect(screen.getAllByRole('button').map((press) => press.textContent)).toEqual(['Cancel', 'Remove the row'])
    expect(document.activeElement?.textContent).toBe('Cancel')
  })

  it('the keep window takes details the same way, over its three presses', () => {
    stubWidth(false)
    render(<ConfirmDialog title="Leave this page?" details={<p>A made-up line</p>} confirmLabel="Leave without saving" keep={{ label: 'Save and leave', onPress: noop }} onConfirm={noop} onCancel={noop} />)
    expect(pieces()).toEqual(['H3', 'DIV', 'DIV'])
    expect(screen.getAllByRole('button')).toHaveLength(3)
  })
})
