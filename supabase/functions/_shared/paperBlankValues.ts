/**
 * What a plain paper's blanks read for one copy (punch list #457, step 2d). Shared by the signer's page
 * (`get-contract-for-signer`), the signing (`accept-contract`) and the PDF (`personPaperPdf.ts`).
 *
 * A plain paper may hold blanks, keys in braces from a fixed list (`plainPaperBlanks.ts`, a copy of the app's
 * kernel). A copy keeps the library's words as they are, so they still match a kept wording, and a blank is filled
 * when the copy is read:
 *
 *   - a copy that is signed reads the values kept with its signature (`person_contract_documents.blank_values`);
 *   - a copy not yet signed reads them now: the signer from the copy, the site's code name and contact from the
 *     site's secrecy row (`site_secrecy`, by the required paper's site, else by the site the copy names: an address
 *     or a development).
 *
 * The signer's name is the one the office named, else the outside party, else the person the paper is filed under.
 * A party's paper and a trade company's are filed under a stored name (`party:…`, `gc-company:…`), which is never
 * printed: with nobody named, the blank has no value.
 *
 * The company's legal name and who an outside secrecy paper goes to are the company's own, two rows of `app_settings`
 * the owner or a dev sets on Settings → Company (`COMPANY_BLANK_SETTINGS`). A row that is missing or empty is no value.
 *
 * A blank with no value makes the paper *not ready*: the page shows nothing to sign and the signing stores nothing.
 * So nobody signs words that show braces. One blank has no source yet and so holds any paper that carries it: the day
 * the base agreement was signed (card #457's step 3).
 */
import { filedSignerName } from './paperSigner.ts'
import { blanksIn, fillPlainBlanks, type PlainBlank } from './plainPaperBlanks.ts'

type Result = PromiseLike<{ data: unknown; error: unknown }>
/** The few reads this needs from the service-role client. */
export interface BlankAdmin {
  // deno-lint-ignore no-explicit-any
  from(table: string): any
}

export interface PaperBlanks {
  /** True when the copy's words hold a blank the app fills. False: nothing here changes what the copy reads. */
  held: boolean
  /** The words with every blank that has a value filled. Equal to the copy's own words when it holds none. */
  body: string | null
  /** The value of each blank the words hold, by key. What the signing keeps. */
  values: Record<string, string>
  /** The blanks the words hold that nothing fills. One or more: the paper is not ready to sign. */
  missing: PlainBlank[]
}

const COLUMNS = 'id, status, signing_body_html, signing_body_format, person_name, party_name, signer_name, signer_title, job_required_paper_id, site_address_key, site_development_id, site_address, site_prints_address, blank_values'
const word = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const bag = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

async function one(q: Result): Promise<Record<string, unknown> | null> {
  const { data, error } = await q
  if (error) throw error
  return data == null ? null : bag(data)
}

/**
 * The site's row a copy's blanks read: the required paper's own site first, then the site the copy names, by its
 * address or as a development. A copy names one or the other, never both (the table's check). Only a site whose
 * secrecy is on is read. A copy that names an address inside a development whose secrecy is on the development is
 * not matched here: it reads no site.
 */
async function siteFor(admin: BlankAdmin, doc: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const select = 'code_name, contact_name, contact_phone'
  const paperId = word(doc.job_required_paper_id)
  if (paperId) {
    const paper = await one(admin.from('job_required_papers').select('site_secrecy_id').eq('id', paperId).maybeSingle())
    const siteId = word(paper?.site_secrecy_id)
    if (siteId) return await one(admin.from('site_secrecy').select(select).eq('id', siteId).maybeSingle())
  }
  const key = word(doc.site_address_key)
  if (key) return await one(admin.from('site_secrecy').select(select).eq('address_key', key).is('turned_off_at', null).maybeSingle())
  const development = word(doc.site_development_id)
  if (development) return await one(admin.from('site_secrecy').select(select).eq('development_id', development).is('turned_off_at', null).maybeSingle())
  return null
}

/**
 * The row of `app_settings` each of the company's blanks reads, by the blank's key. The app's own file names the same
 * two keys (`src/lib/contracts/companyPaperValues.ts`), and a test holds the two lists together.
 */
export const COMPANY_BLANK_SETTINGS: Readonly<Record<string, string>> = {
  company_name: 'secrecy_company_legal_name_v1',
  outside_paper_goes_to: 'secrecy_outside_paper_goes_to_v1',
}

/** The company's values, by the blank's key. One read for both. A value not set is left out. */
async function companyValues(admin: BlankAdmin): Promise<Record<string, string>> {
  const { data, error } = await (admin.from('app_settings').select('key, value_text').in('key', Object.values(COMPANY_BLANK_SETTINGS)) as Result)
  if (error) throw error
  const out: Record<string, string> = {}
  for (const row of Array.isArray(data) ? data : []) {
    const blank = Object.keys(COMPANY_BLANK_SETTINGS).find((k) => COMPANY_BLANK_SETTINGS[k] === bag(row).key)
    const value = word(bag(row).value_text)
    if (blank && value) out[blank] = value
  }
  return out
}

/** The values a copy's blanks read now, for the blanks its words hold. Only the sources those blanks need are read. */
export async function blankValuesNow(admin: BlankAdmin, doc: Record<string, unknown>, held: ReadonlyArray<PlainBlank>): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  const set = (key: string, value: string) => {
    if (value && held.some((b) => b.key === key)) out[key] = value
  }
  set('signer_name', word(doc.signer_name) || word(doc.party_name) || (filedSignerName(typeof doc.person_name === 'string' ? doc.person_name : null) ?? ''))
  set('signer_title', word(doc.signer_title))
  if (doc.site_prints_address === true) set('site_address', word(doc.site_address))
  if (held.some((b) => b.key === 'code_name' || b.key === 'site_contact_name' || b.key === 'site_contact_phone')) {
    const site = await siteFor(admin, doc)
    set('code_name', word(site?.code_name))
    set('site_contact_name', word(site?.contact_name))
    set('site_contact_phone', word(site?.contact_phone))
  }
  if (held.some((b) => b.key in COMPANY_BLANK_SETTINGS)) {
    const company = await companyValues(admin)
    for (const key of Object.keys(COMPANY_BLANK_SETTINGS)) set(key, company[key] ?? '')
  }
  return out
}

/** A copy's words as they are read, from the copy's row. Pure once the values are in hand. */
export function paperBlanksFrom(doc: Record<string, unknown>, values: Record<string, string>): PaperBlanks {
  const body = typeof doc.signing_body_html === 'string' ? doc.signing_body_html : null
  const held = blanksIn(body)
  if (held.length === 0) return { held: false, body, values: {}, missing: [] }
  const filled = fillPlainBlanks(body, values, typeof doc.signing_body_format === 'string' ? doc.signing_body_format : 'html')
  const kept: Record<string, string> = {}
  for (const b of held) if (values[b.key]) kept[b.key] = values[b.key]!
  return { held: true, body: filled.body, values: kept, missing: filled.missing }
}

/**
 * What a page showed of a copy's blanks, as one word it hands back at the signing: each value by its key, the keys in
 * order. The signer's page gets it with the paper and posts it with the signature.
 */
export function blankSeal(values: Record<string, string>): string {
  return JSON.stringify(Object.keys(values).sort().map((k) => [k, values[k]]))
}

/**
 * True when a signature may be taken for these blanks: the paper holds none, or the page showed the values they read
 * now. A site's code name or contact can change between the page's read and the signing's. A signature from a page
 * that showed other values, or from a page too old to say what it showed, is turned back to read the paper again, as
 * one that showed no site address is (`siteShownAtSigning`). So a signed copy never keeps a value its signer did not
 * read.
 */
export function blanksShownAtSigning(blanks: PaperBlanks, shown: unknown): boolean {
  return !blanks.held || shown === blankSeal(blanks.values)
}

/** The values a signed copy kept, as strings by key. */
export function keptBlankValues(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(bag(raw))) if (typeof v === 'string' && v.trim()) out[k] = v
  return out
}

/**
 * A copy's blanks, read by its id: the values kept at its signature when it is signed, else the values as they stand
 * now. A copy that holds no blank costs one read and changes nothing.
 */
export async function paperBlanksFor(admin: BlankAdmin, docId: string): Promise<PaperBlanks> {
  const doc = await one(admin.from('person_contract_documents').select(COLUMNS).eq('id', docId).maybeSingle())
  if (!doc) return { held: false, body: null, values: {}, missing: [] }
  const held = blanksIn(typeof doc.signing_body_html === 'string' ? doc.signing_body_html : null)
  if (held.length === 0) return paperBlanksFrom(doc, {})
  const values = doc.status === 'signed' ? keptBlankValues(doc.blank_values) : await blankValuesNow(admin, doc, held)
  return paperBlanksFrom(doc, values)
}
