/**
 * A signing code and a paper that holds blanks (punch list #458, step 4, with #457's blanks). A plain paper may hold
 * blanks, such as the site's code name or the signer's title, and nobody signs a paper that still shows one. The
 * signer's page already refuses such a paper. A code asks the same question earlier, so nobody is handed a paper they
 * cannot sign: when the code is made, when its first page is read, and when a walk-up types who they are.
 *
 * The answer is the blanks files' own: `blanksIn`, `blankValuesNow` and `paperBlanksFrom`, over a row shaped as the
 * walk-up's paper will be. So a code refuses exactly what the signer's page would not offer. Nothing here is a rule
 * of its own, and neither of those files is edited.
 */
import { blankValuesNow, paperBlanksFrom, type BlankAdmin } from './paperBlankValues.ts'
import { blanksIn } from './plainPaperBlanks.ts'

/** What a walk-up's paper will be, as far as its blanks read it. */
export interface CodeBlankRow {
  body: string | null
  format: string | null
  site_development_id: string | null
  site_address_key: string | null
  site_address: string | null
  /** Who signs, and their title. Left empty before anyone has typed in: the signer's own blanks are then not judged. */
  signerName: string | null
  signerTitle: string | null
}

/** The blanks that only the signer fills: asked on the code's page, never held against the code itself. */
export const SIGNER_BLANK_KEYS: ReadonlyArray<string> = ['signer_name', 'signer_title']

/** True when the paper's words print the signer's title, so the code's page asks for one. */
export function codePaperAsksTitle(body: string | null | undefined): boolean {
  return blanksIn(body).some((b) => b.key === 'signer_title')
}

/**
 * The keys of the blanks a walk-up's paper would still show. Empty for a paper with no blank, which reads nothing.
 * Throws when a value cannot be read, so nothing is made on a guess.
 */
export async function codeMissingBlanks(admin: BlankAdmin, input: CodeBlankRow): Promise<string[]> {
  const held = blanksIn(input.body)
  if (held.length === 0) return []
  const row: Record<string, unknown> = {
    signing_body_html: input.body,
    signing_body_format: (input.format ?? '').trim() || 'html',
    // A party's stored name is never a signer's: the signer is whoever typed in, or nobody yet.
    person_name: 'party:signing-code',
    party_name: null,
    signer_name: input.signerName,
    signer_title: input.signerTitle,
    job_required_paper_id: null,
    site_address_key: input.site_address_key,
    site_development_id: input.site_development_id,
    site_address: input.site_address,
    // A signer off a code reads nothing about the site, so the site's address never fills a blank.
    site_prints_address: false,
  }
  return paperBlanksFrom(row, await blankValuesNow(admin, row, held)).missing.map((b) => b.key)
}
