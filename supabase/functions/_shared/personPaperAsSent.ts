/**
 * The PDF of a paper that is out and not signed, as it went: who its *For* line names (finding 603; the person's go of
 * 2026-11-30). A signed paper's PDF says who signed it in its signature block. A paper that waits has no such block,
 * and its *For* line named the company alone, so the page did not say who was to sign. Here the line reads
 * *For Lone Pine Supply, to be signed by Dana Whitlock*, from the signer's name the paper keeps.
 *
 * This file is its own so that `person-paper-pdf` alone reads it. The signed copy's file
 * (`personPaperSignedCopy.ts`) is read by `accept-contract` and `get-contract-for-signer` too, and an edit there
 * would leave both behind prod for a change neither draws. It imports nothing that needs Deno, so its words are
 * tested from `src` (`personPaperAsSent.test.ts`).
 *
 * Reads no table and no bucket.
 */
import type { PdfLibLike } from './jobContractPdf.ts'
import { buildPersonPaperPdf, paperAsSentLine, paperParagraphs, type PaperWordsRow } from './personPaperPdf.ts'
import { isPartyPaperName, paperWord, partyFileWords } from './paperSigner.ts'
import { isCompanyPaperName } from './companyPaper.ts'
import { withSitePrintLine, type SitePrintRow } from './paperSitePrint.ts'
import { PORTAL_COMPANY } from './portalCompany.ts'

/** A paper's row as far as its *For* line as sent reads it. */
export interface PaperAsSentForRow {
  person_name: string | null
  party_name?: string | null
  signer_name?: string | null
  signing_for?: string | null
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Who a paper that waits is for, on its PDF as sent: who it is with, then who was to sign when that is someone else.
 * A person's own paper is for that person, and names a signer only when another signs for them. A party's paper is
 * for the party (`partyFileWords`, as the signed copy names it). A trade company's paper is filed under a stored name,
 * so it is for the business its signer signs for. With no signer kept, or when the signer is who the paper is with,
 * the line names one.
 */
export function paperPdfAsSentForWords(row: PaperAsSentForRow): string {
  const name = row.person_name ?? ''
  const signer = paperWord(row.signer_name) ?? ''
  const withWhom = isCompanyPaperName(name) ? (paperWord(row.signing_for) ?? '') : isPartyPaperName(name) ? partyFileWords(row) : name.trim()
  if (!withWhom) return signer
  if (!signer || same(signer, withWhom)) return withWhom
  return `${withWhom}, to be signed by ${signer}`
}

/**
 * The PDF of a paper that is out and not signed, as it went: the signed copy's letterhead and words, no signature
 * block, a closing line with the day it was sent, and a *For* line that names who was to sign. Drawn each time and
 * kept nowhere, since the words of a paper that waits can still change. `sentLabel` is the day it went, as the
 * caller reads it from the row's `sent_at` (`sentDayLabel`).
 */
export function drawPaperPdfAsSentNamed(
  lib: PdfLibLike,
  row: PaperAsSentForRow & PaperWordsRow & SitePrintRow & { document_name: string; clause_versions?: unknown },
  sentLabel: string | null | undefined,
): Promise<Uint8Array> {
  const company = [PORTAL_COMPANY.phone, PORTAL_COMPANY.email].filter(Boolean).join('  ·  ')
  return buildPersonPaperPdf(lib, {
    title: row.document_name,
    company: PORTAL_COMPANY.name,
    companyLine: company || null,
    forWords: paperPdfAsSentForWords(row),
    // A paper that prints its site's address opens with that line, as the signer's page showed it (punch list #439).
    paragraphs: withSitePrintLine(paperParagraphs(row), row),
    asSent: { line: paperAsSentLine(sentLabel) },
  })
}
