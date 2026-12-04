// @vitest-environment jsdom
/**
 * The go-anywhere box's builders (punch list #465, step 2's last way in): a company's name on a permit, typed in the
 * search, opens its profile. The names are read once a session, for a reader who may open Permits and for nobody else.
 * Its own file, so this PR never edits the box's other smokes. Every company here is made up.
 */
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { useLocation } from 'react-router-dom'

const { auth, io } = vi.hoisted(() => ({ auth: { overrides: {} as Record<string, unknown> }, io: { loadBuildersForSearch: vi.fn() } }))

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../hooks/useAuth', async () => {
  const { makeUseAuthValue } = await import('../test/renderSmokeMocks')
  return {
    useAuth: () => makeUseAuthValue(auth.overrides),
    useOptionalAuth: () => makeUseAuthValue(auth.overrides),
    AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  }
})
vi.mock('../lib/helpGuideRegistry', () => ({ HELP_GUIDES: [] }))
vi.mock('virtual:punch-list', () => ({ default: { validated: { date: '2026-12-04', version: 'v2.9312' }, openItems: 0, items: [] } }))
vi.mock('../lib/research/builderSearchIo', () => ({ loadBuildersForSearch: io.loadBuildersForSearch }))

import { HeaderGlobalSearchNavLayer, HeaderGlobalSearchOpenButton, HeaderGlobalSearchProvider } from './HeaderGlobalSearch'
import { renderWithProviders, settle, SMOKE_AUTH_USER_ID } from '../test/renderSmokeMocks'

function Where() {
  const loc = useLocation()
  return <div data-testid="where">{`${loc.pathname}${loc.search}${loc.hash}`}</div>
}

function Box({ fieldLookup = false, doorsOnly = false }: { fieldLookup?: boolean; doorsOnly?: boolean }) {
  return (
    <HeaderGlobalSearchProvider enabled fieldLookup={fieldLookup} doorsOnly={doorsOnly} authUserId={SMOKE_AUTH_USER_ID} navOverlayBackground="var(--chrome-bg)" isMobile={false}>
      <div style={{ position: 'relative' }}>
        <HeaderGlobalSearchOpenButton placement="toolbar" isMobile={false} />
        <HeaderGlobalSearchNavLayer />
      </div>
      <Where />
    </HeaderGlobalSearchProvider>
  )
}

const OFFICE = /search jobs/i
const DOORS = /find a page, a setting or a guide/i
const FIELD = /^find a job$/i

async function openAndType(buttonName: RegExp, words: string) {
  fireEvent.click(screen.getByRole('button', { name: buttonName }))
  await settle()
  const box = screen.getByRole('combobox', { name: 'Search query' })
  fireEvent.change(box, { target: { value: words } })
  await settle()
  return box
}

beforeEach(() => {
  auth.overrides = { role: 'dev', estimatorProspectsAccess: false, teamProspectsAccess: false }
  localStorage.clear()
  io.loadBuildersForSearch.mockReset().mockResolvedValue([
    { key: 'ridgewaybuilders', name: 'Ridgeway Builders', permits: 12, cities: ['Austin', 'San Antonio'] },
    { key: 'haldencommercial', name: 'Halden Commercial', permits: 1, cities: [] },
  ])
})

describe('HeaderGlobalSearch: builders on permits', () => {
  it('a company\'s name finds it under its own group, and a press opens its profile', async () => {
    renderWithProviders(<Box />)
    await openAndType(OFFICE, 'ridgeway')
    const group = await screen.findByTestId('go-anywhere-group-builder')
    expect(group.textContent).toContain('Builders on permits')
    const row = screen.getByTestId('go-anywhere-door-builder:ridgewaybuilders')
    expect(row.textContent).toContain('Ridgeway Builders')
    expect(row.textContent).toContain('Permits · Builders · 12 permits in Austin and San Antonio')
    expect(screen.queryByTestId('go-anywhere-door-builder:haldencommercial')).toBeNull()
    // One read for the reader, by their id.
    expect(io.loadBuildersForSearch).toHaveBeenCalledWith(SMOKE_AUTH_USER_ID)
    fireEvent.click(row)
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/prospects?tab=permits&view=builders&builder=ridgewaybuilders'))
  })

  it('an estimator, who gets the doors alone, finds a builder too', async () => {
    auth.overrides = { role: 'estimator', estimatorProspectsAccess: false, teamProspectsAccess: false }
    renderWithProviders(<Box doorsOnly />)
    await openAndType(DOORS, 'halden')
    expect((await screen.findByTestId('go-anywhere-door-builder:haldencommercial')).textContent).toContain('Permits · Builders · 1 permit')
  })

  it('a role that cannot open Permits reads no builder and is shown none', async () => {
    auth.overrides = { role: 'superintendent', estimatorProspectsAccess: false, teamProspectsAccess: false }
    renderWithProviders(<Box doorsOnly />)
    await openAndType(DOORS, 'ridgeway')
    expect(screen.queryByTestId('go-anywhere-group-builder')).toBeNull()
    expect(io.loadBuildersForSearch).not.toHaveBeenCalled()
  })

  it('a helper\'s job lookup reads no builder', async () => {
    auth.overrides = { role: 'helpers', estimatorProspectsAccess: false, teamProspectsAccess: false }
    renderWithProviders(<Box fieldLookup />)
    await openAndType(FIELD, 'ridgeway')
    expect(screen.queryByTestId('go-anywhere-group-builder')).toBeNull()
    expect(io.loadBuildersForSearch).not.toHaveBeenCalled()
  })
})
