// @vitest-environment jsdom
/**
 * The guide browser records an open (punch list #187 PR 1, v2.5897): one `ui_nav_clicks` row per
 * open, `guide_opened` with the door the address names, none again on a re-render, and
 * `guide_missing` with the not-found line for a slug no guide answers.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { GuideBrowser } from './GuideBrowser'
import { ToastProvider } from '../contexts/ToastContext'
import { installDomShims } from '../test/renderSmokeMocks'

vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'assistant' })
})

const inserts: Array<{ table: string; row: Record<string, unknown> }> = []
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => ({
      insert: (row: Record<string, unknown>) => {
        inserts.push({ table, row })
        return Promise.resolve({ data: null, error: null })
      },
    }),
  },
}))

/** The address as the router holds it, so the test can see the door leave it. */
function Probe() {
  const l = useLocation()
  return (
    <>
      <span data-testid="loc">{l.search}</span>
      <span data-testid="loc-hash">{l.hash}</span>
    </>
  )
}

function tree(path: string) {
  return (
    <ToastProvider>
      <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <GuideBrowser />
        <Probe />
      </MemoryRouter>
    </ToastProvider>
  )
}

const clickRows = () => inserts.filter((i) => i.table === 'ui_nav_clicks').map((i) => i.row)

describe('GuideBrowser records a guide open', () => {
  it('writes one guide_opened row with the door the address names, and none again on a re-render', async () => {
    installDomShims()
    inserts.length = 0
    const r = render(tree('/help?g=quickfill&via=walk'))
    await waitFor(() => expect(clickRows()).toHaveLength(1))
    expect(clickRows()[0]).toMatchObject({ control: 'guide_opened', target: '/help?g=quickfill#via=walk', role: 'assistant' })
    r.rerender(tree('/help?g=quickfill&via=walk'))
    await new Promise((res) => setTimeout(res, 20))
    expect(clickRows()).toHaveLength(1)
    // The door leaves the address once recorded, so a copied address carries the guide alone.
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('?g=quickfill'))
  })

  it('a slug no guide answers records guide_missing as a link and shows the not-found line', async () => {
    installDomShims()
    inserts.length = 0
    render(tree('/help?g=not-a-guide-at-all'))
    await waitFor(() => expect(clickRows()).toHaveLength(1))
    expect(clickRows()[0]).toMatchObject({ control: 'guide_missing', target: '/help?g=not-a-guide-at-all#via=link' })
    expect(screen.getByText(/That guide wasn.t found/)).toBeTruthy()
  })
})

describe('GuideBrowser opens a renamed guide by its old address (v2.7050)', () => {
  it('the Farm Mode address opens the Task Mode guide, counts it as that guide and rewrites the address', async () => {
    installDomShims()
    inserts.length = 0
    render(tree('/help?g=farm-mode&via=share'))
    await waitFor(() => expect(clickRows()).toHaveLength(1))
    expect(clickRows()[0]).toMatchObject({ control: 'guide_opened', target: '/help?g=task-mode#via=share' })
    expect(screen.getByRole('heading', { name: 'How do I use Task Mode to see only my checklist?' })).toBeTruthy()
    expect(screen.queryByText(/That guide wasn.t found/)).toBeNull()
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('?g=task-mode'))
  })
})

describe('GuideBrowser lands on a heading of another guide (finding 1091)', () => {
  it('a link from one guide to a heading of another opens that guide, keeps the heading on the address and goes to it', async () => {
    installDomShims()
    inserts.length = 0
    const landed: string[] = []
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
      landed.push(this.id)
    })
    try {
      render(tree('/help?g=know-where-the-team-is'))
      await waitFor(() => expect(clickRows()).toHaveLength(1))
      const link = document.querySelector<HTMLAnchorElement>('a[data-guide="job-mode-clocking"][data-guide-anchor="when-you-clock-in-away-from-the-job"]')
      expect(link, 'the guide links to the heading of the clock guide').toBeTruthy()
      fireEvent.click(link!)
      await waitFor(() => expect(screen.getByRole('heading', { name: 'How do I clock in and out with Job Mode?' })).toBeTruthy())
      // The door leaves the address, and the heading stays on it.
      await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('?g=job-mode-clocking'))
      expect(screen.getByTestId('loc-hash').textContent).toBe('#when-you-clock-in-away-from-the-job')
      expect(landed).toContain('when-you-clock-in-away-from-the-job')
      expect(document.getElementById('when-you-clock-in-away-from-the-job')?.tagName).toMatch(/^H[23]$/)
      const rows = clickRows()
      expect(rows[rows.length - 1]).toMatchObject({ control: 'guide_opened', target: '/help?g=job-mode-clocking#via=guide' })
    } finally {
      scroll.mockRestore()
    }
  })

  it('an old address with a heading keeps the heading when the address is rewritten to the name that lasts', async () => {
    installDomShims()
    inserts.length = 0
    const landed: string[] = []
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
      landed.push(this.id)
    })
    try {
      render(tree('/help?g=farm-mode&via=share#turning-it-off'))
      await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('?g=task-mode'))
      expect(screen.getByTestId('loc-hash').textContent).toBe('#turning-it-off')
      expect(landed).toContain('turning-it-off')
    } finally {
      scroll.mockRestore()
    }
  })
})

describe('GuideBrowser search', () => {
  it('a search no guide matches names it and offers Clear the search, which empties the box', () => {
    installDomShims()
    render(tree('/help'))
    const box = screen.getByLabelText('How do I…') as HTMLInputElement
    fireEvent.change(box, { target: { value: 'zzqxv' } })
    expect((document.querySelector('[data-empty-state]') as HTMLElement).textContent).toBe('No guides match ‘zzqxv’. Clear the search')
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(box.value).toBe('')
    expect(document.querySelector('[data-empty-state]')).toBeNull()
  })
})
