// @vitest-environment jsdom
/**
 * The Form Studio's editor as one step of Upload a document (punch list #453): in the plain mode the revision, the
 * paperwork type and Publish… are left out, the builder's extras wait under More, Save for later saves and leaves,
 * and the press the door names saves the marking and hands the saved form on. Without the mode the editor is as it was.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import type { FormTemplateRow } from '../../../lib/forms/formTemplateRepo'
import { emptyFormSchema, type FormSchema } from '../../../lib/forms/formSchema'

const io = vi.hoisted(() => ({ saves: [] as Array<{ id: string; name: string; boxes: number }>, fail: null as null | { message: string } }))
vi.mock('../../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
// The page itself is pdf.js on a canvas, which jsdom cannot draw.
vi.mock('./PdfPageCanvas', () => ({ PdfPageCanvas: () => <div data-page /> }))
vi.mock('../../../lib/forms/formTemplateRepo', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../lib/forms/formTemplateRepo')>()
  return {
    ...real,
    saveFormTemplate: async (id: string, patch: { name?: string; schema?: FormSchema }) => {
      // A Supabase refusal is a plain object, never an Error.
      if (io.fail) throw io.fail
      io.saves.push({ id, name: patch.name ?? '', boxes: patch.schema?.boxes.length ?? 0 })
      return { ...ROW, name: patch.name ?? ROW.name, schema: patch.schema ?? ROW.schema }
    },
  }
})

import { FormStudioEditor } from './FormStudioEditor'
import { renderWithProviders } from '../../../test/renderSmokeMocks'

const ROW: FormTemplateRow = {
  id: 'f-1',
  name: 'Site access agreement',
  revision_label: '',
  pdf_storage_path: 'f-1/template.pdf',
  pdf_sha256: null,
  page_count: 1,
  schema: emptyFormSchema([{ width: 612, height: 792 }]),
  status: 'draft',
  doc_type: 'agreement',
  superseded_by_id: null,
  created_by: null,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
  published_at: null,
}

const seen = { back: 0, done: [] as FormTemplateRow[] }
function draw(plain: boolean, packets: Array<{ id: string; name: string }> = [], bookEntries: Array<Record<string, unknown>> = []) {
  return renderWithProviders(
    <FormStudioEditor
      row={ROW}
      pdf={new ArrayBuffer(8)}
      packets={packets as never}
      bookEntries={bookEntries as never}
      backLabel="‹ Close"
      plain={plain ? { doneLabel: 'Check it', onDone: (saved) => seen.done.push(saved) } : undefined}
      onBack={() => seen.back++}
      onSaved={() => {}}
      onPdfReplaced={() => {}}
    />,
  )
}

describe('FormStudioEditor · the plain mode', () => {
  beforeEach(() => {
    io.saves = []
    io.fail = null
    seen.back = 0
    seen.done = []
  })
  afterEach(() => {
    cleanup()
    sessionStorage.clear()
  })

  it('leaves out the revision, the paperwork type and Publish…, and keeps the name and the way out', () => {
    draw(true)
    expect(screen.getByLabelText('Form name')).toBeTruthy()
    expect(screen.getByRole('button', { name: '‹ Close' })).toBeTruthy()
    expect(screen.queryByLabelText('Revision label')).toBeNull()
    expect(screen.queryByLabelText('Document type')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Publish…' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Save for later' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Check it' })).toBeTruthy()
  })

  it('keeps the builder’s extras under More', () => {
    draw(true)
    for (const name of ['Import PDF fields', 'Import JSON', 'Export JSON', 'Replace PDF…', 'Preview filled PDF']) expect(screen.queryByRole('button', { name }), name).toBeNull()
    const more = screen.getByRole('button', { name: 'More' })
    expect(more.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(more)
    for (const name of ['Import PDF fields', 'Import JSON', 'Export JSON', 'Replace PDF…', 'Preview filled PDF']) expect(screen.getByRole('button', { name }), name).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Less' }))
    expect(screen.queryByRole('button', { name: 'Import JSON' })).toBeNull()
  })

  it('Check it saves the marking and hands the saved form on, without leaving', async () => {
    draw(true)
    fireEvent.click(screen.getByRole('button', { name: /Signature/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Put it in the middle' }))
    fireEvent.change(screen.getByLabelText('Form name'), { target: { value: 'Site access agreement 2027' } })
    fireEvent.click(screen.getByRole('button', { name: 'Check it' }))
    await waitFor(() => expect(seen.done).toHaveLength(1))
    expect(io.saves).toEqual([{ id: 'f-1', name: 'Site access agreement 2027', boxes: 1 }])
    expect(seen.done[0]?.name).toBe('Site access agreement 2027')
    expect(seen.done[0]?.schema.boxes).toHaveLength(1)
    expect(seen.back).toBe(0)
  })

  it('‹ Close with nothing changed leaves at once', () => {
    draw(true)
    fireEvent.click(screen.getByRole('button', { name: '‹ Close' }))
    expect(seen.back).toBe(1)
    expect(screen.queryByText('Close and lose your marks?')).toBeNull()
  })

  it('‹ Close with marks that are not saved asks first, and Keep marking stays', async () => {
    draw(true)
    fireEvent.click(screen.getByRole('button', { name: /Signature/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Put it in the middle' }))
    fireEvent.click(screen.getByRole('button', { name: '‹ Close' }))
    expect(await screen.findByText('Close and lose your marks?')).toBeTruthy()
    expect(screen.getByText('This document holds marks that are not saved. Closing drops them. Save for later keeps them.')).toBeTruthy()
    expect(seen.back).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Keep marking' }))
    await waitFor(() => expect(screen.queryByText('Close and lose your marks?')).toBeNull())
    expect(seen.back).toBe(0)
    // The other press leaves, and nothing was saved on the way.
    fireEvent.click(screen.getByRole('button', { name: '‹ Close' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Close and lose the marks' }))
    await waitFor(() => expect(seen.back).toBe(1))
  })

  it('the Form Studio’s own editor leaves without the ask, as it did', () => {
    draw(false)
    fireEvent.click(screen.getByRole('button', { name: /Signature/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Put it in the middle' }))
    fireEvent.click(screen.getByRole('button', { name: '‹ Close' }))
    expect(seen.back).toBe(1)
  })

  it('Save for later saves and leaves, and hands nothing on', async () => {
    draw(true)
    fireEvent.click(screen.getByRole('button', { name: 'Save for later' }))
    await waitFor(() => expect(seen.back).toBe(1))
    expect(io.saves).toHaveLength(1)
    expect(seen.done).toEqual([])
  })

  it('a save that fails says its reason, and neither leaves nor hands on', async () => {
    io.fail = { message: 'new row violates row-level security policy' }
    draw(true)
    fireEvent.click(screen.getByRole('button', { name: 'Check it' }))
    expect(await screen.findByText(/row-level security/)).toBeTruthy()
    expect(seen.done).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Save for later' }))
    await waitFor(() => expect(screen.getAllByText(/row-level security/).length).toBeGreaterThan(0))
    expect(seen.back).toBe(0)
  })

  it('Publish’s packet pick opens on nobody’s packet when there is more than one, and on the one when there is one (finding 518)', () => {
    draw(false, [
      { id: 'p1', name: 'ZZ Test papers' },
      { id: 'p2', name: 'ZZ Test onboarding' },
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Publish…' }))
    const pick = screen.getByLabelText('Packet') as HTMLSelectElement
    expect(pick.value).toBe('')
    expect(Array.from(pick.options).map((o) => o.textContent)).toEqual(['Pick a packet…', 'ZZ Test papers', 'ZZ Test onboarding'])
    // Nothing is published until a packet is picked.
    expect((screen.getByRole('button', { name: /^Publish$|^Republish$/ }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(pick, { target: { value: 'p2' } })
    expect(Array.from(pick.options).map((o) => o.textContent)).toEqual(['ZZ Test papers', 'ZZ Test onboarding'])
    cleanup()
    draw(false, [{ id: 'p1', name: 'ZZ Test papers' }])
    fireEvent.click(screen.getByRole('button', { name: 'Publish…' }))
    expect((screen.getByLabelText('Packet') as HTMLSelectElement).value).toBe('p1')
  })

  it('Republish opens on the library entry’s own audience and version date, not on sub with no date (finding 998)', () => {
    const packets = [{ id: 'p1', name: 'ZZ Test papers' }, { id: 'p2', name: 'ZZ Test onboarding' }]
    draw(false, packets, [{ id: 'd1', template_id: 'p2', document_name: 'ZZ Test staff rules', sequence_order: 1, form_template_id: ROW.id, audience: 'staff', book_version_date: '2026-11-03' }])
    fireEvent.click(screen.getByRole('button', { name: 'Publish…' }))
    expect((screen.getByLabelText('Packet') as HTMLSelectElement).value).toBe('p2')
    expect((screen.getByLabelText('Audience') as HTMLSelectElement).value).toBe('staff')
    expect((screen.getByLabelText('Version date') as HTMLInputElement).value).toBe('2026-11-03')
    cleanup()
    // An audience the Studio does not publish itself is kept and offered, never turned into sub.
    draw(false, packets, [{ id: 'd1', template_id: 'p2', document_name: 'ZZ Test rules', sequence_order: 1, form_template_id: ROW.id, audience: 'all', book_version_date: null }])
    fireEvent.click(screen.getByRole('button', { name: 'Publish…' }))
    const audience = screen.getByLabelText('Audience') as HTMLSelectElement
    expect(audience.value).toBe('all')
    expect(Array.from(audience.options).map((o) => o.value)).toEqual(['sub', 'staff', 'customer', 'all'])
    expect((screen.getByLabelText('Version date') as HTMLInputElement).value).toBe('')
  })

  it('without the mode the editor is the Form Studio’s as it was', () => {
    draw(false)
    for (const name of ['Save', 'Publish…', 'Import PDF fields', 'Import JSON', 'Preview filled PDF']) expect(screen.getByRole('button', { name }), name).toBeTruthy()
    expect(screen.getByLabelText('Revision label')).toBeTruthy()
    expect(screen.getByLabelText('Document type')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Check it' })).toBeNull()
  })
})
