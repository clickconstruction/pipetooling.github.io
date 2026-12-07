/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * A signing code, opened from the public page (punch list #458, step 4): what `signing-code-open` does, with the
 * admin client and the clock handed in so it runs under vitest. The rules are `signingCode.ts`.
 *
 * Two calls, both by the code's token alone:
 *
 *   - `readSigningCodeFacts` answers the first page: our company, who shows the code and the paper's name. It writes
 *     nothing. A code that has ended, a token nobody made and a paper that is gone all answer the same *ended*, which
 *     names nothing.
 *   - `openSigningCode` takes what a walk-up typed and answers their own signing link. It finds the paper they
 *     started off this code, or takes a seat and writes a new one: an ordinary party's paper that is already out,
 *     with whoever showed the code kept as the link's maker. Since v2.9176 they type a name and no email or mobile:
 *     the paper is filed under a contact started by that name, and the signing asks where the copy goes.
 *
 * Whoever showed the code must still be allowed to: an account archived, moved to another role or put in training
 * mode since ends its code for everyone.
 */
import {
  SIGNING_CODE_WORDS,
  codeBlanksVerdict,
  companyOnFile,
  companySearchWord,
  signingCodeCallerRefusal,
  signingCodeIsFull,
  signingCodePaperRefusal,
  signingCodePublicFacts,
  signingCodeState,
  signingCodeToken,
  walkUpEntry,
  walkUpLinkExpiresAt,
  walkUpPaperRow,
  walkUpPlan,
  type CodeLibraryPaper,
  type CompanyOnFile,
  type CompanyTable,
  type SigningCodeRow,
  type WalkUpBody,
  type WalkUpEntry,
} from './signingCode.ts'

// The function's own admin client, as far as this file drives it. Loose on purpose, as the other shared files take it.
// deno-lint-ignore no-explicit-any
type Admin = { from(table: string): any; rpc(fn: string, args: Record<string, unknown>): any }

/** What the function hands in: the clock, the token maker and the company's name. */
export interface SigningCodeDeps {
  nowMs: () => number
  /** A walk-up's own signing link: 64 hex characters, as every signing link has. */
  randomToken: () => string
  /** A code's own token: the short one a code is drawn with (`randomCodeToken`). */
  codeToken: () => string
  sha256Hex: (value: string) => Promise<string>
  uuid: () => string
  /** Our company's name, as the public page says it. */
  company: string
  /**
   * The keys of the blanks a walk-up's paper would still show, from the blanks files (`signingCodeBlanks.ts`). Left
   * out, no paper is held for a blank. It may throw when a value cannot be read.
   */
  missingBlanks?: (admin: Admin, row: CodeBlankAsk) => Promise<string[]>
  /** True when the paper's words print the signer's title. Left out, the page never asks one. */
  asksTitle?: (body: string | null) => boolean
}

/** What the blanks are asked about: the paper, the code's site, and who signs once someone has typed in. */
export interface CodeBlankAsk {
  body: string | null
  format: string | null
  site_development_id: string | null
  site_address_key: string | null
  site_address: string | null
  signerName: string | null
  signerTitle: string | null
}

/** The blanks a code's paper would still show for one signer, or for nobody yet. */
async function missingFor(admin: Admin, deps: SigningCodeDeps, code: Pick<SigningCodeRow, 'site_development_id' | 'site_address_key' | 'site_address'>, paper: CodeLibraryPaper, signer: { name: string | null; title: string | null }): Promise<string[]> {
  if (!deps.missingBlanks) return []
  return deps.missingBlanks(admin, {
    body: paper.book_body_html,
    format: paper.book_body_format,
    site_development_id: code.site_development_id,
    site_address_key: code.site_address_key,
    site_address: code.site_address_key ? code.site_address : null,
    signerName: signer.name,
    signerTitle: signer.title,
  })
}

/** An answer as the function sends it. */
export interface SigningCodeAnswer {
  status: number
  body: Record<string, unknown>
}

export const CODE_COLUMNS = 'id, shown_by, kind, book_document_id, ends_at, ended_at, paper_cap, papers_made, site_development_id, site_address_key, site_address'
export const PAPER_COLUMNS = 'id, document_name, book_body_html, book_body_format, form_template_id, canonical_document_url, settings_def, name_es'

const ended = (): SigningCodeAnswer => ({ status: 410, body: { code: 'ended', error: SIGNING_CODE_WORDS.ended, hint: SIGNING_CODE_WORDS.endedHint } })
const failed = (): SigningCodeAnswer => ({ status: 500, body: { code: 'failed', error: 'That did not go through. Press it again.' } })
/** A paper the code can no longer hand out. The page is told only that, never why. */
const notReady = (): SigningCodeAnswer => ({ status: 409, body: { code: 'paper_not_ready', error: 'This paper cannot be signed right now. Tell the person who showed you the code.' } })

/** The signing page's address for a token, on the origin the page asked from. */
export function acceptUrl(origin: string, rawToken: string): string {
  return `${origin.replace(/\/+$/, '')}/contract/accept?t=${encodeURIComponent(rawToken)}`
}

/** The origin a link is made on: the page's own when it is an http address, else the function's. */
export function linkOrigin(posted: unknown, fallback: string): string {
  return typeof posted === 'string' && /^https?:\/\/[^\s/]+/i.test(posted) ? posted : fallback
}

/** A code by its token, with whoever showed it and its paper, or null when it does not work for any reason. */
async function liveCode(admin: Admin, deps: SigningCodeDeps, rawToken: unknown): Promise<{ code: SigningCodeRow; shownByName: string | null; paper: CodeLibraryPaper | null } | null> {
  // Either shape: today's short token, or the 64 hex characters of a code made before v2.9162.
  const token = signingCodeToken(rawToken)
  if (!token) return null
  const { data: codeRow, error } = await admin.from('signing_codes').select(CODE_COLUMNS).eq('token_hash', await deps.sha256Hex(token)).maybeSingle()
  if (error) throw error
  const code = codeRow as SigningCodeRow | null
  if (signingCodeState(code, deps.nowMs()) !== 'live' || !code) return null
  // Whoever showed it must still be allowed to: the send's own gate, and never an archived account.
  const { data: who, error: whoErr } = await admin.from('users').select('name, role, read_only, is_digital_twin, archived_at').eq('id', code.shown_by).maybeSingle()
  if (whoErr) throw whoErr
  const shower = who as { name?: string | null; role?: string | null; read_only?: boolean | null; is_digital_twin?: boolean | null; archived_at?: string | null } | null
  if (!shower || shower.archived_at || signingCodeCallerRefusal(shower)) return null
  const { data: paperRow, error: paperErr } = await admin.from('contract_template_documents').select(PAPER_COLUMNS).eq('id', code.book_document_id).maybeSingle()
  if (paperErr) throw paperErr
  return { code, shownByName: shower.name ?? null, paper: (paperRow as CodeLibraryPaper | null) ?? null }
}

/** The first page's facts for a code that works, or *ended*. Writes nothing. */
export async function readSigningCodeFacts(admin: Admin, deps: SigningCodeDeps, rawToken: unknown): Promise<SigningCodeAnswer> {
  try {
    const live = await liveCode(admin, deps, rawToken)
    if (!live || !live.paper) return ended()
    if (signingCodePaperRefusal(live.paper)) return notReady()
    // A blank the site or the company fills, with no value: nobody could sign it, so nobody is asked to type in.
    if (codeBlanksVerdict(await missingFor(admin, deps, live.code, live.paper, { name: null, title: null }), 'before') === 'held') return notReady()
    return { status: 200, body: { ...signingCodePublicFacts({ company: deps.company, shownByName: live.shownByName, paper: live.paper, asksTitle: deps.asksTitle?.(live.paper.book_body_html) === true, full: signingCodeIsFull(live.code) }) } }
  } catch (e) {
    console.error('signing code read', e)
    return failed()
  }
}

const COMPANY_TABLES: ReadonlyArray<CompanyTable> = ['supply_houses', 'gc_companies', 'customers']
const COMPANY_COLUMN: Record<CompanyTable, string> = { customers: 'customer_id', supply_houses: 'supply_house_id', gc_companies: 'gc_company_id' }
const COMPANY_KIND: Record<CompanyTable, string> = { customers: 'customer', supply_houses: 'supply_house', gc_companies: 'trade' }
/** The most companies of one list a match reads. */
const COMPANY_READ_MAX = 2000

/** The one company on file a typed company is, or null. A read that fails is no match: the paper is still made. */
export async function findCompanyOnFile(admin: Admin, typed: string | null): Promise<CompanyOnFile | null> {
  if (!typed) return null
  const word = companySearchWord(typed)
  const found: CompanyOnFile[] = []
  for (const table of COMPANY_TABLES) {
    try {
      let query = admin.from(table).select('id, name')
      if (table === 'customers') query = query.is('archived_at', null)
      if (word) query = query.ilike('name', `%${word}%`)
      const { data, error } = await query.limit(COMPANY_READ_MAX)
      if (error) throw error
      for (const row of (data ?? []) as Array<{ id: string; name: string | null }>) if (row.id && (row.name ?? '').trim()) found.push({ table, id: row.id, name: (row.name ?? '').trim() })
    } catch (e) {
      console.warn('signing code company read skipped', table, e)
      return null
    }
  }
  return companyOnFile(typed, found)
}

/**
 * A company's own contact, found, else made as `paper_party_contact` makes one: the record's kind, pointed at the
 * record, with no name. The table's one-contact index makes two presses at once one contact: the second reads the
 * first's. A contact made here takes the record's own number and address, best effort.
 */
export async function companyContact(admin: Admin, company: CompanyOnFile): Promise<string> {
  const column = COMPANY_COLUMN[company.table]
  const find = async (): Promise<string | null> => {
    const { data, error } = await admin.from('contacts').select('id').eq(column, company.id).is('name', null).maybeSingle()
    if (error) throw error
    return (data as { id?: string } | null)?.id ?? null
  }
  const there = await find()
  if (there) return there
  const { data: made, error } = await admin.from('contacts').insert({ kind: COMPANY_KIND[company.table], [column]: company.id }).select('id').single()
  if (error) {
    const again = (error as { code?: string }).code === '23505' ? await find() : null
    if (again) return again
    throw error
  }
  const contactId = (made as { id: string }).id
  try {
    const columns = company.table === 'customers' ? 'contact_info' : company.table === 'supply_houses' ? 'phone' : 'phone, email'
    const { data: record } = await admin.from(company.table).select(columns).eq('id', company.id).maybeSingle()
    const bag = (record ?? {}) as { phone?: unknown; email?: unknown; contact_info?: { phone?: unknown; email?: unknown } | null }
    const reach = company.table === 'customers' ? (bag.contact_info ?? {}) : bag
    for (const kind of ['phone', 'email'] as const) {
      const value = typeof reach[kind] === 'string' ? (reach[kind] as string).trim() : ''
      const usable = kind === 'email' ? value.includes('@') : value.replace(/\D+/g, '').length >= 7
      if (usable) await admin.from('contact_channels').insert({ contact_id: contactId, kind, value })
    }
  } catch (e) {
    console.warn('signing code company channels skipped', company.table, e)
  }
  return contactId
}

/** The contact an address or a number belongs to: found, else started and named, as mail and texts place one. */
export async function placeChannel(admin: Admin, channel: { kind: 'email' | 'phone'; value: string }, name: string): Promise<string> {
  const fn = channel.kind === 'email' ? 'email_place_address' : 'quo_place_number'
  const { data, error } = await admin.rpc(fn, { p_value: channel.value, p_name: name })
  if (error) throw error
  const row = (Array.isArray(data) ? data[0] : data) as { placed_contact?: string | null } | null
  if (!row?.placed_contact) throw new Error('no contact was placed')
  return row.placed_contact
}

/**
 * A walk-up's own contact. With an address or a number (a page kept from before v2.9176 sends one), the contact that
 * holds it, else one started and named. With a name alone, a contact started by that name and nothing else: someone on
 * no list, with no channel. The signing places it once the signer says where their copy goes (`signingCodeReach.ts`).
 */
export async function walkUpContact(admin: Admin, entry: WalkUpEntry): Promise<string> {
  if (entry.channel) return placeChannel(admin, entry.channel, entry.name)
  const { data, error } = await admin.from('contacts').insert({ kind: 'unknown', name: entry.name.slice(0, 200) }).select('id').single()
  if (error) throw error
  return (data as { id: string }).id
}

/** Mint a fresh link on a paper that is still out. False when the paper is no longer out: signed or taken back since. */
async function freshLink(admin: Admin, deps: SigningCodeDeps, documentId: string, tokenHash: string): Promise<boolean> {
  const { data, error } = await admin
    .from('person_contract_documents')
    .update({ public_token_hash: tokenHash, public_token_expires_at: walkUpLinkExpiresAt(deps.nowMs()) })
    .eq('id', documentId)
    .eq('status', 'sent')
    .select('id')
  if (error) throw error
  return ((data ?? []) as unknown[]).length > 0
}

/** The paper a person started off a code, or null. */
async function startedPaper(admin: Admin, codeId: string, key: string): Promise<{ id: string; status: string } | null> {
  const { data, error } = await admin.from('person_contract_documents').select('id, status').eq('signing_code_id', codeId).eq('signing_code_person_key', key).maybeSingle()
  if (error) throw error
  return (data as { id: string; status: string } | null) ?? null
}

/**
 * A walk-up typed who they are. Answers `{ accept_url }` for their own paper, or a refusal the page can say:
 * `ended` (410), a box to fix (400), `already_signed`, `full` or `paper_not_ready` (409).
 */
export async function openSigningCode(admin: Admin, deps: SigningCodeDeps, input: { token: unknown; body: WalkUpBody | null | undefined; origin: string }): Promise<SigningCodeAnswer> {
  try {
    const live = await liveCode(admin, deps, input.token)
    if (!live) return ended()
    const { code, paper } = live
    const read = walkUpEntry(input.body)
    if (!read.ok) return { status: 400, body: { code: 'bad_entry', box: read.box, error: read.error } }
    const entry = read.entry
    if (!paper) return ended()
    if (signingCodePaperRefusal(paper)) return notReady()
    // The paper as this person would read it: a title the paper prints is a box to fill, and any other blank with no
    // value means it cannot be signed now. Asked before a seat is taken or anything is written.
    const blanks = codeBlanksVerdict(await missingFor(admin, deps, code, paper, { name: entry.name, title: entry.title }), 'typed')
    if (blanks === 'title') return { status: 400, body: { code: 'bad_entry', box: 'title', error: SIGNING_CODE_WORDS.title } }
    if (blanks === 'held') return notReady()

    const rawToken = deps.randomToken()
    const tokenHash = await deps.sha256Hex(rawToken)
    const link = { status: 200, body: { ok: true, accept_url: acceptUrl(input.origin, rawToken) } }

    /** Hand back the paper they started, or say it is signed. Null when it went away under the press. */
    const again = async (existing: { id: string; status: string }): Promise<SigningCodeAnswer | null> => {
      if (existing.status === 'signed') return { status: 409, body: { code: 'already_signed', error: SIGNING_CODE_WORDS.alreadySigned } }
      return (await freshLink(admin, deps, existing.id, tokenHash)) ? link : null
    }

    const plan = walkUpPlan({ state: 'live', existing: await startedPaper(admin, code.id, entry.key), full: signingCodeIsFull(code) })
    if (plan.kind === 'ended') return ended()
    if (plan.kind === 'signed') return { status: 409, body: { code: 'already_signed', error: SIGNING_CODE_WORDS.alreadySigned } }
    if (plan.kind === 'full') return { status: 409, body: { code: 'full', error: SIGNING_CODE_WORDS.full } }
    if (plan.kind === 'again') return (await again({ id: plan.documentId, status: 'sent' })) ?? failed()

    // A new paper: a seat first, counted in the database, so two scans at once never pass the cap.
    const { data: seat, error: seatErr } = await admin.rpc('signing_code_take_seat', { p_code_id: code.id })
    if (seatErr) throw seatErr
    if (seat == null) {
      // No seat: the code ended or filled between the read and the press.
      const { data: now } = await admin.from('signing_codes').select(CODE_COLUMNS).eq('id', code.id).maybeSingle()
      const row = now as SigningCodeRow | null
      return row && signingCodeState(row, deps.nowMs()) === 'live' && signingCodeIsFull(row) ? { status: 409, body: { code: 'full', error: SIGNING_CODE_WORDS.full } } : ended()
    }

    const company = await findCompanyOnFile(admin, entry.company)
    const contactId = company ? await companyContact(admin, company) : await walkUpContact(admin, entry)
    const nowMs = deps.nowMs()
    const row = walkUpPaperRow({
      code,
      paper,
      entry,
      party: { contactId, nameOnFile: company?.name ?? null },
      tokenHash,
      expiresAtIso: walkUpLinkExpiresAt(nowMs),
      nowIso: new Date(nowMs).toISOString(),
      lineageId: deps.uuid(),
    })
    const { error: insErr } = await admin.from('person_contract_documents').insert(row).select('id').single()
    if (insErr) {
      // Two presses by one person at once: the table's index kept one paper, and this press is handed it.
      if ((insErr as { code?: string }).code === '23505') {
        const first = await startedPaper(admin, code.id, entry.key)
        const answer = first ? await again(first) : null
        if (answer) return answer
      }
      throw insErr
    }
    return link
  } catch (e) {
    console.error('signing code open', e)
    return failed()
  }
}
