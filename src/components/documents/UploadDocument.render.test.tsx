// @vitest-environment jsdom
/**
 * Documents → Agreements, Upload a document (punch list #453): the press opens a window that keeps nothing until
 * Mark the places is pressed; a file that is read says what was read and starts the name from the file; a file that is
 * turned away says why and keeps nothing; a PDF's own fields are used when ticked and left when not; the document is
 * kept as a draft agreement form and the Form Studio's editor opens on it with a way out that says Close.
 *
 * Since PR 2 the editor is one step of four on a strip. Check it reads the marking back and holds the send for a
 * document with nothing marked. See it as they will draws the signer's page and sends nothing. Keep it and send…
 * keeps the document as a paper and hands its name to the tab's Send a paper.
 * Every name here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { emptyFormSchema, type FormSchema } from '../../lib/forms/formSchema'
import { placeKind } from '../../lib/forms/formKinds'
import type { UploadRead } from '../../lib/documents/uploadFileIo'

const io = vi.hoisted(() => ({
  read: null as UploadRead | null,
  reads: [] as string[],
  made: [] as Array<{ name: string; revisionLabel: string; docType: string; schema: FormSchema; pdf: ArrayBuffer; createdBy: string | null }>,
  fail: null as null | { message: string },
  changed: 0,
  /** What the editor hands on when Check it is pressed: the marking as the person left it. */
  marked: null as FormSchema | null,
  keeps: [] as Array<{ name: string; packets: number }>,
  keepFail: null as null | { message: string },
  sends: [] as string[],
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
vi.mock('../../lib/documents/uploadedDocumentIo', () => ({
  readUploadedPdfFile: async () => {
    if (io.keepFail) throw io.keepFail
    return new ArrayBuffer(8)
  },
  keepUploadedDocument: async (input: { row: { name: string }; packets: unknown[] }) => {
    if (io.keepFail) throw io.keepFail
    io.keeps.push({ name: input.row.name, packets: input.packets.length })
    return { row: input.row, documentName: input.row.name }
  },
}))
vi.mock('../contracts/formStudio/FormStudioEditor', () => ({
  FormStudioEditor: ({ row, backLabel, onBack, plain }: { row: { name: string; schema: FormSchema }; backLabel?: string; onBack: () => void; plain?: { doneLabel: string; onDone: (saved: unknown) => void } }) => (
    <div data-testid="editor">
      editing {row.name} with {row.schema.boxes.length} boxes
      <button type="button" onClick={onBack}>
        {backLabel}
      </button>
      {plain ? (
        <button type="button" onClick={() => plain.onDone({ ...row, schema: io.marked ?? row.schema })}>
          {plain.doneLabel}
        </button>
      ) : null}
    </div>
  ),
}))
vi.mock('../contracts/formFill/ContractFormFill', () => ({
  ContractFormFill: ({ schema, templateUrl }: { schema: FormSchema; templateUrl: string }) => (
    <div data-testid="their-page">
      their page asks {schema.boxes.length} from {templateUrl.slice(0, 5)}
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
    io.marked = null
    io.keeps = []
    io.keepFail = null
    io.sends = []
    localStorage.clear()
    // jsdom has no blob addresses: the look hands the signer's page one made from the document's own bytes.
    URL.createObjectURL = () => 'blob:made-up'
    URL.revokeObjectURL = () => undefined
  })
  afterEach(cleanup)

  function open() {
    renderWithProviders(<UploadDocument onChanged={() => io.changed++} onSend={(name) => io.sends.push(name)} />)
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
    // The schema says the form came through this door, so the tab's list holds it.
    expect((io.made[0]?.schema as { upload?: unknown }).upload).toEqual({ file: 'Site access agreement.pdf', kind: 'pdf' })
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
    expect(await screen.findByText('Site access agreement is kept. Open it again from Documents you uploaded.')).toBeTruthy()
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
    expect((io.made[0]?.schema as { upload?: unknown }).upload).toEqual({ file: 'IMG_2291.jpg', kind: 'photo' })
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
    expect(alert.textContent).toBe('Your account may not keep a document here yet. The app kept nothing.')
    expect(screen.queryByTestId('editor')).toBeNull()
    await waitFor(() => expect(markPress().disabled).toBe(false))
    expect(io.changed).toBe(0)
  })

  /** A two-page document with a legal name, a mailing address they can leave, a signature and its date, all theirs. */
  function markedSchema(): FormSchema {
    let schema = emptyFormSchema([PAGE, PAGE])
    for (const [i, kind] of (['legal_name', 'signature', 'date_signed'] as const).entries()) schema = placeKind(schema, kind, 1, 'signer', { x: 300, y: 120 + i * 50 }).schema
    return schema
  }
  async function toTheCheck() {
    open()
    pickFile('Site access agreement.pdf')
    await screen.findByText('Read. 2 pages.')
    fireEvent.click(markPress())
    fireEvent.click(await screen.findByRole('button', { name: 'Check it' }))
  }
  const currentStep = () => screen.getByRole('list', { name: 'Steps' }).querySelector('[aria-current="step"]')?.textContent

  it('draws the four steps over the editor, with the upload done and the marking current', async () => {
    open()
    pickFile('Site access agreement.pdf')
    await screen.findByText('Read. 2 pages.')
    fireEvent.click(markPress())
    await screen.findByTestId('editor')
    expect([...screen.getByRole('list', { name: 'Steps' }).children].map((li) => li.textContent)).toEqual(['✓ Upload', '2 Mark the places', '3 Check', '4 Send'])
    expect(currentStep()).toBe('2 Mark the places')
    expect(screen.getByRole('button', { name: 'Check it' })).toBeTruthy()
  })

  it('Check it reads the marking back, and Keep it and send… keeps the paper and hands its name to Send a paper', async () => {
    io.marked = markedSchema()
    await toTheCheck()
    expect(currentStep()).toBe('3 Check')
    const lines = [...screen.getByRole('list', { name: 'The check' }).children].map((li) => `${li.getAttribute('data-tone')}: ${li.textContent}`)
    expect(lines).toEqual(['ok: ✓Right: 2 pages read, and each one draws.', 'ok: ✓Right: 3 places marked. They must fill 2 and can skip 0.', 'ok: ✓Right: A signature is placed on the page.'])
    expect(io.keeps).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Keep it and send…' }))
    await waitFor(() => expect(io.sends).toEqual(['Site access agreement']))
    expect(io.keeps).toEqual([{ name: 'Site access agreement', packets: 1 }])
    expect(screen.queryByRole('list', { name: 'Steps' })).toBeNull()
  })

  it('a document with nothing marked cannot be kept or looked at, and the check says why', async () => {
    await toTheCheck()
    const hold = screen.getByRole('list', { name: 'The check' }).querySelector('[data-tone="hold"]')
    expect(hold?.textContent).toBe('✕Holds the send: You have marked no place. There is nothing for them to fill in.')
    expect((screen.getByRole('button', { name: 'Keep it and send…' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'See it as they will' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Mend what holds the send, then check it again.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to the marking' }))
    expect(await screen.findByTestId('editor')).toBeTruthy()
    expect(currentStep()).toBe('2 Mark the places')
    expect(io.keeps).toEqual([])
  })

  it('See it as they will draws their page over the document’s own file and sends nothing', async () => {
    io.marked = markedSchema()
    await toTheCheck()
    fireEvent.click(screen.getByRole('button', { name: 'See it as they will' }))
    // The date fills itself and is still a box on their page: three boxes, read from the document's own bytes.
    expect((await screen.findByTestId('their-page')).textContent).toBe('their page asks 3 from blob:')
    expect(screen.getByText('This is what they will see. The app sends nothing and keeps nothing you type here.')).toBeTruthy()
    expect(screen.getByTestId('their-page').closest('[data-theme="light"]')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '‹ Back to the check' }))
    expect(screen.getByRole('list', { name: 'The check' })).toBeTruthy()
    expect(io.keeps).toEqual([])
    expect(io.sends).toEqual([])
  })

  it('says the reason when the paper cannot be kept, and stays on the check', async () => {
    io.marked = markedSchema()
    io.keepFail = { message: 'new row violates row-level security policy for table "contract_templates"' }
    await toTheCheck()
    fireEvent.click(screen.getByRole('button', { name: 'Keep it and send…' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Your account may not keep a document here yet. The app kept nothing.')
    expect(screen.getByRole('list', { name: 'The check' })).toBeTruthy()
    expect(io.sends).toEqual([])
  })

  it('opens a document the list asks for at the marking, with its own file and the Book read again', async () => {
    const row = { id: 'f-old', name: 'Vendor information sheet', revision_label: '', schema: markedSchema(), status: 'draft', doc_type: 'agreement', page_count: 2 } as unknown as import('../../lib/forms/formTemplateRepo').FormTemplateRow
    renderWithProviders(<UploadDocument reopen={{ row }} />)
    expect((await screen.findByTestId('editor')).textContent).toContain('editing Vendor information sheet with 3 boxes')
    expect(currentStep()).toBe('2 Mark the places')
    expect(io.made).toEqual([])
  })

  it('says the reason when a document the list asks for cannot be opened', async () => {
    io.keepFail = { message: 'Object not found' }
    const row = { id: 'f-old', name: 'Vendor information sheet', revision_label: '', schema: markedSchema(), status: 'draft', doc_type: 'agreement', page_count: 2 } as unknown as import('../../lib/forms/formTemplateRepo').FormTemplateRow
    renderWithProviders(<UploadDocument reopen={{ row }} />)
    expect(await screen.findByText(/Object not found/)).toBeTruthy()
    expect(screen.queryByTestId('editor')).toBeNull()
  })

  it('draws its press as the shared icon press when asked, with its name and its window as they were (v2.9296)', () => {
    renderWithProviders(<UploadDocument iconPress="bar" />)
    const press = screen.getByRole('button', { name: 'Upload a document' })
    expect(press.className).toBe('iconPress')
    expect(press.getAttribute('data-size')).toBe('bar')
    // The name hangs under the icon on hover and on keyboard focus, and the drawing says nothing of its own.
    expect(press.querySelector('.iconPressTip')!.textContent).toBe('Upload a document')
    expect(press.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true')
    expect(screen.queryByRole('dialog', { name: 'Upload a document' })).toBeNull()
    fireEvent.click(press)
    expect(screen.getByRole('dialog', { name: 'Upload a document' })).toBeTruthy()
  })

  it('with no press of its own, a new ask opens the window and one already there as it is drawn does not (finding 772)', () => {
    // A phone's More sheet draws the press and closes first. This copy stands in the page and is asked to open.
    const first = {}
    const r = renderWithProviders(<UploadDocument noPress openAsk={null} />)
    expect(screen.queryByRole('button', { name: 'Upload a document' })).toBeNull()
    expect(screen.queryByRole('dialog', { name: 'Upload a document' })).toBeNull()
    r.rerender(<UploadDocument noPress openAsk={first} />)
    const window = screen.getByRole('dialog', { name: 'Upload a document' })
    fireEvent.click(within(window).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog', { name: 'Upload a document' })).toBeNull()
    r.rerender(<UploadDocument noPress openAsk={{}} />)
    expect(screen.getByRole('dialog', { name: 'Upload a document' })).toBeTruthy()
    r.unmount()
    // Drawn again with the old ask still set, as when a phone is turned on its side and back: nothing opens by itself.
    renderWithProviders(<UploadDocument noPress openAsk={first} />)
    expect(screen.queryByRole('dialog', { name: 'Upload a document' })).toBeNull()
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
