// @vitest-environment jsdom
/**
 * The People page while the signed-in person's role is unread, and when its read fails (finding 582, the simulator's
 * sitting 9 of 2026-11-29): a cold load of a person's HR file drew the tabs with none lit and an empty body for 80
 * seconds, with no Loading and no error. The HR section mounts only once the role is read, and every flag is false
 * until then. So a section that waits on the role says it is loading, and a read that failed says why, where a
 * failed read was taken for *no role* and, since v2.8959, sent a dev's HR link to Users.
 */
import type { ReactElement, ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { ToastProvider } from '../contexts/ToastContext'
import { ConfirmDialogProvider } from '../contexts/ConfirmDialogContext'
import { ThemeProvider } from '../contexts/ThemeContext'

const smoke = vi.hoisted(() => ({
  role: 'dev' as string,
  /** How many times the page read the signed-in user's row: the role lands only after the first. */
  roleReads: 0,
  /** How many times the role itself was asked for: the one read of `users` that selects `role` alone. */
  roleAsks: 0,
  /** While true the role read does not answer; `release()` lets every waiting read answer. Every other read answers. */
  held: false,
  waiters: [] as Array<() => void>,
  /** When set, the role read answers with this refusal in place of a row. */
  refusal: null as { code: string; message: string } | null,
}))

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub, SMOKE_AUTH_USER_ID } = await import('../test/renderSmokeMocks')
  const generic = makeSupabaseStub()

  /** A chainable builder answering `rows` a tick late (a macrotask), the way the server does. */
  function makeTableBuilder(rows: () => Array<Record<string, unknown>>): Record<string, unknown> {
    const build = (single: boolean, asksRole = false): Record<string, unknown> => {
      const result = () =>
        new Promise<{ data: unknown; error: { code: string; message: string } | null; count: number }>((resolve) => {
          const answer = () => {
            const list = rows()
            if (asksRole && single && smoke.refusal) resolve({ data: null, error: smoke.refusal, count: 0 })
            else resolve({ data: single ? (list[0] ?? null) : list, error: null, count: list.length })
          }
          const theRole = asksRole && single
          if (theRole) smoke.roleAsks += 1
          if (theRole && smoke.held) smoke.waiters.push(answer)
          else setTimeout(answer, 0)
        })
      const b: Record<string, unknown> = {}
      for (const m of [
        'select', 'insert', 'update', 'upsert', 'delete', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike',
        'is', 'in', 'or', 'not', 'contains', 'filter', 'order', 'range', 'limit', 'abortSignal',
      ]) {
        b[m] = () => b
      }
      // The role read of `usePeopleAccess` selects `role` alone and ends in `maybeSingle`. The roster's own read of the
      // role ends in `single` and feeds the page's first Loading, so it answers as every other read does.
      b.select = (cols?: string) => (cols === 'role' ? build(single, true) : b)
      b.single = () => build(true, false)
      b.maybeSingle = () => build(true, asksRole)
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
  smoke.roleAsks = 0
  smoke.waiters = []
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
  smoke.held = false
  smoke.refusal = null
  cleanup()
  resetRoleGateAnnouncements()
})

const currentTab = () => new URLSearchParams((screen.getByTestId('location').textContent ?? '').split('?')[1] ?? '').get('tab')

const release = async () => {
  smoke.held = false
  const waiting = smoke.waiters.splice(0)
  await act(async () => {
    for (const answer of waiting) answer()
    await Promise.resolve()
  })
}

describe('People, while the role is unread (finding 582)', () => {
  it('a cold HR link says it is loading until the role is read, then draws HR with no line', async () => {
    smoke.held = true
    renderPeopleAt('/people?tab=hr', 'dev')
    // The role read is out and has not answered: the body is not blank.
    await waitFor(() => expect(smoke.roleAsks).toBeGreaterThan(0))
    expect((await screen.findByTestId('people-role-reading')).textContent).toBe('Loading what you can open…')
    expect(currentTab()).toBe('hr')
    expect(screen.queryByRole('tab', { name: 'HR' })).toBeNull()
    await release()
    await waitFor(() => expect(screen.getByRole('tab', { name: 'HR' }).getAttribute('aria-selected')).toBe('true'))
    expect(screen.queryByTestId('people-role-reading')).toBeNull()
    expect(currentTab()).toBe('hr')
  })

  it('a section everyone may open draws with no Loading line while the role is unread', async () => {
    smoke.held = true
    renderPeopleAt('/people?tab=users', 'dev')
    await waitFor(() => expect(smoke.roleAsks).toBeGreaterThan(0))
    expect(screen.queryByTestId('people-role-reading')).toBeNull()
    await release()
  })

  it('a role read that is refused says why, and a dev’s HR link is not sent to Users', async () => {
    smoke.refusal = { code: '42501', message: 'permission denied for table users' }
    renderPeopleAt('/people?tab=hr', 'dev')
    await waitFor(() => expect(smoke.roleAsks).toBeGreaterThan(0))
    // The failure says what could not be read and why. A refusal offers no Retry: reading again would be refused again.
    await waitFor(() => expect(document.body.textContent ?? '').toContain("You don't have access to this role."))
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
    // The link stands: a failed read is not *no role*, so nothing bounces it.
    expect(currentTab()).toBe('hr')
    expect(screen.queryByTestId('people-role-reading')).toBeNull()
  })
})
