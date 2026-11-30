// @vitest-environment jsdom
/**
 * The HR cold link opened by someone who is not a dev (punch list #315, the walk of 2026-11-23): `/people?tab=hr` as
 * the assistant drew Paperwork with no section chosen and an empty page under it. HR's render site is a dev's alone
 * and the address had no gate. Once the role has been read it lands on Paperwork's first section that person may
 * open, and the file's person leaves the address. A dev's link stays on HR: every flag starts false while the role is
 * read, so the gate waits for it, as the Writeups gate does (v2.6419).
 */
import type { ReactElement, ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { ToastProvider } from '../contexts/ToastContext'
import { ConfirmDialogProvider } from '../contexts/ConfirmDialogContext'
import { ThemeProvider } from '../contexts/ThemeContext'

const smoke = vi.hoisted(() => ({
  role: 'dev' as string,
  /** How many times the page read the signed-in user's row: the role lands only after the first. */
  roleReads: 0,
}))

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub, SMOKE_AUTH_USER_ID } = await import('../test/renderSmokeMocks')
  const generic = makeSupabaseStub()

  /** A chainable builder answering `rows` a tick late (a macrotask), the way the server does. */
  function makeTableBuilder(rows: () => Array<Record<string, unknown>>): Record<string, unknown> {
    const build = (single: boolean): Record<string, unknown> => {
      const result = () =>
        new Promise<{ data: unknown; error: null; count: number }>((resolve) => {
          setTimeout(() => {
            const list = rows()
            resolve({ data: single ? (list[0] ?? null) : list, error: null, count: list.length })
          }, 0)
        })
      const b: Record<string, unknown> = {}
      for (const m of [
        'select', 'insert', 'update', 'upsert', 'delete', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike',
        'is', 'in', 'or', 'not', 'contains', 'filter', 'order', 'range', 'limit', 'abortSignal',
      ]) {
        b[m] = () => b
      }
      b.single = () => build(true)
      b.maybeSingle = () => build(true)
      b.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => result().then(f, r)
      b.catch = (r?: (e: unknown) => unknown) => result().catch(r)
      b.finally = (fin?: () => void) => result().finally(fin)
      return b
    }
    return build(false)
  }

  const TABLE_ROWS: Record<string, () => Array<Record<string, unknown>>> = {
    users: () => {
      smoke.roleReads += 1
      return [{ id: SMOKE_AUTH_USER_ID, name: 'Smoke Dev', email: 'smoke@example.com', role: smoke.role, phone: null, notes: null }]
    },
  }

  return {
    supabase: {
      ...generic,
      from: (table: string) => {
        const rows = TABLE_ROWS[table]
        return rows ? makeTableBuilder(rows) : (generic.from as () => unknown)()
      },
    },
  }
})

vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock()
})

import People from './People'
import { installDomShims } from '../test/renderSmokeMocks'
import { resetRoleGateAnnouncements } from '../hooks/useRoleGate'

function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location">{location.pathname + location.search}</div>
}

function renderPeopleAt(url: string, role: string) {
  smoke.role = role
  smoke.roleReads = 0
  installDomShims()
  return render((<><People /><LocationProbe /></>) as ReactElement, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ThemeProvider>
        <ToastProvider>
          <ConfirmDialogProvider>
            <MemoryRouter initialEntries={[url]} future={{ v7_startTransition: false, v7_relativeSplatPath: true }}>
              {children}
            </MemoryRouter>
          </ConfirmDialogProvider>
        </ToastProvider>
      </ThemeProvider>
    ),
  })
}

afterEach(() => {
  cleanup()
  resetRoleGateAnnouncements()
})

const currentTab = () => new URLSearchParams((screen.getByTestId('location').textContent ?? '').split('?')[1] ?? '').get('tab')

describe('People → HR, opened cold', () => {
  it('a dev stays on HR once the role has been read, never bounced first', async () => {
    renderPeopleAt('/people?tab=hr', 'dev')
    expect(currentTab()).toBe('hr')
    await waitFor(() => expect(smoke.roleReads).toBeGreaterThan(0))
    await waitFor(() => expect(screen.getByRole('tab', { name: 'HR' }).getAttribute('aria-selected')).toBe('true'))
    expect(currentTab()).toBe('hr')
  })

  it('the assistant lands on Contracts, and the file’s person leaves the address', async () => {
    renderPeopleAt('/people?tab=hr&person=11111111-1111-4111-8111-111111111111', 'assistant')
    await waitFor(() => expect(currentTab()).toBe('contracts'))
    expect(screen.getByTestId('location').textContent).toBe('/people?tab=contracts')
    expect(screen.queryByRole('tab', { name: 'HR' })).toBeNull()
    expect(screen.getByRole('tab', { name: 'Contracts' }).getAttribute('aria-selected')).toBe('true')
  })

  it('a role with no Paperwork lands on Users', async () => {
    renderPeopleAt('/people?tab=hr', 'helpers')
    await waitFor(() => expect(currentTab()).toBe('users'))
  })
})
