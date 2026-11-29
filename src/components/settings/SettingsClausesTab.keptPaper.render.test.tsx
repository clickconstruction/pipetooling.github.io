// @vitest-environment jsdom
/**
 * Settings → Contracts and clauses, a built paper's card (punch list #451): **Keep its words as a paper** opens the
 * builder's window on that paper, with the library as the site's panel reads it, for whoever may add a paper to the
 * library. Every word is a made-up placeholder.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'

const auth = vi.hoisted(() => ({ role: 'controller' }))
const seen = vi.hoisted(() => ({ book: 0, startOn: '' as string | null, rows: 0 }))

vi.mock('../../lib/supabase', async () => ({ supabase: (await import('../../test/renderSmokeMocks')).makeSupabaseStub() }))
vi.mock('../../hooks/useAuth', async () => {
  const m = await import('../../test/renderSmokeMocks')
  return { ...m.useAuthModuleMock(), useAuth: () => m.makeUseAuthValue({ role: auth.role, profileName: 'Maria' }) }
})
vi.mock('../../lib/contracts/clausesIo', () => ({
  loadClauseLibrary: vi.fn(),
  saveClauseChange: vi.fn(),
  approveClauseProposal: vi.fn(),
  declineClauseProposal: vi.fn(),
  loadClauseNeeds: vi.fn(),
  tellClauseApprovers: vi.fn(),
  tellClauseEditor: vi.fn(),
  markPaperRead: vi.fn(),
  savePaperSettings: vi.fn(),
}))
vi.mock('../../lib/jobs/jobPapersIo', () => ({
  supabaseJobPapersIo: {
    readBook: vi.fn(async () => {
      seen.book += 1
      return [{ id: 'doc-secrecy', document_name: 'Job Secrecy Agreement (test)', settings_def: {} }, { id: 'kept-1', document_name: 'A kept paper', tags: [] }]
    }),
  },
}))
// The window is its own file's. Here it says what it was handed, and its press stands for a keep.
vi.mock('../contracts/KeptPaperBuilderWindow', () => ({
  KeptPaperBuilderWindow: (p: { book: unknown[]; startOn?: string | null; onKept: (id: string) => void; onClose: () => void }) => {
    seen.startOn = p.startOn ?? null
    seen.rows = p.book.length
    return (
      <div data-testid="builder-window">
        <button type="button" onClick={() => p.onKept('kept-new')}>
          fake keep
        </button>
      </div>
    )
  },
}))

import { loadClauseLibrary } from '../../lib/contracts/clausesIo'
import { clauseLibraryDemo } from '../../test/fixtures/clauseBookDemo'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { SettingsClausesTab } from './SettingsClausesTab'

const PAPER = 'doc-secrecy'
const LIST = {
  settings: [{ key: 'photos', label: 'Photos and video', choices: [{ key: 'standard', label: 'Standard', says: 'A placeholder line.' }, { key: 'strict', label: 'Strict', says: 'A placeholder line.' }] }],
  fields: [],
  levels: [{ key: 'standard', label: 'Standard', alignedWith: 'Aligned with regular businesses', picks: { photos: 'standard' } }],
}
function library(revision = 4) {
  const lib = clauseLibraryDemo()
  const row = (id: string, order: number, en: string, when: Record<string, string>) => ({ id, paper_id: PAPER, sequence_order: order, text_en: en, text_es: '', scope: ['all'], version: 1, published_by_name: 'Maria', published_at: '2026-11-19T15:00:00Z', retired_at: null, retired_by_name: null, slot: 'photos', when_opts: when })
  return {
    ...lib,
    papers: [...lib.papers, { id: PAPER, document_name: 'Job Secrecy Agreement (test)', template_id: 'tpl-subs', form_template_id: null, sequence_order: 9, revision, published_at: revision > 0 ? '2026-11-19T15:00:00Z' : null, settings_def: LIST, read_revision: null, read_by_name: null, read_on: null }],
    clauses: [...lib.clauses, row('s1', 1, 'Photo placeholder A.', { photos: 'standard' }), row('s2', 2, 'Photo placeholder B.', { photos: 'strict' })],
  }
}
async function open(lib = library()) {
  vi.mocked(loadClauseLibrary).mockResolvedValue(lib as never)
  renderWithProviders(<SettingsClausesTab />)
  await waitFor(() => expect(screen.getByText('Job Secrecy Agreement (test)')).toBeTruthy())
}
const strip = () => document.querySelector(`[data-clause-paper-card="${PAPER}"] [data-paper-settings-strip]`) as HTMLElement

beforeEach(() => {
  auth.role = 'controller'
  seen.book = 0
  seen.startOn = ''
  seen.rows = 0
  vi.mocked(loadClauseLibrary).mockReset()
})

describe('a built paper’s card: Keep its words as a paper', () => {
  it('opens the builder’s window on that paper, with the library read for it, and reads the cards again after a keep', async () => {
    await open()
    expect(screen.queryByTestId('builder-window')).toBeNull()
    fireEvent.click(within(strip()).getByRole('button', { name: 'Keep its words as a paper' }))
    expect(await screen.findByTestId('builder-window')).toBeTruthy()
    expect(seen.book).toBe(1)
    expect(seen.startOn).toBe(PAPER)
    expect(seen.rows).toBe(2)
    expect(vi.mocked(loadClauseLibrary)).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'fake keep' }))
    await waitFor(() => expect(screen.queryByTestId('builder-window')).toBeNull())
    await waitFor(() => expect(vi.mocked(loadClauseLibrary)).toHaveBeenCalledTimes(2))
  })

  it('is not offered on a paper that is not published yet, or to someone who cannot add a paper to the library', async () => {
    await open(library(0))
    expect(within(strip()).queryByRole('button', { name: 'Keep its words as a paper' })).toBeNull()
  })

  it('is not offered to an estimator, who reads the clauses and writes no paper', async () => {
    auth.role = 'estimator'
    await open()
    expect(within(strip()).queryByRole('button', { name: 'Keep its words as a paper' })).toBeNull()
  })
})
