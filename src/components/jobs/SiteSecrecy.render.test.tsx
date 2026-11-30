// @vitest-environment jsdom
/**
 * **Secrecy on this site** (punch list #439, piece 4): the block's wiring, with a fake for its reads and presses.
 * Made-up names only.
 */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SiteSecrecyRow } from '../../lib/addresses/siteSecrecy'
import type { SiteSecrecyIo } from '../../lib/addresses/siteSecrecyIo'
import type { BookPaperRow } from '../../lib/jobs/jobPapers'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { SiteSecrecy } from './SiteSecrecy'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
// The retry panel reads the sign-in. The block itself takes its role as a prop.
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'assistant' })
})

// The Contract library is its own file's window. Here it says it is open, and its presses stand for a save and its ×.
vi.mock('../documents/AgreementsContractLibrary', () => ({
  AgreementsContractLibrary: (p: { open: boolean; onClose: () => void; onChanged?: () => void; onQuickSend?: unknown }) =>
    p.open ? (
      <div data-testid="library-window" data-sends={String(p.onQuickSend != null)}>
        <button type="button" onClick={p.onChanged}>
          fake save
        </button>
        <button type="button" onClick={p.onClose}>
          fake close
        </button>
      </div>
    ) : null,
}))

const SITE = { developmentId: 'dev-1' }
const book: BookPaperRow[] = [
  { id: 'book-sec', document_name: 'ZZ Test site secrecy paper', book_body_html: '<p>Say nothing.</p>', book_body_format: 'html', audience: 'staff', tags: ['secrecy'] },
  { id: 'book-blank', document_name: 'Blank paper', book_body_html: '', book_body_format: 'html', audience: 'staff', tags: ['secrecy'] },
  { id: 'book-set', document_name: 'Sample secrecy paper', book_body_html: null, book_body_format: 'html', audience: 'sub', settings_def: { settings: [], fields: [], levels: [] } },
]
const ON: SiteSecrecyRow = { id: 'site-1', development_id: 'dev-1', address_key: null, address: null, book_document_id: 'book-sec', paper_name: 'ZZ Test site secrecy paper', turned_on_at: '2026-11-27T18:00:00Z', turned_off_at: null }

function fakeIo(over: Partial<SiteSecrecyIo> = {}): SiteSecrecyIo {
  return {
    readLive: vi.fn(async () => null),
    readCounts: vi.fn(async () => ({ jobs: 3, signed: 5 })),
    preview: vi.fn(async () => ({ jobs: 3, people: 12 })),
    readBook: vi.fn(async () => book),
    turnOn: vi.fn(async () => ({ id: 'site-1', jobs: 3 })),
    turnOff: vi.fn(async () => undefined),
    ...over,
  }
}

afterEach(() => cleanup())

describe('SiteSecrecy', () => {
  it('off, the office reads what it does, and the press opens the panel that counts before its last press', async () => {
    const readLive = vi.fn<SiteSecrecyIo['readLive']>(async () => null)
    const io = fakeIo({ readLive })
    renderWithProviders(<SiteSecrecy site={SITE} role="assistant" io={io} />)
    const block = await screen.findByTestId('site-secrecy')
    expect(block.getAttribute('data-secrecy')).toBe('off')
    expect(within(block).getByText('Off')).toBeTruthy()
    // Nothing is counted and no paper is read until the press.
    expect(io.preview).not.toHaveBeenCalled()
    expect(io.readBook).not.toHaveBeenCalled()
    fireEvent.click(within(block).getByRole('button', { name: 'Turn on secrecy for this site' }))
    const panel = await screen.findByTestId('site-secrecy-panel')
    expect(await within(panel).findByText('3 jobs')).toBeTruthy()
    expect(within(panel).getByText('12 people')).toBeTruthy()
    expect(io.preview).toHaveBeenCalledWith(SITE)
    // A paper built from settings is not offered. One with no words is there, dead.
    const picks = within(panel).getAllByRole('radio')
    expect(picks.map((p) => p.textContent)).toEqual(['Blank paperNo words yet. Write it in the Contract library first.', 'ZZ Test site secrecy paperFrom the Contract library'])
    expect((picks[0] as HTMLButtonElement).disabled).toBe(true)
    // The last press is dead until a paper is picked, and it names its count.
    const last = within(panel).getByRole('button', { name: 'Turn it on and ask 12 people to sign' }) as HTMLButtonElement
    expect(last.disabled).toBe(true)
    fireEvent.click(picks[1]!)
    expect(picks[1]!.getAttribute('aria-checked')).toBe('true')
    expect(last.disabled).toBe(false)
    readLive.mockResolvedValue(ON)
    fireEvent.click(last)
    await waitFor(() => expect(io.turnOn).toHaveBeenCalledWith(SITE, 'book-sec'))
    expect(await screen.findByText('Secrecy is on. 3 jobs now ask for the paper.')).toBeTruthy()
    // The block reads again and draws the on state.
    await waitFor(() => expect(screen.getByTestId('site-secrecy').getAttribute('data-secrecy')).toBe('on'))
    expect(screen.queryByTestId('site-secrecy-panel')).toBeNull()
  })

  it('Not yet closes the panel and writes nothing', async () => {
    const io = fakeIo()
    renderWithProviders(<SiteSecrecy site={SITE} role="dev" io={io} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on secrecy for this site' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Not yet' }))
    expect(screen.queryByTestId('site-secrecy-panel')).toBeNull()
    expect(io.turnOn).not.toHaveBeenCalled()
  })

  it('a refusal says its reason in the panel and leaves it open', async () => {
    const io = fakeIo({ turnOn: vi.fn(async () => Promise.reject(new Error('Blank paper has no words yet. Write it in the Contract Book first.'))) })
    renderWithProviders(<SiteSecrecy site={SITE} role="controller" io={io} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on secrecy for this site' }))
    const panel = await screen.findByTestId('site-secrecy-panel')
    fireEvent.click((await within(panel).findAllByRole('radio'))[1]!)
    fireEvent.click(await within(panel).findByRole('button', { name: 'Turn it on and ask 12 people to sign' }))
    expect((await within(panel).findByRole('alert')).textContent).toBe('Blank paper has no words yet. Write it in the Contract Book first.')
    expect(screen.getByTestId('site-secrecy-panel')).toBeTruthy()
  })

  it('on, it says since when, the paper and the counts, and Turn it off asks first', async () => {
    const readLive = vi.fn<SiteSecrecyIo['readLive']>(async () => ON)
    const io = fakeIo({ readLive })
    renderWithProviders(<SiteSecrecy site={SITE} role="master_technician" io={io} />)
    const block = await screen.findByTestId('site-secrecy')
    expect(block.getAttribute('data-secrecy')).toBe('on')
    expect(within(block).getByText('Nov 27')).toBeTruthy()
    expect(within(block).getByText('ZZ Test site secrecy paper')).toBeTruthy()
    expect(await within(block).findByText('3 jobs')).toBeTruthy()
    expect(within(block).getByText('5 people')).toBeTruthy()
    expect(io.readCounts).toHaveBeenCalledWith('site-1')
    fireEvent.click(within(block).getByRole('button', { name: 'Turn it off…' }))
    expect(await screen.findByText('Turn off secrecy for this site?')).toBeTruthy()
    expect(screen.getByText('The 3 jobs here open at once. Every signature on ZZ Test site secrecy paper is kept. Turn it on again and only people who never signed are asked.')).toBeTruthy()
    expect(io.turnOff).not.toHaveBeenCalled()
    readLive.mockResolvedValue(null)
    fireEvent.click(screen.getByRole('button', { name: 'Turn secrecy off' }))
    await waitFor(() => expect(io.turnOff).toHaveBeenCalledWith('site-1'))
    await waitFor(() => expect(screen.getByTestId('site-secrecy').getAttribute('data-secrecy')).toBe('off'))
  })

  it('tells its page whether it is on, and stands at the place the page’s chip jumps to (finding 20)', async () => {
    const onOn = vi.fn()
    const off = renderWithProviders(<SiteSecrecy site={SITE} role="assistant" io={fakeIo({ readLive: vi.fn<SiteSecrecyIo['readLive']>(async () => null) })} onOn={onOn} />)
    const block = await screen.findByTestId('site-secrecy')
    expect(block.id).toBe('site-secrecy-block')
    await waitFor(() => expect(onOn).toHaveBeenLastCalledWith(false))
    off.unmount()
    renderWithProviders(<SiteSecrecy site={SITE} role="assistant" io={fakeIo({ readLive: vi.fn<SiteSecrecyIo['readLive']>(async () => ON) })} onOn={onOn} />)
    await waitFor(() => expect(onOn).toHaveBeenLastCalledWith(true))
  })

  it('Keep it on leaves it on', async () => {
    const io = fakeIo({ readLive: vi.fn(async () => ON) })
    renderWithProviders(<SiteSecrecy site={SITE} role="assistant" io={io} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Turn it off…' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Keep it on' }))
    expect(io.turnOff).not.toHaveBeenCalled()
    expect(screen.getByTestId('site-secrecy').getAttribute('data-secrecy')).toBe('on')
  })

  it('a count of the signed that could not be read leaves its line out', async () => {
    const io = fakeIo({ readLive: vi.fn(async () => ON), readCounts: vi.fn(async () => ({ jobs: 2, signed: null })) })
    renderWithProviders(<SiteSecrecy site={SITE} role="assistant" io={io} />)
    const block = await screen.findByTestId('site-secrecy')
    expect(await within(block).findByText('2 jobs')).toBeTruthy()
    expect(within(block).queryByText('Signed')).toBeNull()
  })

  it('the estimator reads both states and has no press', async () => {
    const { unmount } = renderWithProviders(<SiteSecrecy site={SITE} role="estimator" io={fakeIo()} />)
    const off = await screen.findByTestId('site-secrecy')
    expect(within(off).getByText('The office turns secrecy on and off.')).toBeTruthy()
    expect(within(off).queryByRole('button')).toBeNull()
    unmount()
    renderWithProviders(<SiteSecrecy site={SITE} role="estimator" io={fakeIo({ readLive: vi.fn(async () => ON) })} />)
    const on = await screen.findByTestId('site-secrecy')
    expect(within(on).getByText('ZZ Test site secrecy paper')).toBeTruthy()
    expect(within(on).queryByRole('button')).toBeNull()
  })

  it('on a lone job the site is its address, the lead says so, and the neighbour is told when it turns on', async () => {
    const lone = { address: '12 Sample St' }
    const readLive = vi.fn<SiteSecrecyIo['readLive']>(async () => null)
    const io = fakeIo({ readLive })
    const onChanged = vi.fn()
    renderWithProviders(<SiteSecrecy site={lone} role="assistant" boxed={false} onChanged={onChanged} io={io} testId="job-site-secrecy" />)
    const block = await screen.findByTestId('job-site-secrecy')
    expect(within(block).getByText(/every job at this address/)).toBeTruthy()
    fireEvent.click(within(block).getByRole('button', { name: 'Turn on secrecy for this site' }))
    fireEvent.click((await screen.findAllByRole('radio'))[1]!)
    readLive.mockResolvedValue({ ...ON, development_id: null, address_key: '12 sample street', address: '12 Sample St' })
    fireEvent.click(await screen.findByRole('button', { name: 'Turn it on and ask 12 people to sign' }))
    await waitFor(() => expect(io.turnOn).toHaveBeenCalledWith(lone, 'book-sec'))
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
    expect(io.preview).toHaveBeenCalledWith(lone)
  })

  it('a job in a development reads the on state with no press, and draws nothing while it is off', async () => {
    const { unmount, container } = renderWithProviders(<SiteSecrecy site={SITE} mode="reads" role="assistant" io={fakeIo()} testId="job-site-secrecy" />)
    await waitFor(() => expect(container.querySelector('[data-testid="job-site-secrecy"]')).toBeNull())
    unmount()
    const io = fakeIo({ readLive: vi.fn(async () => ON) })
    renderWithProviders(<SiteSecrecy site={SITE} mode="reads" role="assistant" io={io} testId="job-site-secrecy" />)
    const block = await screen.findByTestId('job-site-secrecy')
    expect(within(block).getByText('ZZ Test site secrecy paper')).toBeTruthy()
    expect(within(block).getByText('This job’s development has secrecy on. Turn it off on the development’s page.')).toBeTruthy()
    expect(within(block).queryByRole('button')).toBeNull()
  })

  it('a block that only reads says nothing of a read that failed', async () => {
    const io = fakeIo({ readLive: vi.fn(async () => Promise.reject(new Error('offline'))) })
    const { container } = renderWithProviders(<SiteSecrecy site={SITE} mode="reads" role="assistant" io={io} testId="job-site-secrecy" />)
    await waitFor(() => expect(io.readLive).toHaveBeenCalled())
    expect(container.querySelector('[data-testid="job-site-secrecy"]')).toBeNull()
  })

  it('in Send a paper, a site that is off is one question, and Only send this one ends it for that site', async () => {
    const io = fakeIo()
    const { rerender, container } = renderWithProviders(<SiteSecrecy site={{ address: '12 Sample St' }} mode="offer" role="assistant" io={io} testId="send-secrecy" />)
    const block = await screen.findByTestId('send-secrecy')
    expect(within(block).getByText(/^Secrecy is not on for this site\./)).toBeTruthy()
    // The offer says it once: no Off line above the sentence.
    expect(within(block).queryByText('Off')).toBeNull()
    expect(within(block).getAllByRole('button').map((b) => b.textContent)).toEqual(['Turn on secrecy for this site', 'Only send this one'])
    fireEvent.click(within(block).getByRole('button', { name: 'Only send this one' }))
    await waitFor(() => expect(container.querySelector('[data-testid="send-secrecy"]')).toBeNull())
    expect(io.turnOn).not.toHaveBeenCalled()
    // Another site is another question.
    rerender(<SiteSecrecy site={{ address: '40 Other Rd' }} mode="offer" role="assistant" io={io} testId="send-secrecy" />)
    expect(await screen.findByRole('button', { name: 'Only send this one' })).toBeTruthy()
    expect(io.readLive).toHaveBeenLastCalledWith({ address: '40 Other Rd' })
  })

  it('in Send a paper, an address a development with secrecy on already holds asks nothing and says where it is (finding 43)', async () => {
    const readHolder = vi.fn<NonNullable<SiteSecrecyIo['readHolder']>>(async () => ON)
    const io = fakeIo({ readHolder })
    renderWithProviders(<SiteSecrecy site={{ address: '12 Sample St' }} mode="offer" role="assistant" io={io} testId="send-secrecy" />)
    const held = await screen.findByTestId('send-secrecy-held-elsewhere')
    expect(readHolder).toHaveBeenCalledWith({ address: '12 Sample St' })
    expect(held.textContent).toContain('A development with a job or a bid at this address has secrecy on.')
    expect(held.textContent).toContain('Its paper already covers this place. The development’s page turns it on and off.')
    const block = screen.getByTestId('send-secrecy')
    expect(within(block).queryByRole('button')).toBeNull()
    expect(within(block).queryByText(/^Secrecy is not on for this site\./)).toBeNull()
  })

  it('in Send a paper, a holder read that fails draws nothing, and one that finds none asks as before', async () => {
    const failing = fakeIo({ readHolder: vi.fn<NonNullable<SiteSecrecyIo['readHolder']>>(async () => { throw new Error('Failed to fetch') }) })
    const { container, unmount } = renderWithProviders(<SiteSecrecy site={{ address: '12 Sample St' }} mode="offer" role="assistant" io={failing} testId="send-secrecy" />)
    await waitFor(() => expect(failing.readHolder).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(container.querySelector('[data-testid="send-secrecy"]')).toBeNull()
    unmount()
    const none = fakeIo({ readHolder: vi.fn<NonNullable<SiteSecrecyIo['readHolder']>>(async () => null) })
    renderWithProviders(<SiteSecrecy site={{ address: '12 Sample St' }} mode="offer" role="assistant" io={none} testId="send-secrecy" />)
    expect(await screen.findByRole('button', { name: 'Only send this one' })).toBeTruthy()
  })

  it('on a lone job’s tab, the same holder takes the Turn on press away', async () => {
    const io = fakeIo({ readHolder: vi.fn<NonNullable<SiteSecrecyIo['readHolder']>>(async () => ON) })
    renderWithProviders(<SiteSecrecy site={{ address: '12 Sample St' }} role="controller" boxed={false} io={io} testId="job-site-secrecy" />)
    expect(await screen.findByTestId('job-site-secrecy-held-elsewhere')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Turn on secrecy for this site' })).toBeNull()
  })

  it('in Send a paper, Turn on opens the same panel in place, and Not yet goes back to the question', async () => {
    const lone = { address: '12 Sample St' }
    const readLive = vi.fn<SiteSecrecyIo['readLive']>(async () => null)
    const io = fakeIo({ readLive })
    renderWithProviders(<SiteSecrecy site={lone} mode="offer" role="assistant" io={io} testId="send-secrecy" />)
    const block = await screen.findByTestId('send-secrecy')
    fireEvent.click(within(block).getByRole('button', { name: 'Turn on secrecy for this site' }))
    const panel = await screen.findByTestId('send-secrecy-panel')
    expect(within(block).queryByRole('button', { name: 'Only send this one' })).toBeNull()
    fireEvent.click(within(panel).getByRole('button', { name: 'Not yet' }))
    expect(await within(block).findByRole('button', { name: 'Only send this one' })).toBeTruthy()
    fireEvent.click(within(block).getByRole('button', { name: 'Turn on secrecy for this site' }))
    fireEvent.click((await screen.findAllByRole('radio'))[1]!)
    readLive.mockResolvedValue({ ...ON, development_id: null, address_key: '12 sample street', address: '12 Sample St' })
    fireEvent.click(await screen.findByRole('button', { name: 'Turn it on and ask 12 people to sign' }))
    await waitFor(() => expect(io.turnOn).toHaveBeenCalledWith(lone, 'book-sec'))
    // On, the offer says so in two lines, counts nothing and offers no press.
    await waitFor(() => expect(screen.getByTestId('send-secrecy').getAttribute('data-secrecy')).toBe('on'))
    const on = screen.getByTestId('send-secrecy')
    expect(within(on).getByText('ZZ Test site secrecy paper')).toBeTruthy()
    expect(within(on).queryByRole('button')).toBeNull()
    expect(within(on).queryByText(/carry the paper/)).toBeNull()
    expect(io.readCounts).not.toHaveBeenCalled()
  })

  it('in Send a paper, the offer says nothing to an estimator, nothing of a failed read, and nothing before the push', async () => {
    const estimator = fakeIo()
    const first = renderWithProviders(<SiteSecrecy site={SITE} mode="offer" role="estimator" io={estimator} testId="send-secrecy" />)
    await waitFor(() => expect(estimator.readLive).toHaveBeenCalled())
    expect(first.container.querySelector('[data-testid="send-secrecy"]')).toBeNull()
    first.unmount()
    const failing = fakeIo({ readLive: vi.fn(async () => Promise.reject(new Error('offline'))) })
    const second = renderWithProviders(<SiteSecrecy site={SITE} mode="offer" role="assistant" io={failing} testId="send-secrecy" />)
    await waitFor(() => expect(failing.readLive).toHaveBeenCalled())
    expect(second.container.querySelector('[data-testid="send-secrecy"]')).toBeNull()
    second.unmount()
    const early = fakeIo({ readLive: vi.fn(async () => 'not-there' as const) })
    const third = renderWithProviders(<SiteSecrecy site={SITE} mode="offer" role="assistant" io={early} testId="send-secrecy" />)
    await waitFor(() => expect(early.readLive).toHaveBeenCalled())
    expect(third.container.querySelector('[data-testid="send-secrecy"]')).toBeNull()
  })

  it('anyone else sees nothing, and nothing is read for them', async () => {
    for (const role of ['primary', 'superintendent', 'subcontractor', 'helpers', null]) {
      const io = fakeIo()
      const { container, unmount } = renderWithProviders(<SiteSecrecy site={SITE} role={role} io={io} />)
      expect(container.querySelector('[data-testid="site-secrecy"]')).toBeNull()
      expect(io.readLive).not.toHaveBeenCalled()
      unmount()
    }
  })

  it('before the migration is pushed the block draws nothing, never a dead press', async () => {
    const io = fakeIo({ readLive: vi.fn(async () => 'not-there' as const) })
    const { container } = renderWithProviders(<SiteSecrecy site={SITE} role="assistant" io={io} />)
    await waitFor(() => expect(io.readLive).toHaveBeenCalled())
    expect(container.querySelector('[data-testid="site-secrecy"]')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('a read that fails draws the retry panel with its reason', async () => {
    const io = fakeIo({ readLive: vi.fn(async () => Promise.reject(new Error('Only the office reads a site’s secrecy.'))) })
    renderWithProviders(<SiteSecrecy site={SITE} role="assistant" io={io} />)
    const block = await screen.findByTestId('site-secrecy')
    expect(block.getAttribute('data-secrecy')).toBe('unread')
    expect(within(block).getByText(/Only the office reads a site’s secrecy\./)).toBeTruthy()
  })

  it('with nothing to pick, the panel says so and opens the Contract library in place; closing it reads the library again', async () => {
    const readBook = vi.fn<SiteSecrecyIo['readBook']>(async () => [book[2]!])
    const io = fakeIo({ readBook })
    renderWithProviders(<SiteSecrecy site={SITE} role="controller" io={io} />)
    fireEvent.click(within(await screen.findByTestId('site-secrecy')).getByRole('button', { name: 'Turn on secrecy for this site' }))
    const panel = await screen.findByTestId('site-secrecy-panel')
    // The only paper is built from settings, so nothing can be picked. The line names the place by its button's name.
    expect(await within(panel).findByText('Nothing in the Contract library is marked as a secrecy agreement yet.')).toBeTruthy()
    expect(panel.textContent).not.toContain('Contract Book')
    expect(screen.queryByTestId('library-window')).toBeNull()
    fireEvent.click(within(panel).getByRole('button', { name: 'Open the Contract library' }))
    // The window opens over the page, and sends nothing from here.
    expect((await screen.findByTestId('library-window')).getAttribute('data-sends')).toBe('false')
    expect(readBook).toHaveBeenCalledTimes(1)
    // The paper is written there and the window closed: the panel reads again and offers it.
    readBook.mockResolvedValue(book)
    fireEvent.click(screen.getByRole('button', { name: 'fake close' }))
    expect(await within(panel).findByRole('radio', { name: /ZZ Test site secrecy paper/ })).toBeTruthy()
    expect(screen.queryByTestId('library-window')).toBeNull()
    expect(within(panel).queryByText('Nothing in the Contract library is marked as a secrecy agreement yet.')).toBeNull()
  })

  it('under a list of papers the same press stands, and a save in the library reads the list again', async () => {
    const readBook = vi.fn<SiteSecrecyIo['readBook']>(async () => [book[1]!])
    const io = fakeIo({ readBook })
    renderWithProviders(<SiteSecrecy site={SITE} role="assistant" io={io} />)
    fireEvent.click(within(await screen.findByTestId('site-secrecy')).getByRole('button', { name: 'Turn on secrecy for this site' }))
    const panel = await screen.findByTestId('site-secrecy-panel')
    await within(panel).findByRole('radio', { name: /Blank paper/ })
    expect(within(panel).getByText('Is the paper not here?')).toBeTruthy()
    fireEvent.click(within(panel).getByRole('button', { name: 'Open the Contract library' }))
    await screen.findByTestId('library-window')
    readBook.mockResolvedValue(book)
    fireEvent.click(screen.getByRole('button', { name: 'fake save' }))
    // The window is still open, and the list under it already holds the new paper.
    expect(await within(panel).findByRole('radio', { name: /ZZ Test site secrecy paper/ })).toBeTruthy()
    expect(screen.getByTestId('library-window')).toBeTruthy()
  })

  it('lists only papers ticked Secrecy agreement, says so, and with none ticked offers the library where the tick is', async () => {
    const waiver: BookPaperRow = { id: 'book-waiver', document_name: 'ZZ Test lien waiver', book_body_html: '<p>x</p>', book_body_format: 'html', audience: 'staff' }
    const io = fakeIo({ readBook: vi.fn<SiteSecrecyIo['readBook']>(async () => [...book, waiver]) })
    renderWithProviders(<SiteSecrecy site={SITE} role="controller" io={io} />)
    fireEvent.click(within(await screen.findByTestId('site-secrecy')).getByRole('button', { name: 'Turn on secrecy for this site' }))
    const panel = await screen.findByTestId('site-secrecy-panel')
    expect(await within(panel).findByRole('radio', { name: /ZZ Test site secrecy paper/ })).toBeTruthy()
    expect(within(panel).queryByText(/ZZ Test lien waiver/)).toBeNull()
    expect(within(panel).getByText('Only papers marked Secrecy agreement in the Contract library are listed. It need not be the paper a vendor signs.')).toBeTruthy()
    // No way to the rest from the panel: the door is the library, where the tick is.
    expect(within(panel).queryByText(/Show every paper/)).toBeNull()
    cleanup()
    const none = fakeIo({ readBook: vi.fn<SiteSecrecyIo['readBook']>(async () => [waiver]) })
    renderWithProviders(<SiteSecrecy site={SITE} role="controller" io={none} />)
    fireEvent.click(within(await screen.findByTestId('site-secrecy')).getByRole('button', { name: 'Turn on secrecy for this site' }))
    const empty = await screen.findByTestId('site-secrecy-panel')
    expect(await within(empty).findByText('Nothing in the Contract library is marked as a secrecy agreement yet.')).toBeTruthy()
    expect(within(empty).getByRole('button', { name: 'Open the Contract library' })).toBeTruthy()
    // The office's sentence ends on the library: the builder is a dev's alone (punch list #457, step 9).
    expect(within(empty).getByRole('button', { name: 'Open the Contract library' }).closest('[data-empty-state]')?.textContent).toBe('Nothing in the Contract library is marked as a secrecy agreement yet. Open the Contract library to tick a paper there.')
    expect(within(empty).queryByRole('button', { name: 'Build one from settings' })).toBeNull()
    expect(within(empty).queryByText(/ZZ Test lien waiver/)).toBeNull()
    cleanup()
    // A dev's has its two presses in one sentence: a comma before *or*, never a full stop (finding 442).
    renderWithProviders(<SiteSecrecy site={SITE} role="dev" io={fakeIo({ readBook: vi.fn<SiteSecrecyIo['readBook']>(async () => [waiver]) })} />)
    fireEvent.click(within(await screen.findByTestId('site-secrecy')).getByRole('button', { name: 'Turn on secrecy for this site' }))
    const asDev = await screen.findByTestId('site-secrecy-panel')
    expect((await within(asDev).findByRole('button', { name: 'Open the Contract library' })).closest('[data-empty-state]')?.textContent).toBe('Nothing in the Contract library is marked as a secrecy agreement yet. Open the Contract library to tick a paper there, or Build one from settings')
  })

  it('reads the library again when the person comes back to the tab, and drops a pick whose paper is gone', async () => {
    const readBook = vi.fn<SiteSecrecyIo['readBook']>(async () => book)
    const io = fakeIo({ readBook })
    renderWithProviders(<SiteSecrecy site={SITE} role="assistant" io={io} />)
    fireEvent.click(within(await screen.findByTestId('site-secrecy')).getByRole('button', { name: 'Turn on secrecy for this site' }))
    const panel = await screen.findByTestId('site-secrecy-panel')
    fireEvent.click(await within(panel).findByRole('radio', { name: /ZZ Test site secrecy paper/ }))
    const last = () => within(panel).getByRole('button', { name: 'Turn it on and ask 12 people to sign' }) as HTMLButtonElement
    expect(last().disabled).toBe(false)
    expect(readBook).toHaveBeenCalledTimes(1)
    // Someone deleted the paper in another tab. Coming back reads the library, and the blue press is dead again.
    readBook.mockResolvedValue([book[1]!])
    // The panel listens in an effect: settle, so the event is not fired at a panel that is not listening yet.
    await settle()
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await waitFor(() => expect(readBook).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(within(panel).queryByRole('radio', { name: /ZZ Test site secrecy paper/ })).toBeNull())
    expect(last().disabled).toBe(true)
  })

  it('an estimator, who presses nothing, is offered no library', async () => {
    const io = fakeIo()
    renderWithProviders(<SiteSecrecy site={SITE} role="estimator" io={io} />)
    const block = await screen.findByTestId('site-secrecy')
    expect(within(block).queryByRole('button', { name: 'Open the Contract library' })).toBeNull()
    expect(screen.queryByTestId('library-window')).toBeNull()
  })

  it('names the jobs at the address that are outside the development before the blue press, with the page’s own press', async () => {
    const onPutIn = vi.fn()
    const preview = vi.fn<SiteSecrecyIo['preview']>(async () => ({ jobs: 3, people: 12 }))
    const io = fakeIo({ preview })
    const outside = { jobs: 2, address: '118 Old Quarry Trl, Sampleton, TX', putInLabel: 'Put the 2 in Harlow Ranch', onPutIn }
    const view = renderWithProviders(<SiteSecrecy site={SITE} role="controller" io={io} outside={outside} />)
    const block = await screen.findByTestId('site-secrecy')
    // Nothing is said until someone means to turn it on.
    expect(screen.queryByTestId('site-secrecy-outside')).toBeNull()
    fireEvent.click(within(block).getByRole('button', { name: 'Turn on secrecy for this site' }))
    const panel = await screen.findByTestId('site-secrecy-panel')
    const line = await within(panel).findByTestId('site-secrecy-outside')
    expect(line.textContent).toContain('2 jobs at 118 Old Quarry Trl, Sampleton, TX are not in this development. They would stay open.')
    // The line stands before the blue press.
    const last = within(panel).getByRole('button', { name: /^Turn it on/ })
    expect(line.compareDocumentPosition(last) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(within(line).getByRole('button', { name: 'Put the 2 in Harlow Ranch' }))
    expect(onPutIn).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(preview).toHaveBeenCalledTimes(1))
    // The page put them in: the line goes, and the jobs and the people are counted again.
    preview.mockResolvedValue({ jobs: 5, people: 14 })
    view.rerender(<SiteSecrecy site={SITE} role="controller" io={io} outside={{ ...outside, jobs: 0, putInLabel: 'Put the 0 in Harlow Ranch' }} />)
    await waitFor(() => expect(screen.queryByTestId('site-secrecy-outside')).toBeNull())
    expect(await within(panel).findByText('5 jobs')).toBeTruthy()
    expect(within(panel).getByRole('button', { name: 'Turn it on and ask 14 people to sign' })).toBeTruthy()
  })

  it('while secrecy is on, says the jobs outside are open, and holds its press while the page is busy', async () => {
    const io = fakeIo({ readLive: vi.fn(async () => ON) })
    renderWithProviders(<SiteSecrecy site={SITE} role="assistant" io={io} outside={{ jobs: 1, address: null, putInLabel: 'Put the 1 in Harlow Ranch', onPutIn: () => {}, busy: true }} />)
    const line = await screen.findByTestId('site-secrecy-outside')
    expect(line.textContent).toContain('1 job at this address is not in this development. It is open to everyone.')
    expect((within(line).getByRole('button', { name: 'Put the 1 in Harlow Ranch' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('once the database takes the jobs at the address, the panel says they shut too and drops the press that puts them in (#10169)', async () => {
    const io = fakeIo({ preview: vi.fn<SiteSecrecyIo['preview']>(async () => ({ jobs: 5, people: 14, outsideJobs: 2 })) })
    renderWithProviders(<SiteSecrecy site={SITE} role="controller" io={io} outside={{ jobs: 2, address: '118 Old Quarry Trl, Sampleton, TX', putInLabel: 'Put the 2 in Harlow Ranch', onPutIn: () => {} }} />)
    fireEvent.click(within(await screen.findByTestId('site-secrecy')).getByRole('button', { name: 'Turn on secrecy for this site' }))
    const panel = await screen.findByTestId('site-secrecy-panel')
    await waitFor(() => expect(within(panel).getByTestId('site-secrecy-outside').textContent).toContain('They shut too, since they are at its address.'))
    expect(within(panel).queryByRole('button', { name: 'Put the 2 in Harlow Ranch' })).toBeNull()
  })

  it('while secrecy is on, a database that takes them says they are shut too; one that does not say keeps the old words', async () => {
    const taken = fakeIo({ readLive: vi.fn(async () => ON), preview: vi.fn<SiteSecrecyIo['preview']>(async () => ({ jobs: 4, people: 9, outsideJobs: 1 })) })
    const view = renderWithProviders(<SiteSecrecy site={SITE} role="assistant" io={taken} outside={{ jobs: 1, address: null, putInLabel: 'Put the 1 in Harlow Ranch', onPutIn: () => {} }} />)
    await waitFor(() => expect(screen.getByTestId('site-secrecy-outside').textContent).toContain('1 job at this address is not in this development. It is shut too.'))
    expect(screen.queryByRole('button', { name: 'Put the 1 in Harlow Ranch' })).toBeNull()
    view.unmount()
    const older = fakeIo({ readLive: vi.fn(async () => ON), preview: vi.fn<SiteSecrecyIo['preview']>(async () => ({ jobs: 4, people: 9 })) })
    renderWithProviders(<SiteSecrecy site={SITE} role="assistant" io={older} outside={{ jobs: 1, address: null, putInLabel: 'Put the 1 in Harlow Ranch', onPutIn: () => {} }} />)
    const line = await screen.findByTestId('site-secrecy-outside')
    await waitFor(() => expect(older.preview).toHaveBeenCalled())
    expect(line.textContent).toContain('It is open to everyone.')
    expect(screen.getByRole('button', { name: 'Put the 1 in Harlow Ranch' })).toBeTruthy()
  })

  it('says nothing of jobs outside to an estimator, who presses nothing', async () => {
    const io = fakeIo({ readLive: vi.fn(async () => ON) })
    renderWithProviders(<SiteSecrecy site={SITE} role="estimator" io={io} outside={{ jobs: 2, address: null, putInLabel: 'Put the 2 in Harlow Ranch', onPutIn: () => {} }} />)
    await screen.findByTestId('site-secrecy')
    expect(screen.queryByTestId('site-secrecy-outside')).toBeNull()
  })
})
