/**
 * A paper of words, made into a form its signer fills in (punch list #452).
 *
 * A paper in the Contract library is words: a secrecy agreement written by hand, or one kept from the builder. It has
 * no place for the other side to write who they are. This draws those words onto letter pages, with a line for each
 * thing the signer is asked, and records a box on every line as it draws it. The PDF and its boxes are made together,
 * so they cannot disagree, the way the forms the company authors itself are made (`scripts/forms/author/lib.ts`).
 *
 * What comes out is an ordinary form: the Form Studio opens it with its fields already placed, to move, add to or take
 * off, and from there it publishes, sends and signs as any form does. Nothing in the signing changes.
 *
 * pdf-lib is passed in, as the paper's own PDF drawer takes it. Pure but for that.
 */
import type { PdfLibLike } from '../../../supabase/functions/_shared/jobContractPdf'
import { paperPdfSafe } from '../../../supabase/functions/_shared/personPaperPdf'
import { emptyFormSchema, type FormRect, type FormSchema } from './formSchema'
import { updateBox } from './formStudioState'
import { placeKind, type FieldKindId } from './formKinds'

const PAGE_W = 612
const PAGE_H = 792
const MARGIN = 54
const CONTENT_W = PAGE_W - MARGIN * 2
const FOOT = 34

/** What the paper can ask the signer about themselves. A signature and its date are always asked. */
export type PaperFormAsk = 'legal_name' | 'address' | 'signer_name' | 'title' | 'phone' | 'email'

/** The asks as the window lists them, with the ones a paper between two companies wants ticked. */
export const PAPER_FORM_ASKS: ReadonlyArray<{ id: PaperFormAsk; label: string; on: boolean }> = [
  { id: 'legal_name', label: 'Legal name of their company', on: true },
  { id: 'address', label: 'Mailing address', on: true },
  { id: 'signer_name', label: 'The signer’s name', on: true },
  { id: 'title', label: 'The signer’s title', on: true },
  { id: 'phone', label: 'Phone', on: false },
  { id: 'email', label: 'Email', on: false },
]

export type PaperFormInput = {
  /** The paper's name, drawn as its title. */
  title: string
  /** Our own name, as the paper says it. */
  company: string
  /** The paper's words, a paragraph each. */
  paragraphs: ReadonlyArray<string>
  asks: ReadonlyArray<PaperFormAsk>
}

/** Why a paper cannot be made into a form, or null. */
export function paperFormRefusal(input: Pick<PaperFormInput, 'title' | 'company' | 'paragraphs'>): string | null {
  if (!input.title.trim()) return 'Give the form a name.'
  if (!input.company.trim()) return 'Type our name as the paper should say it.'
  if (input.paragraphs.every((p) => !p.trim())) return 'This paper has no words of its own. A paper that is a link or a form cannot be made into one.'
  return null
}

/**
 * The words a form was drawn from, carried on its schema. The signing page gets the schema whole, so it can show the
 * same words as text a phone can read, beside the page they were drawn onto.
 */
export type PaperWords = { title: string; company: string; paragraphs: string[] }

/** The words a form was drawn from, or null for a form that is somebody's PDF. */
export function paperWordsOf(schema: FormSchema): PaperWords | null {
  const w = (schema as FormSchema & { words?: unknown }).words
  if (!w || typeof w !== 'object') return null
  const o = w as { title?: unknown; company?: unknown; paragraphs?: unknown }
  const paragraphs = Array.isArray(o.paragraphs) ? o.paragraphs.filter((p): p is string => typeof p === 'string' && p.trim() !== '') : []
  if (paragraphs.length === 0) return null
  return { title: typeof o.title === 'string' ? o.title : '', company: typeof o.company === 'string' ? o.company : '', paragraphs }
}

/** The schema with its words taken off: a form whose PDF was replaced no longer reads as those words. */
export function withoutPaperWords(schema: FormSchema): FormSchema {
  const { words: _dropped, ...rest } = schema as FormSchema & { words?: unknown }
  void _dropped
  return rest
}

type FontLike = { widthOfTextAtSize(text: string, size: number): number }
type Cell = { kind: FieldKindId; caption: string; share: number; h: number }
type Placed = { kind: FieldKindId; page: number; rect: FormRect }

function wrap(text: string, font: FontLike, size: number, width: number): string[] {
  const words = paperPdfSafe(text).split(/\s+/).filter(Boolean)
  if (words.length === 0) return ['']
  const out: string[] = []
  let line = ''
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w
    if (!line || font.widthOfTextAtSize(candidate, size) <= width) line = candidate
    else {
      out.push(line)
      line = w
    }
  }
  if (line) out.push(line)
  return out
}

/** The order the signer is asked in, whatever order the lines were drawn in. */
const ASK_ORDER: ReadonlyArray<FieldKindId> = ['legal_name', 'address', 'signer_name', 'title', 'phone', 'email', 'signature', 'date_signed']

/**
 * Draw the paper and record its boxes. Letter pages: our name over a rule, the title, who it is between with a line
 * each for their legal name and address when those are asked, the words, then the signer's block, which never splits
 * across a page. Answers the PDF's bytes and the form's schema.
 */
export async function buildPaperForm(lib: PdfLibLike, input: PaperFormInput): Promise<{ bytes: Uint8Array; schema: FormSchema }> {
  const asks = new Set(input.asks)
  const doc = await lib.PDFDocument.create()
  doc.setTitle(paperPdfSafe(input.title) || 'Agreement')
  const font = await doc.embedFont(lib.StandardFonts.Helvetica)
  const bold = await doc.embedFont(lib.StandardFonts.HelveticaBold)
  const ink = lib.rgb(0.07, 0.1, 0.15)
  const muted = lib.rgb(0.42, 0.45, 0.5)
  const accent = lib.rgb(0.6, 0.36, 0.17)
  const company = paperPdfSafe(input.company).trim()

  let page = doc.addPage([PAGE_W, PAGE_H])
  const pages = [page]
  let y = PAGE_H - MARGIN
  const placed: Placed[] = []
  const ensure = (h: number) => {
    if (y - h < MARGIN + FOOT) {
      page = doc.addPage([PAGE_W, PAGE_H])
      pages.push(page)
      y = PAGE_H - MARGIN
    }
  }
  const text = (t: string, size: number, f: FontLike = font, color: unknown = ink, lineGap = 1.4) => {
    for (const line of wrap(t, f, size, CONTENT_W)) {
      ensure(size * lineGap)
      if (line) page.drawText(line, { x: MARGIN, y: y - size, size, font: f, color })
      y -= size * lineGap
    }
  }
  /** One row of lines to write on: each a rule with its caption under it, and a box recorded just above the rule. */
  const row = (cells: ReadonlyArray<Cell>) => {
    const tall = Math.max(...cells.map((c) => c.h))
    ensure(tall + 26)
    const gap = 16
    const room = CONTENT_W - gap * (cells.length - 1)
    const total = cells.reduce((s, c) => s + c.share, 0)
    const ruleY = y - tall - 6
    let x = MARGIN
    for (const c of cells) {
      const w = (room * c.share) / total
      page.drawLine({ start: { x, y: ruleY }, end: { x: x + w, y: ruleY }, thickness: 0.8, color: ink })
      page.drawText(paperPdfSafe(c.caption), { x, y: ruleY - 10, size: 7.5, font, color: muted })
      placed.push({ kind: c.kind, page: pages.length, rect: { x: Math.round((x + 2) * 100) / 100, y: Math.round((ruleY + 2) * 100) / 100, w: Math.round((w - 4) * 100) / 100, h: c.h } })
      x += w + gap
    }
    y = ruleY - 22
  }

  // Our name over a rule, then the paper's name.
  text(company, 13, bold, accent)
  y -= 4
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 1.5, color: accent })
  y -= 16
  text(input.title.trim() || 'Agreement', 17, bold)
  y -= 10

  // Who it is between. A kept paper leaves this line out on purpose, so one wording serves everyone: here the other
  // side writes itself in.
  const names = asks.has('legal_name')
  if (names || asks.has('address')) {
    text(`This agreement is between ${company} and the company named below.`, 10.5)
    y -= 2
    if (names) row([{ kind: 'legal_name', caption: 'Legal name of the company', share: 1, h: 14 }])
    if (asks.has('address')) row([{ kind: 'address', caption: 'Mailing address', share: 1, h: 14 }])
    y -= 4
  }

  // The words.
  for (const p of input.paragraphs) {
    if (!p.trim()) continue
    text(p, 10.5)
    y -= 6
  }

  // The signer's block. It stays whole on one page.
  const rows: Cell[][] = [[{ kind: 'signature', caption: 'Signature', share: 3, h: 24 }, { kind: 'date_signed', caption: 'Date', share: 1.4, h: 14 }]]
  const who: Cell[] = []
  if (asks.has('signer_name')) who.push({ kind: 'signer_name', caption: 'Name', share: 1.2, h: 14 })
  if (asks.has('title')) who.push({ kind: 'title', caption: 'Title', share: 1, h: 14 })
  if (who.length > 0) rows.push(who)
  const reach: Cell[] = []
  if (asks.has('phone')) reach.push({ kind: 'phone', caption: 'Phone', share: 1, h: 14 })
  if (asks.has('email')) reach.push({ kind: 'email', caption: 'Email', share: 1.6, h: 14 })
  if (reach.length > 0) rows.push(reach)
  y -= 10
  ensure(24 + rows.reduce((s, r) => s + Math.max(...r.map((c) => c.h)) + 28, 0))
  page.drawText(names ? 'SIGNED FOR THE COMPANY NAMED ABOVE' : 'SIGNED', { x: MARGIN, y: y - 8, size: 8, font: bold, color: accent })
  y -= 18
  for (const r of rows) row(r)

  pages.forEach((p, i) => {
    const pn = `Page ${i + 1} of ${pages.length}`
    const pw = font.widthOfTextAtSize(pn, 7.5)
    p.drawText(pn, { x: PAGE_W - MARGIN - pw, y: MARGIN - 18, size: 7.5, font, color: muted })
    const foot = wrap(`${company} · ${input.title}`, font, 7, CONTENT_W - pw - 12)[0] ?? ''
    if (foot) p.drawText(foot, { x: MARGIN, y: MARGIN - 18, size: 7, font, color: muted })
  })

  // The boxes, in asking order, each on the line that was drawn for it.
  let schema = emptyFormSchema(pages.map(() => ({ width: PAGE_W, height: PAGE_H })))
  for (const kind of ASK_ORDER) {
    const at = placed.find((p) => p.kind === kind)
    if (!at) continue
    const made = placeKind(schema, kind, at.page, 'signer', { x: at.rect.x, y: at.rect.y + at.rect.h })
    schema = updateBox(made.schema, made.keys[0]!, { rect: at.rect })
  }
  const words: PaperWords = { title: input.title.trim(), company: input.company.trim(), paragraphs: input.paragraphs.map((p) => p.trim()).filter(Boolean) }
  return { bytes: await doc.save(), schema: { ...schema, words } as FormSchema }
}
