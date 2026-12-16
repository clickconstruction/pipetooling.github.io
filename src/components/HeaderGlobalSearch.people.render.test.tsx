// @vitest-environment jsdom
/**
 * The go-anywhere box's people on permits (punch list #465, way in 4): a person's name on a permit, typed in the
 * search, opens their page on the People side of Builders. Read once a session, for a reader who may open Permits and
 * for nobody else. Its own file, so this PR never edits the box's other smokes. Every name here is made up.
 */
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { useLocation } from 'react-router-dom'

const { auth, io } = vi.hoisted(() => ({ auth: { overrides: {} as Record<string, unknown> }, io: { loadBuildersForSearch: vi.fn(), loadPeopleForSearch: vi.fn() } }))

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
vi.mock('../lib/research/personSearchIo', () => ({ loadPeopleForSearch: io.loadPeopleForSearch }))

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
  io.loadBuildersForSearch.mockReset().mockResolvedValue([{ key: 'whitlockhomes', name: 'Whitlock Homes', permits: 40, cities: ['Austin'] }])
  io.loadPeopleForSearch.mockReset().mockResolvedValue([
    { key: 'danawhitlock', name: 'Dana Whitlock', permits: 11, companies: ['Sable Creek Construction', 'Halden Commercial', 'Juniper Ridge Partners'], companyKeys: ['sablecreekconstruction', 'haldencommercial', 'juniperridgepartners'] },
    { key: 'omarreyes', name: 'Omar Reyes', permits: 4, companies: ['Halden Commercial'], companyKeys: ['haldencommercial'] },
  ])
})

describe('HeaderGlobalSearch: people on permits', () => {
  it('a person\'s name finds them beside the companies, and a press opens their page', async () => {
    renderWithProviders(<Box />)
    await openAndType(OFFICE, 'whitlock')
    const group = await screen.findByTestId('go-anywhere-group-builder')
    expect(group.textContent).toContain('Builders on permits')
    expect(screen.getByTestId('go-anywhere-door-builder:whitlockhomes')).toBeTruthy()
    const row = screen.getByTestId('go-anywhere-door-person:danawhitlock')
    expect(row.textContent).toContain('Dana Whitlock')
    expect(row.textContent).toContain('Permits · People · 11 permits, files for 3 companies')
    expect(screen.queryByTestId('go-anywhere-door-person:omarreyes')).toBeNull()
    // One read for the reader, by their id.
    expect(io.loadPeopleForSearch).toHaveBeenCalledWith(SMOKE_AUTH_USER_ID)
    fireEvent.click(row)
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/prospects?tab=permits&view=builders&who=people&person=danawhitlock'))
  })

  it('a company\'s name finds the company and not the people who file for it', async () => {
    renderWithProviders(<Box />)
    await openAndType(OFFICE, 'halden')
    await settle()
    expect(screen.queryByTestId('go-anywhere-door-person:omarreyes')).toBeNull()
    expect(screen.queryByTestId('go-anywhere-door-person:danawhitlock')).toBeNull()
  })

  it('an estimator, who gets the doors alone, finds a person too', async () => {
    auth.overrides = { role: 'estimator', estimatorProspectsAccess: false, teamProspectsAccess: false }
    renderWithProviders(<Box doorsOnly />)
    await openAndType(DOORS, 'omar')
    expect((await screen.findByTestId('go-anywhere-door-person:omarreyes')).textContent).toContain('Permits · People · 4 permits, files for Halden Commercial')
  })

  it('a role that cannot open Permits reads no person and is shown none', async () => {
    auth.overrides = { role: 'superintendent', estimatorProspectsAccess: false, teamProspectsAccess: false }
    renderWithProviders(<Box doorsOnly />)
    await openAndType(DOORS, 'whitlock')
    expect(screen.queryByTestId('go-anywhere-group-builder')).toBeNull()
    expect(io.loadPeopleForSearch).not.toHaveBeenCalled()
  })

  it('a helper\'s job lookup reads no person', async () => {
    auth.overrides = { role: 'helpers', estimatorProspectsAccess: false, teamProspectsAccess: false }
    renderWithProviders(<Box fieldLookup />)
    await openAndType(FIELD, 'whitlock')
    expect(screen.queryByTestId('go-anywhere-group-builder')).toBeNull()
    expect(io.loadPeopleForSearch).not.toHaveBeenCalled()
  })
})
