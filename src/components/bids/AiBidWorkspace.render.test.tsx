// @vitest-environment jsdom
/**
 * The open bid in AI mode (punch list #517, PR 4): Escape from an empty area, one way back, and the room
 * the styles leave at a phone's edges and over the Tell the dev button.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { useEffect, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'react-dom'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'

vi.mock('./AiBidPlans', () => ({ AiBidPlans: () => null }))

import { AiBidWorkspace } from './AiBidWorkspace'

const PLANS = { shellBidId: null, canWrite: false, userId: null, shadowSealed: null, fixturesReady: false, addPlans: () => {} }
const BID = { id: 'b1', project_name: 'Harbor View', bid_number: '101' } as BidWithBuilder

function open(children: React.ReactNode = null) {
  const close = vi.fn()
  render(
    <>
      <AiBidWorkspace bid={BID} role="dev" view="counts" close={close} change={vi.fn()} saving={false} plans={PLANS}>
        <p>An empty area</p>
        <input aria-label="Fixture" />
      </AiBidWorkspace>
      {children}
    </>,
  )
  return close
}
/** What a press on an empty area does in a browser: nothing holds the focus, so the body has it. */
function pressEmptyArea() {
  act(() => (document.activeElement as HTMLElement | null)?.blur())
  expect(document.activeElement).toBe(document.body)
}
const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
afterEach(cleanup)

describe('AI mode · Escape on the open bid', () => {
  it('closes the bid from Back to board, and after a press on an empty area', () => {
    const close = open()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Back to board' }))
    escape()
    expect(close).toHaveBeenCalledTimes(1)
    pressEmptyArea()
    escape()
    expect(close).toHaveBeenCalledTimes(2)
  })

  it('goes to Back to board first when words were just typed', () => {
    const close = open()
    const field = screen.getByRole('textbox', { name: 'Fixture' })
    field.focus()
    fireEvent.input(field, { target: { value: 'Water closet' } })
    pressEmptyArea()
    escape()
    expect(close).not.toHaveBeenCalled()
    expect((field as HTMLInputElement).value).toBe('Water closet')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Back to board' }))
    escape()
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('leaves the key to a window in front that listens on itself alone', () => {
    const close = open(<div role="dialog" aria-label="A window" />)
    pressEmptyArea()
    escape()
    expect(close).not.toHaveBeenCalled()
  })

  it('does not wait for a window in a tab that is hidden', () => {
    const close = open(<div role="dialog" aria-label="A window" />)
    // jsdom draws nothing, so the browser's own answer is given here.
    const hidden = screen.getByRole('dialog', { name: 'A window' }) as HTMLElement & { checkVisibility: (o?: { visibilityProperty?: boolean }) => boolean }
    // The board under the open bid is `visibility: hidden`, which a browser calls visible unless it is asked.
    hidden.checkVisibility = (o) => !o?.visibilityProperty
    pressEmptyArea()
    escape()
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('closes a window over the bid first, then the bid on the next press', () => {
    // A window that closes at once on the same key, from a listener that stands before the workspace's:
    // the page drew again while it was open, so the workspace listens anew, and closing it draws no page.
    function Over({ shut }: { shut: () => void }) {
      const top = useModalStackEntry()
      useEffect(() => {
        const key = (e: KeyboardEvent) => {
          if (e.key === 'Escape' && top()) flushSync(shut)
        }
        window.addEventListener('keydown', key)
        return () => window.removeEventListener('keydown', key)
      }, [top, shut])
      return <div data-testid="over" />
    }
    function WithWindow() {
      const [over, setOver] = useState(false)
      const [shut] = useState(() => () => setOver(false))
      return over ? <Over shut={shut} /> : <button type="button" onClick={() => setOver(true)}>Open a window</button>
    }
    const close = vi.fn()
    const page = () => (
      <>
        <WithWindow />
        <AiBidWorkspace bid={BID} role="dev" view="counts" close={() => close()} change={vi.fn()} saving={false} plans={PLANS}>
          <p>An empty area</p>
        </AiBidWorkspace>
      </>
    )
    const { rerender } = render(page())
    fireEvent.click(screen.getByRole('button', { name: 'Open a window' }))
    rerender(page())
    pressEmptyArea()
    escape()
    expect(screen.queryByTestId('over')).toBeNull()
    expect(close).not.toHaveBeenCalled()
    escape()
    expect(close).toHaveBeenCalledTimes(1)
  })
})

describe('AI mode · the open bid is tidy', () => {
  it('has one way back', () => {
    open()
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Back to board'])
  })

  const css = (file: string) => readFileSync(resolve(__dirname, file), 'utf8')

  it('gives a phone’s card the two gutters its margin takes back', () => {
    expect(css('aiBoard.css')).toMatch(
      /@media \(max-width: 640px\) \{\s*\.aiTabBody \{\s*padding-inline: calc\(var\(--app-main-pad\) \+ var\(--page-wrap-pad\)\);/,
    )
  })

  it('leaves the Tell the dev button its room under a tab, the sheet index and the drawing', () => {
    expect(css('aiBoard.css').match(/\.aiTabBody \{[^}]*--tell-the-dev-reach/g)).toHaveLength(2)
    expect(css('aiPlans.css')).toMatch(/\.planIndex \{[^}]*--tell-the-dev-reach/)
    expect(css('aiPlans.css')).toMatch(/\.pdfViewport \{[^}]*--tell-the-dev-reach/)
  })

  it('keeps the plan links together', () => {
    expect(css('aiPlans.css')).not.toContain('margin-left: auto')
  })
})
