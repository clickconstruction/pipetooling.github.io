// @vitest-environment jsdom
/**
 * People draws one rule for every tab that holds a typed box at 16 px on a phone (v2.9899). An iPhone zooms the
 * whole page when a smaller box takes focus. The pay tabs had the size from their own rule; the other tabs had none.
 * jsdom reads no media rule, so this checks that the page draws the rule on a tab outside Pay, once, and what it says.
 */
import type { ReactElement, ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '../contexts/ToastContext'
import { ConfirmDialogProvider } from '../contexts/ConfirmDialogContext'
import { ThemeProvider } from '../contexts/ThemeContext'

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub, SMOKE_AUTH_USER_ID } = await import('../test/renderSmokeMocks')
  const generic = makeSupabaseStub()
  /** The signed-in user's own row, so the page reads a dev, who has Hours and Pay. Every other read is empty. */
  const me = [{ id: SMOKE_AUTH_USER_ID, name: 'Smoke Dev', email: 'smoke@example.com', role: 'dev', phone: null, notes: null }]
  function usersBuilder(): Record<string, unknown> {
    const build = (single: boolean): Record<string, unknown> => {
      const result = () => Promise.resolve({ data: single ? me[0] : me, error: null, count: me.length })
      const b: Record<string, unknown> = {}
      for (const m of ['select', 'insert', 'update', 'upsert', 'delete', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in', 'or', 'not', 'contains', 'filter', 'order', 'range', 'limit', 'abortSignal']) b[m] = () => b
      b.single = () => build(true)
      b.maybeSingle = () => build(true)
      b.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => result().then(f, r)
      b.catch = (r?: (e: unknown) => unknown) => result().catch(r)
      b.finally = (fin?: () => void) => result().finally(fin)
      return b
    }
    return build(false)
  }
  return { supabase: { ...generic, from: (table: string) => (table === 'users' ? usersBuilder() : (generic.from as () => unknown)()) } }
})
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock()
})

import People from './People'
import { installDomShims } from '../test/renderSmokeMocks'
import { stubPhoneWidth } from '../test/phoneWidth'
import { resetRoleGateAnnouncements } from '../hooks/useRoleGate'
import { PAY_WINDOW_PHONE_CSS } from '../lib/pay/payWindowPhone'
import { PEOPLE_TYPED_BOX_PHONE_CSS } from '../lib/people/peopleTypedBoxPhone'

async function drawPeople(tab: string, phone: boolean) {
  installDomShims()
  stubPhoneWidth(phone)
  window.scrollTo = (() => {}) as typeof window.scrollTo
  const view = render((<People />) as ReactElement, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ThemeProvider>
        <ToastProvider>
          <ConfirmDialogProvider>
            <MemoryRouter initialEntries={[`/people?tab=${tab}`]} future={{ v7_startTransition: false, v7_relativeSplatPath: true }}>
              {children}
            </MemoryRouter>
          </ConfirmDialogProvider>
        </ToastProvider>
      </ThemeProvider>
    ),
  })
  await waitFor(() => expect(screen.getByRole('tablist', { name: 'People sections' })).toBeTruthy())
  return view
}

const typedBoxRules = (root: HTMLElement) => Array.from(root.querySelectorAll('style[data-people-typed-boxes]'))
const stylesWith = (root: HTMLElement, css: string) => Array.from(root.querySelectorAll('style')).filter((s) => s.textContent === css)

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
  resetRoleGateAnnouncements()
})

describe('People: every typed box at 16 px on a phone', () => {
  it.each(['users', 'person', 'feedback', 'vehicles'])('draws the rule once on %s, a tab outside Pay', async (tab) => {
    const view = await drawPeople(tab, true)
    const rules = typedBoxRules(view.container)
    expect(rules).toHaveLength(1)
    expect(rules[0]!.textContent).toBe(PEOPLE_TYPED_BOX_PHONE_CSS)
    // Nothing is held here about the pay rule. A tab outside Pay may draw it for its own presses, as Feedback and
    // Vehicles do once their phone PRs land, and the People-wide rule is drawn once beside it either way.
  })

  it('draws it beside the pay rule on Hours, which keeps its own', async () => {
    const view = await drawPeople('hours', true)
    expect(typedBoxRules(view.container)).toHaveLength(1)
    // At least once: a part of Hours may draw the pay rule for itself as well.
    expect(stylesWith(view.container, PAY_WINDOW_PHONE_CSS).length).toBeGreaterThanOrEqual(1)
  })

  it('a desk has the rule in the page and takes nothing from it: it is held to 640 px and under', async () => {
    const view = await drawPeople('users', false)
    const rules = typedBoxRules(view.container)
    expect(rules).toHaveLength(1)
    expect(rules[0]!.textContent!.startsWith('@media (max-width: 640px)')).toBe(true)
  })
})
