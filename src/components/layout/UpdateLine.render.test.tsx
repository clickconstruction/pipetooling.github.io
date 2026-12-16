// @vitest-environment jsdom
/**
 * The update line with the rules behind it (v2.9297): `UpdatePrompt` and the line it speaks to, with no Layout
 * around them. Where a line is mounted the plain notice is the line and the pill is not drawn. The warning over
 * typed words and *Updating…* stay the pill, and the line keeps its room under them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { UpdatePrompt } from '../UpdatePrompt'
import { UpdateLine } from './UpdateLine'
import { resetUpdateLineForTests } from '../../lib/updateLine'
import { __forgetTypedTextForTests } from '../../lib/typedText'
import { TYPED_SHOWN_ATTR, TYPED_TOUR_SHOWN_MS } from '../../lib/typedTextTour'
import { UPDATE_PILL_DOUBLE_PRESS_MS } from '../../lib/updatePillWarn'
import { __resetUnsavedWorkForTests } from '../../lib/unsavedWork'
import { markPhoneSheetOpen, markPhoneWindowOpen, resetPhoneSheetOpenForTests } from '../../lib/phoneSheetOpen'
import { holdUpdatePillForSigning, resetUpdatePillSigningHoldForTests } from '../../lib/updatePillSigningHold'

type SWOpts = { onNeedRefresh?: () => void }
const swOpts: { current: SWOpts | null } = { current: null }
const updateSW = vi.fn(async () => {})
vi.mock('virtual:pwa-register', () => ({
  registerSW: (opts: SWOpts) => {
    swOpts.current = opts
    return updateSW
  },
}))

// jsdom has no service worker: a bare event target stands in, so a test can say "the new worker took over".
const swContainer = new EventTarget()
Object.defineProperty(navigator, 'serviceWorker', { value: swContainer, configurable: true })
const workerTakesOver = () => swContainer.dispatchEvent(new Event('controllerchange'))

/** A page with the line's slot above it, a way to another page, and a way to take the slot off the screen. */
function Shell() {
  const navigate = useNavigate()
  const [layout, setLayout] = useState(true)
  return (
    <>
      {layout ? <UpdateLine /> : null}
      <button type="button" onClick={() => navigate('/jobs')}>
        go
      </button>
      <button type="button" onClick={() => setLayout(false)}>
        leave the layout
      </button>
    </>
  )
}

function mount() {
  return render(
    <MemoryRouter initialEntries={['/dashboard']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <UpdatePrompt />
      <Routes>
        <Route path="*" element={<Shell />} />
      </Routes>
    </MemoryRouter>,
  )
}

const line = () => document.querySelector('[data-update-line]')
const pill = () => document.querySelector('[data-update-pill]')
const onLine = (name: string | RegExp) => {
  const found = [...(line()?.querySelectorAll('button') ?? [])].filter((b) => (typeof name === 'string' ? b.textContent === name : name.test(b.getAttribute('aria-label') ?? '')))
  expect(found).toHaveLength(1)
  return found[0]!
}
const NOT_NOW = /Dismiss update notice/

/** A new version is found on a page someone has touched: nothing reloads by itself. */
function newVersionFound() {
  mount()
  fireEvent.pointerDown(window)
  act(() => swOpts.current?.onNeedRefresh?.())
}

/** A message box on the page with words in it and the cursor somewhere else. */
function leaveAMessage(words = 'We can start Monday. Call me first.') {
  const box = document.createElement('textarea')
  box.setAttribute('aria-label', 'Message to the customer')
  box.value = words
  box.getBoundingClientRect = () => ({ top: 200, bottom: 260, left: 10, right: 310, width: 300, height: 60, x: 10, y: 200, toJSON: () => ({}) })
  box.scrollIntoView = () => {}
  document.body.appendChild(box)
  return box
}

const pass = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })

describe('the update line and the rules behind it', () => {
  const reload = vi.fn()
  const originalLocation = window.location
  beforeEach(() => {
    vi.useFakeTimers()
    reload.mockReset()
    updateSW.mockClear()
    sessionStorage.clear()
    resetUpdateLineForTests()
    resetPhoneSheetOpenForTests()
    resetUpdatePillSigningHoldForTests()
    __resetUnsavedWorkForTests()
    __forgetTypedTextForTests()
    Object.defineProperty(window, 'location', { value: { ...originalLocation, reload }, writable: true })
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    Object.defineProperty(window, 'location', { value: originalLocation, writable: true })
    document.body.innerHTML = ''
    resetUpdateLineForTests()
    resetPhoneSheetOpenForTests()
    resetUpdatePillSigningHoldForTests()
  })

  it('with no new version there is no line and no pill', () => {
    mount()
    expect(line()).toBeNull()
    expect(pill()).toBeNull()
  })

  it('a new version is the line, with the pill’s words and both presses, and no pill is drawn', () => {
    newVersionFound()
    expect(line()?.getAttribute('data-update-line')).toBe('ready')
    expect(line()?.getAttribute('role')).toBe('status')
    expect(line()?.textContent).toContain('A new version is ready.')
    expect(onLine('Reload').getAttribute('aria-disabled')).toBeNull()
    expect(onLine(NOT_NOW).textContent).toBe('Not now')
    expect(pill()).toBeNull()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(updateSW).not.toHaveBeenCalled()
  })

  it('Reload on the line reloads: the press says so, and the page reloads when the new worker takes over', () => {
    newVersionFound()
    fireEvent.click(onLine('Reload'))
    expect(updateSW).toHaveBeenCalledTimes(1)
    expect(onLine('Updating…').hasAttribute('disabled')).toBe(true)
    expect(pill()).toBeNull()
    expect(reload).not.toHaveBeenCalled()
    act(() => {
      workerTakesOver()
    })
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('Not now on the line takes the line away, reloads nothing, and holds across a move to another page', () => {
    newVersionFound()
    fireEvent.click(onLine(NOT_NOW))
    expect(line()).toBeNull()
    expect(pill()).toBeNull()
    fireEvent.click(screen.getByText('go'))
    expect(line()).toBeNull()
    expect(updateSW).not.toHaveBeenCalled()
  })

  it('a window, a sheet or a paper being signed neither takes the line away nor brings the pill', () => {
    newVersionFound()
    let closeWindow = () => {}
    let closeSheet = () => {}
    let release = () => {}
    act(() => {
      closeWindow = markPhoneWindowOpen()
      closeSheet = markPhoneSheetOpen()
      release = holdUpdatePillForSigning()
    })
    expect(line()?.getAttribute('data-update-line')).toBe('ready')
    expect(pill()).toBeNull()
    act(() => {
      closeWindow()
      closeSheet()
      release()
    })
    expect(line()?.getAttribute('data-update-line')).toBe('ready')
    expect(pill()).toBeNull()
  })

  it('a new version found while a window is open: the line is there in the page, behind the window', () => {
    mount()
    fireEvent.pointerDown(window)
    let closeWindow = () => {}
    act(() => {
      closeWindow = markPhoneWindowOpen()
    })
    act(() => swOpts.current?.onNeedRefresh?.())
    expect(line()?.getAttribute('data-update-line')).toBe('ready')
    expect(pill()).toBeNull()
    act(() => closeWindow())
    expect(line()?.getAttribute('data-update-line')).toBe('ready')
  })

  describe('over typed words', () => {
    it('Reload on the line reloads nothing: the pill warns, and the line keeps its room with both presses dead', async () => {
      newVersionFound()
      const note = leaveAMessage()
      fireEvent.click(onLine('Reload'))
      expect(updateSW).not.toHaveBeenCalled()
      // The warning is the pill's, with its own presses.
      expect(pill()?.textContent).toContain('Reloading clears what you typed.')
      expect(screen.getByRole('button', { name: 'Reload anyway' }).getAttribute('aria-disabled')).toBe('true')
      expect(note.hasAttribute(TYPED_SHOWN_ATTR)).toBe(true)
      // The line is still there, the same words, so the page did not move. Its presses answer nothing.
      expect(line()?.getAttribute('data-update-line')).toBe('kept')
      expect(line()?.textContent).toContain('A new version is ready.')
      expect(onLine('Reload').getAttribute('aria-disabled')).toBe('true')
      expect(onLine(NOT_NOW).getAttribute('aria-disabled')).toBe('true')
    })

    it('a double press on the line’s Reload: the second half lands on the kept line and changes nothing', async () => {
      newVersionFound()
      const note = leaveAMessage()
      const press = onLine('Reload')
      fireEvent.pointerDown(press)
      fireEvent.click(press)
      // The second half, on the same spot at once: a touch on the line is a touch on the notice, so the warning stays.
      fireEvent.pointerDown(onLine('Reload'))
      fireEvent.click(onLine('Reload'))
      fireEvent.pointerDown(onLine(NOT_NOW))
      fireEvent.click(onLine(NOT_NOW))
      expect(pill()?.textContent).toContain('Reloading clears what you typed.')
      expect(line()?.getAttribute('data-update-line')).toBe('kept')
      expect(note.hasAttribute(TYPED_SHOWN_ATTR)).toBe(true)
      expect(updateSW).not.toHaveBeenCalled()
      // Once the walk has shown the place the pill's press is live, and the line's is still dead: only the pill reloads.
      await pass(TYPED_TOUR_SHOWN_MS)
      expect(screen.getByRole('button', { name: 'Reload anyway' }).getAttribute('aria-disabled')).toBeNull()
      fireEvent.click(onLine('Reload'))
      fireEvent.click(onLine(NOT_NOW))
      expect(updateSW).not.toHaveBeenCalled()
      expect(line()?.getAttribute('data-update-line')).toBe('kept')
      expect(note.value).toBe('We can start Monday. Call me first.')
    })

    it('a touch off the notice ends the warning: the pill goes and the line is live again, never gone in between', async () => {
      newVersionFound()
      const note = leaveAMessage()
      fireEvent.click(onLine('Reload'))
      expect(line()?.getAttribute('data-update-line')).toBe('kept')
      fireEvent.pointerDown(note)
      expect(pill()).toBeNull()
      expect(line()?.getAttribute('data-update-line')).toBe('ready')
      expect(onLine('Reload').getAttribute('aria-disabled')).toBeNull()
      // Sent: the box empties, and Reload on the line reloads.
      note.value = ''
      fireEvent.click(onLine('Reload'))
      expect(updateSW).toHaveBeenCalledTimes(1)
    })

    it('Reload anyway on the pill reloads, and the line keeps its room until the page does', async () => {
      newVersionFound()
      leaveAMessage()
      fireEvent.click(onLine('Reload'))
      await pass(TYPED_TOUR_SHOWN_MS)
      fireEvent.click(screen.getByRole('button', { name: 'Reload anyway' }))
      expect(updateSW).toHaveBeenCalledTimes(1)
      expect(line()?.getAttribute('data-update-line')).toBe('kept')
      act(() => {
        workerTakesOver()
      })
      expect(reload).toHaveBeenCalledTimes(1)
    })

    it('Not now on the pill keeps the words and takes the pill and the line away together', async () => {
      newVersionFound()
      const note = leaveAMessage()
      fireEvent.click(onLine('Reload'))
      await pass(UPDATE_PILL_DOUBLE_PRESS_MS)
      fireEvent.click(pill()!.querySelector('button[aria-label^="Dismiss update notice"]')!)
      expect(pill()).toBeNull()
      expect(line()).toBeNull()
      await pass(60_000)
      expect(updateSW).not.toHaveBeenCalled()
      expect(note.value).toBe('We can start Monday. Call me first.')
    })
  })

  describe('a reload the app starts by itself', () => {
    it('at first paint, untouched: the pill says Updating and no line is added a moment before the reload', () => {
      mount()
      act(() => swOpts.current?.onNeedRefresh?.())
      expect(pill()?.textContent).toBe('Updating to the newest version…')
      expect(line()).toBeNull()
      expect(updateSW).toHaveBeenCalledTimes(1)
    })

    it('a touch stands that reload down: the notice is then the line', () => {
      mount()
      act(() => swOpts.current?.onNeedRefresh?.())
      expect(line()).toBeNull()
      fireEvent.pointerDown(window)
      expect(pill()).toBeNull()
      expect(line()?.getAttribute('data-update-line')).toBe('ready')
    })

    it('a move to another page with the line up reloads: the pill says Updating and the line keeps its room', () => {
      newVersionFound()
      expect(line()?.getAttribute('data-update-line')).toBe('ready')
      fireEvent.click(screen.getByText('go'))
      expect(updateSW).toHaveBeenCalledTimes(1)
      expect(pill()?.textContent).toBe('Updating to the newest version…')
      expect(line()?.getAttribute('data-update-line')).toBe('kept')
      expect(onLine('Reload').getAttribute('aria-disabled')).toBe('true')
    })
  })

  it('the Layout leaves the screen: the notice is the pill again, at the bottom, with both presses', () => {
    newVersionFound()
    expect(pill()).toBeNull()
    fireEvent.click(screen.getByText('leave the layout'))
    expect(line()).toBeNull()
    expect(pill()?.getAttribute('data-update-pill')).toBe('bottom')
    expect(pill()?.textContent).toContain('A new version is ready.')
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy()
    expect(screen.getByRole('button', { name: NOT_NOW })).toBeTruthy()
  })
})
