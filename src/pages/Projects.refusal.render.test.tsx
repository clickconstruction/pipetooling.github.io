// @vitest-environment jsdom
/**
 * Projects, a refused press (finding 1084, punch list #494): the database refuses **Add** on a project's
 * superintendent, and the page keeps its list with the reason over it. Before, the one `error` state the load uses
 * took the whole list off the page. Since finding 1087 the reason is drawn in the row that was pressed, not over the
 * top of the list, which a person on a row further down has scrolled past. Since finding 1106 the line is brought
 * into view when it draws, by the least scroll that shows it, since a row at the foot of the screen draws it under
 * the screen's edge. Since finding 1107 the ask waits for the Add window to let the page go, since the window's scroll
 * lock puts the page back as it closes and undid a scroll asked before. Every name is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import Projects from './Projects'
import { renderWithProviders, settle } from '../test/renderSmokeMocks'
import { acquireBodyScrollLock, resetBodyScrollLockForTests } from '../lib/bodyScrollLock'

const PROJECT = { id: 'p-1', name: 'ZZ Test Sample Tower', address: null, description: null, status: 'active', customer_id: null, master_user_id: null, customers: null, users: null, gc_projects: { project_id: 'p-1' } }
const OTHER = { ...PROJECT, id: 'p-2', name: 'ZZ Test Sample Annex', gc_projects: { project_id: 'p-2' } }
const SUPERINTENDENT = { id: 'u-sup', name: 'Sample superintendent', email: 'sample.super@example.com' }
const REFUSAL = { message: 'new row violates row-level security policy for table "project_superintendents"', code: '42501' }

vi.mock('../lib/supabase', () => {
  /** A chainable read that answers by its table, and an insert the database refuses. */
  function builder(table: string) {
    let single = false
    let inserted = false
    const answer = () => {
      if (inserted) return { data: null, error: REFUSAL }
      if (table === 'users') return { data: single ? { role: 'dev' } : [SUPERINTENDENT], error: null }
      if (table === 'projects') return { data: [OTHER, PROJECT], error: null }
      return { data: single ? null : [], error: null }
    }
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'is', 'in', 'order', 'limit', 'delete', 'neq', 'not', 'or']) b[m] = () => b
    b.insert = () => {
      inserted = true
      return b
    }
    b.single = () => {
      single = true
      return b
    }
    b.maybeSingle = b.single
    b.then = (ok?: (v: unknown) => unknown, no?: (e: unknown) => unknown) => Promise.resolve(answer()).then(ok, no)
    return b
  }
  return { supabase: { from: (table: string) => builder(table), rpc: () => Promise.resolve({ data: null, error: null }) } }
})
vi.mock('../hooks/useAuth', async () => (await import('../test/renderSmokeMocks')).useAuthModuleMock({ role: 'dev', profileName: 'Robert' }))

// jsdom lays nothing out and has no `scrollIntoView`: the page's ask is caught here, with the element it was made on.
const broughtIntoView = vi.fn<(this: Element, options?: boolean | ScrollIntoViewOptions) => void>()
beforeEach(() => {
  broughtIntoView.mockClear()
  Element.prototype.scrollIntoView = broughtIntoView
})
afterEach(() => {
  cleanup()
  resetBodyScrollLockForTests()
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
})

describe('Projects: a press the database refuses', () => {
  it('keeps the list on the page and says why in the row that was pressed', async () => {
    renderWithProviders(<Projects />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add superintendent to ZZ Test Sample Tower' }))
    await settle()
    fireEvent.change(screen.getByLabelText('Choose superintendent'), { target: { value: 'u-sup' } })
    // Nothing is refused yet, so the page has not been moved.
    expect(broughtIntoView).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(/^Failed to assign superintendent: /)
    // The reason is in the pressed project's own row, and in no other.
    const row = alert.closest('li')
    expect(row?.textContent).toContain('ZZ Test Sample Tower')
    expect(row?.textContent).not.toContain('ZZ Test Sample Annex')
    expect(document.querySelectorAll('[data-projects-press-error]').length).toBe(1)
    // The list is still there, with its press, and the window has closed.
    await waitFor(() => expect(screen.queryByLabelText('Choose superintendent')).toBeNull())
    expect(screen.getByRole('button', { name: 'Add superintendent to ZZ Test Sample Tower' })).toBeTruthy()
    expect(screen.getAllByText('ZZ Test Sample Tower').length).toBeGreaterThan(0)
  })

  it('brings the refusal’s line into view when it draws, by the nearest edge, once (finding 1106)', async () => {
    renderWithProviders(<Projects />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add superintendent to ZZ Test Sample Tower' }))
    await settle()
    fireEvent.change(screen.getByLabelText('Choose superintendent'), { target: { value: 'u-sup' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    const alert = await screen.findByRole('alert')
    await waitFor(() => expect(screen.queryByLabelText('Choose superintendent')).toBeNull())
    // The ask is made on the line itself, and for the least scroll: none when the line already shows.
    expect(broughtIntoView).toHaveBeenCalledTimes(1)
    expect(broughtIntoView.mock.instances[0]).toBe(alert)
    expect(broughtIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' })
    // The line keeps clear of the app's bars at either edge.
    expect(alert.style.scrollMargin).toContain('--app-bottom-chrome')
  })

  it('waits for the Add window to let the page go before it asks (finding 1107)', async () => {
    renderWithProviders(<Projects />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add superintendent to ZZ Test Sample Tower' }))
    await settle()
    // The app's sentinel holds the page under an open window. This render has no sentinel, so the lock is taken by hand.
    const scrollTo = vi.fn()
    const letGo = acquireBodyScrollLock(document.documentElement, { scrollY: 120, scrollTo })
    fireEvent.change(screen.getByLabelText('Choose superintendent'), { target: { value: 'u-sup' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    const alert = await screen.findByRole('alert')
    await waitFor(() => expect(screen.queryByLabelText('Choose superintendent')).toBeNull())
    await settle()
    // The line is drawn and the page is still pinned: nothing is asked, since the lock would undo it.
    expect(broughtIntoView).not.toHaveBeenCalled()
    letGo()
    // The lock puts the page back first, and the ask comes after it.
    expect(scrollTo).toHaveBeenCalledWith(0, 120)
    expect(broughtIntoView).toHaveBeenCalledTimes(1)
    expect(broughtIntoView.mock.instances[0]).toBe(alert)
    expect(scrollTo.mock.invocationCallOrder[0]).toBeLessThan(broughtIntoView.mock.invocationCallOrder[0]!)
  })
})
