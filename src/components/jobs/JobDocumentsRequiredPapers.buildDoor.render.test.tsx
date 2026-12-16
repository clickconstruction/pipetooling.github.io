// @vitest-environment jsdom
/**
 * The two doors under a job's own list of papers (punch list #439): **Open the Contract library**, in place, and
 * **Build one from settings**, which opens the builder for this job. With one built paper it goes straight to that
 * paper's settings. With none it says so and leads on. Made-up papers only.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/supabase', async () => ({ supabase: (await import('../../test/renderSmokeMocks')).makeSupabaseStub() }))
vi.mock('../../hooks/useAuth', async () => (await import('../../test/renderSmokeMocks')).useAuthModuleMock({ role: 'controller' }))
// The library is its own file's. Here it says whether it is open, and its press stands for closing it.
vi.mock('../documents/AgreementsContractLibrary', () => ({
  AgreementsContractLibrary: (p: { open: boolean; onClose: () => void }) =>
    p.open ? (
      <div data-testid="library-window">
        <button type="button" onClick={p.onClose}>
          fake close the library
        </button>
      </div>
    ) : null,
}))

import { parseSettingsDef, type SettingsDef } from '../../lib/contracts/paperSettings'
import { parseJobPapersRoster, type BookPaperRow } from '../../lib/jobs/jobPapers'
import type { JobPapersIo } from '../../lib/jobs/jobPapersIo'
import type { JobPaperSettingsIo } from '../../lib/jobs/jobPaperSettingsIo'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { JobDocumentsRequiredPapers } from './JobDocumentsRequiredPapers'

const empty = parseJobPapersRoster({ job_number: 'J2391', papers: [], people: [] })
const DEF = parseSettingsDef({
  settings: [{ key: 'photos', label: 'Photos and video', choices: [{ key: 'ask', label: 'Ask first', says: 'Ask before a photo.' }, { key: 'none', label: 'None', says: 'No photos at all.' }] }],
  fields: [],
  levels: [{ key: 'standard', label: 'Standard', alignedWith: 'A placeholder place', picks: { photos: 'ask' } }],
}) as SettingsDef
const plain: BookPaperRow = { id: 'book-rules', document_name: 'ZZ Test site rules', book_body_html: '<p>Placeholder.</p>', book_body_format: 'html', audience: 'staff' }
const built = (id: string, name: string): BookPaperRow => ({ id, document_name: name, book_body_html: null, book_body_format: 'html', audience: 'sub', settings_def: DEF }) as BookPaperRow

function fakeIo(book: BookPaperRow[]): JobPapersIo {
  return {
    readRoster: vi.fn(async () => empty),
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
const NAMES: Record<string, string> = { 'book-set': 'ZZ Test built paper', 'book-two': 'ZZ Test second built paper' }
const settingsIo = (): JobPaperSettingsIo => ({
  readJob: vi.fn(async () => ({ number: 'J2391', job_name: 'ZZ Test job', customer_name: null })),
  readBookPaper: vi.fn(async (id: string) => ({ id, name: NAMES[id] ?? '', def: DEF, revision: 2, readRevision: null })),
  readSettingsPapers: vi.fn(async () => []),
  requireWithSettings: vi.fn(async () => undefined),
  setSettings: vi.fn(async (id: string) => ({ state: 'saved' as const, requiredPaperId: id, signAgain: 0 })),
  setBasis: vi.fn(async () => undefined),
  setGcView: vi.fn(async () => undefined),
})

// The builder's press is a dev's alone (punch list #457, step 9), so the list is opened as a dev unless a test says.
async function openList(book: BookPaperRow[], role: string | null = 'dev') {
  const io = fakeIo(book)
  renderWithProviders(<JobDocumentsRequiredPapers job={{ id: 'job-1' }} role={role} io={io} settingsIo={settingsIo()} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Add a paper' }))
  await screen.findByRole('button', { name: /ZZ Test site rules/ })
  return io
}
const doors = () => document.querySelector('[data-job-paper-doors]') as HTMLElement

afterEach(() => cleanup())

describe('the two doors under a job’s list of papers', () => {
  it('stand under the list, each a finger tall, and name their act', async () => {
    await openList([plain])
    expect(doors().textContent).toContain('Is the paper not here?')
    for (const name of ['Open the Contract library', 'Build one from settings']) expect((within(doors()).getByRole('button', { name }) as HTMLElement).style.minHeight).toBe('44px')
  })

  it('offers the office’s other roles the library alone: the builder is a dev’s (punch list #457, step 9)', async () => {
    for (const role of ['master_technician', 'assistant', 'controller', null]) {
      await openList([plain, built('book-set', 'ZZ Test built paper')], role)
      expect(doors().textContent).toContain('Is the paper not here?')
      expect(within(doors()).getByRole('button', { name: 'Open the Contract library' })).toBeTruthy()
      expect(within(doors()).queryByRole('button', { name: 'Build one from settings' })).toBeNull()
      cleanup()
    }
  })

  it('Open the Contract library opens it in place, and the list reads again when it closes', async () => {
    const io = await openList([plain])
    expect(io.readBook).toHaveBeenCalledTimes(1)
    fireEvent.click(within(doors()).getByRole('button', { name: 'Open the Contract library' }))
    fireEvent.click(within(await screen.findByTestId('library-window')).getByRole('button', { name: 'fake close the library' }))
    await waitFor(() => expect(io.readBook).toHaveBeenCalledTimes(2))
    expect(screen.queryByTestId('library-window')).toBeNull()
  })

  it('with one built paper, Build one from settings goes straight to that paper’s settings for this job', async () => {
    await openList([plain, built('book-set', 'ZZ Test built paper')])
    fireEvent.click(within(doors()).getByRole('button', { name: 'Build one from settings' }))
    expect(await screen.findByRole('dialog', { name: 'ZZ Test built paper, job J2391' })).toBeTruthy()
    expect(screen.queryByTestId('job-build-door')).toBeNull()
  })

  it('with two built papers it asks which, and the pick opens that paper’s settings', async () => {
    await openList([plain, built('book-set', 'ZZ Test built paper'), built('book-two', 'ZZ Test second built paper')])
    fireEvent.click(within(doors()).getByRole('button', { name: 'Build one from settings' }))
    const door = await screen.findByTestId('job-build-door')
    expect(door.getAttribute('data-door')).toBe('choose')
    expect(within(door).getByText('Which paper is it built from?')).toBeTruthy()
    fireEvent.click(within(door).getByRole('button', { name: 'ZZ Test second built paper' }))
    expect(await screen.findByRole('dialog', { name: 'ZZ Test second built paper, job J2391' })).toBeTruthy()
  })

  it('with no paper built from settings, the window says so, links where one is made, and names the by-hand road', async () => {
    await openList([plain])
    fireEvent.click(within(doors()).getByRole('button', { name: 'Build one from settings' }))
    const door = await screen.findByTestId('job-build-door')
    expect(door.getAttribute('data-door')).toBe('none')
    expect(within(door).getByText('No paper in the Contract library is built from settings yet.')).toBeTruthy()
    const link = within(door).getByRole('link', { name: 'Open Contracts and clauses' })
    expect(link.getAttribute('href')).toBe('/settings?tab=settings-clauses')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(within(door).getByText('To require a paper on this job today, write it by hand. Close this window and press Open the Contract library.')).toBeTruthy()
  })
})
