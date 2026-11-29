// @vitest-environment jsdom
/**
 * The frame of the three task windows on a phone with the keyboard up (punch list #331's walk).
 *
 * An iPhone slides the page under a field that sits where the keyboard will be. The card was pinned to the top of
 * the page, so it left the top of the screen with the field in it. It now follows the part of the page that shows.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { TaskWindowClose, TaskWindowShell } from './TaskWindowShell'
import { isPhoneSheetOpen, isPhoneWindowOpen, resetPhoneSheetOpenForTests, updatePillStands } from '../../../lib/phoneSheetOpen'

type Listener = () => void

function installViewport(height: number) {
  const heard = { resize: new Set<Listener>(), scroll: new Set<Listener>() }
  const of = (type: string) => (type === 'resize' || type === 'scroll' ? heard[type] : undefined)
  const vv = {
    height,
    offsetTop: 0,
    addEventListener: (type: string, fn: Listener) => of(type)?.add(fn),
    removeEventListener: (type: string, fn: Listener) => of(type)?.delete(fn),
  }
  Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
  return {
    /** The keyboard comes up: the room shrinks, and the page slides if the field was under it. */
    keyboard(room: number, slide: number) {
      vv.height = room
      vv.offsetTop = slide
      act(() => {
        for (const fn of [...heard.resize, ...heard.scroll]) fn()
      })
    },
  }
}

/** jsdom lays nothing out, so the two boxes the frame measures are given their places by hand. */
function place(el: Element, top: number, bottom: number) {
  el.getBoundingClientRect = () => ({ top, bottom, left: 0, right: 300, width: 300, height: bottom - top, x: 0, y: top, toJSON: () => ({}) })
}

function shell(phone: boolean) {
  return render(
    <TaskWindowShell titleId="t" title="New task" headActions={<button type="button">×</button>} bar={<button type="button">Send to Theo</button>} phone={phone} zIndex={10} cardTestId="card">
      <textarea aria-label="The task" />
      <textarea aria-label="Done when" />
    </TaskWindowShell>,
  )
}

afterEach(() => {
  cleanup()
  Object.defineProperty(window, 'visualViewport', { value: undefined, configurable: true })
})

describe('TaskWindowShell on a phone', () => {
  it('fills the screen from the top while no keyboard is up', () => {
    installViewport(740)
    shell(true)
    const card = screen.getByTestId('card')
    expect(card.style.marginTop).toBe('0px')
    expect(card.style.maxHeight).toContain('740px')
  })

  it('shrinks to the room the keyboard leaves', () => {
    const vv = installViewport(740)
    shell(true)
    vv.keyboard(377, 0)
    const card = screen.getByTestId('card')
    expect(card.style.marginTop).toBe('0px')
    expect(card.style.maxHeight).toContain('377px')
  })

  it('follows the page when the keyboard slides it, so the head and the bar stay on screen', () => {
    const vv = installViewport(740)
    shell(true)
    vv.keyboard(377, 253)
    const card = screen.getByTestId('card')
    expect(card.style.marginTop).toBe('253px')
    expect(card.style.maxHeight).toContain('377px')
    vv.keyboard(740, 0)
    expect(card.style.marginTop).toBe('0px')
  })

  it('brings the field that has the keyboard back into the form when the card shrinks over it', () => {
    const vv = installViewport(740)
    shell(true)
    const form = screen.getByTestId('new-task-form')
    const field = screen.getByLabelText('Done when')
    // After the keyboard: the form shows 100 to 300, and the field sits under the bar at 320 to 400.
    place(form, 100, 300)
    place(field, 320, 400)
    field.focus()
    vv.keyboard(377, 253)
    expect(form.scrollTop).toBe(108)
  })

  it('brings a search box to the top of the form, so the names it finds are not under the bar (punch list #348)', () => {
    const vv = installViewport(740)
    render(
      <TaskWindowShell titleId="t" title="New task" headActions={null} bar={<button type="button">Send</button>} phone zIndex={10} cardTestId="card">
        <div data-keyboard-reveal="top">
          <input aria-label="Search people" />
        </div>
      </TaskWindowShell>,
    )
    const form = screen.getByTestId('new-task-form')
    const field = screen.getByLabelText('Search people')
    // The box already shows, low in the form. It still goes to the top.
    place(form, 100, 300)
    place(field, 230, 274)
    field.focus()
    vv.keyboard(377, 0)
    expect(form.scrollTop).toBe(122)
  })

  it('leaves the form alone when the field with the keyboard already shows', () => {
    const vv = installViewport(740)
    shell(true)
    const form = screen.getByTestId('new-task-form')
    const field = screen.getByLabelText('The task')
    place(form, 100, 300)
    place(field, 110, 190)
    field.focus()
    vv.keyboard(377, 0)
    expect(form.scrollTop).toBe(0)
  })

  it('stands where it did in a browser that cannot say what shows', () => {
    shell(true)
    const card = screen.getByTestId('card')
    expect(card.style.marginTop).toBe('0px')
    expect(card.style.maxHeight).toBe('100%')
  })
})

describe('TaskWindowShell at a desk', () => {
  it('is centered and does not follow the keyboard', () => {
    const vv = installViewport(740)
    shell(false)
    vv.keyboard(377, 253)
    const card = screen.getByTestId('card')
    expect(card.style.marginTop).toBe('')
    expect(card.style.maxWidth).toBe('480px')
  })
})

describe('the task window and the app’s new version pill (finding 348)', () => {
  const shell = (phone: boolean) => (
    <TaskWindowShell titleId="t" title="New task" headActions={<button type="button">Close</button>} bar={<button type="button">Tell me</button>} phone={phone} zIndex={10}>
      <input aria-label="What needs doing" />
    </TaskWindowShell>
  )
  afterEach(() => resetPhoneSheetOpenForTests())

  const stands = () => updatePillStands({ sheetOpen: isPhoneSheetOpen(), windowOpen: isPhoneWindowOpen() })

  it('on a phone the window marks the store as a window that fills the screen, so the pill waits, and unmarks it when it closes (finding 351)', () => {
    expect(isPhoneWindowOpen()).toBe(false)
    const w = render(shell(true))
    expect(screen.getByRole('button', { name: 'Tell me' })).toBeTruthy()
    expect(isPhoneWindowOpen()).toBe(true)
    // Not a sheet: the window docks to the top, so the pill has no free band there. It stood on the title row and the ×.
    expect(isPhoneSheetOpen()).toBe(false)
    expect(stands()).toBe('wait')
    w.unmount()
    expect(isPhoneWindowOpen()).toBe(false)
    expect(stands()).toBe('bottom')
  })

  it('at a desk the window marks nothing, and the pill stays at the foot', () => {
    const w = render(shell(false))
    expect(isPhoneWindowOpen()).toBe(false)
    expect(stands()).toBe('bottom')
    w.unmount()
    expect(isPhoneWindowOpen()).toBe(false)
  })

  it('a window that turns from a desk to a phone marks the store then, and two windows count as open until both close', () => {
    const one = render(shell(false))
    expect(isPhoneWindowOpen()).toBe(false)
    one.rerender(shell(true))
    expect(isPhoneWindowOpen()).toBe(true)
    const two = render(shell(true))
    one.unmount()
    expect(isPhoneWindowOpen()).toBe(true)
    two.unmount()
    expect(isPhoneWindowOpen()).toBe(false)
  })
})

/** The × the three task windows share (finding 481): 23 by 32 at 375 px, a thumb's square on a phone now. */
describe('TaskWindowClose', () => {
  const real = window.matchMedia
  const standAs = (phone: boolean) => {
    window.matchMedia = ((q: string) => ({ matches: phone && q === '(max-width: 640px)', media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia
  }
  afterEach(() => {
    cleanup()
    window.matchMedia = real
  })

  it('on a phone it is 44 by 44, and its margins give back what it grew by', () => {
    standAs(true)
    render(<TaskWindowClose onClose={() => {}} />)
    const close = screen.getByRole('button', { name: 'Close' })
    expect(close.style.minHeight).toBe('44px')
    expect(close.style.minWidth).toBe('44px')
    expect(close.style.marginTop).toBe('-6px')
    expect(close.style.marginRight).toBe('-10.5px')
    expect(close.style.marginLeft).toBe('-8px')
  })

  it('at a desk it is as it was', () => {
    standAs(false)
    render(<TaskWindowClose onClose={() => {}} />)
    const close = screen.getByRole('button', { name: 'Close' })
    expect(close.style.minHeight).toBe('')
    expect(close.style.marginRight).toBe('')
  })
})
