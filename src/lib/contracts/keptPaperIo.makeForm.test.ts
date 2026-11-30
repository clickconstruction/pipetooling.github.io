/**
 * **Keep it, ready to send**, the form's own road (punch list #451, part 3): `supabaseKeptPaperIo.makeForm` run whole,
 * with the real `pdf-lib` and the real drawing kernel, against a client that only records. It pins what is written and
 * in what order: one PDF into the private templates bucket, one template row filed as an agreement's form, the
 * publish, and one library entry in the packet that carries the kept paper's own tags. A real database is not asked:
 * whether a role may make each write is the tables' own policies' to say.
 *
 * Every name here is made up, and the words are placeholders.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Step = { method: string; args: unknown[] }
const db = vi.hoisted(() => ({
  queries: [] as Array<{ table: string; steps: Array<{ method: string; args: unknown[] }> }>,
  uploads: [] as Array<{ bucket: string; path: string; blob: Blob; opts: unknown }>,
  removed: [] as string[][],
  /** The packet's papers as the read before the publish answers them. */
  packetEntries: [] as unknown[],
  uploadError: null as { message: string } | null,
  entryError: null as { message: string } | null,
}))

vi.mock('../supabase', () => {
  const first = (steps: Step[], method: string) => steps.find((s) => s.method === method)?.args[0]
  const answer = (table: string, steps: Step[]): { data: unknown; error: { message: string } | null } => {
    if (table === 'contract_form_templates') {
      const inserted = first(steps, 'insert') as Record<string, unknown> | undefined
      if (inserted) return { data: { ...inserted, superseded_by_id: null, created_at: '2026-11-29T20:00:00Z', updated_at: '2026-11-29T20:00:00Z', published_at: null }, error: null }
      const patch = first(steps, 'update') as Record<string, unknown> | undefined
      // The publish: the row comes back as the insert left it, with the patch over it.
      const before = db.queries.find((q) => q.table === table && q.steps.some((s) => s.method === 'insert'))
      if (patch) return { data: { ...(first(before?.steps ?? [], 'insert') as Record<string, unknown>), superseded_by_id: null, created_at: '2026-11-29T20:00:00Z', updated_at: '2026-11-29T20:00:01Z', ...patch }, error: null }
    }
    if (table === 'contract_template_documents') {
      if (steps.some((s) => s.method === 'insert')) return db.entryError ? { data: null, error: db.entryError } : { data: { id: 'entry-new' }, error: null }
      return { data: db.packetEntries, error: null }
    }
    return { data: null, error: null }
  }
  return {
    supabase: {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'user-office' } } } }) },
      from: (table: string) => {
        const steps: Step[] = []
        db.queries.push({ table, steps })
        const p: unknown = new Proxy(
          {},
          {
            get(_t, prop) {
              if (prop === 'then') return (resolve: (v: unknown) => void) => resolve(answer(table, steps))
              return (...a: unknown[]) => {
                steps.push({ method: String(prop), args: a })
                return p
              }
            },
          },
        )
        return p
      },
      storage: {
        from: (bucket: string) => ({
          upload: async (path: string, blob: Blob, opts: unknown) => {
            if (db.uploadError) return { error: db.uploadError }
            db.uploads.push({ bucket, path, blob, opts })
            return { error: null }
          },
          remove: async (paths: string[]) => {
            db.removed.push(paths)
            return { error: null }
          },
        }),
      },
    },
  }
})
vi.mock('../../utils/errorHandling', () => ({
  withSupabaseRetry: async (op: () => PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
    const r = await op()
    if (r.error) throw new Error(r.error.message)
    return r.data
  },
}))

import { PDFDocument } from 'pdf-lib'
import { FORM_TEMPLATES_BUCKET } from '../forms/formTemplateRepo'
import { paperWordsOf } from '../forms/paperToForm'
import type { FormSchema } from '../forms/formSchema'
import { KEPT_FORM_ASKS, keptFormTags } from './keptPaperForm'
import { supabaseKeptPaperIo } from './keptPaperIo'

const PACKET = 'packet-1'
const KEPT_TAGS = ['secrecy', 'kept-from:3f0c2a44-1111-4222-8333-444455556666', 'kept-revision:4', 'kept-level:Strict']
const input = {
  packetId: PACKET,
  formName: 'Site Secrecy Agreement, Strict, kept Nov 29 (form)',
  title: 'Site Secrecy Agreement',
  paragraphs: ['1. Placeholder words for the first clause.', '2. Placeholder words for the second clause, long enough to wrap across the line of a letter page more than once when it is drawn.'],
  company: 'Sample Plumbing Co.',
  tags: keptFormTags(KEPT_TAGS),
}
const stepsOf = (table: string, method: string) => db.queries.filter((q) => q.table === table && q.steps.some((s) => s.method === method))
const firstArg = (table: string, method: string) => stepsOf(table, method)[0]?.steps.find((s) => s.method === method)?.args[0] as Record<string, unknown>

beforeEach(() => {
  db.queries.length = 0
  db.uploads.length = 0
  db.removed.length = 0
  db.packetEntries = [
    { id: 'entry-kept', template_id: PACKET, document_name: 'Site Secrecy Agreement, Strict, kept Nov 29', sequence_order: 4, form_template_id: null },
    { id: 'entry-other', template_id: PACKET, document_name: 'Site rules', sequence_order: 2, form_template_id: null },
  ]
  db.uploadError = null
  db.entryError = null
})

describe('makeForm: the kept paper’s form, made and published in one go', () => {
  it('draws a real PDF of the words and files it in the private templates bucket', async () => {
    await supabaseKeptPaperIo.makeForm!(input)
    expect(db.uploads).toHaveLength(1)
    const up = db.uploads[0]!
    expect(up.bucket).toBe(FORM_TEMPLATES_BUCKET)
    expect(up.path).toMatch(/^[0-9a-f-]{36}\/template\.pdf$/)
    expect(up.opts).toEqual({ contentType: 'application/pdf', upsert: false })
    const bytes = new Uint8Array(await up.blob.arrayBuffer())
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-')
    // The file opens as a PDF with the title the paper has, and as many pages as the row says.
    const doc = await PDFDocument.load(bytes)
    expect(doc.getTitle()).toBe('Site Secrecy Agreement')
    expect(doc.getPageCount()).toBe(firstArg('contract_form_templates', 'insert').page_count)
  })

  it('files the layout as an agreement’s form, a draft first, with the other side’s fields and the words it was drawn from', async () => {
    await supabaseKeptPaperIo.makeForm!(input)
    const row = firstArg('contract_form_templates', 'insert')
    expect(row).toMatchObject({ name: input.formName, doc_type: 'agreement', status: 'draft', created_by: 'user-office', revision_label: 'From the words of Site Secrecy Agreement' })
    expect(row.pdf_storage_path).toBe(db.uploads[0]!.path)
    expect(row.pdf_sha256).toMatch(/^[0-9a-f]{64}$/)
    const schema = row.schema as FormSchema
    // The signer's phone reads the same words as text.
    expect(paperWordsOf(schema)).toEqual({ title: input.title, company: input.company, paragraphs: input.paragraphs })
    // Every ask the tick stands for has a box, in asking order, then the signature and its date. None is ours to fill.
    expect(schema.boxes.map((b) => b.key)).toEqual([...KEPT_FORM_ASKS, 'signature', 'date_signed'])
    expect(schema.boxes.filter((b) => b.party === 'office')).toEqual([])
  })

  it('publishes the form, then writes one library entry in the packet, after its last paper, with the paper’s own tags', async () => {
    const made = await supabaseKeptPaperIo.makeForm!(input)
    expect(made).toEqual({ bookEntryId: 'entry-new' })
    const patch = firstArg('contract_form_templates', 'update')
    expect(patch.status).toBe('published')
    expect(typeof patch.published_at).toBe('string')
    const entry = firstArg('contract_template_documents', 'insert')
    expect(entry).toMatchObject({ template_id: PACKET, document_name: input.formName, sequence_order: 5, audience: 'sub', book_body_html: null })
    expect(entry.form_template_id).toBe(firstArg('contract_form_templates', 'insert').id)
    // A secrecy agreement by itself, and it says where its words came from, as the kept paper does (finding 525).
    expect(entry.tags).toEqual(['form', ...KEPT_TAGS])
    // The order: the row, the packet's read, the publish, the entry.
    const order = db.queries.map((q) => `${q.table}:${q.steps[0]?.method}`)
    expect(order).toEqual(['contract_form_templates:insert', 'contract_template_documents:select', 'contract_form_templates:update', 'contract_template_documents:insert'])
  })

  it('a file the bucket refuses writes no row, and says the reason', async () => {
    db.uploadError = { message: 'new row violates row-level security policy' }
    await expect(supabaseKeptPaperIo.makeForm!(input)).rejects.toThrow('Could not store the PDF: new row violates row-level security policy')
    expect(db.queries).toEqual([])
  })

  it('an entry the library refuses throws with the reason, for the window to say beside the kept paper', async () => {
    db.entryError = { message: 'permission denied for table contract_template_documents' }
    await expect(supabaseKeptPaperIo.makeForm!(input)).rejects.toThrow('permission denied for table contract_template_documents')
  })
})
