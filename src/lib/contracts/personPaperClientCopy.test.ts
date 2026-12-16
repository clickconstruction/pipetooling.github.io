/**
 * A signed paper's copy for a client (finding 576, the owner's pick of 2026-11-30): the proof packet's copy leaves the
 * signer's network address off, and the office's own record keeps it. Drawn with real pdf-lib against an admin client
 * that only answers. The name, the address and the paper here are made up, and the address is a documentation one.
 */
import * as pdfLib from 'pdf-lib'
import { PDFPage } from 'pdf-lib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PdfLibLike } from '../../../supabase/functions/_shared/jobContractPdf'

/**
 * The drawer lives in a file only the functions load: it imports their mail sender, which this project's type check
 * does not hold. So it is loaded by its path when the test runs, and typed here as far as the test calls it.
 */
type DrawPaperPdf = (admin: unknown, lib: PdfLibLike, row: Record<string, unknown>, opts?: { forClient?: boolean }) => Promise<Uint8Array>
const SHARED = join(process.cwd(), 'supabase/functions/_shared/personPaperSignedCopy.ts')
const loadDrawer = async (): Promise<DrawPaperPdf> => ((await import(/* @vite-ignore */ SHARED)) as { drawPaperPdf: DrawPaperPdf }).drawPaperPdf

// The file reads its sender's address from the function's own settings when it loads. A test has none.
vi.hoisted(() => {
  ;(globalThis as unknown as { Deno?: unknown }).Deno ??= { env: { get: () => undefined } }
})

const lib = pdfLib as unknown as PdfLibLike
const admin = { from: () => ({}), storage: { from: () => ({ download: async () => ({ data: null }) }) } }
const row: Record<string, unknown> = {
  id: '3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d',
  status: 'signed',
  doc_type: 'agreement',
  person_id: null,
  person_name: 'party:9a1b2c3d-0a4d-4e8b-9c6f-1d2e3a4b5c6d',
  party_name: 'Tallgrass Supply Co.',
  document_name: 'ZZ Test vendor NDA',
  signing_body_html: 'Placeholder words.',
  signing_body_format: 'plain',
  clause_versions: null,
  form_template_id: null,
  form_pdf_storage_path: null,
  office_completed_at: null,
  signed_at: '2026-11-20',
  signer_consented_at: '2026-11-20T15:14:00Z',
  signer_ip: '203.0.113.7',
  signer_printed_name: 'Lena Park',
  signer_name: 'Lena Park',
  signer_title: 'Branch manager',
  signing_for: 'Tallgrass Supply Co.',
  signer_email: 'lena@tallgrass.example',
  signer_signature_storage_path: null,
  signed_pdf_storage_path: null,
  signed_copy_sent_at: null,
}

afterEach(() => vi.restoreAllMocks())

/** Every word a draw puts on its pages, joined, so a line the builder wrapped still reads whole. */
async function wordsOf(opts?: { forClient?: boolean }): Promise<string> {
  const words: string[] = []
  const real = PDFPage.prototype.drawText
  vi.spyOn(PDFPage.prototype, 'drawText').mockImplementation(function (this: PDFPage, text: string, o?: Parameters<typeof real>[1]) {
    words.push(text)
    return real.call(this, text, o)
  })
  const drawPaperPdf = await loadDrawer()
  const bytes = await (opts ? drawPaperPdf(admin, lib, row, opts) : drawPaperPdf(admin, lib, row))
  expect((await pdfLib.PDFDocument.load(bytes)).getPageCount()).toBe(1)
  vi.restoreAllMocks()
  return words.join(' ').replace(/\s+/g, ' ')
}

describe('a signed paper’s copy', () => {
  it('the office’s own record says the signer’s network address, as before', async () => {
    const words = await wordsOf()
    expect(words).toContain('IP 203.0.113.7')
    expect(words).toContain('Signed electronically with a typed name on Nov 20, 2026, 9:14 AM CT')
    expect(await wordsOf({})).toContain('IP 203.0.113.7')
    expect(await wordsOf({ forClient: false })).toContain('IP 203.0.113.7')
  })

  it('the copy for a client leaves the address off and says everything else', async () => {
    const words = await wordsOf({ forClient: true })
    expect(words).not.toContain('203.0.113.7')
    expect(words).not.toContain('IP ')
    expect(words).toContain('Signed electronically with a typed name on Nov 20, 2026, 9:14 AM CT.')
    expect(words).toContain('The signer agreed to sign electronically before signing.')
    expect(words).toContain('Lena Park')
    expect(words).toContain('Placeholder words.')
  })
})

describe('person-paper-pdf, the function’s own source', () => {
  const source = readFileSync(join(process.cwd(), 'supabase/functions/person-paper-pdf/index.ts'), 'utf8')

  it('draws a client’s copy only when asked in so many words, after every gate, and keeps it nowhere', () => {
    expect(source).toContain('const forClient = body.for_client === true')
    const gate = source.indexOf('const refusal = paperPdfRefusal(caller, facts)')
    const seen = source.indexOf("userClient.from('person_contract_documents').select('id')")
    const signedOnly = source.indexOf("if (row.status !== 'signed')")
    const client = source.indexOf('if (forClient) {')
    const kept = source.indexOf('const pdf = await ensurePaperPdf(')
    expect(gate).toBeGreaterThan(0)
    expect(seen).toBeGreaterThan(gate)
    expect(signedOnly).toBeGreaterThan(seen)
    // The client's copy comes after the role's gate, the row's own policy and the signed-only rule, and before the kept copy is touched.
    expect(client).toBeGreaterThan(signedOnly)
    expect(kept).toBeGreaterThan(client)
    const branch = source.slice(client, kept)
    expect(branch).toContain('drawPaperPdf(admin, pdfLib as unknown as PdfLibLike, row, { forClient: true })')
    expect(branch).toContain('client_copy: true')
    expect(branch).not.toContain('.upload(')
    expect(branch).not.toContain('.update(')
  })
})
