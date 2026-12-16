/**
 * Documents → Agreements (punch list #376): the rules that turn any kind of agreement into one line of one list.
 *
 * The app makes agreements in several places: a job's contract, a warranty in place of one, a GC's own paper, a signed
 * paper the office filed, a person's agreement (staff, a sub, a partner), a sub work order, and in GC mode our contract
 * with the owner, a trade's statement of work and a trade company's agreement. Each keeps its own table,
 * its own window and its own words for where it stands. This kernel reads one row shape, the `agreements_on_file` view's
 * (one branch per table, `security_invoker`, so each table's own row security decides what a reader sees), and answers
 * what a line says: its tag, its name, who it is with, the job, its state in that kind's own words, and its day. The
 * state's words come from the kernels that already hold them (`jobContractChips`, `theirPaperLine`,
 * `workOrderChipLabel`), so a line and the window it opens never disagree.
 *
 * Pure: no React, no supabase. The read is `agreementsLedgerIo.ts`; the tab is `DocumentsAgreementsTab.tsx`.
 */
import { formatWorkDateYmdFriendly, formatWorkDateYmdMonthDayShort } from '../../utils/dateUtils'
import { emptyWords, type EmptyWords } from '../emptyWords'
import { pluralNoun } from '../batchWords'
import { effectiveJobLedgerNumber } from '../ledgerDisplayPrefixes'
import { isGoogleDocsUrl } from '../jobs/jobContractDocument'
import { jobContractChips } from '../jobs/jobContractLifecycle'
import { theirPaperFromRow, theirPaperLine } from '../jobs/theirPaper'
import { buildJobWorkOrderCoverage, workOrderChipLabel } from '../subWorkOrders/workOrderCoverage'
import { weekdayDate } from '../gc/words'
import { isPartyAgreementKind, paperPartyKind, paperSignerFromFacts, paperSignerLine, partyAgreementTag, partyNeedsAList, signingForBeside } from '../contracts/paperParty'
import { partyPaperKindWords } from '../contracts/partyPapers'
import { paperSiteNote, type DevelopmentNames } from '../addresses/paperSite'
import { val } from '../valuesInPlace'

/** The kinds the view answers. A kind the kernel does not know still draws, as a plain agreement. */
export type AgreementKind =
  | 'job_contract'
  | 'job_warranty'
  | 'their_paper'
  | 'person_agreement'
  | 'partner_agreement'
  | 'work_order'
  | 'owner_contract'
  | 'sow'
  | 'company_agreement'
  // An outside party's paper (punch list #403), by what the party's contact points at.
  | 'customer_agreement'
  | 'supply_house_agreement'
  | 'trade_agreement'
  | 'outside_agreement'

/**
 * Where an agreement stands, the same for every kind: out to be signed, signed, or over. Since punch list #403's first
 * decision an outside party's paper has a fourth: `not_sent`, made and never sent. No other kind is listed before it is
 * sent, so no other kind reads it.
 */
export type AgreementState = 'waiting' | 'signed' | 'ended' | 'not_sent'

/** One row of `agreements_on_file`. `facts` holds the columns of the kind's own table that its words are made from. */
export interface AgreementRow {
  /** `<kind>:<source_id>`: one per line, and the second sort key. */
  id: string
  kind: string
  source_id: string
  state: string
  /** The template's, the document's or the paper's own name, or the work order's number; '' when it has none. */
  paper_name: string
  /** Who it is with: the customer, the GC, the person, the sub. */
  with_name: string
  job_id: string | null
  job_hcp_number: string | null
  job_click_number: string | null
  /** The job's name. A GC project's paper has no job: its project's name rides here, with `job_id` and the numbers null. */
  job_name: string | null
  job_address: string | null
  /** A signed paper filed over several jobs is one line: how many jobs it covers beyond the one named. */
  more_jobs: number
  person_id: string | null
  /** `people.kind` of a person's agreement: `sub` reads Sub, anything else Staff. */
  person_kind: string | null
  /** The moment the line sorts on. */
  at: string
  /** The day the line shows, in the company's calendar: the signed day, the sent day, or the day it ended. */
  at_day: string | null
  facts: Record<string, unknown> | null
  /** The site a person's or a party's paper names (punch list #439): an address under its cleaned key, or a development. Null on every other line. */
  site_development_id?: string | null
  site_address_key?: string | null
  site_address?: string | null
  /**
   * True when the paper prints its site's address, so its signer reads it before signing (part 3e). Absent from a view
   * older than `20261127050501_agreements_on_file_site_print.sql`, and null on a line that is no such paper.
   */
  site_prints_address?: boolean | null
}

/** The columns the list read before the view answered whether a paper prints its address: what an older view is asked. */
export const AGREEMENTS_SELECT_BEFORE_PRINT =
  'id, kind, source_id, state, paper_name, with_name, job_id, job_hcp_number, job_click_number, job_name, job_address, more_jobs, person_id, person_kind, at, at_day, facts, site_development_id, site_address_key, site_address'

export const AGREEMENTS_SELECT = `${AGREEMENTS_SELECT_BEFORE_PRINT}, site_prints_address`

/**
 * True when a read was refused because the view has no `site_prints_address` yet: the database is behind
 * `20261127050501_agreements_on_file_site_print.sql`. The list then reads its lines without the column and says
 * nothing about a print. Any other refusal is a real one.
 */
export function agreementsViewLacksPrint(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const e = error as { code?: unknown; message?: unknown }
  return e.code === '42703' && typeof e.message === 'string' && e.message.includes('site_prints_address')
}

/** Rows read per step; Show more reads the next step. */
export const AGREEMENTS_PAGE = 100

/**
 * Who acts on the tab: the four roles the tables' own policies let write a paper. They send one, send one again, open
 * the Contract library and press a line to open its window.
 */
export function canActOnAgreements(role: string | null | undefined): boolean {
  return role === 'dev' || role === 'master_technician' || role === 'assistant' || role === 'controller'
}

/**
 * Who has the tab: the four roles, and since punch list #403's call 8 an estimator, who reads it and acts on nothing.
 * The list is whatever each table's own row security answers the reader.
 */
export function canSeeAgreements(role: string | null | undefined): boolean {
  return canActOnAgreements(role) || role === 'estimator'
}

/** How a reader holds the tab: the office acts on it, and an estimator reads it. */
export type AgreementsReader = 'office' | 'estimator'

/** The reader a role is. Every role but the estimator reads as the office, which is how the tab was built. */
export function agreementsReader(role: string | null | undefined): AgreementsReader {
  return role === 'estimator' ? 'estimator' : 'office'
}

// ── The chips ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export type AgreementGroup = 'jobs' | 'warranty' | 'people' | 'outside' | 'partners' | 'orders' | 'gc'
export type KindPick = 'all' | AgreementGroup
export type StatePick = 'live' | AgreementState
/** What a read asks for: a state chip's pick, or `any` under the Search tab, where a voided paper must be findable too. */
export type StateAsk = StatePick | 'any'

/** Which kinds each chip asks the database for. */
export const AGREEMENT_GROUP_KINDS: Readonly<Record<AgreementGroup, ReadonlyArray<AgreementKind>>> = {
  jobs: ['job_contract', 'their_paper'],
  warranty: ['job_warranty'],
  // A trade company sits with the subs, where the office looks for one (punch list #403): a trade party's paper, and
  // since step 6 the company's own paper too, which People → Contracts shows under the company's row.
  people: ['person_agreement', 'trade_agreement', 'company_agreement'],
  outside: ['customer_agreement', 'supply_house_agreement', 'outside_agreement'],
  partners: ['partner_agreement'],
  orders: ['work_order'],
  gc: ['owner_contract', 'sow'],
}

export const AGREEMENT_KIND_CHIPS: ReadonlyArray<{ key: KindPick; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'jobs', label: 'Job contracts' },
  { key: 'warranty', label: 'Warranties' },
  { key: 'people', label: 'Staff and subs' },
  // A customer, a supply house or someone on no list (punch list #403). The tag on each line says which.
  { key: 'outside', label: 'Outside companies' },
  { key: 'partners', label: 'Partners' },
  { key: 'orders', label: 'Work orders' },
  // GC mode's papers. The chip shows to everyone with the tab; the rows are each table's own to open, so an assistant
  // sees none of the owner contracts or statements of work. A trade company's own paper sits under Staff and subs.
  { key: 'gc', label: 'GC projects' },
]

/** The tab opens on `live`: sent and signed, so a voided paper stays out of the way until its chip is pressed. */
export const AGREEMENT_STATE_CHIPS: ReadonlyArray<{ key: StatePick; label: string }> = [
  { key: 'live', label: 'Sent and signed' },
  { key: 'waiting', label: 'Waiting on a signature' },
  { key: 'signed', label: 'Signed' },
  // An outside party's paper that was made and never sent (punch list #403). Drawn only while one exists.
  { key: 'not_sent', label: 'Not sent' },
  { key: 'ended', label: 'Voided or ended' },
]

/**
 * The state chips a reader is drawn. **Not sent** shows only while a paper is not sent, or while it is the chip picked:
 * most days nothing is made and left unsent, and a chip that always opens an empty list is noise. `notSent` is the
 * count under the kind picked, or null when it could not be read, which hides the chip as none does.
 */
export function agreementStateChips(notSent: number | null, picked: StatePick): ReadonlyArray<{ key: StatePick; label: string }> {
  return AGREEMENT_STATE_CHIPS.filter((c) => c.key !== 'not_sent' || picked === 'not_sent' || (notSent != null && notSent > 0))
}

/**
 * The chips an estimator has (punch list #403, call 8): the kinds their role reads and no other. An outside company is
 * a customer, a supply house or a trade company, so a trade company's agreement sits under **Outside companies** for
 * them, where the office finds it under **Staff and subs**. A party on no list is closed to them.
 */
export const ESTIMATOR_GROUP_KINDS: Readonly<Partial<Record<AgreementGroup, ReadonlyArray<AgreementKind>>>> = {
  outside: ['customer_agreement', 'supply_house_agreement', 'trade_agreement', 'company_agreement'],
  orders: ['work_order'],
}

/** The kind chips a reader is drawn: all of them for the office, and for an estimator only the kinds they read. */
export function agreementKindChips(reader: AgreementsReader = 'office'): ReadonlyArray<{ key: KindPick; label: string }> {
  if (reader === 'office') return AGREEMENT_KIND_CHIPS
  return AGREEMENT_KIND_CHIPS.filter((c) => c.key === 'all' || ESTIMATOR_GROUP_KINDS[c.key] != null)
}

/** The kinds a kind chip asks for, or null for every kind. A chip a reader does not have asks for no kind at all. */
export function kindsOfPick(pick: KindPick, reader: AgreementsReader = 'office'): ReadonlyArray<string> | null {
  if (pick === 'all') return null
  return reader === 'office' ? AGREEMENT_GROUP_KINDS[pick] : (ESTIMATOR_GROUP_KINDS[pick] ?? [])
}

// ── The chips a link picks (finding 886) ──────────────────────────────────────────────────────────────────────────────

/** A link opens the tab on a pair of chips: `/documents?tab=agreements&kind=jobs&state=waiting`. */
export const AGREEMENTS_KIND_PARAM = 'kind'
export const AGREEMENTS_STATE_PARAM = 'state'

export type AgreementsPick = { kind: KindPick; state: StatePick }

/** The tab's address opened on a pair of chips, for a line on another page that counts what those chips count. */
export function agreementsPickHref(pick: AgreementsPick): string {
  return `/documents?tab=agreements&${AGREEMENTS_KIND_PARAM}=${pick.kind}&${AGREEMENTS_STATE_PARAM}=${pick.state}`
}

/**
 * The chips an address picks, or null when it names neither. A word that is no chip, or a kind the reader has no chip
 * for, reads as the tab's own pick for that row: **All**, and **Sent and signed**.
 */
export function agreementsPickFromSearch(search: string, reader: AgreementsReader = 'office'): AgreementsPick | null {
  const params = new URLSearchParams(search)
  const kindAsked = params.get(AGREEMENTS_KIND_PARAM)
  const stateAsked = params.get(AGREEMENTS_STATE_PARAM)
  if (kindAsked == null && stateAsked == null) return null
  const kind = agreementKindChips(reader).find((c) => c.key === kindAsked)?.key ?? 'all'
  const state = AGREEMENT_STATE_CHIPS.find((c) => c.key === stateAsked)?.key ?? 'live'
  return { kind, state }
}

/** The states a read asks for, or null for every state. */
export function statesOfPick(pick: StateAsk): ReadonlyArray<AgreementState> | null {
  if (pick === 'any') return null
  return pick === 'live' ? ['waiting', 'signed'] : [pick]
}

/** The group a row's tag is coloured by; an unknown kind sits with the job contracts. */
export function agreementGroup(kind: string): AgreementGroup {
  for (const [group, kinds] of Object.entries(AGREEMENT_GROUP_KINDS) as Array<[AgreementGroup, ReadonlyArray<string>]>) {
    if (kinds.includes(kind)) return group
  }
  return 'jobs'
}

/** A tag's pair per group, theme tokens only, the way Sent copies colours its kinds. */
export const AGREEMENT_GROUP_COLORS: Readonly<Record<AgreementGroup, { background: string; color: string }>> = {
  jobs: { background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)' },
  warranty: { background: 'var(--bg-green-tint)', color: 'var(--text-green-800)' },
  people: { background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' },
  outside: { background: 'var(--bg-teal-tint)', color: 'var(--text-teal-700)' },
  partners: { background: 'var(--bg-violet-tint)', color: 'var(--text-violet-700)' },
  orders: { background: 'var(--bg-muted)', color: 'var(--text-muted)' },
  gc: { background: 'var(--bg-subtle)', color: 'var(--text-700)' },
}

/** A state chip's pair per tone: the contract chips' own colours (`jobContractChipColors`). */
export const AGREEMENT_STATE_COLORS: Readonly<Record<AgreementState, { background: string; color: string }>> = {
  waiting: { background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)' },
  signed: { background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' },
  ended: { background: 'var(--bg-red-100)', color: 'var(--text-red-700)' },
  // The quiet pair the party's own page gives *not sent* (`PARTY_PAPER_TONE_COLORS.unsent`).
  not_sent: { background: 'var(--bg-muted)', color: 'var(--text-muted)' },
}

/** *Waiting on a signature · 3*: the chip carries the count when something waits, and the words alone when nothing does. */
export function waitingChipLabel(label: string, waiting: number | null): string {
  return waiting != null && waiting > 0 ? `${label} · ${waiting}` : label
}

// ── The find box ──────────────────────────────────────────────────────────────────────────────────────────────────────

export interface AgreementsQuery {
  kind: KindPick
  state: StateAsk
  typed: string
  limit: number
  /** Whose chips these are. Left out, the office's. */
  reader?: AgreementsReader
  /** Only the papers that name this site (punch list #439). Left out or null, every line. */
  site?: AgreementsSiteAsk | null
}

/**
 * A site as the list asks for it: its address's cleaned key and every key the answers kept make the same place. With
 * `developmentId`, the papers that name the address's development are asked for too: a paper sent from a development's
 * page names the development alone, and it covers every address in it.
 */
export type AgreementsSiteAsk = {
  keys: ReadonlyArray<string>
  developmentId?: string | null
  /**
   * The jobs at the site (punch list #456, Documents → Find by address…). A job's own contract, warranty and work
   * order name no site: they carry their job, so an ask for everything at an address names its jobs too.
   */
  jobIds?: ReadonlyArray<string>
}

/** The most keys one ask carries, so a long chain of answers stays one request. */
export const AGREEMENTS_SITE_KEYS_MAX = 40

/** A site picked in **Find by site…**, as the tab holds it. */
export type AgreementsSitePick = { address: string; keys: string[]; development: { id: string; name: string } | null }

/** Where the tab keeps the picked site, in the tab's own storage. */
export const AGREEMENTS_SITE_KEPT_KEY = 'pipetooling-draft:agreements-site:pick'

/**
 * The picked site as the tab keeps it for a page opened again (card #439's question of run 24): the red line's
 * **Retry** opens the page again, and the pick once went with it. It is kept in the tab alone, never in the page's
 * address, since a site's address may be under a secrecy paper and an address in a link travels. Anything that is not
 * a whole pick reads as none.
 */
export function agreementsKeptSite(raw: unknown): AgreementsSitePick | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as { address?: unknown; keys?: unknown; development?: unknown }
  if (typeof o.address !== 'string' || !o.address.trim()) return null
  if (!Array.isArray(o.keys) || o.keys.length === 0 || !o.keys.every((k) => typeof k === 'string' && k !== '')) return null
  const d = o.development as { id?: unknown; name?: unknown } | null | undefined
  const development = d && typeof d === 'object' && typeof d.id === 'string' && typeof d.name === 'string' ? { id: d.id, name: d.name } : null
  return { address: o.address, keys: (o.keys as string[]).slice(0, AGREEMENTS_SITE_KEYS_MAX), development }
}
/** The most jobs one ask carries. */
export const AGREEMENTS_SITE_JOBS_MAX = 60

/** The jobs an ask names, as the database is asked for them: real ids in lower case, each once, cut at the most one ask carries. */
export function agreementsSiteJobs(site: AgreementsSiteAsk | null | undefined): string[] {
  return [...new Set((site?.jobIds ?? []).map((id) => id.trim().toLowerCase()).filter((id) => SITE_UUID_RE.test(id)))].slice(0, AGREEMENTS_SITE_JOBS_MAX)
}

/** True when the list is asked for one site's papers. */
export function agreementsSiteAsked(site: AgreementsSiteAsk | null | undefined): boolean {
  return (site?.keys.length ?? 0) > 0 || agreementsSiteDevelopment(site) != null || agreementsSiteJobs(site).length > 0
}

/** The words of the site's press and its line on the tab. */
export const AGREEMENTS_SITE_WORDS = {
  find: 'Find by site…',
  /** Under the press's name where the press is an icon (v2.9296): what tells it from **Find by address…** beside it. */
  hint: 'The papers for one site and its development.',
  clear: 'Clear the site',
  lead: 'Pick an address. The list then shows the papers that name it, and the papers for its development.',
  every: 'Every site',
  everyHint: 'The list goes back to every paper.',
} as const

/**
 * The line over the list once a site is picked: `Papers for the site at 118 Old Quarry Trl, Sampleton, TX.` For an
 * address in a development it names the development too, since that development's papers are in the list:
 * `Papers for the site at 118 Old Quarry Trl, Sampleton, TX, and for its development Old Quarry Ranch.`
 */
export function agreementsSiteSentence(address: string, developmentName?: string | null): string {
  const development = (developmentName ?? '').trim()
  return `Papers for the site at ${val('address', address.trim())}${development ? `, and for its development ${val('development', development)}` : ''}.`
}

const SITE_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The development an ask names, as the database is asked for it: a real id in lower case, or null. */
export function agreementsSiteDevelopment(site: AgreementsSiteAsk | null | undefined): string | null {
  const id = (site?.developmentId ?? '').trim()
  return SITE_UUID_RE.test(id) ? id.toLowerCase() : null
}

/**
 * One site's papers as one `or` filter, for an address in a development: the lines that name one of the address's
 * keys, or the development, or are the papers of one of the site's jobs. Null when the ask names no development and
 * no job, and the keys alone are asked for. A key is the
 * cleaned form, letters, digits and spaces; each is quoted, with a quote or a backslash escaped, so no key can end
 * the list early.
 */
export function agreementsSiteOrFilter(site: AgreementsSiteAsk | null | undefined): string | null {
  const development = agreementsSiteDevelopment(site)
  const jobs = agreementsSiteJobs(site)
  if (!development && jobs.length === 0) return null
  const keys = (site?.keys ?? []).slice(0, AGREEMENTS_SITE_KEYS_MAX).map((k) => `"${k.replace(/[\\"]/g, '\\$&')}"`)
  // Each part is one way a line is at the site: its paper names the address, or the development, or it is a job's own paper.
  const parts = [keys.length > 0 ? `site_address_key.in.(${keys.join(',')})` : '', development ? `site_development_id.eq.${development}` : '', jobs.length > 0 ? `job_id.in.(${jobs.join(',')})` : '']
  return parts.filter(Boolean).join(',')
}

/**
 * A line's own site, when its paper names one: `for the site at 118 Old Quarry Trl, Sampleton, TX`, and
 * `, printed on the paper` after it when the signer reads the address. A paper that names a development says
 * `for the site Old Quarry Ranch`, once the page has read the development's name. '' when it names none.
 */
export function agreementSiteWords(row: Pick<AgreementRow, 'site_address' | 'site_prints_address' | 'site_development_id'>, developments?: DevelopmentNames): string {
  return paperSiteNote(row, developments)
}

/**
 * What was typed, as the words the database must each find in a row's `find_text`: lower case, letters, digits and a
 * few marks only, five words at most. Fewer than two characters asks nothing.
 */
export function agreementFindWords(typed: string): string[] {
  const q = typed
    .toLowerCase()
    .replace(/[^a-z0-9 @._#'&-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
  if (q.length < 2) return []
  return q.split(' ').filter(Boolean).slice(0, 5)
}

/** Whether a chip or the box narrows the list, for the empty state's words. The default state chip does not. */
export function agreementsNarrowed(q: Pick<AgreementsQuery, 'kind' | 'state' | 'typed' | 'site'>): boolean {
  return q.kind !== 'all' || q.state !== 'live' || agreementFindWords(q.typed).length > 0 || agreementsSiteAsked(q.site)
}

/** A site is picked and nothing else narrows the list: no search, every kind, the live state. */
export function agreementsSiteAlone(q: Pick<AgreementsQuery, 'kind' | 'state' | 'typed' | 'site'>): boolean {
  return agreementsSiteAsked(q.site) && q.kind === 'all' && q.state === 'live' && agreementFindWords(q.typed).length === 0
}

/** The empty list's words for a site with no paper, and its press: the same words as the press beside the site's line. */
export const AGREEMENTS_SITE_EMPTY_MAIN = 'No paper is on file for this site.'
export const AGREEMENTS_SITE_EMPTY_NEXT = 'Clear the site'

/** Where the empty list's press goes: the Pipeline, where a contract is sent to sign. */
export const AGREEMENTS_EMPTY_PAGE = { label: 'Pipeline', to: '/jobs?tab=stages', tail: 'is where a contract is sent to sign.' } as const

/** What an estimator's empty list says after its first sentence: the office sends, and they read. */
export const AGREEMENTS_READER_EMPTY_TAIL = 'The office sends a paper to an outside company from this tab.'

/**
 * What an estimator's list says at its foot (punch list #403, the owner's second decision). A signed line's name is a
 * press that opens its record, and a paper that waits has none. A training account reads the lines and opens nothing.
 */
export const AGREEMENTS_READER_DOORS = 'Press a signed paper’s name to open its record. A paper that is not signed yet has nothing to open.'
export const AGREEMENTS_TRAINING_DOORS = 'This list is for reading. A training account opens no signed paper.'

/** The foot of an estimator's list: `opensRecords` is `canOpenSignedRecord` for the reader. */
export function agreementsReaderDoorsWords(opensRecords: boolean): string {
  return opensRecords ? AGREEMENTS_READER_DOORS : AGREEMENTS_TRAINING_DOORS
}

/**
 * The empty list's words: nothing matches the search (*Clear the search*), nothing matches the chips (*Clear the
 * filters*), a site alone holds no paper (*Clear the site*), or nothing is on file at all, which names the page that fills it. The tab adds the press.
 */
export function agreementsEmptyWords(q: Pick<AgreementsQuery, 'kind' | 'state' | 'typed' | 'site'>, reader: AgreementsReader = 'office'): EmptyWords {
  if (!agreementsNarrowed(q)) {
    const office = emptyWords({ kind: 'data', noun: 'agreements', page: { label: AGREEMENTS_EMPTY_PAGE.label, tail: AGREEMENTS_EMPTY_PAGE.tail } })
    // An estimator sends nothing, so their empty list names who does and offers no press.
    return reader === 'office' ? office : { main: office.main, next: '', tail: AGREEMENTS_READER_EMPTY_TAIL }
  }
  // A site picked and nothing else: no filter was set by hand, so the words name the site and the press that undoes
  // the pick (card #439's question of run 24). With a search or a chip beside it, the filters' words stand.
  if (agreementsSiteAlone(q)) return { main: AGREEMENTS_SITE_EMPTY_MAIN, next: AGREEMENTS_SITE_EMPTY_NEXT, tail: '' }
  const query = agreementFindWords(q.typed).length > 0 ? q.typed.trim() : ''
  return emptyWords({ kind: 'filter', noun: 'agreements', query })
}

/** *1 agreement*, *13 agreements*. */
export function agreementCountWords(n: number): string {
  return `${n} ${pluralNoun('agreement', n)}`
}

// ── A line ────────────────────────────────────────────────────────────────────────────────────────────────────────────

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

function fact(row: Pick<AgreementRow, 'facts'>, key: string): unknown {
  return row.facts && typeof row.facts === 'object' ? row.facts[key] : undefined
}

function stateOf(row: Pick<AgreementRow, 'state'>): AgreementState {
  return row.state === 'waiting' || row.state === 'signed' || row.state === 'not_sent' ? row.state : 'ended'
}

/**
 * The tag on a line: the exact kind in a word or two, in its group's colours. A party on no list is `plain`: its tag is
 * an outline, since it belongs to no group yet.
 */
export function agreementTag(row: Pick<AgreementRow, 'kind' | 'person_kind'> & Partial<Pick<AgreementRow, 'facts'>>): { words: string; group: AgreementGroup; plain?: boolean } {
  const group = agreementGroup(row.kind)
  if (isPartyAgreementKind(row.kind)) {
    const partyKind = row.facts ? fact(row as Pick<AgreementRow, 'facts'>, 'party_kind') : undefined
    const words = partyAgreementTag(row.kind, partyKind)
    return row.kind === 'outside_agreement' ? { words, group, plain: true } : { words, group }
  }
  switch (row.kind) {
    case 'job_contract':
      return { words: 'Contract', group }
    case 'job_warranty':
      return { words: 'Warranty', group }
    case 'their_paper':
      return { words: 'Their paper', group }
    case 'person_agreement':
      return { words: row.person_kind === 'sub' ? 'Sub' : 'Staff', group }
    case 'partner_agreement':
      return { words: 'Partner', group }
    case 'work_order':
      return { words: 'Work order', group }
    case 'owner_contract':
      return { words: 'Owner contract', group }
    case 'sow':
      return { words: 'Statement of work', group }
    case 'company_agreement':
      return { words: 'Trade company', group }
    default:
      return { words: 'Agreement', group }
  }
}

/** Whether a job contract row is a signed paper the office filed, not one signed through the link. */
function filedPaper(row: Pick<AgreementRow, 'kind' | 'facts'>): boolean {
  return row.kind !== 'their_paper' && (fact(row, 'signer_mode') === 'paper' || fact(row, 'co_signer_mode') === 'paper')
}

/**
 * The name a line is pressed by: the paper's own name when it has one. A filed paper with no name reads *Signed paper ·
 * Google Doc*, *· scan* or alone, as the Customer page's Agreements card names it; anything else falls back to its kind.
 */
export function agreementName(row: Pick<AgreementRow, 'kind' | 'paper_name' | 'facts'>): string {
  const name = str(row.paper_name)
  if (name) return name
  if (filedPaper(row)) {
    const url = str(fact(row, 'signed_document_url'))
    if (url) return isGoogleDocsUrl(url) ? 'Signed paper · Google Doc' : 'Signed paper · link'
    return fact(row, 'has_upload') === true ? 'Signed paper · scan' : 'Signed paper'
  }
  switch (row.kind) {
    case 'job_contract':
      return 'Contract'
    case 'job_warranty':
      return 'Warranty'
    case 'their_paper':
      return 'Their paper'
    case 'work_order':
      return 'Work order'
    case 'owner_contract':
      return 'Our contract with the owner'
    case 'sow':
      return 'Statement of work'
    default:
      return 'Agreement'
  }
}

/**
 * Who signs, after the party on a line: *Lena Park signs, Branch manager*, then *signed by Dana Ruiz, Project manager*.
 * '' when the paper kept no signer, and when the signer is the party named beside it with no title to add: a person's
 * own paper does not say their name twice. '' for every kind but a person's, a trade company's and a party's paper.
 */
export function agreementSignerWords(row: Pick<AgreementRow, 'kind' | 'state' | 'with_name' | 'facts'>): string {
  // A person's paper, a trade company's and an outside party's keep a signer. A job's contract, a work order and GC
  // mode's papers say who signed in their own windows, and their lines are left as they were.
  if (row.kind !== 'person_agreement' && row.kind !== 'partner_agreement' && row.kind !== 'company_agreement' && !isPartyAgreementKind(row.kind)) return ''
  const signer = paperSignerFromFacts(row.facts)
  const signed = str(fact(row, 'status')) === 'signed'
  const name = (signed ? (signer.printedName ?? signer.name) : signer.name) ?? ''
  if (!name) return ''
  if (!signer.title && name.toLowerCase() === str(row.with_name).toLowerCase()) return ''
  return paperSignerLine(signer, signed)
}

/**
 * *signing for Haddad Engineering*, after who signs on a line: the business the paper itself names, said when it is not
 * the party named beside it. Someone typed in for one company and added to a list under another keeps the company
 * their paper says. '' when the paper kept no business, when the line's party is that business, and for every kind
 * that keeps no signer.
 */
export function agreementSigningForWords(row: Pick<AgreementRow, 'kind' | 'with_name' | 'facts'>): string {
  if (row.kind !== 'person_agreement' && row.kind !== 'partner_agreement' && row.kind !== 'company_agreement' && !isPartyAgreementKind(row.kind)) return ''
  const signer = paperSignerFromFacts(row.facts)
  return signingForBeside(signer.signingFor, [row.with_name, signer.name, signer.printedName])
}

/**
 * What kind of paper a party's line is, when it is not an agreement: *W-9*, *Insurance certificate*, *License*. Since
 * punch list #403's first decision the tab lists every paper that is with an outside party, so a line may be a tax
 * form or a certificate, and a second tag says so. '' for an agreement, for a row that says no kind, and for every
 * line that is not a party's: those are agreements, which the tab is named for.
 */
export function agreementPaperKindWords(row: Pick<AgreementRow, 'kind' | 'facts'>): string {
  if (!isPartyAgreementKind(row.kind)) return ''
  const docType = str(fact(row, 'doc_type'))
  if (!docType || docType === 'agreement') return ''
  return partyPaperKindWords(docType)
}

/** Whether a line carries **Add to a list**: an outside party's paper whose party has no record yet, signed or not. */
export function agreementNeedsAList(row: Pick<AgreementRow, 'kind' | 'facts'>): boolean {
  return isPartyAgreementKind(row.kind) && partyNeedsAList(paperPartyKind(fact(row, 'party_kind')))
}

/** The job a line names: *J2418 · Pierce kitchen repipe*, the number alone, the name alone, or null with no job. */
export function agreementJobTitle(row: Pick<AgreementRow, 'job_id' | 'job_hcp_number' | 'job_click_number' | 'job_name'>): string | null {
  const num = effectiveJobLedgerNumber(row.job_hcp_number, row.job_click_number)
  const name = str(row.job_name)
  if (!num && !name) return null
  if (!num) return name
  return name ? `J${num} · ${name}` : `J${num}`
}

/** What follows the job on the sub line: *and 2 more jobs* for a paper over several, else the job's address. */
export function agreementJobTail(row: Pick<AgreementRow, 'more_jobs' | 'job_address'>): string {
  const more = Number(row.more_jobs) || 0
  if (more > 0) return `and ${more} more ${pluralNoun('job', more)}`
  return str(row.job_address)
}

/**
 * The state chip: the tone every kind shares and the words that kind's own window uses. `todayYmd` is the company's
 * day, for a work order's offer that ran out.
 */
export function agreementStateChip(row: Pick<AgreementRow, 'kind' | 'state' | 'facts'>, todayYmd: string): { words: string; tone: AgreementState } {
  const tone = stateOf(row)
  const facts = row.facts ?? {}
  if (row.kind === 'job_contract' || row.kind === 'job_warranty' || row.kind === 'their_paper') {
    const status = str(fact(row, 'status'))
    const voided = fact(row, 'voided_at') != null || status === 'voided'
    if (row.kind === 'their_paper' && !voided) {
      const rec = theirPaperFromRow({ ...(facts as Record<string, never>), id: '', job_id: '', status })
      return { words: theirPaperLine(rec).replace(/^Their paper · /, ''), tone }
    }
    const chip = jobContractChips({
      ...(facts as Record<string, never>),
      status,
      voided_at: (fact(row, 'voided_at') as string | null | undefined) ?? null,
      signer_mode: (fact(row, 'signer_mode') as string | null | undefined) ?? null,
      send_count: Number(fact(row, 'send_count')) || 0,
      view_count: Number(fact(row, 'view_count')) || 0,
      sent_channel: (fact(row, 'sent_channel') as string | null | undefined) ?? null,
    })[0]
    return { words: chip?.label ?? status, tone }
  }
  if (row.kind === 'person_agreement' || row.kind === 'partner_agreement' || row.kind === 'company_agreement' || isPartyAgreementKind(row.kind)) {
    if (fact(row, 'replaced') === true) return { words: 'replaced by a newer one', tone }
    if (tone === 'signed') return { words: 'signed ✓', tone }
    // The party's own page says *not sent* of the same paper (`partyPaperLine`): one word for it on both.
    if (tone === 'not_sent') return { words: 'not sent', tone }
    // Its email did not go, and nobody has opened its link (finding 513): nobody was written to, and the line says so.
    if (emailDidNotGoOnRow(row)) return { words: EMAIL_DID_NOT_GO_WORDS, tone }
    return { words: fact(row, 'signer_last_viewed_at') != null ? 'viewed, not signed' : 'never opened', tone }
  }
  if (row.kind === 'work_order') {
    const status = str(fact(row, 'status'))
    if (status === 'cancelled') return { words: 'Cancelled', tone }
    const coverage = buildJobWorkOrderCoverage(
      [
        {
          id: '',
          status,
          amount: null,
          display_name: '',
          job_id: null,
          labor_job_id: null,
          step_id: null,
          record_id: null,
          offered_at: (fact(row, 'offered_at') as string | null | undefined) ?? null,
          offer_expires_at: (fact(row, 'offer_expires_at') as string | null | undefined) ?? null,
          signed_at: (fact(row, 'signed_at') as string | null | undefined) ?? null,
          accepted_at: (fact(row, 'accepted_at') as string | null | undefined) ?? null,
          declined_at: (fact(row, 'declined_at') as string | null | undefined) ?? null,
          decline_reason: null,
          created_at: '',
        },
      ],
      todayYmd,
    )
    return { words: workOrderChipLabel(coverage), tone }
  }
  if (row.kind === 'owner_contract') {
    // GC mode's own words for our contract with the owner (`gc/customerContract.ts`): late once the sign-by day passed.
    if (tone === 'signed') return { words: 'signed ✓', tone }
    const by = str(fact(row, 'sign_by'))
    return { words: by && by < todayYmd ? `late, asked to sign by ${weekdayDate(by)}` : 'waiting on their signature', tone }
  }
  if (row.kind === 'sow') {
    // A trade's statement of work, as its card says it (`GcTradeSow.tsx`).
    if (tone === 'signed') return { words: 'signed ✓', tone }
    return { words: tone === 'waiting' ? 'waiting on their signature' : 'cancelled', tone }
  }
  return { words: tone === 'waiting' ? 'waiting on a signature' : tone === 'signed' ? 'signed ✓' : tone === 'not_sent' ? 'not sent' : 'ended', tone }
}

// ── A paper whose email did not go (punch list #439, finding 513's row half) ──────────────────────────────────────

/** The fact the list puts on a line whose paper's *Please sign* email did not go. The view does not carry it. */
export const EMAIL_DID_NOT_GO_FACT = 'email_did_not_go'

/** What such a line says in place of *never opened*. With its day it reads *Made Nov 29 · email did not go*. */
export const EMAIL_DID_NOT_GO_WORDS = 'email did not go'

/** The kinds of line whose paper is a row of `person_contract_documents`, where the mark is kept. */
function isPaperRowKind(kind: string): boolean {
  return kind === 'person_agreement' || kind === 'partner_agreement' || kind === 'company_agreement' || isPartyAgreementKind(kind)
}

/**
 * The papers on a page whose mark is worth asking for: the ones that wait on a signature. A signed paper, one never
 * sent and one that ended say nothing of an email.
 */
export function paperIdsToAskOfEmail(rows: ReadonlyArray<Pick<AgreementRow, 'kind' | 'state' | 'source_id' | 'facts'>>): string[] {
  return [...new Set(rows.filter((r) => isPaperRowKind(r.kind) && stateOf(r) === 'waiting' && r.source_id).map((r) => r.source_id))]
}

/** The page's rows with the fact put on each line whose paper's email did not go. The other lines are handed back as they are. */
export function withEmailDidNotGo<T extends Pick<AgreementRow, 'kind' | 'source_id' | 'facts'>>(rows: ReadonlyArray<T>, failedPaperIds: ReadonlySet<string>): T[] {
  if (failedPaperIds.size === 0) return [...rows]
  return rows.map((r) => (isPaperRowKind(r.kind) && failedPaperIds.has(r.source_id) ? { ...r, facts: { ...(r.facts ?? {}), [EMAIL_DID_NOT_GO_FACT]: true } } : r))
}

/**
 * Whether a line says its email did not go: a paper that waits, marked, whose link nobody has opened. Once the signer
 * has opened the link it reached them some other way, and the line says *viewed, not signed* as any other.
 */
export function emailDidNotGoOnRow(row: Pick<AgreementRow, 'kind' | 'state' | 'facts'>): boolean {
  return isPaperRowKind(row.kind) && stateOf(row) === 'waiting' && fact(row, EMAIL_DID_NOT_GO_FACT) === true && fact(row, 'signer_last_viewed_at') == null
}

/**
 * The fact a line carries when its paper's working link was made by hand, with nothing emailed (finding 692): the
 * row keeps `link_made_at` then, and a later email clears it (`paperLinkMaker.ts`). A paper shown as a code from the
 * Send window, one whose link was made on its line, and a walk-up's paper off a signing code all keep it.
 */
export const LINK_MADE_BY_HAND_FACT = 'link_made_by_hand'

/** The page's rows with the fact put on each line whose paper's link was made by hand. */
export function withLinkMadeByHand<T extends Pick<AgreementRow, 'kind' | 'source_id' | 'facts'>>(rows: ReadonlyArray<T>, madeByHandIds: ReadonlySet<string>): T[] {
  if (madeByHandIds.size === 0) return [...rows]
  return rows.map((r) => (isPaperRowKind(r.kind) && madeByHandIds.has(r.source_id) ? { ...r, facts: { ...(r.facts ?? {}), [LINK_MADE_BY_HAND_FACT]: true } } : r))
}

/**
 * True when a waiting paper's day is the day a link was made by hand, with nothing sent to anyone. The line then
 * reads *Made Nov 30*, as a paper whose email did not go reads (finding 692). The day on the line is the day of that
 * link, since each link rewrites the paper's sent time, so *Made* is the true word for it even when an email went on
 * an earlier day.
 */
export function linkMadeByHandOnRow(row: Pick<AgreementRow, 'kind' | 'state' | 'facts'>): boolean {
  return isPaperRowKind(row.kind) && stateOf(row) === 'waiting' && fact(row, LINK_MADE_BY_HAND_FACT) === true
}

/** The verb before the day: what happened on it. */
function dayVerb(row: Pick<AgreementRow, 'kind' | 'state' | 'facts'>): string {
  const tone = stateOf(row)
  if (tone === 'signed') return 'Signed'
  // A paper whose email did not go was made and its link works, and nothing was sent to anyone: *Made Nov 29*.
  if (emailDidNotGoOnRow(row)) return 'Made'
  // A link made by hand, with nothing emailed, is made and not sent: a paper only ever shown as a code read *Sent*.
  if (linkMadeByHandOnRow(row)) return 'Made'
  if (tone === 'waiting') return 'Sent'
  // A paper that was never sent has one day to show: the day it was made.
  if (tone === 'not_sent') return 'Made'
  const status = str(fact(row, 'status'))
  if (row.kind === 'work_order') return status === 'declined' ? 'Declined' : status === 'cancelled' ? 'Cancelled' : 'Expired'
  // A cancelled statement of work keeps no cancel day: the day on its line is the day it was sent.
  if (row.kind === 'sow') return 'Sent'
  if (fact(row, 'replaced') === true) return 'Signed'
  return 'Voided'
}

/** *Signed Nov 14*, *Sent Nov 16*, *Voided Oct 15*, with the year once it is not this one; '' with no day. */
export function agreementDayWords(row: Pick<AgreementRow, 'kind' | 'state' | 'facts' | 'at_day'>, todayYmd: string): string {
  const ymd = str(row.at_day)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ''
  const day = ymd.slice(0, 4) === todayYmd.slice(0, 4) ? formatWorkDateYmdMonthDayShort(ymd) : formatWorkDateYmdFriendly(ymd)
  return `${dayVerb(row)} ${day}`
}

// ── The list ──────────────────────────────────────────────────────────────────────────────────────────────────────────

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const

export interface AgreementMonthGroup<T> {
  /** `YYYY-MM`, or '' for rows with no day. */
  ym: string
  label: string
  rows: T[]
}

/** The rows under one band per month, in the order given (newest first): *November 2026*, then *No date* last if any. */
export function agreementMonthGroups<T extends Pick<AgreementRow, 'at_day'>>(rows: ReadonlyArray<T>): AgreementMonthGroup<T>[] {
  const out: AgreementMonthGroup<T>[] = []
  for (const row of rows) {
    const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(str(row.at_day))
    const month = m ? Number(m[2]) : 0
    const ym = m && month >= 1 && month <= 12 ? `${m[1]}-${m[2]}` : ''
    const last = out[out.length - 1]
    if (last && last.ym === ym) {
      last.rows.push(row)
      continue
    }
    out.push({ ym, label: ym ? `${MONTHS[month - 1]} ${ym.slice(0, 4)}` : 'No date', rows: [row] })
  }
  return out
}

// ── What a press opens ────────────────────────────────────────────────────────────────────────────────────────────────

/** GC mode's page. */
export const AGREEMENTS_GC_PAGE = '/gc'

/** Each kind keeps the window it has: the tab builds no viewer of its own. */
export type AgreementDoor =
  /** The Contract window on that record, or on the job for one that waits; a voided one opens its preview (`agreementOpensContractWindow`). */
  | { kind: 'contract'; jobId: string; recordId: string; signed: boolean }
  /** The signed record window People → Contracts uses. */
  | { kind: 'person-signed'; documentId: string }
  /**
   * People → Contracts on that paper's own row. A person's waiting paper also carries Send again and Copy the signing
   * link on its line here (`agreementsActs.ts`). A trade company's waiting paper lands under its company's row there.
   */
  | { kind: 'people-contracts'; to: string }
  /** GC mode's page, for a paper of a GC project: it has no address of its own to open one project on. */
  | { kind: 'gc'; to: string }
  /** The work order window on that job. */
  | { kind: 'work-order'; jobId: string; commitmentId: string }
  | { kind: 'none' }

/** People → Contracts on one paper: the address `contractsDocLanding` answers (`src/lib/contractsDocLink.ts`). */
export function agreementPeopleContractsPath(documentId: string): string {
  return `/people?tab=contracts&doc=${encodeURIComponent(documentId)}`
}

export function agreementDoor(row: Pick<AgreementRow, 'kind' | 'source_id' | 'state' | 'job_id' | 'facts'>): AgreementDoor {
  if (row.kind === 'job_contract' || row.kind === 'job_warranty' || row.kind === 'their_paper') {
    if (!row.job_id) return { kind: 'none' }
    return { kind: 'contract', jobId: row.job_id, recordId: row.source_id, signed: fact(row, 'signed_at') != null }
  }
  if (row.kind === 'person_agreement' || row.kind === 'partner_agreement') {
    if (str(fact(row, 'status')) === 'signed') return { kind: 'person-signed', documentId: row.source_id }
    return { kind: 'people-contracts', to: agreementPeopleContractsPath(row.source_id) }
  }
  if (row.kind === 'work_order') {
    return row.job_id ? { kind: 'work-order', jobId: row.job_id, commitmentId: row.source_id } : { kind: 'none' }
  }
  if (row.kind === 'company_agreement') {
    if (str(fact(row, 'status')) === 'signed') return { kind: 'person-signed', documentId: row.source_id }
    // A trade company's paper that waits opens People → Contracts on the paper (2026-11-24): a sub's company is a row
    // there with its own papers and its own send, and the line carries nothing that says where it was sent from. The
    // landing (`contractsDocLanding`) opens the paper under its company's row, or says it is kept in GC mode when no one
    // on the roster works at that company. Until then every one of them opened GC mode's page, which shows no paper.
    return { kind: 'people-contracts', to: agreementPeopleContractsPath(row.source_id) }
  }
  // An outside party's paper has no page of its own yet: signed, it opens the signed record; waiting, its acts sit on
  // its line (`agreementsActs.ts`).
  if (isPartyAgreementKind(row.kind)) return str(fact(row, 'status')) === 'signed' ? { kind: 'person-signed', documentId: row.source_id } : { kind: 'none' }
  if (row.kind === 'owner_contract' || row.kind === 'sow') return { kind: 'gc', to: AGREEMENTS_GC_PAGE }
  return { kind: 'none' }
}

/**
 * What a press opens for an estimator, who reads the tab and acts on nothing (punch list #403, the owner's second
 * decision): a signed paper opens the signed record, the one window their role reads whole, and every other line is
 * plain words. A waiting paper, a work order and a GC paper keep no press. `opensRecords` is `canOpenSignedRecord`:
 * a training account opens nothing.
 */
export function agreementReaderDoor(row: Pick<AgreementRow, 'kind' | 'source_id' | 'state' | 'job_id' | 'facts'>, opensRecords: boolean): AgreementDoor {
  if (!opensRecords) return { kind: 'none' }
  const door = agreementDoor(row)
  return door.kind === 'person-signed' ? door : { kind: 'none' }
}
