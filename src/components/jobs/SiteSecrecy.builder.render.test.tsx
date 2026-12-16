// @vitest-environment jsdom
/**
 * **Secrecy on this site**, the builder's door (punch list #451): the Turn on panel offers **Build one from settings**
 * when the library holds a paper built from settings; the window's kept paper is read into the list and picked; and a
 * kept paper's row says its level and whether an attorney read it, before it is picked. Made-up names only.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SiteSecrecyIo } from '../../lib/addresses/siteSecrecyIo'
import type { BookPaperRow } from '../../lib/jobs/jobPapers'
import { demoBuiltRow, demoKeptRow } from '../../test/fixtures/keptPaperDemo'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { SiteSecrecy } from './SiteSecrecy'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'controller' })
})
vi.mock('../documents/AgreementsContractLibrary', () => ({ AgreementsContractLibrary: () => null }))
// The builder's window is its own file's. Here it says what it was handed, and its presses stand for a keep and its ×.
vi.mock('../contracts/KeptPaperBuilderWindow', () => ({
  KeptPaperBuilderWindow: (p: { book: unknown[]; onClose: () => void; onKept: (id: string) => void }) => (
    <div data-testid="builder-window" data-rows={String(p.book.length)}>
      <button type="button" onClick={() => p.onKept('kept-new')}>
        fake keep
      </button>
      <button type="button" onClick={p.onClose}>
        fake close
      </button>
    </div>
  ),
}))

const SITE = { developmentId: 'dev-1' }
const hand: BookPaperRow = { id: 'hand-1', document_name: 'Written by hand', book_body_html: '<p>Placeholder.</p>', book_body_format: 'html', audience: 'staff', tags: ['secrecy'] }
const built = (read: number | null = null) => demoBuiltRow(read) as unknown as BookPaperRow
const kept = (id: string, name: string, revision: number) => demoKeptRow(id, name, 'Strict', revision) as unknown as BookPaperRow

function fakeIo(over: Partial<SiteSecrecyIo> = {}): SiteSecrecyIo {
  return {
    readLive: vi.fn(async () => null),
    readCounts: vi.fn(async () => ({ jobs: 3, signed: 0 })),
    preview: vi.fn(async () => ({ jobs: 3, people: 12 })),
    readBook: vi.fn(async () => [hand]),
    turnOn: vi.fn(async () => ({ id: 'site-1', jobs: 3 })),
    turnOff: vi.fn(async () => undefined),
    ...over,
  }
}
async function openPanel() {
  fireEvent.click(within(await screen.findByTestId('site-secrecy')).getByRole('button', { name: 'Turn on secrecy for this site' }))
  return screen.findByTestId('site-secrecy-panel')
}

afterEach(() => cleanup())

describe('SiteSecrecy, the builder’s door', () => {
  it('offers Build one from settings when the library holds a built paper, and picks the paper the window kept', async () => {
    const readBook = vi.fn<SiteSecrecyIo['readBook']>(async () => [hand, built()])
    const io = fakeIo({ readBook })
    renderWithProviders(<SiteSecrecy site={SITE} role="dev" io={io} />)
    const panel = await openPanel()
    await within(panel).findByRole('radio', { name: /Written by hand/ })
    // The built paper is not in the list: a site cannot take one. Its words can be kept as one that is.
    expect(within(panel).queryByRole('radio', { name: /ZZ Test built paper/ })).toBeNull()
    expect(screen.queryByTestId('builder-window')).toBeNull()
    fireEvent.click(within(panel).getByRole('button', { name: 'Build one from settings' }))
    expect((await screen.findByTestId('builder-window')).getAttribute('data-rows')).toBe('2')
    // The window keeps a paper: it closes, the library is read again, and the kept paper is picked.
    readBook.mockResolvedValue([hand, built(), kept('kept-new', 'ZZ Test kept paper', 3)])
    fireEvent.click(screen.getByRole('button', { name: 'fake keep' }))
    await waitFor(() => expect(screen.queryByTestId('builder-window')).toBeNull())
    const row = await within(panel).findByRole('radio', { name: /ZZ Test kept paper/ })
    await waitFor(() => expect(row.getAttribute('aria-checked')).toBe('true'))
    expect((within(panel).getByRole('button', { name: 'Turn it on and ask 12 people to sign' }) as HTMLButtonElement).disabled).toBe(false)
    // Its row says where its words came from, and nothing of a read not given (punch list #457, call 8).
    expect(within(row).getByText('Made from ZZ Test built paper, revision 3, at Strict.')).toBeTruthy()
    expect(row.textContent).not.toMatch(/attorney/i)
  })

  it('a kept paper says a read that was marked, in green, and never that one is missing; a paper written by hand says nothing', async () => {
    const io = fakeIo({ readBook: vi.fn(async () => [hand, built(2), kept('k-read', 'Kept from revision 2', 2), kept('k-unread', 'Kept from revision 3', 3)]) })
    renderWithProviders(<SiteSecrecy site={SITE} role="assistant" io={io} />)
    const panel = await openPanel()
    const read = await within(panel).findByRole('radio', { name: /Kept from revision 2/ })
    expect(read.querySelector('[data-kept-read]')?.getAttribute('data-kept-read')).toBe('read')
    expect(within(read).getByText('Made from ZZ Test built paper, revision 2, at Strict. Read by an attorney.')).toBeTruthy()
    const unread = within(panel).getByRole('radio', { name: /Kept from revision 3/ })
    expect(unread.querySelector('[data-kept-read]')?.getAttribute('data-kept-read')).toBe('')
    expect(within(unread).getByText('Made from ZZ Test built paper, revision 3, at Strict.')).toBeTruthy()
    expect(unread.textContent).not.toMatch(/Not yet read/)
    // Not refused: it can be picked like any other.
    expect((unread as HTMLButtonElement).disabled).toBe(false)
    expect(within(panel).getByRole('radio', { name: /Written by hand/ }).querySelector('[data-kept-read]')).toBeNull()
  })

  it('with nothing to pick, the empty line offers the library or the builder', async () => {
    const io = fakeIo({ readBook: vi.fn(async () => [built()]) })
    renderWithProviders(<SiteSecrecy site={SITE} role="dev" io={io} />)
    const panel = await openPanel()
    expect(await within(panel).findByText('Nothing in the Contract library is marked as a secrecy agreement yet.')).toBeTruthy()
    expect(within(panel).getByRole('button', { name: 'Open the Contract library' })).toBeTruthy()
    fireEvent.click(within(panel).getByRole('button', { name: 'Build one from settings' }))
    expect(await screen.findByTestId('builder-window')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'fake close' }))
    await waitFor(() => expect(screen.queryByTestId('builder-window')).toBeNull())
  })

  it('offers the office’s other three roles the library alone: the builder is a dev’s (punch list #457, step 9)', async () => {
    for (const role of ['master_technician', 'assistant', 'controller']) {
      const io = fakeIo({ readBook: vi.fn(async () => [hand, built()]) })
      renderWithProviders(<SiteSecrecy site={SITE} role={role} io={io} />)
      const panel = await openPanel()
      await within(panel).findByRole('radio', { name: /Written by hand/ })
      expect(within(panel).getByRole('button', { name: 'Open the Contract library' })).toBeTruthy()
      expect(within(panel).queryByRole('button', { name: 'Build one from settings' })).toBeNull()
      cleanup()
    }
  })

  it('offers Build one from settings whatever the library holds, and opens the window with no built paper in it', async () => {
    const io = fakeIo()
    renderWithProviders(<SiteSecrecy site={SITE} role="dev" io={io} />)
    const panel = await openPanel()
    await within(panel).findByRole('radio', { name: /Written by hand/ })
    // The press is there with no paper built from settings: on the live site nobody had a way to the builder.
    fireEvent.click(within(panel).getByRole('button', { name: 'Build one from settings' }))
    // The window opens, handed the library as it is. What it says with nothing to build from is its own smoke's.
    expect((await screen.findByTestId('builder-window')).getAttribute('data-rows')).toBe('1')
  })
})
