// @vitest-environment jsdom
/**
 * Finding a paper in a job's list (punch list #439): a long list gets a find box, groups with the secrecy agreements
 * first, one line of facts a row, and its forms folded. A short list stays as it was. Made-up papers only.
 */
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/supabase', async () => ({ supabase: (await import('../../test/renderSmokeMocks')).makeSupabaseStub() }))
vi.mock('../../hooks/useAuth', async () => (await import('../../test/renderSmokeMocks')).useAuthModuleMock({ role: 'controller' }))
vi.mock('../documents/AgreementsContractLibrary', () => ({ AgreementsContractLibrary: () => null }))

import { parseJobPapersRoster, type BookPaperRow } from '../../lib/jobs/jobPapers'
import type { JobPapersIo } from '../../lib/jobs/jobPapersIo'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { JobDocumentsRequiredPapers } from './JobDocumentsRequiredPapers'

const BUILT = '11111111-1111-4111-8111-111111111111'
const row = (id: string, name: string, over: Partial<BookPaperRow> = {}): BookPaperRow => ({ id, document_name: name, book_body_html: '<p>Placeholder words.</p>', book_body_format: 'html', audience: 'staff', ...over }) as BookPaperRow
const LONG: BookPaperRow[] = [
  row(BUILT, 'ZZ Test built paper', { settings_def: { settings: [], fields: [], levels: [] }, revision: 4, read_revision: 4, book_body_html: null, packet: 'Site papers' }),
  row('kept', 'ZZ Test kept paper', { tags: ['secrecy', `kept-from:${BUILT}`, 'kept-revision:3', 'kept-level:Strict'], packet: 'Site papers' }),
  ...['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot'].map((n) => row(`o-${n}`, `ZZ Test ${n} rules`, { packet: 'Sub papers' })),
  row('form', 'ZZ Test form', { form_template_id: 'ft-1', book_body_html: null, packet: 'Sub papers' }),
]

function fakeIo(book: BookPaperRow[]): JobPapersIo {
  return {
    readRoster: vi.fn(async () => parseJobPapersRoster({ job_number: 'J2391', papers: [], people: [] })),
    readBook: vi.fn(async () => book),
    requirePapers: vi.fn(async () => 0),
    removePaper: vi.fn(async () => undefined),
    signingLink: vi.fn(async () => ''),
    countRequired: vi.fn(async () => 0),
    readClosed: vi.fn(async () => []),
    readMine: vi.fn(async () => ({ jobNumber: 'J2391', linked: true, papers: [] })),
    ownSigningLink: vi.fn(async () => ''),
    readNeedingMe: vi.fn(async () => []),
    readGcOwn: vi.fn(async () => []),
    setGcOwn: vi.fn(async () => undefined),
  }
}

async function openList(book: BookPaperRow[]) {
  renderWithProviders(<JobDocumentsRequiredPapers job={{ id: 'job-1' }} io={fakeIo(book)} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Add a paper' }))
  await screen.findByText('Pick a paper from the Contract library')
  await screen.findByRole('button', { name: /ZZ Test Alpha rules/ })
}
const picker = () => document.querySelector('[data-job-paper-picker]') as HTMLElement
const group = (key: string) => picker().querySelector(`[data-job-paper-group="${key}"]`) as HTMLElement | null
const names = () => Array.from(picker().querySelectorAll('li b')).map((b) => b.textContent)

afterEach(() => cleanup())

describe('a long list of papers on a job', () => {
  it('draws a find box a finger tall, the groups in order with their counts, and the forms folded', async () => {
    await openList(LONG)
    const box = screen.getByRole('searchbox', { name: 'Find a paper by its name, its packet or a tag' }) as HTMLInputElement
    expect(box.style.minHeight).toBe('44px')
    expect(Array.from(picker().querySelectorAll('[data-job-paper-group]')).map((g) => g.getAttribute('data-job-paper-group'))).toEqual(['secrecy', 'built', 'other', 'forms'])
    expect(group('secrecy')!.textContent).toContain('Secrecy agreements1')
    expect(group('forms')!.querySelectorAll('li')).toHaveLength(0)
    expect(within(group('forms')!).getByRole('button', { name: 'Show 1 form' })).toBeTruthy()
    expect(within(group('other')!).getByRole('button', { name: 'Show 2 more' })).toBeTruthy()
  })

  it('says each row’s facts: a kept paper’s line in its own colour, and a built paper’s revision with none (punch list #456)', async () => {
    await openList(LONG)
    const kept = group('secrecy')!.querySelector('[data-job-paper-facts]') as HTMLElement
    // A kept paper is ticked Secrecy agreement, so its line says nothing of a read not given (punch list #457, call 8).
    expect(kept.textContent).toBe('Site papers · Made from ZZ Test built paper, revision 3, at Strict.')
    expect(kept.getAttribute('data-job-paper-facts')).toBe('')
    expect(group('secrecy')!.textContent).toContain('Secrecy agreement')
    const built = group('built')!.querySelector('[data-job-paper-facts]') as HTMLElement
    expect(built.getAttribute('data-job-paper-facts')).toBe('')
    expect(built.textContent).toMatch(/Revision \d+\.$/)
    expect(built.textContent).not.toMatch(/attorney/i)
  })

  it('finds by a typed word, folds nothing while it finds, and offers the way back when nothing matches', async () => {
    await openList(LONG)
    const box = screen.getByRole('searchbox') as HTMLInputElement
    fireEvent.change(box, { target: { value: 'sub papers' } })
    expect(names()).toEqual(['ZZ Test Alpha rules', 'ZZ Test Bravo rules', 'ZZ Test Charlie rules', 'ZZ Test Delta rules', 'ZZ Test Echo rules', 'ZZ Test Foxtrot rules', 'ZZ Test form'])
    fireEvent.change(box, { target: { value: 'zzzz nothing' } })
    expect(names()).toEqual([])
    expect(picker().textContent).toContain('No papers match ‘zzzz nothing’.')
    // The way back is the only press in the emptied list, so it takes a finger: 44 px (finding 465).
    expect((within(picker()).getByRole('button', { name: 'Clear the search' }) as HTMLElement).style.minHeight).toBe('44px')
    fireEvent.click(within(picker()).getByRole('button', { name: 'Clear the search' }))
    expect(box.value).toBe('')
    expect(group('secrecy')).toBeTruthy()
  })

  it('opens the forms on their press, each with its tick, and still picks a paper with one press', async () => {
    await openList(LONG)
    fireEvent.click(within(group('forms')!).getByRole('button', { name: 'Show 1 form' }))
    expect(within(group('forms')!).getByRole('checkbox', { name: 'ZZ Test form: This is the GC’s own form' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /ZZ Test Alpha rules/ }))
    expect(document.querySelector('[data-job-paper="pending"]')?.textContent ?? document.body.textContent).toContain('ZZ Test Alpha rules')
    expect(names()).not.toContain('ZZ Test Alpha rules')
  })
})

describe('a short list', () => {
  it('stays one list by name with no find box and no heads', async () => {
    await openList(LONG.slice(1, 4))
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(picker().querySelectorAll('[data-job-paper-group]')).toHaveLength(1)
    expect(picker().textContent).not.toContain('Other papers')
    expect(names()).toEqual(['ZZ Test Alpha rules', 'ZZ Test Bravo rules', 'ZZ Test kept paper'])
  })
})
