/**
 * The PDF of a paper that waits, as it went: who its *For* line names (finding 603). A company's unsigned paper read
 * *For ZZ Test Supply* and never said who was to sign. Every name is made up.
 */
import { describe, expect, it } from 'vitest'
import * as pdfLib from 'pdf-lib'
import type { PdfLibLike } from '../../../supabase/functions/_shared/jobContractPdf'
import { drawPaperPdfAsSentNamed, paperPdfAsSentForWords, type PaperAsSentForRow } from '../../../supabase/functions/_shared/personPaperAsSent'
import { companyPaperName } from '../../../supabase/functions/_shared/companyPaper'
import { PARTY_PAPER_PREFIX } from '../../../supabase/functions/_shared/paperSigner'

const row = (over: Partial<PaperAsSentForRow>): PaperAsSentForRow => ({ person_name: null, party_name: null, signer_name: null, signing_for: null, ...over })
const PARTY = `${PARTY_PAPER_PREFIX}c0000000-0000-4000-8000-000000000001`

describe('who a paper as sent is for', () => {
  it('an outside company’s paper names the company and who was to sign', () => {
    expect(paperPdfAsSentForWords(row({ person_name: PARTY, party_name: 'ZZ Test Supply', signer_name: 'ZZ Test Signer' }))).toBe('ZZ Test Supply, to be signed by ZZ Test Signer')
  })

  it('an outside party with no company kept is named once, by its signer', () => {
    expect(paperPdfAsSentForWords(row({ person_name: PARTY, signer_name: 'Dana Whitlock' }))).toBe('Dana Whitlock')
    expect(paperPdfAsSentForWords(row({ person_name: PARTY, party_name: 'Dana Whitlock', signer_name: ' dana whitlock ' }))).toBe('Dana Whitlock')
  })

  it('an outside company’s paper with no signer kept reads as it did', () => {
    expect(paperPdfAsSentForWords(row({ person_name: PARTY, party_name: 'ZZ Test Supply' }))).toBe('ZZ Test Supply')
    expect(paperPdfAsSentForWords(row({ person_name: PARTY }))).toBe('an outside party')
  })

  it('a person’s own paper is for that person, and names a signer only when someone else signs for them', () => {
    expect(paperPdfAsSentForWords(row({ person_name: 'Lee Tran', signer_name: 'Lee Tran' }))).toBe('Lee Tran')
    expect(paperPdfAsSentForWords(row({ person_name: 'Lee Tran' }))).toBe('Lee Tran')
    expect(paperPdfAsSentForWords(row({ person_name: 'Lee Tran', signer_name: 'Morgan Tran' }))).toBe('Lee Tran, to be signed by Morgan Tran')
  })

  it('a trade company’s paper names the business the signer signs for, where the signed line named nobody', () => {
    const stored = companyPaperName('c0000000-0000-4000-8000-000000000002')
    const paper = row({ person_name: stored, signer_name: 'Pat Lee', signing_for: 'ZZ Sample Mechanical LLC' })
    // The signed copy's line names whoever signed, and an unsigned paper has nobody yet: it read *For* nobody.
    expect(paperPdfAsSentForWords(paper)).toBe('ZZ Sample Mechanical LLC, to be signed by Pat Lee')
    expect(paperPdfAsSentForWords(row({ person_name: stored, signer_name: 'Pat Lee' }))).toBe('Pat Lee')
    expect(paperPdfAsSentForWords(row({ person_name: stored, signing_for: 'ZZ Sample Mechanical LLC' }))).toBe('ZZ Sample Mechanical LLC')
    expect(paperPdfAsSentForWords(row({ person_name: stored }))).toBe('')
  })

  it('a name that is only spaces is no name', () => {
    expect(paperPdfAsSentForWords(row({ person_name: PARTY, party_name: 'ZZ Test Supply', signer_name: '   ' }))).toBe('ZZ Test Supply')
  })
})

describe('the PDF as sent', () => {
  it('draws one page under the paper’s name, with no table and no bucket read', async () => {
    const bytes = await drawPaperPdfAsSentNamed(
      pdfLib as unknown as PdfLibLike,
      { person_name: PARTY, party_name: 'ZZ Test Supply', signer_name: 'ZZ Test Signer', document_name: 'ZZ Test vendor NDA', signing_body_html: 'The vendor keeps the job to itself.', signing_body_format: 'plain' },
      'Nov 29, 2026',
    )
    const doc = await pdfLib.PDFDocument.load(bytes)
    expect(doc.getPageCount()).toBe(1)
    expect(doc.getTitle()).toBe('ZZ Test vendor NDA')
  })
})
