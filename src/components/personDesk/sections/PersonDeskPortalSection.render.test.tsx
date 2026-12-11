// @vitest-environment jsdom
/**
 * The desk's Portal row (finding 1100): a sub never given a page reads *No link yet* with **Create their link**,
 * never *On · Copy the link*. The press makes the link as the globe's own does, and the row then reads On.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  links: [] as Array<{ person_id: string; revoked_at: string | null }>,
  rpc: vi.fn(async (..._args: unknown[]) => ({ data: { token: 'made' } as Record<string, unknown>, error: null })),
  toast: vi.fn(),
  role: 'dev' as string,
}))

vi.mock('../../../lib/supabase', () => {
  const answer = (table: string) => (table === 'sub_portal_links' ? { data: h.links, error: null } : { data: [], count: 0, error: null })
  const chain = (table: string) => {
    const c: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'order', 'limit']) c[m] = () => c
    c.then = (ok: (v: unknown) => unknown) => Promise.resolve(answer(table)).then(ok)
    return c
  }
  return { supabase: { from: (table: string) => chain(table), rpc: (...args: unknown[]) => h.rpc(...args) } }
})
vi.mock('../../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' }, role: h.role }) }))
vi.mock('../../../contexts/ToastContext', () => ({ useToastContext: () => ({ showToast: h.toast }) }))
vi.mock('../../../lib/navClickTelemetry', () => ({ recordNavClick: vi.fn() }))
vi.mock('../../people/SubPortalGlobeButton', () => ({ default: () => null }))

async function mount(personId: string) {
  // The hook keeps one list of links for the session, so each test reads it fresh.
  vi.resetModules()
  const { PersonDeskPortalSection } = await import('./PersonDeskPortalSection')
  render(<PersonDeskPortalSection personId={personId} displayName="ZZ Test Sub" changeKey={0} />)
}

beforeEach(() => {
  h.links = []
  h.role = 'dev'
  h.rpc.mockClear()
  h.toast.mockClear()
})
afterEach(cleanup)

describe('PersonDeskPortalSection', () => {
  it('a sub never given a page reads No link yet, and Create their link makes it', async () => {
    await mount('p-new')
    await waitFor(() => expect(screen.getByText('No link yet')).toBeTruthy())
    expect(screen.getByTestId('desk-portal-words').textContent).toBe('Nobody has been given their page.')
    expect(screen.queryByText('On')).toBeNull()
    fireEvent.click(screen.getByTestId('desk-portal-create'))
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('mint_sub_portal_link', { p_person_id: 'p-new', p_rotate: false }))
    await waitFor(() => expect(screen.getByText('On')).toBeTruthy())
    expect(screen.queryByTestId('desk-portal-create')).toBeNull()
    expect(h.toast).toHaveBeenCalledWith('Portal link created.', 'success')
  })

  it('a sub with a live link reads On and offers no new link', async () => {
    h.links = [{ person_id: 'p-live', revoked_at: null }]
    await mount('p-live')
    await waitFor(() => expect(screen.getByText('On')).toBeTruthy())
    expect(screen.getByTestId('desk-portal-words').textContent).toBe('Copy the link or manage it from the globe')
    expect(screen.queryByTestId('desk-portal-create')).toBeNull()
  })

  it('a portal turned off reads Off', async () => {
    h.links = [{ person_id: 'p-off', revoked_at: '2026-11-25T00:00:00Z' }]
    await mount('p-off')
    await waitFor(() => expect(screen.getByText('Off')).toBeTruthy())
    expect(screen.queryByTestId('desk-portal-create')).toBeNull()
  })

  it('a refusal says its reason and the row stays as it was', async () => {
    h.rpc.mockResolvedValueOnce({ data: { error: 'Not allowed for this person' }, error: null })
    await mount('p-new')
    await waitFor(() => expect(screen.getByTestId('desk-portal-create')).toBeTruthy())
    fireEvent.click(screen.getByTestId('desk-portal-create'))
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith('Not allowed for this person', 'error'))
    expect(screen.getByText('No link yet')).toBeTruthy()
  })

  it('a role the globe does not let manage a portal sees the words and no press', async () => {
    h.role = 'subcontractor'
    await mount('p-new')
    await waitFor(() => expect(screen.getByText('No link yet')).toBeTruthy())
    expect(screen.queryByTestId('desk-portal-create')).toBeNull()
  })
})
