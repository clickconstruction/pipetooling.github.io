// @vitest-environment jsdom
/**
 * Find a file on the Documents page over a fake io (v2.6305): two letters search once the typing pauses, hits group
 * under their job with Open in Drive and Open the job, nothing found says so, a refusal shows its reason with Try again,
 * one letter searches nothing, and no jobs root says where to set it. Made-up names only.
 */
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FindAFileRead, FoundFile } from '../../lib/documents/findAFile'
import type { FindAFileIo } from '../../lib/documents/findAFileIo'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { FindAFile } from './FindAFile'

const invoke = vi.hoisted(() => vi.fn())

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: { ...makeSupabaseStub(), functions: { invoke } } }
})

const hit = (over: Partial<FoundFile>): FoundFile => ({
  id: '1AbCdEfGhIjKlMnOpQrSt',
  name: 'Permit 2026-0412.pdf',
  mime: 'application/pdf',
  bytes: 410 * 1024,
  modified: '2026-10-14T15:00:00Z',
  url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view',
  home: { kind: 'job', id: 'job-1', hcpNumber: '1187', clickNumber: null, name: 'Maple Court townhomes' },
  path: 'Plans',
  excerpt: null,
  excerptWhy: null,
  ...over,
})

function fakeIo(read: Partial<FindAFileRead> = {}, over: Partial<FindAFileIo> = {}): FindAFileIo {
  const full: FindAFileRead = {
    hits: [hit({}), hit({ id: '2BcDeFgHiJkLmNoPqRsTu', name: 'Rock clause letter.pdf', path: '' }), hit({ id: '3CdEfGhIjKlMnOpQrStUv', name: 'Loose scan.pdf', home: null, path: 'Click Customers › Example Builders' })],
    more: false,
    noRoot: false,
    source: 'drive',
    ...read,
  }
  return { search: vi.fn(async () => full), ...over }
}

function type(words: string) {
  fireEvent.change(screen.getByLabelText('Find a file by its words'), { target: { value: words } })
}

afterEach(() => cleanup())

describe('FindAFile', () => {
  it('returns keyboard focus to the query when Retry disappears and leaves the next focus choice alone', async () => {
    let finish!: (read: FindAFileRead) => void
    const search = vi.fn<FindAFileIo['search']>()
      .mockResolvedValueOnce({ source: 'index', hits: [], driveIncomplete: true, more: false, noRoot: false })
      .mockImplementationOnce(() => new Promise<FindAFileRead>((resolve) => { finish = resolve }))
    renderWithProviders(<><FindAFile io={{ search }} debounceMs={0} /><button type="button">Next action</button></>)
    const input = screen.getByRole('searchbox', { name: 'Find a file by its words' })
    type('  permit  ')
    const retry = await screen.findByRole('button', { name: 'Retry' })
    retry.focus()
    expect(document.activeElement).toBe(retry)
    fireEvent.click(retry, { detail: 0 })
    expect(document.activeElement, document.activeElement?.tagName).toBe(input)
    expect(search.mock.calls.map(([query]) => query)).toEqual(['permit', 'permit'])
    const next = screen.getByRole('button', { name: 'Next action' })
    next.focus()
    await act(async () => finish({ source: 'drive', hits: [hit({})], more: false, noRoot: false }))
    expect(document.activeElement).toBe(next)
  })

  it('searches once the typing pauses and lists the hits under their job with Open in Drive and Open the job', async () => {
    const io = fakeIo()
    renderWithProviders(<FindAFile io={io} debounceMs={0} />)
    type('rock clause')
    await screen.findByText(/^Job .*1187 · Maple Court townhomes$/)
    expect(io.search).toHaveBeenCalledTimes(1)
    expect(io.search).toHaveBeenCalledWith('rock clause', expect.any(Function))
    expect(screen.getByText('3 files say “rock clause”, from Drive.')).toBeTruthy()
    expect((screen.getByRole('link', { name: 'Permit 2026-0412.pdf' }) as HTMLAnchorElement).href).toBe('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view')
    expect(screen.getByText('Plans · Oct 14 · 410 KB')).toBeTruthy()
    expect(screen.getByText('the job’s folder · Oct 14 · 410 KB')).toBeTruthy()
    expect(screen.getByText('Not under a job')).toBeTruthy()
    expect(screen.getByText('Click Customers › Example Builders · Oct 14 · 410 KB')).toBeTruthy()
    // No job window provider in this tree: Open the job is the Jobs page's own door.
    expect((screen.getByRole('link', { name: 'Open the job' }) as HTMLAnchorElement).getAttribute('href')).toBe('/jobs?edit=job-1')
  })

  it('draws the line where the words appear with the words bold, a note for a scan, and nothing for a plain hit (v2.6306)', async () => {
    const io = fakeIo({
      hits: [
        hit({ excerpt: { text: '…agreed to the rock clause as written…', marks: [[15, 26]] } }),
        hit({ id: '2BcDeFgHiJkLmNoPqRsTu', name: 'Scan.pdf', excerptWhy: 'scan' }),
        hit({ id: '3CdEfGhIjKlMnOpQrStUv', name: 'Plain.pdf' }),
      ],
    })
    renderWithProviders(<FindAFile io={io} debounceMs={0} />)
    type('rock clause')
    await screen.findByText('3 files say “rock clause”, from Drive.')
    const mark = screen.getByText('rock clause', { selector: 'mark' })
    expect(mark.closest('[data-excerpt]')!.textContent).toBe('…agreed to the rock clause as written…')
    expect(screen.getByText('Matched inside the scan.')).toBeTruthy()
    expect(screen.queryByText('Too big to read here.')).toBeNull()
    expect(document.querySelectorAll('[data-excerpt]')).toHaveLength(1)
  })

  it('says when our own index answered (punch list #240, PR 1)', async () => {
    const io = fakeIo({ hits: [hit({ excerpt: { text: 'the rock clause as written', marks: [[4, 15]] } })], source: 'index' })
    renderWithProviders(<FindAFile io={io} debounceMs={0} />)
    type('rock clause')
    await screen.findByText('1 file says “rock clause”, from our index.')
    expect(document.querySelector('[data-find-source="index"]')).toBeTruthy()
  })

  it('shows the index’s hits the moment they come, says Drive is still looking, and adds Drive’s behind them (v2.6369)', async () => {
    let finish: (read: FindAFileRead) => void = () => {}
    const fromIndex = hit({ id: 'from-index', name: 'Index letter.pdf', excerpt: { text: 'the rock clause as written', marks: [[4, 15]] } })
    const fromDrive = hit({ id: 'from-drive', name: 'Drive scan.pdf' })
    const search = vi.fn((_words: string, onFirst?: (read: FindAFileRead) => void) => {
      onFirst?.({ hits: [fromIndex], more: false, noRoot: false, source: 'index' })
      return new Promise<FindAFileRead>((resolve) => {
        finish = resolve
      })
    })
    renderWithProviders(<FindAFile io={{ search }} debounceMs={0} />)
    type('rock clause')
    await screen.findByText('1 file says “rock clause”, from our index.')
    expect(screen.getByRole('link', { name: 'Index letter.pdf' })).toBeTruthy()
    expect(screen.getByText('Drive’s search is still looking…')).toBeTruthy()
    expect(screen.queryByText('Searching…')).toBeNull()
    finish({ hits: [fromIndex, fromDrive], more: false, noRoot: false, source: 'index' })
    await screen.findByText('2 files say “rock clause”, from our index.')
    expect(screen.getByRole('link', { name: 'Drive scan.pdf' })).toBeTruthy()
    expect(screen.queryByText('Drive’s search is still looking…')).toBeNull()
  })

  it('words typed since never hear an older search: not its first hits, and not its answer', async () => {
    const answers: Record<string, { first: (read: FindAFileRead) => void; finish: (read: FindAFileRead) => void }> = {}
    const search = vi.fn((words: string, onFirst?: (read: FindAFileRead) => void) => new Promise<FindAFileRead>((resolve) => {
      answers[words] = { first: onFirst ?? (() => {}), finish: resolve }
    }))
    renderWithProviders(<FindAFile io={{ search }} debounceMs={0} />)
    type('rock')
    await waitFor(() => expect(answers.rock).toBeTruthy())
    type('rock clause')
    await waitFor(() => expect(answers['rock clause']).toBeTruthy())
    answers.rock!.first({ hits: [hit({ id: 'old', name: 'Old first.pdf' })], more: false, noRoot: false, source: 'index' })
    answers.rock!.finish({ hits: [hit({ id: 'old2', name: 'Old answer.pdf' })], more: false, noRoot: false, source: 'index' })
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByText('Old first.pdf')).toBeNull()
    expect(screen.queryByText('Old answer.pdf')).toBeNull()
    expect(screen.getByText('Searching…')).toBeTruthy()
    answers['rock clause']!.finish({ hits: [hit({ id: 'new', name: 'New answer.pdf' })], more: false, noRoot: false, source: 'drive' })
    await screen.findByRole('link', { name: 'New answer.pdf' })
  })

  it('shows an incomplete search instead of an empty result and retries the same words to find a scan', async () => {
    const drive = vi.fn()
      .mockResolvedValueOnce({ data: { error: 'Drive timed out.' }, error: null })
      .mockResolvedValueOnce({ data: { hits: [{ id: 'seeded', name: 'Seeded scan.pdf' }], more: false, noRoot: false }, error: null })
    invoke.mockImplementation((_name: string, { body }: { body: { action: string; words: string } }) =>
      body.action === 'search_index' ? Promise.resolve({ data: { rows: [] }, error: null }) : drive(body.words))
    renderWithProviders(<FindAFile debounceMs={0} />)
    type('  permit scan  ')
    await screen.findByText(/Search incomplete/)
    expect(screen.queryByText(/Nothing in the job folders/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByRole('link', { name: 'Seeded scan.pdf' })
    expect(drive.mock.calls).toEqual([['permit scan'], ['permit scan']])
    expect(screen.queryByText(/Search incomplete/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })

  it('leaves local hits usable when Drive fails and removes Retry as soon as the query changes', async () => {
    renderWithProviders(<FindAFile io={fakeIo({ source: 'index', driveIncomplete: true })} debounceMs={0} />)
    type('permit')
    await screen.findByRole('button', { name: 'Retry' })
    expect(screen.getByRole('link', { name: 'Loose scan.pdf' })).toBeTruthy()
    type('different')
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
    expect(screen.queryByText('Loose scan.pdf')).toBeNull()
  })

  it('ignores both old callbacks even before the new debounce fires', async () => {
    vi.useFakeTimers()
    try {
      let first!: (read: FindAFileRead) => void
      let finish!: (read: FindAFileRead) => void
      const search = vi.fn((_words: string, onFirst?: (read: FindAFileRead) => void) => new Promise<FindAFileRead>(resolve => {
        first = onFirst!
        finish = resolve
      }))
      renderWithProviders(<FindAFile io={{ search }} debounceMs={300} />)
      type('permit')
      act(() => { vi.advanceTimersByTime(300) })
      type('permit scan')
      const old = { hits: [hit({ name: 'Old scan.pdf' })], source: 'index' as const, more: false, noRoot: false }
      act(() => first(old))
      expect(screen.queryByText('Old scan.pdf')).toBeNull()
      await act(async () => finish({ ...old, driveIncomplete: true }))
      expect(screen.queryByText('Old scan.pdf')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
      expect(search).toHaveBeenCalledTimes(1)
      act(() => { vi.advanceTimersByTime(300) })
      expect(search).toHaveBeenLastCalledWith('permit scan', expect.any(Function))
    } finally {
      vi.useRealTimers()
    }
  })

  it('tags a hit the index found by meaning and draws the chunk’s opening as its line (PR 4)', async () => {
    const io = fakeIo({ hits: [hit({ by: 'meaning', excerpt: { text: 'The general contractor accepts the added cost of the rock…', marks: [] } })], source: 'index', meaning: true })
    renderWithProviders(<FindAFile io={io} debounceMs={0} />)
    type('extra rock the GC agreed to')
    await screen.findByText('1 file is about “extra rock the GC agreed to”, from our index.')
    expect(screen.getByText('by meaning')).toBeTruthy()
    expect(document.querySelector('[data-excerpt]')!.textContent).toBe('The general contractor accepts the added cost of the rock…')
    expect(document.querySelector('mark')).toBeNull()
  })

  it('one letter searches nothing', async () => {
    const io = fakeIo()
    renderWithProviders(<FindAFile io={io} debounceMs={0} />)
    type('r')
    await new Promise((r) => setTimeout(r, 20))
    expect(io.search).not.toHaveBeenCalled()
    expect(screen.queryByText('Searching…')).toBeNull()
  })

  it('nothing found says so, and says when Drive has more than it shows', async () => {
    const io = fakeIo({ hits: [] })
    renderWithProviders(<FindAFile io={io} debounceMs={0} />)
    type('xyzzy')
    await screen.findByText('Nothing in the job folders says “xyzzy”. Try other words, or Drive’s own search.')
    cleanup()
    renderWithProviders(<FindAFile io={fakeIo({ hits: [hit({}), hit({ id: '2BcDeFgHiJkLmNoPqRsTu' })], more: true })} debounceMs={0} />)
    type('permit')
    await screen.findByText('2 files say “permit”, from Drive. Drive has more. Add a word to narrow it.')
  })

  it('a refusal shows its reason with Try again, and no jobs root says where to set it', async () => {
    const search = vi.fn(async (): Promise<FindAFileRead> => { throw new Error('Office only.') })
    renderWithProviders(<FindAFile io={{ search }} debounceMs={0} />)
    type('permit')
    await screen.findByText('The search did not run. Office only.')
    search.mockResolvedValueOnce({ hits: [], more: false, noRoot: true, source: 'drive' })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.getByText(/The jobs root is not set yet/)).toBeTruthy())
    expect(search).toHaveBeenCalledTimes(2)
  })

  it('chips a hit that is a signed contract’s Drive copy, and opens its record where the record was sent (punch list #377)', async () => {
    const opened: [string, string][] = []
    const io = fakeIo({
      hits: [
        hit({ name: '2026-11-14 Signed contract · 1042 · Dana Whitfield.pdf', paper: 'signed', contract: { id: 'c1', jobId: 'job-1' } }),
        hit({ id: '2BcDeFgHiJkLmNoPqRsTu', name: 'VOIDED · 2026-10-02 Signed contract · 1008 · Jo Larkin.pdf', paper: 'voided' }),
        hit({ id: '3CdEfGhIjKlMnOpQrStUv', name: 'Rock clause letter.pdf' }),
      ],
    })
    renderWithProviders(<FindAFile io={io} debounceMs={0} onOpenContract={(jobId, id) => opened.push([jobId, id])} />)
    type('balance due')
    await screen.findByText('Signed contract')
    expect(screen.getByText('Voided contract')).toBeTruthy()
    // A plain file wears no chip, and a paper whose record was not sent offers Drive alone.
    expect(document.querySelectorAll('[data-found-paper]').length).toBe(2)
    expect(screen.getAllByText('Open the contract').length).toBe(1)
    fireEvent.click(screen.getByText('Open the contract'))
    expect(opened).toEqual([['job-1', 'c1']])
  })

  it('offers no Open the contract when the page gives it no door', async () => {
    const io = fakeIo({ hits: [hit({ paper: 'signed', contract: { id: 'c1', jobId: 'job-1' } })] })
    renderWithProviders(<FindAFile io={io} debounceMs={0} />)
    type('balance due')
    await screen.findByText('Signed contract')
    expect(screen.queryByText('Open the contract')).toBeNull()
  })
})

