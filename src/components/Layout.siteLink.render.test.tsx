// @vitest-environment jsdom
/**
 * Render smoke for the layout's guard and a site's link (finding 1053, punch list #439). A helper has no Documents
 * page, so the guard sent them to the Dashboard before the page could say *This link is not for your login*. The
 * guard now leaves a site's link where it was opened, for a real id and a made-up one alike, and still sends the
 * same login home from every other Documents address.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router-dom'

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'helpers', profileName: 'Sample helper' })
})

import Layout from './Layout'
import { ThemeProvider } from '../contexts/ThemeContext'
import { DailyGoalsGateProvider } from '../contexts/DailyGoalsGateContext'
import { PersonDeskProvider } from '../contexts/PersonDeskContext'
import { renderWithProviders, settle } from '../test/renderSmokeMocks'

/** The page under the layout says where the reader stands. */
function Where() {
  const location = useLocation()
  return <div data-testid="where">{`${location.pathname}${location.search}`}</div>
}

async function open(route: string): Promise<string> {
  renderWithProviders(
    <ThemeProvider>
      <DailyGoalsGateProvider>
        <PersonDeskProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="*" element={<Where />} />
            </Route>
          </Routes>
        </PersonDeskProvider>
      </DailyGoalsGateProvider>
    </ThemeProvider>,
    { route },
  )
  await settle()
  return (await screen.findByTestId('where')).textContent ?? ''
}

describe('Layout: a helper who opens a site’s link', () => {
  beforeEach(() => {
    localStorage.clear()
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
  })
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('stays on the link, so the page can say it is not for this login', async () => {
    expect(await open('/documents?tab=agreements&site=k7q2m9x4t3hd')).toBe('/documents?tab=agreements&site=k7q2m9x4t3hd')
  })

  it('stays on a made-up id the same way', async () => {
    expect(await open('/documents?tab=agreements&site=not-an-id')).toBe('/documents?tab=agreements&site=not-an-id')
  })

  it('is still sent to the Dashboard from the Agreements tab with no id', async () => {
    expect(await open('/documents?tab=agreements')).toBe('/dashboard')
  })

  it('is still sent to the Dashboard from another Documents tab that carries an id', async () => {
    expect(await open('/documents?tab=company&site=k7q2m9x4t3hd')).toBe('/dashboard')
  })
})
