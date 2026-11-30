/**
 * The proof's packet as one PDF (punch list #439, piece 5, part 5b's **Download**): the list of everyone bound, then
 * the signed copies. The list is drawn here with pdf-lib's own fonts. Each signed copy is the paper's own PDF, the one
 * **Open the PDF** opens on its record, fetched by the caller. A signed form's copy is the form as it was filled and
 * signed, the one **Open signed PDF** opens (`proofCopyFunction`).
 *
 * It does what is ready. A copy that cannot be had (a paper with no words of its own, a refusal, a lost signal) is
 * left out, the list says so beside its company, and the others are still attached.
 *
 * The packet is a file made to hand to a client, so three things are its own (findings 574 to 576):
 * - A paper's copy is asked of `person-paper-pdf` *for a client*: the same paper without the signer's network
 *   address, which stays on the office's own record.
 * - A signed form's page is the form as it was filled, and says nothing of how it was signed. The list says it
 *   beside that company, from the consent the signing kept.
 * - Each attached copy numbers its own pages, so every page of the file carries the packet's own number too.
 *
 * `proofPdfLines` is pure. `buildProofPacket` takes pdf-lib and the copies' fetch as arguments, so a test hands both.
 */
import { countedLabel, pluralNoun } from '../batchWords'
import { plainSentence } from '../valuesInPlace'
import { formatErrorMessage } from '../../utils/errorHandling'
import { pdfSafeText } from '../../../supabase/functions/_shared/hoursStatementPdf'
import { paperAuditLine } from '../../../supabase/functions/_shared/personPaperPdf'
import { APP_CALENDAR_TZ } from '../../utils/dateUtils'
import { type ProofLine, type SiteProof, SITE_PROOF_WORDS as W, asOfWords, proofCountSentence, proofHeading } from './siteProof'

const COPY = ['signed copy', 'signed copies'] as const

/** What the packet is made from. */
export type ProofPacketInput = {
  proof: SiteProof
  clientName?: string | null
  siteName?: string | null
  /** The packet's words about our own people, or null when they are not asked (`ownPeopleWords`). */
  ownWords: string | null
  todayYmd: string
}

/** A signed copy that was not attached, and why, in the words the fetch gave. */
export type ProofCopyHeld = { id: string; company: string; paper: string; reason: string }

/** One line of the list page, before it is drawn. */
export type ProofPdfLine =
  | { kind: 'title' | 'muted' | 'part' | 'body'; text: string }
  | { kind: 'row'; company: string; right: string; subs: string[] }
  | { kind: 'rule' | 'gap' }

/** The **Download** press: it names how many signed copies it goes for. With none signed it downloads the list. */
export function downloadLabel(proof: SiteProof, busy: boolean): string {
  if (busy) return 'Making the PDF…'
  return proof.signed.length === 0 ? 'Download the list' : countedLabel('Download with', proof.signed.length, COPY)
}

/** What the window says after a download: what was attached, and each copy that was not with its reason. */
export function downloadOutcomeWords(attached: number, held: ReadonlyArray<ProofCopyHeld>): string {
  const total = attached + held.length
  if (total === 0) return 'Downloaded the list.'
  if (held.length === 0) return `Downloaded, with ${attached} ${pluralNoun(COPY, attached)} attached.`
  const names = held.map((h) => `${h.company}: ${h.reason}`).join(' ')
  return `Downloaded, with ${attached} of ${total} ${pluralNoun(COPY, total)} attached. Not attached: ${names}`
}

/** The file's name: *The proof - Old Quarry Ranch.pdf*, with nothing a file system refuses. */
export function proofFileName(siteName: string | null | undefined): string {
  const site = (siteName ?? '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()
  return site ? `The proof - ${site}.pdf` : 'The proof.pdf'
}

/** The list page's foot: the day, and how many signed copies follow it. */
export function copiesFollowWords(todayYmd: string, attached: number): string {
  const follow = attached === 0 ? 'No signed copy is attached.' : attached === 1 ? 'The 1 signed copy follows.' : `The ${attached} signed copies follow.`
  return `${asOfWords(todayYmd)} ${follow}`.trim()
}

const rowOf = (l: ProofLine, signerLabel: string, dayLabel: string, note: string): ProofPdfLine => ({
  kind: 'row',
  company: l.company,
  right: l.day ? `${dayLabel} ${l.day}` : '',
  subs: [l.signer ? `${signerLabel} ${l.signer}` : '', l.paper, note].filter(Boolean),
})

/**
 * How a signed form was signed, in the words a paper's own page uses: *Signed electronically with a typed name on
 * Nov 20, 2026, 9:14 AM CT. The signer agreed to sign electronically before signing.* Null for a form with no kept
 * consent, as one filed by the office as received: nothing is said on a guess. The network address is never said here.
 */
export function formSignedWords(facts: { consentedAt: string | null | undefined; drawn: boolean }): string | null {
  const at = facts.consentedAt ? new Date(facts.consentedAt) : null
  if (!at || Number.isNaN(at.getTime())) return null
  const when = `${new Intl.DateTimeFormat('en-US', { timeZone: APP_CALENDAR_TZ, dateStyle: 'medium', timeStyle: 'short' }).format(at)} CT`
  return paperAuditLine({ drawn: facts.drawn, consentedLabel: when, ip: null })
}

/** *Page 2 of 3 of this packet*: the packet's own number, drawn on every page beside whatever number a copy carries. */
export function packetPageWords(page: number, pages: number): string {
  return `Page ${page} of ${pages} of this packet`
}

/**
 * The list page, line by line. Each signed line says its copy is attached, or why it is not. `held` is the copies
 * that could not be had. `attachedIds` is the ones that were. `signedHow` is what an attached form's line adds: how it
 * was signed, which the form's own page does not say.
 */
export function proofPdfLines(input: ProofPacketInput, attachedIds: ReadonlySet<string>, held: ReadonlyArray<ProofCopyHeld>, signedHow: ReadonlyMap<string, string> = new Map()): ProofPdfLine[] {
  const { proof } = input
  const why = new Map(held.map((h) => [h.id, h.reason]))
  const out: ProofPdfLine[] = [{ kind: 'title', text: proofHeading(input.clientName) }]
  const site = (input.siteName ?? '').trim()
  if (site) out.push({ kind: 'muted', text: site })
  out.push({ kind: 'muted', text: plainSentence(proofCountSentence(proof)) }, { kind: 'gap' }, { kind: 'part', text: W.signed })
  if (proof.signed.length === 0) out.push({ kind: 'muted', text: W.nobodySigned })
  for (const l of proof.signed) {
    const note = attachedIds.has(l.id) ? 'Signed copy attached.' : why.has(l.id) ? `Copy not attached. ${why.get(l.id)}` : ''
    const row = rowOf(l, W.columns.signer, W.columns.signedDay, note)
    const how = attachedIds.has(l.id) ? signedHow.get(l.id) : undefined
    if (how && row.kind === 'row') row.subs.push(how)
    out.push({ kind: 'rule' }, row)
  }
  if (proof.asked.length > 0) {
    out.push({ kind: 'gap' }, { kind: 'part', text: W.asked })
    for (const l of proof.asked) out.push({ kind: 'rule' }, rowOf(l, W.columns.askedOf, W.columns.sentDay, ''))
  }
  if (input.ownWords) out.push({ kind: 'gap' }, { kind: 'part', text: W.ownPeople }, { kind: 'body', text: input.ownWords })
  out.push({ kind: 'gap' }, { kind: 'rule' }, { kind: 'muted', text: copiesFollowWords(input.todayYmd, attachedIds.size) })
  return out
}

// ── Drawing ──────────────────────────────────────────────────────────────────────────

type PdfFontLike = { widthOfTextAtSize(text: string, size: number): number }
type PdfPageLike = { drawText(text: string, opts: Record<string, unknown>): void; drawLine(opts: Record<string, unknown>): void; getSize(): { width: number; height: number } }
type PdfDocLike = {
  addPage(page?: [number, number] | PdfPageLike): PdfPageLike
  getPages(): PdfPageLike[]
  getPageIndices(): number[]
  copyPages(src: PdfDocLike, indices: number[]): Promise<PdfPageLike[]>
  embedFont(name: string): Promise<PdfFontLike>
  save(): Promise<Uint8Array>
}
export type ProofPdfLib = {
  PDFDocument: { create(): Promise<PdfDocLike>; load(bytes: ArrayBuffer | Uint8Array, opts?: { ignoreEncryption?: boolean }): Promise<PdfDocLike> }
  StandardFonts: { HelveticaBold: string; Helvetica: string }
  rgb(r: number, g: number, b: number): unknown
}

/** Letter, with a three-quarter inch margin. */
const PAGE = { width: 612, height: 792, margin: 54 } as const

function wrap(text: string, font: PdfFontLike, size: number, width: number): string[] {
  const words = pdfSafeText(text).split(' ').filter(Boolean)
  const out: string[] = []
  let line = ''
  for (const w of words) {
    const next = line ? `${line} ${w}` : w
    if (!line || font.widthOfTextAtSize(next, size) <= width) line = next
    else {
      out.push(line)
      line = w
    }
  }
  if (line) out.push(line)
  return out.length ? out : ['']
}

/** Draws the list onto as many Letter pages as it takes. */
async function drawList(lib: ProofPdfLib, doc: PdfDocLike, lines: ReadonlyArray<ProofPdfLine>): Promise<void> {
  const bold = await doc.embedFont(lib.StandardFonts.HelveticaBold)
  const regular = await doc.embedFont(lib.StandardFonts.Helvetica)
  const ink = lib.rgb(0.07, 0.09, 0.15)
  const grey = lib.rgb(0.4, 0.43, 0.49)
  const faint = lib.rgb(0.82, 0.84, 0.87)
  const width = PAGE.width - PAGE.margin * 2
  let page = doc.addPage([PAGE.width, PAGE.height])
  let y = PAGE.height - PAGE.margin
  const room = (need: number) => {
    if (y - need >= PAGE.margin) return
    page = doc.addPage([PAGE.width, PAGE.height])
    y = PAGE.height - PAGE.margin
  }
  const text = (words: string, font: PdfFontLike, size: number, color: unknown, maxWidth = width) => {
    for (const l of wrap(words, font, size, maxWidth)) {
      room(size + 4)
      y -= size + 4
      page.drawText(l, { x: PAGE.margin, y, size, font, color })
    }
  }
  for (const l of lines) {
    if (l.kind === 'gap') y -= 10
    else if (l.kind === 'rule') {
      room(8)
      y -= 6
      page.drawLine({ start: { x: PAGE.margin, y }, end: { x: PAGE.width - PAGE.margin, y }, thickness: 0.6, color: faint })
    } else if (l.kind === 'title') text(l.text, bold, 15, ink)
    else if (l.kind === 'muted') text(l.text, regular, 9.5, grey)
    else if (l.kind === 'part') text(l.text.toUpperCase(), bold, 9, ink)
    else if (l.kind === 'body') text(l.text, regular, 10, ink)
    else if (l.kind === 'row') {
      // A row stays whole on its page: the company with its day at the right, then what sits under it.
      room(16 + l.subs.length * 13)
      const right = pdfSafeText(l.right)
      const rightWidth = right ? regular.widthOfTextAtSize(right, 9.5) : 0
      const before = y
      text(l.company, bold, 10.5, ink, width - rightWidth - 12)
      if (right) page.drawText(right, { x: PAGE.width - PAGE.margin - rightWidth, y: before - 14.5, size: 9.5, font: regular, color: ink })
      for (const s of l.subs) text(s, regular, 9.5, grey)
    }
  }
}

/**
 * The packet's own page number on every page, the list's and each copy's: small and grey in the top right corner,
 * clear of a paper's letterhead and of the number a copy prints at its own foot (finding 575: each copy said
 * *Page 1 of 1* inside a longer file). A page that cannot be drawn on is left as it is: the packet still goes.
 */
async function numberPages(lib: ProofPdfLib, doc: PdfDocLike): Promise<void> {
  const pages = doc.getPages()
  if (pages.length < 2) return
  const font = await doc.embedFont(lib.StandardFonts.Helvetica)
  const grey = lib.rgb(0.4, 0.43, 0.49)
  pages.forEach((page, i) => {
    try {
      const words = packetPageWords(i + 1, pages.length)
      const { width, height } = page.getSize()
      page.drawText(words, { x: width - 36 - font.widthOfTextAtSize(words, 7), y: height - 22, size: 7, font, color: grey })
    } catch {
      // The copy's page stays whole.
    }
  })
}

/** A signed copy with what the packet's list says beside it: how a form was signed. */
export type ProofCopy = { blob: Blob; signedHow?: string | null }

/** The copies' fetch: one signed paper's own PDF, or a throw whose message says why not. */
export type ProofCopyFetch = (paperId: string) => Promise<Blob | ProofCopy>

/**
 * The function that hands out a signed copy's link. A paper of words has its PDF made by `person-paper-pdf`, which
 * refuses a form. A form's PDF is the filled form itself, kept at signing and handed out by `open-contract-form-pdf`.
 * A vendor's NDA sent as a form, with the company's own details as fields, is a form: its copy belongs in the packet.
 */
export type ProofCopyFunction = 'person-paper-pdf' | 'open-contract-form-pdf'
export function proofCopyFunction(isForm: boolean): ProofCopyFunction {
  return isForm ? 'open-contract-form-pdf' : 'person-paper-pdf'
}

/** What a function answered: a short-lived link to the file, or the file itself as base64 (a client's copy, kept nowhere). */
export type ProofCopyOpened = string | { pdfBase64: string }

/** What the copies' fetch asks of the world: whether the paper is a form, a link from a function, and the file behind a link. */
export type ProofCopyDeps = {
  isForm: (paperId: string) => Promise<boolean>
  /** Answers the link or the file, or throws with the function's own refusal. */
  openLink: (fn: ProofCopyFunction, paperId: string) => Promise<ProofCopyOpened>
  readFile: (url: string) => Promise<Blob>
  /** How a form was signed, in words, or null when its row kept no consent. Asked for a form alone. */
  formSignedHow?: (paperId: string) => Promise<string | null>
}

/** A PDF handed over as base64, as a file. */
export function pdfBlobOfBase64(base64: string): Blob {
  const bin = atob(base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}

/**
 * The copies' fetch over those: the form's own function for a form, the paper's for a paper of words. A form's copy
 * comes with how it was signed, when its row says. A read of that which fails says nothing, and the copy still goes.
 */
export function makeProofCopyFetch(deps: ProofCopyDeps): ProofCopyFetch {
  return async (paperId) => {
    const form = await deps.isForm(paperId)
    const opened = await deps.openLink(proofCopyFunction(form), paperId)
    const blob = typeof opened === 'string' ? await deps.readFile(opened) : pdfBlobOfBase64(opened.pdfBase64)
    if (!form || !deps.formSignedHow) return blob
    const signedHow = await deps.formSignedHow(paperId).catch(() => null)
    return signedHow ? { blob, signedHow } : blob
  }
}

export type ProofPacket = { blob: Blob; attached: number; held: ProofCopyHeld[] }

const reasonOf = (e: unknown): string => {
  const words = formatErrorMessage(e, 'Its PDF could not be read just now.').trim() || 'Its PDF could not be read just now.'
  return /[.!?]$/.test(words) ? words : `${words}.`
}

/**
 * The packet: the list, then each signed copy that could be had, in the list's order. A copy that fails is held with
 * its reason and the rest go on. A copy that is not a PDF pdf-lib can read is held the same way.
 */
export async function buildProofPacket(
  input: ProofPacketInput,
  fetchCopy: ProofCopyFetch,
  loadPdfLib: () => Promise<ProofPdfLib> = async () => (await import('pdf-lib')) as unknown as ProofPdfLib,
): Promise<ProofPacket> {
  const lib = await loadPdfLib()
  const copies: Array<{ id: string; doc: PdfDocLike }> = []
  const held: ProofCopyHeld[] = []
  const signedHow = new Map<string, string>()
  for (const l of input.proof.signed) {
    try {
      const got = await fetchCopy(l.id)
      // Told apart by shape, never by `instanceof`: a file handed over by another realm's Blob is still a file.
      const copy: ProofCopy = 'arrayBuffer' in got ? { blob: got } : got
      copies.push({ id: l.id, doc: await lib.PDFDocument.load(await copy.blob.arrayBuffer(), { ignoreEncryption: true }) })
      if (copy.signedHow) signedHow.set(l.id, copy.signedHow)
    } catch (e) {
      held.push({ id: l.id, company: l.company, paper: l.paper, reason: reasonOf(e) })
    }
  }
  const out = await lib.PDFDocument.create()
  await drawList(lib, out, proofPdfLines(input, new Set(copies.map((c) => c.id)), held, signedHow))
  for (const c of copies) {
    for (const p of await out.copyPages(c.doc, c.doc.getPageIndices())) out.addPage(p)
  }
  await numberPages(lib, out)
  const bytes = await out.save()
  return { blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }), attached: copies.length, held }
}
