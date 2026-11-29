// @vitest-environment jsdom
/**
 * People → HR, a file opened by its address (findings 497 and 503). A cold load of `?tab=hr&person=<id>` opened the
 * file about 1,200 px down an unscrolled page, under the whole queue: a press on a name folds the queue, and a link
 * did not. An id that matched no one was dropped from the address, and the one line that said so was held as state,
 * so it was gone if the tab drew again. An id that was a person's login, which the dev seat's `find_person` answers,
 * opened nothing.
 *
 * jsdom never scrolls, so the call is spied on. Every person is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import PeopleHrTab from './PeopleHrTab'
import { renderWithProviders } from '../../test/renderSmokeMocks'

const PEOPLE = vi.hoisted(() => [
  { id: 'p-marcus', name: 'Marcus Reed', kind: 'helper', archived_at: null, start_date: '2025-03-11', account_user_id: 'u-marcus' },
  { id: 'p-danny', name: 'Danny Ortiz', kind: 'helper', archived_at: null, start_date: null, account_user_id: null },
])
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('../../lib/supabase', () => {
  function makeBuilder(rows: unknown[]): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'order', 'range', 'limit']) builder[m] = () => builder
    builder.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(f, r)
    return builder
  }
  return { supabase: { from: (table: string) => makeBuilder(table === 'people' ? PEOPLE : []) } }
})
// The queue, the kept plans and the file are stood in for: the landing is the tab's own doing.
/** A thing to do from a layout effect of the tab's own draw, which runs before that draw's effects (finding 546). */
const atDraw = vi.hoisted(() => ({ run: null as null | (() => void) }))
vi.mock('./HrPendingReportsSection', async () => {
  const { useLayoutEffect } = await import('react')
  return {
    HrPendingReportsSection: ({ collapsed }: { collapsed?: boolean }) => {
      // The queue is a child of the tab, so this runs on each of the tab's draws.
      useLayoutEffect(() => atDraw.run?.())
      return <output data-testid="queue">{collapsed ? 'folded' : 'open'}</output>
    },
  }
})
vi.mock('./HrKeptPlansSection', () => ({ HrKeptPlansSection: () => null }))
vi.mock('./personFile/PersonFilePanel', () => ({
  HR_ENTRY_SOURCES: [],
  PersonFilePanel: ({ personName }: { personName: string }) => <div data-testid="file">{personName}</div>,
}))

/** Draws the address, so a test can read what the tab wrote to it. */
function AddressProbe() {
  const { search } = useLocation()
  return <output data-testid="address">{search}</output>
}
const open = (route: string) => renderWithProviders(<><PeopleHrTab /><AddressProbe /></>, { route })
const settle = () => new Promise((r) => setTimeout(r, 30))

/** What was brought into view, by its words. */
const broughtUp: string[] = []
beforeEach(() => {
  broughtUp.length = 0
  Element.prototype.scrollIntoView = function (this: Element) {
    broughtUp.push(this.textContent ?? '')
  }
})
afterEach(() => {
  cleanup()
  atDraw.run = null
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
})

describe('People → HR, a file opened by its address (finding 497)', () => {
  it('a cold load folds the queue, and brings the file’s name into view and focuses it, once', async () => {
    open('/people?tab=hr&person=p-marcus')
    const name = await screen.findByRole('heading', { name: 'Marcus Reed' })
    await waitFor(() => expect(broughtUp).toEqual(['Marcus Reed']))
    expect(document.activeElement).toBe(name)
    expect(screen.getByTestId('queue').textContent).toBe('folded')
    await settle()
    expect(broughtUp).toEqual(['Marcus Reed'])
    expect(screen.getByTestId('address').textContent).toBe('?tab=hr&person=p-marcus')
  })

  it('a press on a name is unchanged: nothing is brought into view and the focus stays on the press', async () => {
    open('/people?tab=hr')
    const danny = (await screen.findAllByRole('button', { name: /Danny Ortiz/ }))[0]!
    danny.focus()
    fireEvent.click(danny)
    await screen.findByRole('heading', { name: 'Danny Ortiz' })
    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe('?tab=hr&person=p-danny'))
    await settle()
    expect(broughtUp).toEqual([])
    expect(document.activeElement).toBe(danny)
    expect(screen.getByTestId('queue').textContent).toBe('folded')
  })

  it('a press made on the list’s first draw, before that draw’s effects run, is still a press (finding 546)', async () => {
    // The case above failed some of the time in the merge queue: *expected [ 'Danny Ortiz' ] to deeply equal []*.
    // A press that lands after the list is drawn and before the effects of that draw have run was treated as a link
    // landing: the look at the address that follows the draw cleared the press's mark. Here the press is made from a
    // layout effect of that same draw, which runs before its effects, every time.
    let pressed = false
    atDraw.run = () => {
      if (pressed) return
      const danny = [...document.querySelectorAll('button')].find((b) => /Danny Ortiz/.test(b.textContent ?? ''))
      if (!danny) return
      pressed = true
      danny.click()
    }
    open('/people?tab=hr')
    await screen.findByRole('heading', { name: 'Danny Ortiz' })
    expect(pressed).toBe(true)
    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe('?tab=hr&person=p-danny'))
    await settle()
    expect(broughtUp).toEqual([])
    expect(screen.getByTestId('queue').textContent).toBe('folded')
  })

  it('a press on another name after a link lands brings nothing into view', async () => {
    open('/people?tab=hr&person=p-marcus')
    await waitFor(() => expect(broughtUp).toEqual(['Marcus Reed']))
    fireEvent.click((await screen.findAllByRole('button', { name: /Danny Ortiz/ }))[0]!)
    await screen.findByRole('heading', { name: 'Danny Ortiz' })
    await settle()
    expect(broughtUp).toEqual(['Marcus Reed'])
  })
})

describe('People → HR, a link that names no one, or a login (finding 503)', () => {
  const LINE = 'No one you can see matches that link. Pick a person from the list.'

  it('says so in one line, brought into view and focused, with the list still there', async () => {
    open('/people?tab=hr&person=p-nobody')
    const line = await screen.findByText(LINE)
    await waitFor(() => expect(broughtUp).toEqual([LINE]))
    expect(document.activeElement).toBe(line)
    expect(screen.getByText(/Pick a person to open their file/)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /Marcus Reed/ }).length).toBeGreaterThan(0)
    // The queue stays open: no file was opened.
    expect(screen.getByTestId('queue').textContent).toBe('open')
  })

  it('the line stands above the queue, so the queue drawing in cannot push it off the screen (finding 538)', async () => {
    // Read live on v2.8904: the line was focused, and stood 946 px down an 800 px screen under the open queue.
    open('/people?tab=hr&person=p-nobody')
    const line = await screen.findByText(LINE)
    const queue = screen.getByTestId('queue')
    expect(line.compareDocumentPosition(queue) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // And above the pick line and the list, which follow the queue.
    expect(queue.compareDocumentPosition(screen.getByText(/Pick a person to open their file/)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('the line is still there when the tab draws again at the address it left', async () => {
    open('/people?tab=hr&person=p-nobody')
    await screen.findByText(LINE)
    await settle()
    const left = screen.getByTestId('address').textContent ?? ''
    expect(left).toBe('?tab=hr&person=p-nobody')
    // The tab is taken down and drawn again, as a page that mounts it twice does.
    cleanup()
    open(`/people${left}`)
    expect(await screen.findByText(LINE)).toBeTruthy()
  })

  it('a press on a name clears the line and writes that person to the address', async () => {
    open('/people?tab=hr&person=p-nobody')
    await screen.findByText(LINE)
    fireEvent.click(screen.getAllByRole('button', { name: /Danny Ortiz/ })[0]!)
    await screen.findByRole('heading', { name: 'Danny Ortiz' })
    expect(screen.queryByText(LINE)).toBeNull()
    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe('?tab=hr&person=p-danny'))
  })

  it('an id that is a person’s login opens that person’s file, and the address takes the person’s own id', async () => {
    open('/people?tab=hr&person=u-marcus')
    await screen.findByRole('heading', { name: 'Marcus Reed' })
    expect(screen.queryByText(LINE)).toBeNull()
    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe('?tab=hr&person=p-marcus'))
    await settle()
    expect(broughtUp).toEqual(['Marcus Reed'])
  })
})
