// @vitest-environment jsdom
/**
 * People → Hours at a phone's width (punch list #523): the page draws the phone press rule on Hours, marks the
 * tab's own parts for it, and shows the pay tools (the Draft Payroll chip's place and Review Hours) under the switch
 * on all three views. A desk draws the tools over the sections, as it did.
 */
import type { ReactElement, ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

async function drawHours(phone: boolean) {
  installDomShims()
  stubPhoneWidth(phone)
  // A window that locks the page's scroll puts it back as it closes, and jsdom has no scroll to put back.
  window.scrollTo = (() => {}) as typeof window.scrollTo
  const view = render((<People />) as ReactElement, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ThemeProvider>
        <ToastProvider>
          <ConfirmDialogProvider>
            <MemoryRouter initialEntries={['/people?tab=hours']} future={{ v7_startTransition: false, v7_relativeSplatPath: true }}>
              {children}
            </MemoryRouter>
          </ConfirmDialogProvider>
        </ToastProvider>
      </ThemeProvider>
    ),
  })
  await waitFor(() => expect(screen.getAllByRole('button', { name: /Review Hours/ }).length).toBeGreaterThan(0), { timeout: 5000 })
  return view.container
}

const ruleDrawn = () => [...document.querySelectorAll('style')].some((s) => s.textContent === PAY_WINDOW_PHONE_CSS)

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
  resetRoleGateAnnouncements()
})

describe('People → Hours on a phone', () => {
  it('draws the phone press rule, and the pay tools under the switch on all three views', async () => {
    const page = await drawHours(true)
    expect(ruleDrawn()).toBe(true)
    const phone = page.querySelector<HTMLElement>('[data-hours-phone]')!
    expect(phone.hasAttribute('data-pay-window')).toBe(true)
    for (const view of ['Who’s in', 'Approvals', 'Week & sessions']) {
      fireEvent.click(within(phone).getByRole('tab', { name: new RegExp(`^${view}`) }))
      const tools = phone.querySelector<HTMLElement>('[data-hours-phone-tools]')!
      expect(within(tools).getByRole('button', { name: /Review Hours/ })).toBeTruthy()
      // Once on the page: the desk's place for the tools is not drawn too.
      expect(screen.getAllByRole('button', { name: /Review Hours/ })).toHaveLength(1)
    }
  })

  it('marks the tab’s own parts, so their presses stand a fingertip tall', async () => {
    const page = await drawHours(true)
    fireEvent.click(screen.getByRole('tab', { name: 'Week & sessions' }))
    for (const id of ['people-hours-pay-tools', 'people-hours-sections-nav', 'people-hours-week']) {
      expect(page.querySelector(`#${id}`)?.closest('[data-pay-window]'), id).not.toBeNull()
    }
    for (const section of ['people-hours-clock-strip', 'people-hours-grid']) {
      const head = page.querySelector(`#${section} [aria-expanded]`)
      expect(head?.closest('[data-pay-window]'), section).not.toBeNull()
    }
  })

  it('opens Review Hours from Who’s in', async () => {
    await drawHours(true)
    fireEvent.click(screen.getByRole('button', { name: /Review Hours/ }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })

  it('a desk draws the tools over the sections and no phone switch', async () => {
    const page = await drawHours(false)
    expect(page.querySelector('[data-hours-phone]')).toBeNull()
    expect(page.querySelector('#people-hours-pay-tools')).not.toBeNull()
    expect(screen.getAllByRole('button', { name: /Review Hours/ })).toHaveLength(1)
    // The rule is drawn at every width and speaks only at a phone's.
    expect(ruleDrawn()).toBe(true)
    expect(PAY_WINDOW_PHONE_CSS.replace(/@media \(max-width: 640px\) \{[^@]*/g, '').trim()).toBe('')
  })
})
