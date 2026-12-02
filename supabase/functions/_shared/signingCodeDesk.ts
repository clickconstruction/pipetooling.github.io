/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * A signing code, from the side of whoever shows it (punch list #458, step 4): what `signing-code` does once it knows
 * its caller, with the admin client and the clock handed in so it runs under vitest. The rules are `signingCode.ts`.
 *
 *   - `makeSigningCode` makes a code for one Contract library paper and one site, and answers the address to draw.
 *     The token is in that answer and nowhere else. A window's code ends the window code that person showed before:
 *     one person shows one code. A printed code ends none, and is ended by hand or by its own day.
 *   - `endSigningCode` ends a code its caller showed. Ending twice is the same as once.
 *   - `witnessSigningCode` keeps the caller as the witness of every signed paper off a code they showed, or of the
 *     papers it is handed alone (finding 734): one person's line, where the whole list was the only press.
 *   - `tellSigningCode` keeps how the caller is told of a signature, on a code they showed (step 7). A code made with
 *     no pick takes the pick of the code that person showed last, so a pick is kept for each person with no setting.
 *
 * The function has already refused an archived caller. The role is asked here, in the send's own words.
 */
import { SIGNING_CODE_WORDS, codeBlanksVerdict, signingCodeCallerRefusal, signingCodeLife, signingCodePaperRefusal, signingCodeSite, signingCodeUrl, type CodeLibraryPaper } from './signingCode.ts'
import { PAPER_COLUMNS, linkOrigin, type SigningCodeAnswer, type SigningCodeDeps } from './signingCodeOpen.ts'
import { codeTell, codeTellPosted, type CodeTell } from './signingCodeTell.ts'

// deno-lint-ignore no-explicit-any
type Admin = { from(table: string): any; rpc(fn: string, args: Record<string, unknown>): any }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const refuse = (status: number, error: string, code = 'refused'): SigningCodeAnswer => ({ status, body: { code, error } })

export const WITNESS_NOT_YOURS = 'Only the person who showed the code can say they saw it signed.'
export const WITNESS_NOT_A_LIST = 'The papers to mark could not be read. Press it again.'
/** The most papers one witness press names: a window's list holds no more. */
export const WITNESS_MOST_PAPERS = 60
export const TELL_NOT_YOURS = 'Only the person who showed the code can change how they are told.'
export const TELL_NOT_A_PICK = 'Pick how you are told: a push, an email, both or neither.'

/** What the window posts to make a code. */
export interface MakeCodeBody {
  book_document_id?: unknown
  site_development_id?: unknown
  site_address_key?: unknown
  site_address?: unknown
  public_origin?: unknown
  /** `print` for a code made to be printed. Anything else is a window's code. */
  kind?: unknown
  /** A printed code's end, as an instant, and its limit on papers. Both are its maker's to set. */
  ends_at?: unknown
  paper_cap?: unknown
  /** How its maker is told of a signature: `{ push, email }`. Left out, the code takes the pick of their last code. */
  tell?: unknown
}

/** Why this caller may not show a code, or null. Read as the service role, in the send's own words. */
async function callerRefusal(admin: Admin, userId: string): Promise<SigningCodeAnswer | null> {
  const { data, error } = await admin.from('users').select('role, read_only, is_digital_twin').eq('id', userId).maybeSingle()
  if (error) throw error
  const refusal = signingCodeCallerRefusal(data as { role?: string | null; read_only?: boolean | null; is_digital_twin?: boolean | null } | null)
  return refusal ? refuse(refusal.status, refusal.error, 'forbidden') : null
}

/** End every window code this person showed that still works. A printed code is left alone. Best effort: a new code is made whatever happens here. */
async function endEarlierCodes(admin: Admin, userId: string, nowIso: string): Promise<void> {
  try {
    const { error } = await admin.from('signing_codes').update({ ended_at: nowIso, ended_by: userId }).eq('shown_by', userId).eq('kind', 'window').is('ended_at', null)
    if (error) console.warn('signing code earlier codes not ended', error)
  } catch (e) {
    console.warn('signing code earlier codes not ended', e)
  }
}

/** The pick on the code this person showed last, or null: none yet, or the read failed. A pick only starts a code, so a failure costs nothing. */
async function lastTell(admin: Admin, userId: string): Promise<CodeTell | null> {
  try {
    const { data, error } = await admin.from('signing_codes').select('tell').eq('shown_by', userId).order('created_at', { ascending: false }).limit(1)
    if (error) throw error
    return codeTellPosted(((data ?? []) as Array<{ tell?: unknown }>)[0]?.tell)
  } catch (e) {
    console.warn('signing code last tell not read', e)
    return null
  }
}

export async function makeSigningCode(admin: Admin, deps: SigningCodeDeps, input: { userId: string; body: MakeCodeBody | null | undefined; fallbackOrigin: string }): Promise<SigningCodeAnswer> {
  const refusal = await callerRefusal(admin, input.userId)
  if (refusal) return refusal
  const body = input.body ?? {}
  const paperId = typeof body.book_document_id === 'string' ? body.book_document_id.trim() : ''
  if (!UUID.test(paperId)) return refuse(400, SIGNING_CODE_WORDS.gone, 'bad_request')
  const { data: paperRow, error: paperErr } = await admin.from('contract_template_documents').select(PAPER_COLUMNS).eq('id', paperId).maybeSingle()
  if (paperErr) throw paperErr
  const paper = (paperRow as CodeLibraryPaper | null) ?? null
  const paperRefusal = signingCodePaperRefusal(paper)
  if (paperRefusal || !paper) return refuse(paperRefusal?.status ?? 404, paperRefusal?.error ?? SIGNING_CODE_WORDS.gone, 'paper')
  const site = signingCodeSite(body)
  if (!site) return refuse(400, SIGNING_CODE_WORDS.site, 'bad_request')
  // A blank the site or the company fills, with no value for this site: no code is made for a paper nobody could sign.
  // The signer's own blanks are asked on the code's page. The answer names the keys, and the window words them.
  const missing = deps.missingBlanks
    ? await deps.missingBlanks(admin, { body: paper.book_body_html, format: paper.book_body_format, site_development_id: site.site_development_id, site_address_key: site.site_address_key, site_address: site.site_address, signerName: null, signerTitle: null })
    : []
  if (codeBlanksVerdict(missing, 'before') === 'held') return { status: 400, body: { code: 'blanks', error: SIGNING_CODE_WORDS.blanks, missing } }
  const life = signingCodeLife(body, deps.nowMs())
  if (!life.ok) return refuse(life.refusal.status, life.refusal.error, 'bad_request')

  // The pick as posted, else the one on the code this person showed last. None of either: the row keeps none, which
  // reads as the start (a push, no email).
  const tell = codeTellPosted(body.tell) ?? (await lastTell(admin, input.userId))
  const nowIso = new Date(deps.nowMs()).toISOString()
  if (life.kind === 'window') await endEarlierCodes(admin, input.userId, nowIso)
  const rawToken = deps.randomToken()
  const { data: made, error } = await admin
    .from('signing_codes')
    .insert({
      token_hash: await deps.sha256Hex(rawToken),
      book_document_id: paper.id,
      site_development_id: site.site_development_id,
      site_address_key: site.site_address_key,
      site_address: site.site_address,
      shown_by: input.userId,
      // A window's code takes the table's own hour and limit. A printed code carries what its maker set.
      ...(life.kind === 'print' ? { kind: 'print', ends_at: life.endsAt, paper_cap: life.paperCap } : {}),
      ...(tell ? { tell } : {}),
    })
    .select('id, ends_at, paper_cap')
    .single()
  if (error) throw error
  const row = made as { id: string; ends_at: string; paper_cap: number }
  return { status: 200, body: { ok: true, code_id: row.id, kind: life.kind, url: signingCodeUrl(linkOrigin(body.public_origin, input.fallbackOrigin), rawToken), ends_at: row.ends_at, paper_cap: row.paper_cap, tell: codeTell(tell), document_name: paper.document_name } }
}

/**
 * End a code. Whoever showed a code ends it, whatever its kind, with one write and no other read. A code to print
 * hangs on a wall after its maker has gone home, so any of the roles that send a paper may end one too (the card's
 * call 28, punch list #458 step 8). A window's code stays its maker's alone. Answers ok when there was nothing left
 * to end: the press wanted the code ended, and it is.
 */
export async function endSigningCode(admin: Admin, deps: SigningCodeDeps, input: { userId: string; codeId: unknown }): Promise<SigningCodeAnswer> {
  const codeId = typeof input.codeId === 'string' ? input.codeId.trim() : ''
  if (!UUID.test(codeId)) return refuse(400, 'code_id required', 'bad_request')
  const ended = { ended_at: new Date(deps.nowMs()).toISOString(), ended_by: input.userId }
  const { data: own, error } = await admin.from('signing_codes').update(ended).eq('id', codeId).eq('shown_by', input.userId).is('ended_at', null).select('id')
  if (error) throw error
  if (((own ?? []) as unknown[]).length > 0) return { status: 200, body: { ok: true } }
  // Not theirs, ended already, or no such code. Only a code to print is anyone else's to end, and only for a role that sends a paper.
  const refusal = await callerRefusal(admin, input.userId)
  if (refusal) return refusal
  const { error: printError } = await admin.from('signing_codes').update(ended).eq('id', codeId).eq('kind', 'print').is('ended_at', null)
  if (printError) throw printError
  return { status: 200, body: { ok: true } }
}

/**
 * The papers a witness press names, or `'all'` when it names none, or null when what was sent is no list of papers.
 * Left out, null and an empty list are all: the whole-list press, as before the press on one line.
 */
export function witnessPapers(raw: unknown): string[] | 'all' | null {
  if (raw === undefined || raw === null) return 'all'
  if (!Array.isArray(raw)) return null
  if (raw.length === 0) return 'all'
  if (raw.length > WITNESS_MOST_PAPERS) return null
  const ids: string[] = []
  for (const value of raw) {
    const id = typeof value === 'string' ? value.trim() : ''
    if (!UUID.test(id)) return null
    if (!ids.includes(id)) ids.push(id)
  }
  return ids
}

export async function witnessSigningCode(admin: Admin, deps: SigningCodeDeps, input: { userId: string; codeId: unknown; documentIds?: unknown }): Promise<SigningCodeAnswer> {
  const refusal = await callerRefusal(admin, input.userId)
  if (refusal) return refusal
  const codeId = typeof input.codeId === 'string' ? input.codeId.trim() : ''
  if (!UUID.test(codeId)) return refuse(400, 'code_id required', 'bad_request')
  const named = witnessPapers(input.documentIds)
  if (!named) return refuse(400, WITNESS_NOT_A_LIST, 'bad_request')
  const { data: code, error: codeErr } = await admin.from('signing_codes').select('id, shown_by').eq('id', codeId).maybeSingle()
  if (codeErr) throw codeErr
  if ((code as { shown_by?: string } | null)?.shown_by !== input.userId) return refuse(403, WITNESS_NOT_YOURS, 'forbidden')
  // Named papers are still held to this code, signed and unwitnessed: a paper off another code is never marked.
  let marking = admin
    .from('person_contract_documents')
    .update({ witnessed_by: input.userId, witnessed_at: new Date(deps.nowMs()).toISOString() })
    .eq('signing_code_id', codeId)
    .eq('status', 'signed')
    .is('witnessed_by', null)
  if (named !== 'all') marking = marking.in('id', named)
  const { data, error } = await marking.select('id')
  if (error) throw error
  return { status: 200, body: { ok: true, witnessed: ((data ?? []) as unknown[]).length } }
}

/** Keep how the caller is told of a signature, on a code they showed. It holds for every signature after it, on a code that has ended too. */
export async function tellSigningCode(admin: Admin, _deps: SigningCodeDeps, input: { userId: string; codeId: unknown; tell: unknown }): Promise<SigningCodeAnswer> {
  const refusal = await callerRefusal(admin, input.userId)
  if (refusal) return refusal
  const codeId = typeof input.codeId === 'string' ? input.codeId.trim() : ''
  if (!UUID.test(codeId)) return refuse(400, 'code_id required', 'bad_request')
  const tell = codeTellPosted(input.tell)
  if (!tell) return refuse(400, TELL_NOT_A_PICK, 'bad_request')
  const { data, error } = await admin.from('signing_codes').update({ tell }).eq('id', codeId).eq('shown_by', input.userId).select('id')
  if (error) throw error
  if (((data ?? []) as unknown[]).length === 0) return refuse(403, TELL_NOT_YOURS, 'forbidden')
  return { status: 200, body: { ok: true, tell } }
}
