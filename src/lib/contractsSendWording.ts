/**
 * Which words a send carries (the contract editor's change 3; the person's go of 2026-11-30). A send reuses the
 * unsigned copy a person or a company already holds (`quickSendPlan` answers `reuse`), so it went out with that
 * copy's words, never the Contract library's words of today, and nothing on the send window said so. This is the
 * rule for when the window asks, and the words it asks in.
 *
 * It asks only when both sides have words and they differ: the copy's own `signing_body_html` against the library
 * paper's body, or their formats. A copy that is a link, a form, or a paper built from clauses has no words of its
 * own to compare, and neither press is drawn. A signed copy is never asked about: its words are the record.
 *
 * **Send today's wording** is the first press. It rewrites that one unsigned copy from the library, as the `fill`
 * plan does, and sends the same row. **Send it as it went** is the send as it always was.
 *
 * Two doors ask: **Send a paper**, which holds everyone's papers (`quickSendWordingAskFor`), and a paper's own
 * **Send again** on Documents → Agreements, which reads the one copy (`wordingAskForCopy`).
 *
 * A copy whose words are in no version of its paper is asked about another way (finding 600; the person's go of
 * 2026-11-30). Its words were changed for one send, or are older than the paper's history, and the copy is the only
 * place that holds them. The window says so, **Send it as it went** is the first press, and **Send today's wording**
 * asks once more before it writes over them. The copy says it by its own columns: it names its library paper
 * (`applied_contract_template_document_id`) and no wording of it (`applied_text_version_id` null, which the database
 * keeps true on every write of a copy's words since v2.8981, and v2.8997 filled for the copies older than that). A
 * read that did not ask for the two columns answers as before.
 *
 * Pure: no React, no supabase.
 */
import { resolveQuickSendSource, type QuickSendBookRow, type QuickSendPersonRow, type QuickSendPlan, type QuickSendSource } from './contractsQuickSend'

/** The library's paper as a send writes it onto a copy. */
export type QuickSendBookSource = Extract<QuickSendSource, { kind: 'book' }>

/**
 * The copy to rewrite and the library's words to write onto it. `wordsInNoVersion` is set when the copy's own words
 * are in no version of its paper: today's wording would then replace words nothing else keeps.
 */
export type QuickSendWordingAsk = { docId: string; source: QuickSendBookSource; wordsInNoVersion?: true }

/**
 * True when a copy names its library paper and no wording of it: its words are in no version the library kept. False
 * when the read did not ask for the two columns, and for a copy that names no paper, whose words cannot be placed.
 */
export function copyWordsInNoVersion(copy: { applied_contract_template_document_id?: string | null; applied_text_version_id?: string | null }): boolean {
  return Boolean(copy.applied_contract_template_document_id) && copy.applied_text_version_id === null
}

/** Words as they are compared: spaces run together, and none between two tags. Markup counts: it is what the signer reads. */
export function wordingForCompare(html: string | null | undefined): string {
  return (html ?? '').replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim()
}

/** True when a copy's own words are not the library's words today. With no words on either side there is nothing to compare. */
export function wordingDiffers(copy: { signing_body_html?: string | null; signing_body_format?: string | null }, source: { signingBodyHtml: string | null; signingBodyFormat: string }): boolean {
  const mine = wordingForCompare(copy.signing_body_html)
  const theirs = wordingForCompare(source.signingBodyHtml)
  if (!mine || !theirs) return false
  return mine !== theirs || (copy.signing_body_format ?? '').trim() !== source.signingBodyFormat.trim()
}

/**
 * What the window asks for one copy, or null when it asks nothing: there is no copy, it is signed, the library has no
 * paper of that name with words, or the words are the same.
 */
export function quickSendWordingAsk(input: {
  existing: Pick<QuickSendPersonRow, 'id' | 'status' | 'signing_body_html' | 'signing_body_format' | 'applied_contract_template_document_id' | 'applied_text_version_id'> | null | undefined
  source: QuickSendSource | null | undefined
}): QuickSendWordingAsk | null {
  const { existing, source } = input
  if (!existing || existing.status === 'signed') return null
  // Only the library's own paper is today's wording. A source that is another copy of the person's is not.
  if (!source || source.kind !== 'book') return null
  if (!wordingDiffers(existing, source)) return null
  return copyWordsInNoVersion(existing) ? { docId: existing.id, source, wordsInNoVersion: true } : { docId: existing.id, source }
}

/**
 * The ask for a send that lands on a copy that is there already: a quick-send pick whose plan is `reuse`, or a copy
 * that is out and sent again (`docId`). A plan that fills or makes a row writes today's words anyway, and asks nothing.
 */
export function quickSendWordingAskFor(input: {
  plan?: QuickSendPlan | null
  /** The copy a resend lands on, when no plan was made. */
  docId?: string | null
  documentName: string
  templateDocuments: readonly QuickSendBookRow[]
  personDocuments: readonly QuickSendPersonRow[]
}): QuickSendWordingAsk | null {
  if (input.plan && input.plan.kind !== 'reuse') return null
  const id = input.plan?.kind === 'reuse' ? input.plan.docId : (input.docId ?? null)
  if (!id) return null
  const existing = input.personDocuments.find((d) => d.id === id) ?? null
  if (!existing || existing.document_name !== input.documentName) return null
  return quickSendWordingAsk({ existing, source: resolveQuickSendSource({ documentName: input.documentName, templateDocuments: input.templateDocuments, personDocuments: [] }) })
}

/** What a paper's own line reads of one copy to ask about it: its name, where it stands and its words. */
export type WordingCopy = Pick<QuickSendPersonRow, 'id' | 'document_name' | 'status' | 'signing_body_html' | 'signing_body_format' | 'applied_contract_template_document_id' | 'applied_text_version_id'>

/**
 * The ask for one copy read by itself: a paper's own **Send again** holds that copy and no list of everyone's papers.
 * `templateDocuments` are the library's papers of the copy's name. The same rule answers as for **Send a paper**.
 */
export function wordingAskForCopy(input: { copy: WordingCopy | null | undefined; templateDocuments: readonly QuickSendBookRow[] }): QuickSendWordingAsk | null {
  const { copy } = input
  if (!copy) return null
  return quickSendWordingAsk({ existing: copy, source: resolveQuickSendSource({ documentName: copy.document_name, templateDocuments: input.templateDocuments, personDocuments: [] }) })
}

/** The line and the two presses, in the order they are drawn. */
export const SEND_WORDING_WORDS = {
  line: 'The copy they hold has older words than the Contract library has today. Pick which words to send.',
  today: 'Send today’s wording',
  asWent: 'Send it as it went',
  /** Under the presses: what each one does to the copy. */
  hint: 'Today’s wording replaces the words on their unsigned copy. As it went changes nothing.',
  /** For a copy whose words are in no version of its paper (finding 600), in place of the line and the hint. */
  noVersionLine: 'This copy’s words are in no version of the paper. Today’s wording would replace them, and nothing else keeps them.',
  noVersionHint: 'As it went changes nothing.',
  /** The second ask, drawn once **Send today’s wording** is pressed on such a copy, with its two presses. */
  replaceAsk: 'Replace this copy’s words with today’s wording? Its own words will be gone.',
  replace: 'Replace its words and send',
  keepWords: 'Keep its words',
} as const

/**
 * The words and the order of the presses for one ask. A copy whose words are in no version of its paper puts
 * **Send it as it went** first and asks once more before today's wording. Any other copy keeps today's wording first.
 */
export function sendWordingAskWords(ask: Pick<QuickSendWordingAsk, 'wordsInNoVersion'>): { line: string; hint: string; first: 'today' | 'as-went'; asksOnceMore: boolean } {
  return ask.wordsInNoVersion
    ? { line: SEND_WORDING_WORDS.noVersionLine, hint: SEND_WORDING_WORDS.noVersionHint, first: 'as-went', asksOnceMore: true }
    : { line: SEND_WORDING_WORDS.line, hint: SEND_WORDING_WORDS.hint, first: 'today', asksOnceMore: false }
}

/** The plan that writes today's wording onto the copy: the `fill` plan, on the row the send was about to reuse. */
export function todaysWordingPlan(ask: QuickSendWordingAsk): Extract<QuickSendPlan, { kind: 'fill' }> {
  return { kind: 'fill', docId: ask.docId, source: ask.source }
}
