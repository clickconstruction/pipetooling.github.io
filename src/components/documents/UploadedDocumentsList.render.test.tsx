// @vitest-environment jsdom
/**
 * Documents → Agreements, Documents you uploaded (punch list #453): the list draws nothing while it holds nothing; a
 * draft says what holds it and its Send to… is dead; a document ready to go is kept as a paper on the way to Send a
 * paper; a kept one hands its name straight on; a draft nobody was sent is deleted after a confirm that names the act;
 * a read that fails says why with Retry. Every name here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { emptyFormSchema, type FormSchema } from '../../lib/forms/formSchema'
import { placeKind, type FieldKindId } from '../../lib/forms/formKinds'
import { withUploadMark } from '../../lib/documents/uploadedDocument'

type Row = { id: string; name: string; status: string; schema: FormSchema; page_count: number; created_at: string; doc_type: string }
const io = vi.hoisted(() => ({
  rows: [] as unknown[],
  copies: [] as Array<{ form_template_id: string; status: string }>,
  book: [] as Array<{ id: string; template_id: string; document_name: string; sequence_order: number; form_template_id: string }>,
  reads: 0,
  fail: null as null | { message: string },
  keeps: [] as string[],
  keepFail: null as null | { message: string },
  deletes: [] as string[],
}))
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../lib/documents/uploadedDocumentIo', () => ({
  readUploadedDocuments: async () => {
    io.reads++
    // A Supabase refusal is a plain object, never an Error.
    if (io.fail) throw io.fail
    return { rows: io.rows, copies: io.copies, packets: [], bookEntries: io.book }
  },
  keepUploadedDocument: async (input: { row: { id: string; name: string } }) => {
    if (io.keepFail) throw io.keepFail
    io.keeps.push(input.row.id)
    io.book = [...io.book, { id: `b-${input.row.id}`, template_id: 'pk', document_name: input.row.name, sequence_order: 0, form_template_id: input.row.id }]
    return { row: input.row, documentName: input.row.name }
  },
  deleteUploadedDraft: async (row: { id: string }) => {
    io.deletes.push(row.id)
    io.rows = (io.rows as Row[]).filter((r) => r.id !== row.id)
  },
}))

import { UploadedDocumentsList } from './UploadedDocumentsList'
import { renderWithProviders } from '../../test/renderSmokeMocks'

const PAGE = { width: 612, height: 792 }
function schema(kinds: FieldKindId[], kind: 'pdf' | 'photo' = 'pdf'): FormSchema {
  let s = emptyFormSchema([PAGE])
  kinds.forEach((k, i) => {
    s = placeKind(s, k, 1, 'signer', { x: 300, y: 100 + i * 40 }).schema
  })
  return withUploadMark(s, { file: 'a.pdf', kind })
}
const row = (id: string, name: string, s: FormSchema, over: Partial<Row> = {}): Row => ({ id, name, status: 'draft', schema: s, page_count: 1, created_at: '2026-11-20T18:00:00Z', doc_type: 'agreement', ...over })

const seen = { opened: [] as string[], sent: [] as string[], changed: 0 }
function draw(version = 0) {
  return renderWithProviders(<UploadedDocumentsList version={version} onOpen={(r) => seen.opened.push(r.id)} onSend={(name) => seen.sent.push(name)} onChanged={() => seen.changed++} />)
}
const line = (id: string) => {
  const el = document.querySelector<HTMLElement>(`[data-uploaded="${id}"]`)
  if (!el) throw new Error(`no line ${id}`)
  return within(el)
}

describe('UploadedDocumentsList', () => {
  beforeEach(() => {
    io.rows = [
      row('ready', 'Site access agreement', schema(['legal_name', 'signature']), { created_at: '2026-11-28T18:00:00Z' }),
      row('draft', 'Crane day sign-off', schema([], 'photo'), { created_at: '2026-11-20T18:00:00Z' }),
      row('kept', 'Vendor information sheet', schema(['legal_name', 'signature']), { status: 'published', created_at: '2026-11-12T18:00:00Z' }),
    ]
    io.copies = [
      { form_template_id: 'kept', status: 'signed' },
      { form_template_id: 'kept', status: 'sent' },
    ]
    io.book = [{ id: 'b-kept', template_id: 'pk', document_name: 'Vendor information sheet', sequence_order: 0, form_template_id: 'kept' }]
    io.reads = 0
    io.fail = null
    io.keeps = []
    io.keepFail = null
    io.deletes = []
    seen.opened = []
    seen.sent = []
    seen.changed = 0
  })
  afterEach(cleanup)

  it('draws nothing while nothing was uploaded', async () => {
    io.rows = []
    draw()
    await waitFor(() => expect(io.reads).toBe(1))
    expect(screen.queryByTestId('uploaded-documents')).toBeNull()
  })

  it('lists each document newest first with its facts and where it stands, open while one still needs the office', async () => {
    draw()
    const list = await screen.findByRole('region', { name: 'Documents you uploaded' })
    expect(within(list).getByRole('button', { name: /Documents you uploaded/ }).getAttribute('aria-expanded')).toBe('true')
    expect([...list.querySelectorAll('[data-uploaded]')].map((li) => li.getAttribute('data-uploaded'))).toEqual(['ready', 'draft', 'kept'])
    expect(line('ready').getByText('Ready to send')).toBeTruthy()
    expect(document.querySelector('[data-uploaded="ready"]')?.textContent).toContain('1 page, 2 places to fill in, uploaded Nov 28')
    expect(line('kept').getByText('Signed by 1')).toBeTruthy()
    expect(line('kept').getByText('Out with 1')).toBeTruthy()
    expect(line('draft').getByText('Draft')).toBeTruthy()
    expect(document.querySelector('[data-uploaded="draft"]')?.textContent).toContain('1 page, a photo, 0 places to fill in')
  })

  it('a draft with nothing marked says what holds it, and its Send to… is dead', async () => {
    draw()
    await screen.findByRole('region', { name: 'Documents you uploaded' })
    expect(document.querySelector('[data-uploaded="draft"] [data-hold]')?.textContent).toBe('You have marked no place. There is nothing for them to fill in.')
    expect((line('draft').getByRole('button', { name: 'Send to…' }) as HTMLButtonElement).disabled).toBe(true)
    expect((line('ready').getByRole('button', { name: 'Send to…' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('Open hands the document to the window', async () => {
    draw()
    await screen.findByRole('region', { name: 'Documents you uploaded' })
    fireEvent.click(line('draft').getByRole('button', { name: 'Open' }))
    expect(seen.opened).toEqual(['draft'])
  })

  it('Send to… on a kept document starts Send a paper on its name, and keeps nothing again', async () => {
    draw()
    await screen.findByRole('region', { name: 'Documents you uploaded' })
    fireEvent.click(line('kept').getByRole('button', { name: 'Send to…' }))
    expect(seen.sent).toEqual(['Vendor information sheet'])
    expect(io.keeps).toEqual([])
  })

  it('Send to… on a draft that passes keeps it as a paper first, then starts Send a paper, and reads again', async () => {
    draw()
    await screen.findByRole('region', { name: 'Documents you uploaded' })
    fireEvent.click(line('ready').getByRole('button', { name: 'Send to…' }))
    await waitFor(() => expect(seen.sent).toEqual(['Site access agreement']))
    expect(io.keeps).toEqual(['ready'])
    expect(seen.changed).toBe(1)
    await waitFor(() => expect(io.reads).toBe(2))
  })

  it('a keep that fails says its reason and sends nothing', async () => {
    io.keepFail = { message: 'new row violates row-level security policy' }
    draw()
    await screen.findByRole('region', { name: 'Documents you uploaded' })
    fireEvent.click(line('ready').getByRole('button', { name: 'Send to…' }))
    expect(await screen.findByText(/row-level security/)).toBeTruthy()
    expect(seen.sent).toEqual([])
  })

  it('only a draft nobody was sent carries Delete…, which asks first and names the act', async () => {
    draw()
    await screen.findByRole('region', { name: 'Documents you uploaded' })
    expect(line('kept').queryByRole('button', { name: 'Delete…' })).toBeNull()
    fireEvent.click(line('draft').getByRole('button', { name: 'Delete…' }))
    expect(await screen.findByText('Delete Crane day sign-off?')).toBeTruthy()
    expect(io.deletes).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Delete document' }))
    await waitFor(() => expect(io.deletes).toEqual(['draft']))
    await waitFor(() => expect(document.querySelector('[data-uploaded="draft"]')).toBeNull())
    expect(seen.changed).toBe(1)
  })

  it('folds shut and open on its head, and stays shut by itself once every document is out', async () => {
    io.rows = [(io.rows as Row[])[2]!]
    draw()
    const list = await screen.findByRole('region', { name: 'Documents you uploaded' })
    const head = within(list).getByRole('button', { name: /Documents you uploaded/ })
    expect(head.getAttribute('aria-expanded')).toBe('false')
    expect(list.querySelector('[data-uploaded]')).toBeNull()
    fireEvent.click(head)
    expect(head.getAttribute('aria-expanded')).toBe('true')
    expect(list.querySelector('[data-uploaded="kept"]')).toBeTruthy()
  })

  it('a read that fails says why, and Retry reads again', async () => {
    io.fail = { message: 'permission denied for table contract_form_templates' }
    draw()
    expect((await screen.findByRole('alert')).textContent).toContain('permission denied')
    io.fail = null
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('region', { name: 'Documents you uploaded' })).toBeTruthy()
  })

  it('reads again when the tab says a document changed', async () => {
    const first = draw(0)
    await waitFor(() => expect(io.reads).toBe(1))
    first.rerender(<UploadedDocumentsList version={1} onOpen={() => {}} onSend={() => {}} />)
    await waitFor(() => expect(io.reads).toBe(2))
  })
})
