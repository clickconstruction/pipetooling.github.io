/**
 * **Upload a document** (punch list #453): keeping a marked document so it can be sent. One packet, *Uploaded
 * documents*, holds them all, and each is one entry of the Contract Book, published as the Form Studio publishes a
 * form. Each table's own row security answers. Browser io, not pure.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { deleteFormTemplate, downloadTemplatePdf, listFormTemplates, publishFormTemplate, type BookEntryLite, type FormTemplateRow } from '../forms/formTemplateRepo'
import type { ContractBookTemplate } from '../contracts/contractsLibraryIo'
import { UPLOADED_AUDIENCE, UPLOADED_PACKET_NAME, nextPacketOrder, uploadMarkOf, type UploadedCopy } from './uploadedDocument'
import { UPLOADED_DOC_TYPE } from './uploadFile'
import { readBookForForms } from './uploadFileIo'

/** The packet uploaded documents are kept in: the one of that name, or a new one after every other. */
export async function ensureUploadedPacket(packets: readonly ContractBookTemplate[]): Promise<string> {
  const mine = packets.find((p) => p.name.trim().toLowerCase() === UPLOADED_PACKET_NAME.toLowerCase())
  if (mine) return mine.id
  const made = await withSupabaseRetry<{ id: string } | null>(
    async () => supabase.from('contract_templates').insert({ name: UPLOADED_PACKET_NAME, sequence_order: nextPacketOrder(packets) }).select('id').single(),
    'make the packet for uploaded documents',
  )
  if (!made) throw new Error('The packet for uploaded documents was not made.')
  return made.id
}

/**
 * Keep a marked document as a paper that can be sent: publish its form and write, or rename, its one Book entry.
 * Answers the name Send a paper finds it by.
 */
export async function keepUploadedDocument(input: { row: FormTemplateRow; packets: readonly ContractBookTemplate[]; bookEntries: BookEntryLite[] }): Promise<{ row: FormTemplateRow; documentName: string }> {
  const packetTemplateId = await ensureUploadedPacket(input.packets)
  const documentName = input.row.name.trim()
  const out = await publishFormTemplate({ row: input.row, packetTemplateId, documentName, audience: UPLOADED_AUDIENCE, versionDate: null, existingEntries: input.bookEntries })
  return { row: out.template, documentName }
}

/** Everything the list on Agreements reads: the agreement forms, the copies sent of them, and the Book. */
export async function readUploadedDocuments(): Promise<{ rows: FormTemplateRow[]; copies: UploadedCopy[]; packets: ContractBookTemplate[]; bookEntries: BookEntryLite[] }> {
  const [forms, book] = await Promise.all([listFormTemplates(), readBookForForms()])
  const rows = forms.filter((f) => f.doc_type === UPLOADED_DOC_TYPE && f.status !== 'retired' && uploadMarkOf(f.schema) !== null)
  const ids = rows.map((r) => r.id)
  const copies =
    ids.length === 0
      ? []
      : ((await withSupabaseRetry(async () => supabase.from('person_contract_documents').select('form_template_id, status').in('form_template_id', ids), 'read the copies sent of the uploaded documents')) ?? [])
  return { rows, copies: copies as unknown as UploadedCopy[], ...book }
}

/** An uploaded document's own file, to open it in the editor again. */
export async function readUploadedPdfFile(row: FormTemplateRow): Promise<ArrayBuffer> {
  return downloadTemplatePdf(row.pdf_storage_path)
}

/** Delete a draft nobody was sent: its row and its file. */
export async function deleteUploadedDraft(row: FormTemplateRow): Promise<void> {
  await deleteFormTemplate(row)
}
