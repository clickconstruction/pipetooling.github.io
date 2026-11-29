// @vitest-environment jsdom
/**
 * Documents → Agreements, Upload a document (punch list #453): the press opens a window that keeps nothing until
 * Mark the places is pressed; a file that is read says what was read and starts the name from the file; a file that is
 * turned away says why and keeps nothing; a PDF's own fields are used when ticked and left when not; the document is
 * kept as a draft agreement form and the Form Studio's editor opens on it with a way out that says Close.
 * Every name here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import type { FormSchema } from '../../lib/forms/formSchema'
import type { UploadRead } from '../../lib/documents/uploadFileIo'

const io = vi.hoisted(() => ({
  read: null as UploadRead | null,
  reads: [] as string[],
  made: [] as Array<{ name: string; revisionLabel: string; docType: string; schema: FormSchema; pdf: ArrayBuffer; createdBy: string | null }>,
  fail: null as null | { message: string },
  changed: 0,
}))
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', () => {
  const auth = () => ({ role: 'dev', user: { id: 'u-dev' } })
  return { useAuth: auth, useOptionalAuth: auth }
})
vi.mock('../../lib/documents/uploadFileIo', () => ({
  readUpload: async (file: File) => {
    io.reads.push(file.name)
    return io.read
  },
  readBookForForms: async () => ({ packets: [{ id: 'pk1', name: 'Subs', sequence_order: 0 }], bookEntries: [] }),
}))
vi.mock('../../lib/forms/formTemplateRepo', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/forms/formTemplateRepo')>()
  return {
    ...real,
    createFormTemplate: async (input: (typeof io.made)[number]) => {
      // A Supabase refusal is a plain object, never an Error.
      if (io.fail) throw io.fail
      io.made.push(input)
      return { id: 'f-new', name: input.name.trim(), revision_label: input.revisionLabel, schema: input.schema, status: 'draft', doc_type: input.docType, page_count: input.schema.pages.length }
    },
  }
})
vi.mock('../contracts/formStudio/FormStudioEditor', () => ({
  FormStudioEditor: ({ row, backLabel, onBack }: { row: { name: string; schema: FormSchema }; backLabel?: string; onBack: () => void }) => (
    <div data-testid="editor">
      editing {row.name} with {row.schema.boxes.length} boxes
      <button type="button" onClick={onBack}>
        {backLabel}
      </button>
    </div>
  ),
}))

import { UploadDocument } from './UploadDocument'
import { renderWithProviders } from '../../test/renderSmokeMocks'

const PAGE = { width: 612, height: 792 }
const pdfRead = (over: Partial<Extract<UploadRead, { ok: true }>> = {}): UploadRead => ({ ok: true, kind: 'pdf', fileName: 'Site access agreement.pdf', pdf: new ArrayBuffer(420_000), pages: [PAGE, PAGE], fields: [], ...over })
const FIELD = { name: 'company', kind: 'text' as const, page: 1, rect: { x: 100, y: 600, w: 200, h: 14 } }

function pickFile(name: string) {
  fireEvent.change(screen.getByLabelText('Choose a file'), { target: { files: [new File(['x'], name)] } })
}
const markPress = () => screen.getByRole('button', { name: 'Mark the places' }) as HTMLButtonElement

describe('UploadDocument', () => {
  beforeEach(() => {
    io.read = pdfRead()
    io.reads = []
    io.made = []
    io.fail = null
    io.changed = 0
    localStorage.clear()
  })
  afterEach(cleanup)

  function open() {
    renderWithProviders(<UploadDocument onChanged={() => io.changed++} />)
    fireEvent.click(screen.getByRole('button', { name: 'Upload a document' }))
  }

  it('opens a window that names what it takes, with Mark the places dead until a file is read', () => {
    open()
    expect(screen.getByRole('dialog', { name: 'Upload a document' })).toBeTruthy()
    expect(screen.getByText('A PDF, or a photo of a page as JPG or PNG. Up to 10 MB and 25 pages.')).toBeTruthy()
    expect(markPress().disabled).toBe(true)
    expect(screen.getByText('The app keeps nothing until you press this.')).toBeTruthy()
    expect(io.made).toEqual([])
  })

  it('says what it read, starts the name from the file, and keeps a draft agreement form when Mark the places is pressed', async () => {
    open()
    pickFile('Site access agreement.pdf')
    await screen.findByText('Read. 2 pages.')
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Site access agreement')
    expect(screen.getByText('0.4 MB')).toBeTruthy()
    expect(io.made).toEqual([])
    fireEvent.click(markPress())
    await screen.findByTestId('editor')
    expect(io.made).toHaveLength(1)
    expect(io.made[0]).toMatchObject({ name: 'Site access agreement', revisionLabel: '', docType: 'agreement', createdBy: 'u-dev' })
    expect(io.made[0]?.schema.pages).toEqual([PAGE, PAGE])
    expect(io.made[0]?.schema.boxes).toEqual([])
    // The upload window is gone and the editor's way out says Close.
    expect(screen.queryByRole('dialog', { name: 'Upload a document' })).toBeNull()
    expect(screen.getByRole('button', { name: '‹ Close' })).toBeTruthy()
    expect(io.changed).toBe(1)
  })

  it('closing the editor says where the draft is kept', async () => {
    open()
    pickFile('Site access agreement.pdf')
    await screen.findByText('Read. 2 pages.')
    fireEvent.click(markPress())
    fireEvent.click(await screen.findByRole('button', { name: '‹ Close' }))
    expect(screen.queryByTestId('editor')).toBeNull()
    expect(await screen.findByText('Site access agreement is kept as a draft. Open it again from Contract library, then Forms.')).toBeTruthy()
  })

  it('turns a file away in the kernel’s words, keeps nothing, and leaves the press dead', async () => {
    io.read = { ok: false, fileName: 'Site access agreement.docx', words: 'A Word file cannot be marked. In Word press File, then Save as, then PDF. Upload that file.' }
    open()
    pickFile('Site access agreement.docx')
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('Site access agreement.docxA Word file cannot be marked. In Word press File, then Save as, then PDF. Upload that file. The app kept nothing.')
    expect(markPress().disabled).toBe(true)
    expect(screen.queryByLabelText('Name')).toBeNull()
    expect(io.made).toEqual([])
  })

  it('a camera’s file name gives no name, and the press waits for one', async () => {
    io.read = pdfRead({ kind: 'photo', fileName: 'IMG_2291.jpg', pages: [{ width: 792, height: 612 }] })
    open()
    pickFile('IMG_2291.jpg')
    await screen.findByText('Made into 1 page. A photo is a picture of the page. They can read it. Nothing in it can be searched.')
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('')
    expect(markPress().disabled).toBe(true)
    expect(screen.getByText('Type a name for it first.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Equipment rental terms' } })
    expect(markPress().disabled).toBe(false)
    fireEvent.click(markPress())
    await screen.findByTestId('editor')
    expect(io.made[0]).toMatchObject({ name: 'Equipment rental terms', docType: 'agreement' })
  })

  it('uses a PDF’s own fields when the box is ticked, and leaves them when it is not', async () => {
    io.read = pdfRead({ fileName: 'Vendor information sheet.pdf', pages: [PAGE], fields: [FIELD] })
    open()
    pickFile('Vendor information sheet.pdf')
    await screen.findByText('Read. 1 page. This PDF has 1 field of its own.')
    const tick = screen.getByLabelText('Use its 1 field as places to fill in') as HTMLInputElement
    expect(tick.checked).toBe(true)
    fireEvent.click(markPress())
    await screen.findByText('editing Vendor information sheet with 1 boxes')
    expect(io.made[0]?.schema.boxes.map((b) => b.bind)).toEqual(['company'])
  })

  it('leaves a PDF’s own fields out when the box is unticked', async () => {
    io.read = pdfRead({ fileName: 'Vendor information sheet.pdf', pages: [PAGE], fields: [FIELD] })
    open()
    pickFile('Vendor information sheet.pdf')
    fireEvent.click(await screen.findByLabelText('Use its 1 field as places to fill in'))
    fireEvent.click(markPress())
    await screen.findByText('editing Vendor information sheet with 0 boxes')
    expect(io.made[0]?.schema.boxes).toEqual([])
  })

  it('says the reason when the document cannot be kept, and stays open to try again', async () => {
    io.fail = { message: 'new row violates row-level security policy' }
    open()
    pickFile('Site access agreement.pdf')
    await screen.findByText('Read. 2 pages.')
    fireEvent.click(markPress())
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('row-level security')
    expect(screen.queryByTestId('editor')).toBeNull()
    await waitFor(() => expect(markPress().disabled).toBe(false))
    expect(io.changed).toBe(0)
  })

  it('Escape and the × close the window and forget the file', async () => {
    open()
    pickFile('Site access agreement.pdf')
    await screen.findByText('Read. 2 pages.')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Upload a document' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Upload a document' }))
    expect(screen.queryByText('Read. 2 pages.')).toBeNull()
    expect(io.made).toEqual([])
  })
})
