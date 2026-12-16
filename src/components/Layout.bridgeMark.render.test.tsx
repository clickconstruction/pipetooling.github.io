// @vitest-environment jsdom
/**
 * Render smoke for the Bridge's mark in the app's bar (punch list #463, step 1): it is lit on the Bridge and on every
 * sister page under the Bridge's row of tabs, and on no other page.
 *
 * A lit link in the bar is bold and underlined (`navStyle`), so the test reads those two off the mark itself.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'master_technician', profileName: 'Sample owner' })
})

import Layout from './Layout'
import { ThemeProvider } from '../contexts/ThemeContext'
import { DailyGoalsGateProvider } from '../contexts/DailyGoalsGateContext'
import { PersonDeskProvider } from '../contexts/PersonDeskContext'
import { SISTER_PAGES } from '../lib/bridge/sisterPages'
import { renderWithProviders, settle } from '../test/renderSmokeMocks'

/** A desk: the bar draws its marks in the row. */
function setDesk() {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

async function renderShellAt(route: string) {
  renderWithProviders(
    <ThemeProvider>
      <DailyGoalsGateProvider>
        <PersonDeskProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="*" element={<div data-testid="page" />} />
            </Route>
          </Routes>
        </PersonDeskProvider>
      </DailyGoalsGateProvider>
    </ThemeProvider>,
    { route },
  )
  await settle()
  await screen.findByTestId('page')
  const marks = screen.getAllByRole('link', { name: 'The Bridge' })
  expect(marks.length).toBeGreaterThan(0)
  return marks
}

const lit = (el: HTMLElement) => el.style.fontWeight === '600' && el.style.textDecoration === 'underline'

describe("Layout: the Bridge's mark in the app's bar", () => {
  beforeEach(() => {
    localStorage.clear()
    setDesk()
  })
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it.each(SISTER_PAGES.map((p) => p.path))('is lit on %s', async (path) => {
    const marks = await renderShellAt(path)
    for (const mark of marks) expect(lit(mark)).toBe(true)
  })

  it('stays lit on the Punch list whatever its address carries', async () => {
    const marks = await renderShellAt('/punch-list?view=number&q=ledger#n462')
    for (const mark of marks) expect(lit(mark)).toBe(true)
  })

  it('is not lit on a page off the row', async () => {
    const marks = await renderShellAt('/dashboard')
    for (const mark of marks) expect(lit(mark)).toBe(false)
  })
})
