// @vitest-environment jsdom
/**
 * Render smoke for where *A new version is ready* is drawn (v2.9297, the owner's pick of 2026-12-03). On a page
 * inside the Layout it is a line above the app's bar, in the page's flow, and no pill floats over the page. On a
 * page outside the Layout the pill is drawn as it always was.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'master_technician', profileName: 'Sample leader' })
})
type SWOpts = { onNeedRefresh?: () => void }
const sw = vi.hoisted(() => ({ opts: null as { onNeedRefresh?: () => void } | null, update: vi.fn(async () => {}) }))
vi.mock('virtual:pwa-register', () => ({
  registerSW: (opts: SWOpts) => {
    sw.opts = opts
    return sw.update
  },
}))
// jsdom has no service worker: a bare event target stands in for the one listener `UpdatePrompt` adds.
Object.defineProperty(navigator, 'serviceWorker', { value: new EventTarget(), configurable: true })

import Layout from './Layout'
import { UpdatePrompt } from './UpdatePrompt'
import { ThemeProvider } from '../contexts/ThemeContext'
import { DailyGoalsGateProvider } from '../contexts/DailyGoalsGateContext'
import { PersonDeskProvider } from '../contexts/PersonDeskContext'
import { IMPERSONATION_ORIGINAL_STORAGE_KEY } from '../lib/impersonationSession'
import { resetUpdateLineForTests } from '../lib/updateLine'
import { resetPhoneSheetOpenForTests } from '../lib/phoneSheetOpen'
import { __forgetTypedTextForTests } from '../lib/typedText'
import { __resetUnsavedWorkForTests } from '../lib/unsavedWork'
import { renderWithProviders, settle } from '../test/renderSmokeMocks'
import { stubPhoneWidth } from '../test/phoneWidth'

/** The app as `App.tsx` mounts it: `UpdatePrompt` beside the routes, one page inside the Layout and one outside. */
async function openApp(route: string) {
  const result = renderWithProviders(
    <ThemeProvider>
      <DailyGoalsGateProvider>
        <PersonDeskProvider>
          <UpdatePrompt />
          <Routes>
            <Route path="/sign-in" element={<div data-testid="page" />} />
            <Route element={<Layout />}>
              <Route path="*" element={<textarea data-testid="page" aria-label="Note to the customer" />} />
            </Route>
          </Routes>
        </PersonDeskProvider>
      </DailyGoalsGateProvider>
    </ThemeProvider>,
    { route },
  )
  await settle()
  await screen.findByTestId('page')
  return result
}

/** A new version is found on a page someone has touched, so nothing reloads by itself. */
function newVersionFound() {
  fireEvent.pointerDown(window)
  act(() => sw.opts?.onNeedRefresh?.())
}

const line = (container: HTMLElement) => container.querySelector('[data-update-line]')
const pill = (container: HTMLElement) => container.querySelector('[data-update-pill]')
const lineReload = (container: HTMLElement) => [...line(container)!.querySelectorAll('button')].find((b) => b.textContent === 'Reload')!
const lineNotNow = (container: HTMLElement) => line(container)!.querySelector<HTMLButtonElement>('button[aria-label^="Dismiss update notice"]')!

describe('Layout: A new version is ready, as a line above the bar', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    sw.update.mockClear()
    resetUpdateLineForTests()
    resetPhoneSheetOpenForTests()
    __resetUnsavedWorkForTests()
    __forgetTypedTextForTests()
  })
  afterEach(() => {
    cleanup()
    stubPhoneWidth(false)
    localStorage.clear()
    resetUpdateLineForTests()
  })

  it('draws nothing above the bar until a new version is found', async () => {
    stubPhoneWidth(false)
    const { container } = await openApp('/jobs')
    expect(line(container)).toBeNull()
    expect(pill(container)).toBeNull()
  })

  it('at a desk the line is a line of the Layout, just above the bar, and no pill floats over the page', async () => {
    stubPhoneWidth(false)
    const { container } = await openApp('/jobs')
    newVersionFound()

    const found = line(container)!
    expect(found).toBeTruthy()
    expect(found.getAttribute('data-update-line')).toBe('ready')
    expect(found.getAttribute('role')).toBe('status')
    expect(found.textContent).toContain('A new version is ready.')
    // One of the lines above the header: the class that pays the status bar, a direct child of the Layout's root.
    expect(found.classList.contains('appTopBanner')).toBe(true)
    const chrome = container.querySelector('.appNavChrome')!
    expect(found.parentElement).toBe(chrome.parentElement)
    expect(found.nextElementSibling).toBe(chrome)
    // In the page's flow: nothing pins it over the page.
    expect((found as HTMLElement).style.position).toBe('')
    expect(pill(container)).toBeNull()
    expect(sw.update).not.toHaveBeenCalled()
  })

  it('on a phone under View as the line sits above the way back, which stays just above the bar', async () => {
    stubPhoneWidth(true)
    localStorage.setItem(IMPERSONATION_ORIGINAL_STORAGE_KEY, JSON.stringify({ returnTo: '/#left' }))
    const { container } = await openApp('/jobs')
    newVersionFound()

    const found = line(container)!
    const strip = container.querySelector('.appViewAsStrip')!
    expect(strip).toBeTruthy()
    expect(found.nextElementSibling).toBe(strip)
    expect(strip.nextElementSibling?.classList.contains('appNavChrome')).toBe(true)
    // Each press is a thumb's size by its class (`.updateLinePress`, 44 px on a phone).
    expect(lineReload(container).classList.contains('updateLinePress')).toBe(true)
    expect(lineNotNow(container).classList.contains('updateLinePress')).toBe(true)
  })

  it('Reload on the line starts the reload, and the press says so', async () => {
    stubPhoneWidth(false)
    const { container } = await openApp('/jobs')
    newVersionFound()
    fireEvent.click(lineReload(container))
    expect(sw.update).toHaveBeenCalledTimes(1)
    expect(line(container)!.textContent).toContain('Updating…')
    expect(pill(container)).toBeNull()
  })

  it('Not now on the line takes it away, and nothing reloads', async () => {
    stubPhoneWidth(false)
    const { container } = await openApp('/jobs')
    newVersionFound()
    fireEvent.click(lineNotNow(container))
    expect(line(container)).toBeNull()
    expect(pill(container)).toBeNull()
    expect(sw.update).not.toHaveBeenCalled()
  })

  it('over typed words Reload warns on the pill, and the line keeps its place above the bar with its presses dead', async () => {
    stubPhoneWidth(false)
    const { container } = await openApp('/jobs')
    const note = screen.getByTestId('page') as HTMLTextAreaElement
    note.value = 'We can start Monday.'
    note.getBoundingClientRect = () => ({ top: 300, bottom: 360, left: 10, right: 310, width: 300, height: 60, x: 10, y: 300, toJSON: () => ({}) })
    newVersionFound()
    const chrome = container.querySelector('.appNavChrome')!
    fireEvent.click(lineReload(container))
    expect(sw.update).not.toHaveBeenCalled()
    expect(pill(container)?.textContent).toContain('Reloading clears what you typed.')
    const kept = line(container)!
    expect(kept.getAttribute('data-update-line')).toBe('kept')
    expect(kept.nextElementSibling).toBe(chrome)
    expect(lineReload(container).getAttribute('aria-disabled')).toBe('true')
    expect(lineNotNow(container).getAttribute('aria-disabled')).toBe('true')
    // Back to the words: the pill goes and the line is live again.
    fireEvent.pointerDown(note)
    expect(pill(container)).toBeNull()
    expect(line(container)!.getAttribute('data-update-line')).toBe('ready')
    expect(note.value).toBe('We can start Monday.')
  })

  it('on a page outside the Layout the notice is the pill, at the bottom of the screen as before', async () => {
    stubPhoneWidth(false)
    const { container } = await openApp('/sign-in')
    newVersionFound()
    expect(line(container)).toBeNull()
    const found = pill(container)!
    expect(found).toBeTruthy()
    expect(found.getAttribute('data-update-pill')).toBe('bottom')
    expect((found as HTMLElement).style.position).toBe('fixed')
    expect(found.textContent).toContain('A new version is ready.')
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Dismiss update notice/ })).toBeTruthy()
  })
})
