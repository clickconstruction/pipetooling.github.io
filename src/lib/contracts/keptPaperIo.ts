/**
 * The reads and the one write behind **Keep these words as a paper** (punch list #451). One interface, so the
 * builder's window is handed a fake in its smoke; one implementation on the app's client.
 *
 * Everything goes through the tables' own policies: the office reads the library and its clauses, and whoever may
 * add a paper to the Contract library by hand may keep one. Nothing here is a new table, column or function.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import type { Clause, ContractPaper } from './assemble'
import { clauseFromRow, paperFromRow, type ClauseRow, type PaperRow } from './clauseRows'
import type { KeptEntry } from './keptPaper'
import type { SettingsDef } from './paperSettings'
import { createFormTemplate, publishFormTemplate, type BookEntryLite } from '../forms/formTemplateRepo'
import { buildPaperForm } from '../forms/paperToForm'
import { KEPT_FORM_ASKS } from './keptPaperForm'
import type { PdfLibLike } from '../../../supabase/functions/_shared/jobContractPdf'

/** A paper built from settings, with what it takes to put its words together. */
export interface BuiltPaper {
  paper: ContractPaper
  def: SettingsDef
  clauses: Clause[]
  /** The revision an attorney's read is marked on, or null. */
  readRevision: number | null
}

export interface KeptPaperIo {
  /** The built paper and its clauses. Null when the entry is gone, or is no longer built from settings. */
  readBuilt(bookDocumentId: string): Promise<BuiltPaper | null>
  /** The library's packets: a paper is kept in one. */
  readPackets(): Promise<Array<{ id: string; name: string }>>
  /** Write the kept paper as a new entry of a packet, after its last one. Answers the new entry's id. */
  keep(templateId: string, entry: KeptEntry): Promise<string>
  /**
   * Make the form an outside company fills in, from the kept paper's words, and publish it in the packet (part 3).
   * Left out by a caller with no way to make one: the window then draws no tick.
   */
  makeForm?(input: KeptFormInput): Promise<{ bookEntryId: string }>
}

/** What the form is made from. */
export interface KeptFormInput {
  packetId: string
  /** The form's name in the library. */
  formName: string
  /** The paper's heading, and each clause as one paragraph. */
  title: string
  paragraphs: string[]
  /** Our own name, as the paper says it. */
  company: string
  /** The tags its entry carries beside `form`. */
  tags: string[]
}

const PAPER_COLUMNS = 'id, document_name, template_id, form_template_id, sequence_order, revision, published_at, settings_def, read_revision, read_by_name, read_on'
const CLAUSE_COLUMNS = 'id, paper_id, sequence_order, text_en, text_es, scope, slot, when_opts, version, published_by_name, published_at, retired_at, retired_by_name'

export const supabaseKeptPaperIo: KeptPaperIo = {
  async readBuilt(bookDocumentId) {
    const row = (await withSupabaseRetry(() => supabase.from('contract_template_documents' as never).select(PAPER_COLUMNS).eq('id', bookDocumentId).maybeSingle(), 'read the built paper')) as unknown as PaperRow | null
    if (!row) return null
    const paper = paperFromRow(row)
    if (!paper.settingsDef) return null
    const clauses = ((await withSupabaseRetry(() => supabase.from('contract_clauses' as never).select(CLAUSE_COLUMNS).eq('paper_id', bookDocumentId).order('sequence_order'), 'read the paper’s clauses')) as unknown as ClauseRow[] | null) ?? []
    return { paper, def: paper.settingsDef, clauses: clauses.map(clauseFromRow), readRevision: row.read_revision ?? null }
  },
  async readPackets() {
    const rows = ((await withSupabaseRetry(() => supabase.from('contract_templates').select('id, name, sequence_order').order('sequence_order'), 'read the packets')) as unknown as Array<{ id: string; name: string | null }> | null) ?? []
    return rows.map((r) => ({ id: r.id, name: (r.name ?? '').trim() || 'A packet with no name' }))
  },
  async keep(templateId, entry) {
    const last = ((await withSupabaseRetry(() => supabase.from('contract_template_documents').select('sequence_order').eq('template_id', templateId).order('sequence_order', { ascending: false }).limit(1), 'read the packet’s last paper')) as unknown as Array<{ sequence_order: number | null }> | null) ?? []
    const sequence_order = (last[0]?.sequence_order ?? 0) + 1
    const made = (await withSupabaseRetry(
      () =>
        supabase
          .from('contract_template_documents')
          .insert({ template_id: templateId, sequence_order, ...entry } as never)
          .select('id')
          .single(),
      'keep the paper',
      { maxRetries: 0 },
    )) as unknown as { id: string } | null
    if (!made?.id) throw new Error('The paper was not kept.')
    return made.id
  },
  async makeForm(input) {
    // The Form Studio's own road, in one go: the words drawn onto pages with the other side's fields, the layout
    // filed as an agreement's form, then published into the packet. Each write is under the table's own policy.
    const lib = (await import('pdf-lib')) as unknown as PdfLibLike
    const made = await buildPaperForm(lib, { title: input.title, company: input.company, paragraphs: input.paragraphs, asks: KEPT_FORM_ASKS })
    const pdf = made.bytes.buffer.slice(made.bytes.byteOffset, made.bytes.byteOffset + made.bytes.byteLength) as ArrayBuffer
    const { data: sess } = await supabase.auth.getSession()
    const row = await createFormTemplate({ name: input.formName, revisionLabel: `From the words of ${input.title}`, docType: 'agreement', pdf, schema: made.schema, createdBy: sess.session?.user.id ?? null })
    const existingEntries = ((await withSupabaseRetry(() => supabase.from('contract_template_documents').select('id, template_id, document_name, sequence_order, form_template_id').eq('template_id', input.packetId), 'read the packet’s papers')) as unknown as BookEntryLite[] | null) ?? []
    const published = await publishFormTemplate({ row, packetTemplateId: input.packetId, documentName: input.formName, audience: 'sub', versionDate: null, existingEntries, tags: input.tags })
    return { bookEntryId: published.bookEntryId }
  },
}
