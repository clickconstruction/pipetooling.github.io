/**
 * Documents → Agreements (punch list #376): the reads. The `agreements_on_file` view is one branch per table that holds
 * an agreement, `security_invoker`, so each table's own row security decides what the caller sees. It is read newest
 * first with the chips and the find box asked of the database, a page at a time. Browser io, not pure; the rules are
 * `agreementsLedger.ts`. The view is not in the generated types until the push and the types PR, so the client is cast
 * once here, and a database ahead of the push answers a refusal in words.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { DatabaseError, errorKindOf, formatErrorMessage } from '../../utils/errorHandling'
import { AGREEMENTS_PAGE, paperIdsToAskOfEmail, withEmailDidNotGo, withLinkMadeByHand, AGREEMENTS_SELECT, AGREEMENTS_SELECT_BEFORE_PRINT, AGREEMENTS_SITE_KEYS_MAX, agreementFindWords, agreementsViewLacksPrint, agreementsSiteAsked, agreementsSiteOrFilter, kindsOfPick, statesOfPick, type AgreementRow, type AgreementState, type AgreementsQuery, type AgreementsReader, type KindPick } from './agreementsLedger'

const db = supabase as unknown as SupabaseClient

export const AGREEMENTS_VIEW = 'agreements_on_file'

export type AgreementsRead = { rows: AgreementRow[]; more: boolean }

type Narrowable<T> = { in: (column: string, values: ReadonlyArray<string>) => T; ilike: (column: string, pattern: string) => T; or: (filters: string) => T }

/** The list's read as far as this file drives it: narrowed, ordered, cut to a page, then awaited. */
interface PageQuery extends Narrowable<PageQuery> {
  order: (column: string, options: { ascending: boolean }) => PageQuery
  limit: (count: number) => PromiseLike<{ data: unknown; error: unknown }>
}

/** The chips and the find box as filters: the kinds, the states, and every typed word found in the row's `find_text`. */
function applyFilters<T extends Narrowable<T>>(q: T, query: Pick<AgreementsQuery, 'kind' | 'state' | 'typed' | 'reader' | 'site'>): T {
  let out = q
  const kinds = kindsOfPick(query.kind, query.reader)
  if (kinds) out = out.in('kind', kinds)
  const states = statesOfPick(query.state)
  if (states) out = out.in('state', states)
  for (const word of agreementFindWords(query.typed)) out = out.ilike('find_text', `*${word}*`)
  // One site's papers (punch list #439): the lines whose paper names one of the site's keys. Every other kind of line names none.
  // An address in a development also asks for the papers that name the development, which cover every address in it.
  if (agreementsSiteAsked(query.site)) {
    const either = agreementsSiteOrFilter(query.site)
    out = either ? out.or(either) : out.in('site_address_key', (query.site?.keys ?? []).slice(0, AGREEMENTS_SITE_KEYS_MAX))
  }
  return out
}

/**
 * Whether the view answers `site_prints_address`. It is asked for until the database says it has no such column: a
 * database behind the view's newest migration. From then on this page asks for the older columns alone, so the wait
 * for a push costs one refused read and not one on every page.
 */
let viewAnswersPrint = true

/** For tests: ask the view for the print column again. */
export function forgetAgreementsViewPrint(): void {
  viewAnswersPrint = true
}

/**
 * The list, newest first, `limit` rows; `more` says another page may follow. Throws with the reason. A view that does
 * not answer whether a paper prints its address yet is read again without that column, and its lines say nothing of it.
 */
export async function readAgreements(query: AgreementsQuery): Promise<AgreementsRead> {
  const limit = Math.max(1, query.limit || AGREEMENTS_PAGE)
  const read = async (columns: string): Promise<{ data: unknown; error: unknown }> => {
    // The column list is one of two strings, so the client's types cannot work the row out from it. The query is
    // read as the few steps this function takes, and the rows are cast to the view's row below, as they always were.
    const base = db.from(AGREEMENTS_VIEW).select(columns) as unknown as PageQuery
    const answer = await applyFilters(base, query).order('at', { ascending: false }).order('id', { ascending: false }).limit(limit)
    return { data: answer.data, error: answer.error }
  }
  let { data, error } = await read(viewAnswersPrint ? AGREEMENTS_SELECT : AGREEMENTS_SELECT_BEFORE_PRINT)
  if (error && viewAnswersPrint && agreementsViewLacksPrint(error)) {
    viewAnswersPrint = false
    ;({ data, error } = await read(AGREEMENTS_SELECT_BEFORE_PRINT))
  }
  // The words for the reader, and the failure's own kind kept beside them (finding 978): a bare Error lost the kind, so
  // a lost signal drew a save's words with no Retry on the list's panel.
  if (error) throw new DatabaseError(formatErrorMessage(error, 'The agreements did not read.'), undefined, error, { kind: errorKindOf(error) })
  const rows = (data ?? []) as unknown as AgreementRow[]
  // The papers on this page whose email did not go (finding 513): their lines say so in place of *Sent*.
  // Two marks the view does not carry, read in one ask for the page's waiting papers: the email did not go (finding
  // 513), and the working link was made by hand with nothing emailed (finding 692).
  const marks = await readPaperSendMarks(paperIdsToAskOfEmail(rows))
  return { rows: withLinkMadeByHand(withEmailDidNotGo(rows, marks.emailDidNotGo), marks.linkMadeByHand), more: rows.length >= limit }
}

/**
 * Whether the papers' table answers `email_failed_at`. It is asked until the database says it has no such column: a
 * database behind `20261130035956_paper_email_did_not_go.sql`. From then on this page does not ask again.
 */
let papersAnswerEmailFailed = true

/** For tests: ask the papers' table for the mark again. */
export function forgetPapersEmailFailed(): void {
  papersAnswerEmailFailed = true
}

/** What the papers' own table says of how each waiting paper went out. */
export type PaperSendMarks = { emailDidNotGo: Set<string>; linkMadeByHand: Set<string> }

const NO_MARKS = (): PaperSendMarks => ({ emailDidNotGo: new Set(), linkMadeByHand: new Set() })

/**
 * The marks of the papers among `paperIds`: whose *Please sign* email did not go, and whose working link was made by
 * hand with nothing emailed (finding 692; the row keeps `link_made_at` then, and a later email clears it). The view
 * carries neither, so they are read from the papers' own table, under that table's row security, in one ask, for the
 * page's waiting papers alone. A read that fails answers none: the list never fails for it, and its lines then read
 * as they did before the marks.
 */
export async function readPaperSendMarks(paperIds: ReadonlyArray<string>): Promise<PaperSendMarks> {
  if (paperIds.length === 0 || !papersAnswerEmailFailed) return NO_MARKS()
  try {
    const { data, error } = await db.from('person_contract_documents').select('id, email_failed_at, link_made_at').in('id', [...paperIds]).eq('status', 'sent').or('email_failed_at.not.is.null,link_made_at.not.is.null')
    if (error) {
      // No such column: the database is behind the migration. Any other refusal is tried again on the next read.
      if ((error as { code?: string }).code === '42703') papersAnswerEmailFailed = false
      return NO_MARKS()
    }
    const marks = NO_MARKS()
    for (const r of (data ?? []) as Array<{ id: string; email_failed_at?: string | null; link_made_at?: string | null }>) {
      if (r.email_failed_at) marks.emailDidNotGo.add(r.id)
      if (r.link_made_at) marks.linkMadeByHand.add(r.id)
    }
    return marks
  } catch {
    return NO_MARKS()
  }
}

/** The papers among `paperIds` whose *Please sign* email did not go: one of the two marks above. */
export async function readPapersWhoseEmailDidNotGo(paperIds: ReadonlyArray<string>): Promise<Set<string>> {
  return (await readPaperSendMarks(paperIds)).emailDidNotGo
}

/** How many agreements wait on a signature under a kind chip, for the chip's count; null when it cannot be read. */
export async function countAgreementsWaiting(kind: KindPick, reader?: AgreementsReader): Promise<number | null> {
  return countAgreementsInState('waiting', kind, reader)
}

/**
 * The same count for a page that must say when it could not be read (finding 886, the Console's line): it throws with
 * the database's own reason, so a lost signal offers Retry there and a refusal does not.
 */
export async function countAgreementsWaitingOrThrow(kind: KindPick, reader?: AgreementsReader): Promise<number> {
  return countAgreementsInStateOrThrow('waiting', kind, reader)
}

/** How many papers were made and never sent under a kind chip, for the **Not sent** chip; null when it cannot be read. */
export async function countAgreementsNotSent(kind: KindPick, reader?: AgreementsReader): Promise<number | null> {
  return countAgreementsInState('not_sent', kind, reader)
}

/** How long the papers waiting under a kind chip have waited: the day the oldest went out, and how many went out at `quietAtIso` or before. */
export type AgreementsWaitingAge = { oldestDay: string | null; quiet: number | null }

/**
 * The age of what **Waiting on a signature** counts under a kind chip (finding 886): the Console's line reads the chip's
 * own count, and this says how old the oldest is. A waiting line's moment is the moment it was sent. Either half that
 * cannot be read answers null, and the count stands without it.
 */
export async function readAgreementsWaitingAge(kind: KindPick, quietAtIso: string, reader?: AgreementsReader): Promise<AgreementsWaitingAge> {
  const kinds = kindsOfPick(kind, reader)
  const out: AgreementsWaitingAge = { oldestDay: null, quiet: null }
  try {
    let oldest = db.from(AGREEMENTS_VIEW).select('at_day').eq('state', 'waiting')
    if (kinds) oldest = oldest.in('kind', kinds)
    const { data, error } = await oldest.order('at', { ascending: true }).limit(1)
    if (!error) out.oldestDay = ((data ?? []) as Array<{ at_day?: string | null }>)[0]?.at_day ?? null
  } catch {
    // The count stands without the day.
  }
  try {
    let quiet = db.from(AGREEMENTS_VIEW).select('id', { count: 'exact', head: true }).eq('state', 'waiting').lte('at', quietAtIso)
    if (kinds) quiet = quiet.in('kind', kinds)
    const { count, error } = await quiet
    if (!error) out.quiet = count ?? 0
  } catch {
    // The count stands without it.
  }
  return out
}

async function countAgreementsInState(state: AgreementState, kind: KindPick, reader?: AgreementsReader): Promise<number | null> {
  try {
    return await countAgreementsInStateOrThrow(state, kind, reader)
  } catch {
    return null
  }
}

async function countAgreementsInStateOrThrow(state: AgreementState, kind: KindPick, reader?: AgreementsReader): Promise<number> {
  let q = db.from(AGREEMENTS_VIEW).select('id', { count: 'exact', head: true }).eq('state', state)
  const kinds = kindsOfPick(kind, reader)
  if (kinds) q = q.in('kind', kinds)
  const { count, error } = await q
  if (error) throw error
  return count ?? 0
}
