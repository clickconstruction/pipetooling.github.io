/**
 * The Form Studio's rail (punch list #452): the kinds of field a person can place, by group, and the box each makes.
 *
 * A kind is what the person placing fields thinks in: a signature, a legal name, a mailing address. Each one makes a
 * box of the schema's own types with its label, its Spanish, its help line and its detail already set, so the signer's
 * page asks it well with nothing more typed. **Signer's block** makes four at once. Pure: no React, no supabase.
 */
import type { FormBox, FormBoxType, FormParty, FormSchema } from './formSchema'
import { clampRectToPage, nextOrder, uniqueBoxKey } from './formStudioState'
import type { DetailBox, FormDetail } from './formDetails'

export type FieldKindId =
  | 'signature'
  | 'initials'
  | 'date_signed'
  | 'legal_name'
  | 'company'
  | 'signer_name'
  | 'title'
  | 'address'
  | 'phone'
  | 'email'
  | 'number'
  | 'text'
  | 'tick'
  | 'masked_number'
  | 'printed_words'
  | 'signer_block'

export type FieldKind = { id: FieldKindId; label: string; glyph: string; note?: string }
export type FieldKindGroup = { title: string; hint?: string; kinds: FieldKind[] }

/** The rail, in the order it is drawn. */
export const FIELD_KIND_GROUPS: ReadonlyArray<FieldKindGroup> = [
  {
    title: 'Signing',
    kinds: [
      { id: 'signature', label: 'Signature', glyph: '✍' },
      { id: 'initials', label: 'Initials', glyph: 'DW' },
      { id: 'date_signed', label: 'Date signed', glyph: '▦', note: 'fills itself' },
    ],
  },
  {
    title: 'About the signer',
    kinds: [
      { id: 'legal_name', label: 'Legal name', glyph: '§' },
      { id: 'company', label: 'Company', glyph: '▣' },
      { id: 'signer_name', label: 'Their name', glyph: 'N' },
      { id: 'title', label: 'Title', glyph: 'T' },
      { id: 'address', label: 'Mailing address', glyph: '⌂', note: 'one block' },
      { id: 'phone', label: 'Phone', glyph: '☏' },
      { id: 'email', label: 'Email', glyph: '@' },
      { id: 'number', label: 'Number', glyph: '#', note: 'kept hidden' },
    ],
  },
  {
    title: 'Anything else',
    kinds: [
      { id: 'text', label: 'Text', glyph: 'Aa' },
      { id: 'tick', label: 'Tick box', glyph: '☑' },
      { id: 'masked_number', label: 'Digits in a set shape', glyph: '12' },
      { id: 'printed_words', label: 'Printed words', glyph: '¶', note: 'ours' },
    ],
  },
  {
    title: 'In one press',
    hint: 'A signature, a name, a title and the date, one under the other.',
    kinds: [{ id: 'signer_block', label: 'Signer’s block', glyph: '▤' }],
  },
]

export function fieldKind(id: FieldKindId): FieldKind {
  for (const g of FIELD_KIND_GROUPS) for (const k of g.kinds) if (k.id === id) return k
  return { id, label: id, glyph: '' }
}

type Recipe = {
  key: string
  type: FormBoxType
  w: number
  h: number
  label: string
  labelEs?: string
  help?: string
  helpEs?: string
  required?: boolean
  detail?: FormDetail
  extra?: Partial<FormBox>
}

const RECIPES: Record<Exclude<FieldKindId, 'signer_block'>, Recipe> = {
  signature: { key: 'signature', type: 'signature', w: 220, h: 24, label: 'Signature', labelEs: 'Firma', required: true },
  initials: { key: 'initials', type: 'text', w: 44, h: 16, label: 'Initials', labelEs: 'Iniciales', required: true, detail: 'initials', extra: { maxLength: 8, align: 'center' } },
  date_signed: { key: 'date_signed', type: 'date', w: 90, h: 14, label: 'Date signed', labelEs: 'Fecha de firma', extra: { dateMode: 'today' } },
  legal_name: {
    key: 'legal_name',
    type: 'text',
    w: 260,
    h: 14,
    label: 'Legal name of the company',
    labelEs: 'Nombre legal de la empresa',
    help: 'The name on your tax papers.',
    helpEs: 'El nombre en sus documentos de impuestos.',
    required: true,
    detail: 'legal_name',
  },
  company: { key: 'company', type: 'text', w: 220, h: 14, label: 'Company', labelEs: 'Empresa', detail: 'company' },
  signer_name: { key: 'signer_name', type: 'text', w: 200, h: 14, label: 'Your name', labelEs: 'Su nombre', required: true, detail: 'signer_name', extra: { prefill: 'person_name' } },
  title: { key: 'title', type: 'text', w: 180, h: 14, label: 'Your title', labelEs: 'Su cargo', required: true, detail: 'title' },
  address: {
    key: 'address',
    type: 'text',
    w: 320,
    h: 14,
    label: 'Mailing address',
    labelEs: 'Dirección postal',
    help: 'Where a notice by mail should go.',
    helpEs: 'A dónde debe llegar un aviso por correo.',
    required: true,
    detail: 'address',
  },
  phone: { key: 'phone', type: 'text', w: 120, h: 14, label: 'Phone', labelEs: 'Teléfono', detail: 'phone', extra: { prefill: 'person_phone' } },
  email: { key: 'email', type: 'text', w: 220, h: 14, label: 'Email', labelEs: 'Correo electrónico', required: true, detail: 'email', extra: { prefill: 'person_email' } },
  number: {
    key: 'number',
    type: 'text',
    w: 150,
    h: 14,
    label: 'Number',
    labelEs: 'Número',
    help: 'A licence or registration number.',
    helpEs: 'Un número de licencia o de registro.',
    detail: 'number',
    extra: { sensitive: true },
  },
  text: { key: 'text', type: 'text', w: 160, h: 14, label: 'New text box' },
  tick: { key: 'tick', type: 'checkbox', w: 10, h: 10, label: 'New tick box' },
  masked_number: { key: 'digits', type: 'digits', w: 110, h: 14, label: 'New number', extra: { mask: '###-##-####' } },
  printed_words: { key: 'printed', type: 'constant', w: 160, h: 14, label: '', extra: { text: 'Printed words' } },
}

const BLOCK: ReadonlyArray<Exclude<FieldKindId, 'signer_block'>> = ['signature', 'signer_name', 'title', 'date_signed']
const BLOCK_GAP = 6

/**
 * Place a kind on a page for a party. `at` is the spot pressed, the box's top-left in PDF points, and with none the
 * box goes to the middle of the page. Returns the new schema and the keys it made, the first one to select.
 * Printed words are ours whatever the party, and a box of ours is asked after they sign.
 */
export function placeKind(schema: FormSchema, id: FieldKindId, pageNo: number, party: FormParty, at?: { x: number; y: number }): { schema: FormSchema; keys: string[] } {
  const page = schema.pages[pageNo - 1] ?? schema.pages[0] ?? { width: 612, height: 792 }
  const ids = id === 'signer_block' ? BLOCK : [id]
  const tall = ids.reduce((sum, k) => sum + RECIPES[k].h, 0) + BLOCK_GAP * (ids.length - 1)
  const wide = Math.max(...ids.map((k) => RECIPES[k].w))
  // The top-left of the first box; the rest stack down the page from it.
  const left = at ? at.x : (page.width - wide) / 2
  let top = at ? at.y : (page.height + tall) / 2
  let next = schema
  const keys: string[] = []
  for (const k of ids) {
    const r = RECIPES[k]
    const box: DetailBox = {
      key: uniqueBoxKey(next, r.key),
      type: r.type,
      page: pageNo,
      rect: clampRectToPage({ x: left, y: top - r.h, w: r.w, h: r.h }, page),
      order: nextOrder(next),
      label: r.label,
      ...(r.labelEs ? { labelEs: r.labelEs } : {}),
      ...(r.help ? { help: r.help } : {}),
      ...(r.helpEs ? { helpEs: r.helpEs } : {}),
      ...(r.required ? { required: true } : {}),
      ...(r.detail ? { detail: r.detail } : {}),
      ...(r.extra ?? {}),
      ...(party === 'office' && r.type !== 'constant' ? { party: 'office' as const } : {}),
    }
    next = { ...next, boxes: [...next.boxes, box] }
    keys.push(box.key)
    top -= r.h + BLOCK_GAP
  }
  return { schema: next, keys }
}
