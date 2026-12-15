// @vitest-environment jsdom
/**
 * Named documents on the HR file (v2.6614, punch list #277 PR 2) over a fake documents io: the Documents view lists
 * them with the counsel-only chip under the two the agent keeps; Open draws the document with its Jump to and Edit the
 * document; Add a document from a file reads the file in the browser, proposes the title and saves through the io;
 * Write it needs a title and words before Add wakes. Made-up people only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../../test/renderSmokeMocks'
import { PersonFilePanel } from './PersonFilePanel'

const TABLE_ROWS: Record<string, unknown[]> = {
  people: [{ id: 'p-marcus', name: 'Marcus Reed', kind: 'helper', archived_at: null, start_date: '2025-03-11', end_date: null, account_user_id: 'u-marcus' }],
  person_files: [{ kind: 'narrative', content: '## 2026\n\nStarted in March.', updated_at: '2026-11-06T22:00:00+00:00', covered_through: null, author_label: 'Robert' }],
  person_file_entries: [],
  users: [{ id: 'u-dev', name: 'Robert' }],
  person_file_attachments: [],
  person_reports: [],
  person_contract_documents: [],
  person_licenses: [],
  writeups: [],
  writeup_templates: [],
  attendance_incidents: [],
  attendance_annotations: [],
}

const GUIDE = '## Before the call\n\nRead the file.\n\n## During the call\n\nAsk, then listen.\n\n## After the call\n\nWrite it down the same day.'
const io = vi.hoisted(() => ({
  documents: [] as unknown[],
  index: vi.fn(async (documents: unknown[]) => ({ documents, heldWhy: null })),
  auth: {} as Record<string, unknown>,
  archive: vi.fn<() => Promise<{ ok: boolean; why?: string }>>(),
  loadPersonDocument: vi.fn(async (id: string) => ({ document: { id, person_id: 'p-marcus', title: 'Interview guide', content: '## Before the call\n\nRead the file.\n\n## During the call\n\nAsk, then listen.\n\n## After the call\n\nWrite it down the same day.', counsel_only: false, author_label: 'Robert', updated_by: 'u-dev', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-07T20:00:00Z', archived_at: null as string | null, chars: 90, sections: 3 }, why: null })),
  savePersonDocument: vi.fn(async () => ({ ok: true as const, docId: 'doc-new', updatedAt: '2026-11-07T21:00:00Z' })),
}))

vi.mock('../../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../../test/renderSmokeMocks')
  const auth = useAuthModuleMock()
  return { ...auth, useAuth: () => ({ ...auth.useAuth(), ...io.auth }) }
})
vi.mock('../../../lib/supabase', () => {
  function makeBuilder(rows: unknown[]): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'upsert', 'delete', 'eq', 'in', 'order', 'range', 'limit']) builder[m] = () => builder
    builder.single = () => Promise.resolve({ data: rows[0] ?? null, error: null })
    builder.maybeSingle = () => Promise.resolve({ data: rows[0] ?? null, error: null })
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) => Promise.resolve({ data: rows, error: null, count: rows.length }).then(onFulfilled, onRejected)
    return builder
  }
  return { supabase: { from: (table: string) => makeBuilder(TABLE_ROWS[table] ?? []), rpc: () => Promise.resolve({ data: null, error: null }), storage: { from: () => ({ upload: () => Promise.resolve({ error: null }), createSignedUrl: () => Promise.resolve({ data: null, error: null }) }) }, auth: { getSession: () => Promise.resolve({ data: { session: null }, error: null }) } } }
})
vi.mock('../../../lib/legal/legalThemesIo', () => ({ loadThemes: vi.fn(async () => ({ themes: [], marks: [], heldWhy: null })), addMarks: vi.fn(), removeMark: vi.fn(), keepMark: vi.fn() }))
vi.mock('../../../lib/people/personEvidenceIo', () => ({
  loadPersonEvidence: vi.fn(async () => ({ records: [], heldWhy: null })),
  savePersonEvidence: vi.fn(),
  fileEvidenceToDrive: vi.fn(async () => ({ ok: true, why: null })),
}))
vi.mock('../../../lib/people/personDocumentsIo', () => ({
  loadPersonDocuments: () => io.index(io.documents),
  loadPersonDocument: io.loadPersonDocument,
  savePersonDocument: io.savePersonDocument,
  setPersonDocumentArchived: io.archive,
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  io.auth = {}
  io.documents = []
})

const VIEWER = { isDev: true, canAccessContracts: true, canAccessLicenses: true }
const row = (over: Record<string, unknown>) => ({ id: 'doc-1', person_id: 'p-marcus', title: 'Interview guide', counsel_only: false, author_label: 'Robert', updated_by: 'u-dev', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-07T20:00:00Z', archived_at: null, chars: 4096, sections: 3, ...over })

describe('PersonFilePanel · named documents', () => {
  it('lists the named documents under the two the agent keeps, with the counsel-only chip, and the tab counts them', async () => {
    io.documents = [row({}), row({ id: 'doc-2', title: 'Counsel memo', counsel_only: true, chars: 18432, sections: 6 })]
    renderWithProviders(<PersonFilePanel personId="p-marcus" userId="u-marcus" personName="Marcus Reed" viewer={VIEWER} initialView="narrative" />)
    expect(await screen.findByRole('tab', { name: 'Documents (3)' })).toBeTruthy()
    const list = await screen.findByRole('region', { name: 'Named documents' })
    expect(within(list).getByText('Interview guide')).toBeTruthy()
    expect(within(list).getByText('Counsel memo')).toBeTruthy()
    expect(within(list).getAllByText('🔒 Counsel-only')).toHaveLength(1)
    expect(within(list).getByText(/Kept by Robert · .* · 6 sections · 18 KB/)).toBeTruthy()
    expect(within(list).getByRole('button', { name: 'Write it' })).toBeTruthy()
  })

  it('Open draws the document with its Jump to, Edit the document opens the same box and saves by id', async () => {
    io.documents = [row({})]
    renderWithProviders(<PersonFilePanel personId="p-marcus" userId="u-marcus" personName="Marcus Reed" viewer={VIEWER} initialView="narrative" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Open Interview guide' }))
    const open = await screen.findByTestId('hr-doc-open')
    expect(io.loadPersonDocument).toHaveBeenCalledWith('doc-1')
    expect(within(open).getByRole('heading', { name: 'Interview guide' })).toBeTruthy()
    expect(within(open).getByRole('navigation', { name: 'Jump to section' }).textContent).toContain('During the call')
    expect(within(open).getByRole('button', { name: 'Copy as text' })).toBeTruthy()
    fireEvent.click(within(open).getByRole('button', { name: 'Edit the document' }))
    const box = screen.getByRole('textbox', { name: 'The document' }) as HTMLTextAreaElement
    expect(box.value).toBe(GUIDE)
    fireEvent.change(box, { target: { value: `${GUIDE}\n\n## A week later\n\nCall again.` } })
    fireEvent.click(screen.getByRole('button', { name: 'Save the document' }))
    await waitFor(() => expect(io.savePersonDocument).toHaveBeenCalledTimes(1))
    expect(io.savePersonDocument).toHaveBeenCalledWith({ personId: 'p-marcus', docId: 'doc-1', title: 'Interview guide', markdown: `${GUIDE}\n\n## A week later\n\nCall again.`, expectUpdatedAt: '2026-11-07T20:00:00Z' })
    expect(await screen.findByText(/The document is saved\./)).toBeTruthy()
  })

  it('a document with a draft note or an internal section also offers the part to send; a plain one keeps Copy as text alone (v2.7683)', async () => {
    io.documents = [row({})]
    const written: string[] = []
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(async (t: string) => { written.push(t) }) } })
    io.loadPersonDocument.mockResolvedValueOnce({ document: { id: 'doc-1', person_id: 'p-marcus', title: 'Notice to customers', content: '**DRAFT, not sent**\n\n*For review.*\n\nDear [NAME],\n\n**Marcus Reed** no longer acts for us.\n\n## INTERNAL: notes\n\nHold until the review.', counsel_only: false, author_label: 'Robert', updated_by: 'u-dev', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-07T20:00:00Z', archived_at: null, chars: 120, sections: 1 }, why: null })
    renderWithProviders(<PersonFilePanel personId="p-marcus" userId="u-marcus" personName="Marcus Reed" viewer={VIEWER} initialView="narrative" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Open Interview guide' }))
    const open = await screen.findByTestId('hr-doc-open')
    expect(within(open).getByRole('button', { name: 'Copy as text' })).toBeTruthy()
    const press = within(open).getByRole('button', { name: 'Copy the draft letter' })
    expect(press.getAttribute('title')).toBe('The copy leaves out the draft note at the top and the section “INTERNAL: notes”.')
    fireEvent.click(press)
    expect(await screen.findByText('Copied the draft letter. 1 blank is still open in it.')).toBeTruthy()
    expect(written).toEqual(['Dear [NAME],\n\nMarcus Reed no longer acts for us.'])
    // The plain guide leaves nothing out, so it keeps the one press.
    fireEvent.click(within(open).getByRole('button', { name: '‹ Documents' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Open Interview guide' }))
    const plain = await screen.findByTestId('hr-doc-open')
    expect(within(plain).getByRole('button', { name: 'Copy as text' })).toBeTruthy()
    expect(within(plain).queryByTestId('hr-doc-copy-letter-0')).toBeNull()
  })

  it('From a file reads the file in the browser, proposes the title from its name, and Add saves it with the mark', async () => {
    renderWithProviders(<PersonFilePanel personId="p-marcus" userId="u-marcus" personName="Marcus Reed" viewer={VIEWER} initialView="narrative" />)
    fireEvent.click(await screen.findByRole('button', { name: 'From a file (.md or .txt)' }))
    const form = screen.getByTestId('hr-doc-add')
    const add = within(form).getByRole('button', { name: 'Add the document' }) as HTMLButtonElement
    expect(add.disabled).toBe(true)
    const file = new File(['## Before the call\n\nRead the file.'], 'Interview-guide_v2.md', { type: 'text/markdown' })
    fireEvent.change(within(form).getByLabelText('The file'), { target: { files: [file] } })
    await waitFor(() => expect((within(form).getByLabelText('Document title') as HTMLInputElement).value).toBe('Interview guide v2'))
    expect(within(form).getByText(/Interview-guide_v2\.md · 34 characters/)).toBeTruthy()
    fireEvent.click(within(form).getByTestId('hr-doc-add-counsel'))
    expect(add.disabled).toBe(false)
    fireEvent.click(add)
    await waitFor(() => expect(io.savePersonDocument).toHaveBeenCalledTimes(1))
    expect(io.savePersonDocument).toHaveBeenCalledWith({ personId: 'p-marcus', docId: null, title: 'Interview guide v2', markdown: '## Before the call\n\nRead the file.', expectUpdatedAt: null, counselOnly: true })
    expect(await screen.findByText(/Interview guide v2 is on the file\./)).toBeTruthy()
  })

  it('a file that is not text is refused with its reason, and Write it needs a title and words', async () => {
    renderWithProviders(<PersonFilePanel personId="p-marcus" userId="u-marcus" personName="Marcus Reed" viewer={VIEWER} initialView="narrative" />)
    fireEvent.click(await screen.findByRole('button', { name: 'From a file (.md or .txt)' }))
    const form = screen.getByTestId('hr-doc-add')
    fireEvent.change(within(form).getByLabelText('The file'), { target: { files: [new File(['%PDF'], 'scan.pdf', { type: 'application/pdf' })] } })
    expect(await within(form).findByRole('alert')).toBeTruthy()
    expect(within(form).getByRole('alert').textContent).toContain('scan.pdf is not a markdown or plain text file')
    fireEvent.click(within(form).getByRole('button', { name: 'Cancel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Write it' }))
    const write = screen.getByTestId('hr-doc-add')
    const add = within(write).getByRole('button', { name: 'Add the document' }) as HTMLButtonElement
    fireEvent.change(within(write).getByLabelText('Document title'), { target: { value: '  Site notes ' } })
    expect(add.disabled).toBe(true)
    fireEvent.change(within(write).getByLabelText('The document'), { target: { value: 'Clean.' } })
    expect(add.disabled).toBe(false)
  })
})

describe('Named document archive (#277)', () => {
  const panel = (personId = 'p-marcus', onChanged = vi.fn()) => (
    <PersonFilePanel personId={personId} userId="u-marcus" personName="Sample" viewer={VIEWER} initialView="narrative" onChanged={onChanged} />
  )
  const click = async (name: string) => {
    const button = await screen.findByRole('button', { name })
    await act(async () => { button.click() })
  }
  const open = async () => {
    io.documents = [row({})]
    const changed = vi.fn()
    const view = renderWithProviders(panel('p-marcus', changed))
    await click('Open Interview guide')
    await click('Archive…')
    return { ...view, changed }
  }

  it('cancels, confirms once, counts active and pinned only, reads archived counsel text and restores', async () => {
    await open()
    expect(screen.getByText(/Archive “Interview guide”/)).toBeTruthy()
    await click('Cancel')
    expect(io.archive).not.toHaveBeenCalled()
    await click('Archive…')
    const stamp = '2026-12-01T20:00:00Z'
    io.archive.mockImplementationOnce(async () => {
      io.documents = [row({ archived_at: stamp, counsel_only: true, updated_at: stamp })]
      return { ok: true }
    })
    const confirm = screen.getByRole('button', { name: 'Archive' })
    await act(async () => { confirm.click(); confirm.click() })
    await screen.findByRole('tab', { name: 'Documents (1)' })
    expect(io.archive).toHaveBeenCalledTimes(1)
    expect(io.archive).toHaveBeenCalledWith({ personId: 'p-marcus', docId: 'doc-1', archive: true, expectUpdatedAt: row({}).updated_at })
    fireEvent.click(await screen.findByText('Archived (1)'))
    const data = await io.loadPersonDocument('doc-1')
    io.loadPersonDocument.mockResolvedValueOnce({ ...data, document: { ...data.document, archived_at: stamp, counsel_only: true, updated_at: stamp } })
    await click('Open Interview guide')
    const reader = within(await screen.findByTestId('hr-doc-open'))
    expect(reader.getByText('Archived · Read only')).toBeTruthy()
    expect(reader.getByText('Read the file.')).toBeTruthy()
    expect(reader.queryByRole('button', { name: /Edit|Copy|Archive|Transcribes|Change the record/ })).toBeNull()
    io.archive.mockImplementationOnce(async () => { io.documents = [row({ updated_at: '2026-12-02T20:00:00Z' })]; return { ok: true } })
    await click('Restore')
    await screen.findByRole('tab', { name: 'Documents (2)' })
    expect(io.archive).toHaveBeenLastCalledWith({ personId: 'p-marcus', docId: 'doc-1', archive: false, expectUpdatedAt: stamp })
    expect(screen.queryByText('Archived (1)')).toBeNull()
    expect(screen.getByRole('button', { name: 'Open Interview guide' })).toBeTruthy()
  })

  it('keeps a refused change visible and clears confirmation on a person change', async () => {
    const { rerender, changed } = await open()
    io.archive.mockResolvedValueOnce({ ok: false, why: 'Read the latest version.' })
    await click('Archive')
    expect(await screen.findByText(/Read the latest version/)).toBeTruthy()
    expect(changed).not.toHaveBeenCalled()
    await act(async () => rerender(panel('p-next')))
    expect(screen.queryByText(/Interview guide/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull()
    await act(async () => rerender(panel()))
    await screen.findByRole('button', { name: 'Open Interview guide' })
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull()
  })

  it.each([{ role: 'estimator' }, { archivedCaller: true }, { user: null }, { readOnly: true }])('invalidates pending confirmation when access changes to %o', async (auth) => {
    const { rerender } = await open()
    io.auth = auth
    await act(async () => rerender(panel()))
    expect(screen.queryByTestId('hr-doc-open')).toBeNull()
    if ('readOnly' in auth) {
      await click('Open Interview guide')
      const reader = within(await screen.findByTestId('hr-doc-open'))
      expect(reader.queryByRole('button', { name: /Edit|Archive|Restore/ })).toBeNull()
    } else expect(screen.queryByText(/Interview guide/)).toBeNull()
    expect(io.archive).not.toHaveBeenCalled()
  })

  it('drops a pending restore when the signed-in developer changes', async () => {
    const stamp = '2026-12-01T20:00:00Z'
    io.documents = [row({ archived_at: stamp })]
    const data = await io.loadPersonDocument('doc-1')
    io.loadPersonDocument.mockResolvedValueOnce({ ...data, document: { ...data.document, archived_at: stamp } })
    const changed = vi.fn()
    const { rerender } = renderWithProviders(panel('p-marcus', changed))
    fireEvent.click(await screen.findByText('Archived (1)'))
    await click('Open Interview guide')
    let finish!: () => void
    io.archive.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({ ok: false, why: 'Previous caller' }) }))
    await click('Restore')
    io.auth = { user: { id: 'different-dev' } }
    await act(async () => rerender(panel()))
    await act(async () => finish())
    expect(screen.queryByTestId('hr-doc-open')).toBeNull()
    expect(screen.queryByText('Previous caller')).toBeNull()
    expect(changed).not.toHaveBeenCalled()
  })

  it('ignores delayed results even after returning to the same person', async () => {
    const { rerender, changed } = await open()
    let finish!: () => void
    io.archive.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({ ok: true }) }))
    await click('Archive')
    await act(async () => rerender(panel('p-next')))
    await act(async () => rerender(panel()))
    await click('Open Interview guide')
    await act(async () => finish())
    expect(screen.getByTestId('hr-doc-open')).toBeTruthy()
    expect(changed).not.toHaveBeenCalled()
  })

  it.each(['Timeline', 'Evidence'])('blocks editing while an archive is pending across %s', async tab => {
    const { changed } = await open()
    let finish!: () => void
    io.archive.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({ ok: true }) }))
    await click('Archive')
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(tab) }))
    fireEvent.click(screen.getByRole('tab', { name: /Documents/ }))
    expect(screen.queryByRole('button', { name: 'Edit the document' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Archive…' })).toBeNull()
    expect((screen.getByRole('button', { name: 'Archive' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Archiving the document…')).toBeTruthy()
    io.documents = [row({ archived_at: '2026-12-01T20:00:00Z' })]
    await act(async () => finish())
    await screen.findByText('Archived (1)')
    expect(io.archive).toHaveBeenCalledTimes(1)
    expect(io.savePersonDocument).not.toHaveBeenCalled()
    expect(changed).toHaveBeenCalledTimes(1)
  })

  const externalArchive = async () => {
    const stamp = '2026-12-01T20:00:00Z'
    const data = await io.loadPersonDocument('doc-1')
    io.documents = [row({ updated_at: stamp, archived_at: stamp })]
    io.loadPersonDocument.mockResolvedValueOnce({ ...data, document: { ...data.document, updated_at: stamp, archived_at: stamp } })
  }

  it('keeps a draft through external archive and opens the current read-only version on cancel', async () => {
    const { rerender } = await open()
    await click('Cancel')
    await click('Edit the document')
    const input = screen.getByLabelText('The document') as HTMLTextAreaElement
    fireEvent.change(input, { target: { value: 'My unsaved words' } })
    await externalArchive()
    await act(async () => rerender(<PersonFilePanel personId="p-marcus" userId="u-marcus" personName="Sample" viewer={VIEWER} changeKey={2} initialView="narrative" />))
    await screen.findByRole('tab', { name: 'Documents (1)' })
    expect((screen.getByRole('button', { name: 'Save the document' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/Your draft is still here/)).toBeTruthy()
    expect(input.value).toBe('My unsaved words')
    await click('Cancel')
    await screen.findByRole('button', { name: 'Restore' })
    expect(screen.queryByRole('button', { name: 'Edit the document' })).toBeNull()
    expect(io.savePersonDocument).not.toHaveBeenCalled()
  })

  it('reconciles an unconfirmed archive without replay and a subsequent external restore on reopen', async () => {
    await open()
    await externalArchive()
    io.archive.mockResolvedValueOnce({ ok: false, why: 'Connection lost before confirmation.' })
    await click('Archive')
    await screen.findByRole('tab', { name: 'Documents (1)' })
    await screen.findByRole('button', { name: 'Restore' })
    await click('‹ Documents')
    fireEvent.click(screen.getByText('Archived (1)'))
    const restored = await io.loadPersonDocument('doc-1')
    io.loadPersonDocument.mockResolvedValueOnce({ ...restored, document: { ...restored.document, updated_at: '2026-12-02T20:00:00Z' } })
    await click('Open Interview guide')
    await screen.findByRole('tab', { name: 'Documents (2)' })
    expect(screen.getByRole('button', { name: 'Edit the document' })).toBeTruthy()
    expect(io.archive).toHaveBeenCalledTimes(1)
  })

  it.each([false, true])('discards an old detail when a newer list refresh has started (pending %s)', async pending => {
    io.documents = [row({})]
    const { rerender } = renderWithProviders(panel())
    const old = await io.loadPersonDocument('doc-1')
    let release!: () => void
    let refreshed!: () => void
    io.loadPersonDocument.mockImplementationOnce(() => new Promise(resolve => { release = () => resolve(old) }))
    await click('Open Interview guide')
    io.documents = [row({ archived_at: '2026-12-12T00:00:00Z', updated_at: '2026-12-12T00:00:00Z' })]
    if (pending) io.index.mockImplementationOnce(() => new Promise(resolve => {
      refreshed = () => resolve({ documents: io.documents, heldWhy: null })
    }))
    await act(async () => rerender(<PersonFilePanel personId="p-marcus" userId="u-marcus" personName="Sample" viewer={VIEWER} changeKey={32} initialView="narrative" />))
    if (!pending) expect(screen.getByRole('tab', { name: 'Documents (1)' })).toBeTruthy()
    await act(async () => release())
    if (pending) await act(async () => refreshed())
    expect(screen.getByRole('tab', { name: /Documents/ }).textContent).toBe('Documents (1)')
    expect(screen.queryByRole('button', { name: 'Edit the document' })).toBeNull()
  })

  const refresh = (changeKey: number) => (
    <PersonFilePanel personId="p-marcus" userId="u-marcus" personName="Sample" viewer={VIEWER} initialView="narrative" changeKey={changeKey} />
  )
  const delayList = (documents: unknown[]) => {
    let finish!: () => void
    io.index.mockImplementationOnce(() => new Promise(resolve => {
      finish = () => resolve({ documents, heldWhy: null })
    }))
    return () => act(async () => finish())
  }

  it.each([
    { restore: false, detailFirst: true },
    { restore: false, detailFirst: false },
    { restore: true, detailFirst: true },
    { restore: true, detailFirst: false },
  ])('keeps the person refresh when another document opens %o', async ({ restore, detailFirst }) => {
    const stamp = '2026-12-15T17:00:00Z'
    const other = { id: 'doc-2', title: 'Checklist' }
    io.documents = [row({}), row({ ...other, archived_at: restore ? stamp : null })]
    const { rerender } = renderWithProviders(refresh(0))
    await screen.findByRole('button', { name: 'Open Interview guide' })
    const finish = delayList([row({}), row({ ...other, updated_at: stamp, archived_at: restore ? null : stamp })])
    await act(async () => rerender(refresh(1)))
    if (!detailFirst) await finish()
    await click('Open Interview guide')
    if (detailFirst) await finish()
    expect(screen.getByTestId('hr-doc-open')).toBeTruthy()
    await click('‹ Documents')
    expect(screen.getByRole('tab', { name: /Documents/ }).textContent).toBe(restore ? 'Documents (3)' : 'Documents (2)')
    expect(Boolean(screen.queryByText('Archived (1)'))).toBe(!restore)
    expect(screen.getByText('Checklist').closest('details') !== null).toBe(!restore)
  })

  it.each([true, false])('keeps the newest version of the selected document across overlapping reads (detail first %s)', async detailFirst => {
    const first = '2026-12-15T17:00:00.000001Z'
    const second = '2026-12-15T17:00:00.000002Z'
    io.documents = [row({}), row({ id: 'other', title: 'Other' })]
    const { rerender } = renderWithProviders(refresh(0))
    await screen.findByRole('button', { name: 'Open Interview guide' })
    const finish = delayList([row({ updated_at: first }), row({ id: 'other', title: 'Other', updated_at: first, archived_at: first })])
    await act(async () => rerender(refresh(1)))
    const original = await io.loadPersonDocument('doc-1')
    io.loadPersonDocument.mockResolvedValueOnce({ ...original, document: { ...original.document, updated_at: second, archived_at: second } })
    if (!detailFirst) await finish()
    await click('Open Interview guide')
    if (detailFirst) await finish()
    expect(screen.getByRole('tab', { name: /Documents/ }).textContent).toBe('Documents (1)')
    expect(screen.getByRole('button', { name: 'Restore' })).toBeTruthy()
    await click('‹ Documents')
    expect(screen.getByText('Archived (2)')).toBeTruthy()
  })

  it('does not let a delayed detail roll back a newer archived version in the pending list', async () => {
    const stamp = '2026-12-15T17:00:00.000002Z'
    io.documents = [row({})]
    const { rerender } = renderWithProviders(refresh(0))
    await screen.findByRole('button', { name: 'Open Interview guide' })
    const finish = delayList([row({ updated_at: stamp, archived_at: stamp })])
    await act(async () => rerender(refresh(1)))
    const original = await io.loadPersonDocument('doc-1')
    let deliver!: () => void
    io.loadPersonDocument.mockImplementationOnce(() => new Promise(resolve => { deliver = () => resolve(original) }))
    io.loadPersonDocument.mockResolvedValueOnce({ ...original, document: { ...original.document, updated_at: stamp, archived_at: stamp } })
    await click('Open Interview guide')
    await finish()
    await act(async () => deliver())
    expect(screen.getByRole('tab', { name: /Documents/ }).textContent).toBe('Documents (1)')
    expect(screen.queryByRole('button', { name: 'Edit the document' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Restore' })).toBeTruthy()
  })
})
