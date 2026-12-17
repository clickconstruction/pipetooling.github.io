// @vitest-environment jsdom
/** The browser's Back waits for a save (punch list #517, PR 3), tried on the real router and jsdom's own history. */
import { useEffect } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom'
import { holdBack, installHoldBack, pushKeepingScroll } from './holdBack'

let go: ReturnType<typeof useNavigate>
const held = vi.fn()
const seen: string[] = []
function Page({ busy }: { busy: boolean }) {
  go = useNavigate()
  const { pathname } = useLocation()
  if (seen[seen.length - 1] !== pathname) seen.push(pathname)
  useEffect(() => (busy ? holdBack(held) : undefined), [busy])
  return <p>{pathname}</p>
}
const page = (busy: boolean) => (
  <BrowserRouter future={{ v7_startTransition: false, v7_relativeSplatPath: true }}><Page busy={busy} /></BrowserRouter>
)
const settle = () => act(() => new Promise((done) => setTimeout(done, 60)))
afterEach(cleanup)

it('holds Back while a save is out, and lets it go once the save lands', async () => {
  installHoldBack()
  window.history.replaceState(null, '', '/board')
  const { rerender } = render(page(false))
  act(() => go('/open-bid'))
  seen.length = 0
  rerender(page(true))
  act(() => window.history.back())
  await waitFor(() => expect(held).toHaveBeenCalledTimes(1))
  await settle()
  expect(window.location.pathname).toBe('/open-bid')
  expect(screen.getByText('/open-bid')).toBeTruthy()
  // The router never drew the board, so the tab was never taken down with its save.
  expect(seen).not.toContain('/board')
  expect(held).toHaveBeenCalledTimes(1)
  rerender(page(false))
  act(() => window.history.back())
  await waitFor(() => expect(screen.getByText('/board')).toBeTruthy())
  expect(held).toHaveBeenCalledTimes(1)
})

it('the app installs it before the router is drawn, since Chrome calls the listeners in the order they were added', async () => {
  const { readFileSync } = await import('node:fs')
  const main = readFileSync('src/main.tsx', 'utf8')
  expect(main.indexOf('installHoldBack()')).toBeGreaterThan(-1)
  expect(main.indexOf('installHoldBack()')).toBeLessThan(main.indexOf('createRoot('))
})

it('the entry left behind keeps its scroll to the page, and the new one is the browser’s again', () => {
  const modes: string[] = []
  pushKeepingScroll(() => modes.push(window.history.scrollRestoration))
  expect(modes).toEqual(['manual'])
  expect(window.history.scrollRestoration).toBe('auto')
})
