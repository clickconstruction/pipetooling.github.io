/**
 * The window that shows a signing code (punch list #458, step 6). A Leader presses **Show a signing code** on a job
 * and the code is on the screen: no window of picks stands before it. The paper and the site start on what the app
 * already knows. Under the code a list fills in by itself: each person who scanned it, where their paper stands, and
 * when. This file is what that window works out and says.
 *
 *   - **The site.** From a job it is the job's address, in the columns a sent paper uses, with the print off. A job
 *     with no address has a dead press that says why (`jobCodeSite`).
 *   - **The paper.** The secrecy paper the site already asks, else the one this person last showed, else the only
 *     library paper ticked **Secrecy agreement**. With none of those the window asks once (`codePaperStart`). Any
 *     paper a send can send is offered, a form and a link among them. A paper with nothing to sign and one built
 *     from a job's settings are listed with the reason (`codePaperChoices`). A paper with a blank is offered, and is
 *     held when the code is made if a blank has no value for that site, in the send's own words.
 *   - **The list.** One line a paper, newest first: *Started*, *Reading* or *Signed*, who, their company and the time
 *     (`codeLines`, `codeLineWords`). Who is the name typed on the code's page, with *signed as …* beside it when
 *     the signature's name differs (`codeLineSignedAsWords`).
 *   - **I saw Lena Park sign.** A press on each signed line that has no witness yet, its words carrying the
 *     person's name (finding 785; *I saw them sign* for a line with no name), and under the list
 *     **I saw these N sign**, one press for every such line, once two or more wait (`witnessListPress`).
 *   - **I saw these N sign.** One press for every signed paper on the list that has no witness yet. With one such
 *     paper the press names the person, *I saw Lena Park sign* (`witnessPress`).
 *
 * Pure: no React, no supabase, no clock of its own. The calls are `signingCodeIo.ts` and the window is
 * `components/contracts/SigningCodeWindow.tsx`. The code's own rules are `supabase/functions/_shared/signingCode.ts`.
 */
import { formatDenverTimeOnly } from '../../utils/dateUtils'
import { paperSiteColumns, paperSiteOfEntry, type PaperSite } from '../addresses/paperSite'
import { resolveQuickSendSource } from '../contractsQuickSend'
import { normalizeAddressKey } from '../developments/notInIt'
import type { BookPaperRow } from '../jobs/jobPapers'
import { val } from '../valuesInPlace'
import { isSecrecyPaper } from './secrecyTag'
import { SIGNING_CODE_MINUTES, SIGNING_CODE_PAPER_CAP, SIGNING_CODE_SHORT_PATH, SIGNING_CODE_TOKEN_LENGTH, SIGNING_CODE_WORDS, signingCodeNoWords, signingCodePaperRefusal, signingCodeState, signingCodeTokenOf, type CodeSiteColumns } from '../../../supabase/functions/_shared/signingCode'
import { CODE_TELL_KEYS, CODE_TELL_START, codeTellKey, codeTellPosted, type CodeTell, type CodeTellKey } from '../../../supabase/functions/_shared/signingCodeTell'

export { SIGNING_CODE_MINUTES, SIGNING_CODE_PAPER_CAP }
export type { CodeSiteColumns }

/** The press that opens the window, on a job, on a development and on Agreements. */
export const SHOW_SIGNING_CODE_LABEL = 'Show a signing code'

/** How often the window reads the code and its papers while it shows, in ms: the pace of the Signing link window. */
export const SIGNING_CODE_READ_MS = 4000

/** The window's own words. */
export const SIGNING_CODE_WINDOW_WORDS = {
  title: 'Signing code',
  closeX: 'Close the signing code',
  paper: 'Paper',
  site: 'Site',
  tell: 'Tell me',
  tellLabel: 'how you are told when someone signs',
  tellHint: 'With no device for a push, you get the email instead.',
  tellFailed: 'The app could not keep that pick.',
  noSite: 'No site',
  making: 'Making the code…',
  whichPaper: 'Which paper?',
  whichPaperLead: 'Pick the paper this code asks people to sign.',
  noPaper: 'The Contract library holds no paper a code can carry yet. Add a paper there first.',
  pressLead: 'One code for everyone at the table. Each person scans it, says who they are and signs on their own phone.',
  /**
   * The list with nobody on it. The window learns of a person when they type in, never when they scan: a scan reads
   * the code's page and keeps nothing. So it says *typed in*, which stays true with the page open on a phone (finding
   * 728).
   */
  empty: 'Nobody has typed in yet. Turn the screen to them.',
  /** A signed line's own press (`WITNESS_LINE_LABEL`). */
  witnessLine: 'I saw them sign',
  takeBack: 'Take it back',
  takingBack: 'Taking it back…',
  takeBackWho: 'A dev or the controller can take an unsigned paper back.',
  onThisPhone: 'Sign on this phone',
  onThisComputer: 'Sign on this computer',
  onThisPhoneLead: 'No signal on their phone?',
  end: 'End the code',
  close: 'Close',
  ended: 'This code has ended.',
  endedLead: 'Everyone who typed in keeps their own signing link. Show a new code for anyone else.',
  again: 'Show a new code',
  notLive: 'The list is not reading right now. The code still works.',
  seen: 'You saw them sign.',
} as const

// ── The site ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The window that asks which site a code is for, on a page that holds none: the site picker's words for a code. */
export const CODE_SITE_PICK_WORDS = {
  title: 'Which site is the code for?',
  lead: 'Pick the address the papers name. The signer never reads it.',
  none: 'It is not for a site',
  noneHint: 'The papers name no place.',
} as const

/** Why a job's press is dead. */
export const JOB_CODE_NO_ADDRESS = 'This job has no address yet. Add one, and a code can name its site.'

/**
 * The site a code shown from a job names: the job's address, as a sent paper names it. Null with the reason when the
 * job has no address a paper's row could keep.
 */
export function jobCodeSite(job: { job_address?: string | null }): { site: PaperSite; dead: null } | { site: null; dead: string } {
  const address = (job.job_address ?? '').trim()
  const site = address ? paperSiteOfEntry({ key: normalizeAddressKey(address), address }) : null
  return site ? { site, dead: null } : { site: null, dead: JOB_CODE_NO_ADDRESS }
}

/** The columns a code keeps for a site, or for none. The print is always off: a signer off a code reads no site. */
export function codeSiteColumns(site: PaperSite | null): CodeSiteColumns {
  return paperSiteColumns(site, false)
}

/** The site as the window's line says it: the address, the development's name, or *No site*. */
export function codeSiteLabel(site: PaperSite | null): string {
  if (!site) return SIGNING_CODE_WINDOW_WORDS.noSite
  return site.kind === 'address' ? site.address : site.name
}

// ── The paper ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A library paper as the window offers it. */
export interface CodePaperChoice {
  /** The library row a code is made for: the newest copy of the paper that has words. */
  id: string
  name: string
  /** Ticked **Secrecy agreement**. */
  secrecy: boolean
}

/**
 * Why a library paper is not offered on a code, as the window says it (finding 1014). The function's own refusal is
 * the send window's sentence for a send that found nothing to send. In a list of papers nothing has failed, so the
 * window says what the paper lacks and where to add it, in the library's own name.
 */
export const CODE_PAPER_HELD_WORDS = {
  noWords: 'It has nothing to sign yet. Add its words in the Contract library.',
  settings: 'It is built from a job’s settings, so it is signed from the job.',
} as const

/** One sentence group for the papers a code cannot carry, for the hint of a paper pick. '' with none. */
export function codePapersHeldHint(held: ReadonlyArray<{ name: string; why: string }>): string {
  return held.map((h) => `Not offered: ${h.name}. ${h.why}`).join(' ')
}

/**
 * The library's papers a code can carry, by name, and the ones it cannot with the reason. A paper is taken at its
 * newest copy with something to sign, as a send takes it: words, a form, or a link. A paper the flow editor added is
 * no library paper here. The function decides which papers are refused; the reason is said in the window's own words
 * (`CODE_PAPER_HELD_WORDS`), and a refusal the window does not know is said as the function wrote it.
 */
export function codePaperChoices(book: ReadonlyArray<BookPaperRow>): { usable: CodePaperChoice[]; held: Array<{ name: string; why: string }> } {
  const rows = book.filter((r) => !r.flow_kind)
  const names = [...new Set(rows.map((r) => r.document_name))].sort((a, b) => a.localeCompare(b))
  const usable: CodePaperChoice[] = []
  const held: Array<{ name: string; why: string }> = []
  for (const name of names) {
    const source = resolveQuickSendSource({ documentName: name, templateDocuments: rows, personDocuments: [] })
    const row = source?.kind === 'book' ? rows.find((r) => r.id === source.appliedTemplateDocumentId) : rows.find((r) => r.document_name === name)
    if (!row) continue
    const paper = {
      id: row.id,
      document_name: name,
      book_body_html: source?.kind === 'book' ? source.signingBodyHtml : null,
      book_body_format: row.book_body_format,
      form_template_id: row.form_template_id ?? null,
      canonical_document_url: source?.kind === 'book' ? source.canonicalDocumentUrl : null,
      settings_def: row.settings_def,
    }
    // A paper with blanks is offered: whether its blanks have values depends on the site, so it is asked when the
    // code is made, for that site, by the send's own check of a row (`blankHoldForRow`, in `signingCodeIo.ts`).
    const refusal = signingCodePaperRefusal(paper)
    if (refusal) held.push({ name, why: refusal.error === SIGNING_CODE_WORDS.settings ? CODE_PAPER_HELD_WORDS.settings : refusal.error === signingCodeNoWords(name) ? CODE_PAPER_HELD_WORDS.noWords : refusal.error })
    else usable.push({ id: row.id, name, secrecy: isSecrecyPaper(row.tags) })
  }
  return { usable, held }
}

/** Why the window opened on a paper: the site asks it, this person showed it last, or it is the only secrecy paper. */
export type CodePaperWhy = 'site' | 'last' | 'only'

/**
 * The paper a code opens on, with no press: the paper the site already asks, else the one this person last showed,
 * else the only usable paper ticked **Secrecy agreement**. Null asks **Which paper?** once. An id is matched by the
 * paper's name, since a code is made for the newest copy of a paper and a site may name an older one.
 */
export function codePaperStart(input: { book: ReadonlyArray<BookPaperRow>; usable: ReadonlyArray<CodePaperChoice>; siteAsksId?: string | null; lastShownId?: string | null }): { choice: CodePaperChoice; why: CodePaperWhy } | null {
  const byId = (id: string | null | undefined): CodePaperChoice | null => {
    if (!id) return null
    const name = input.book.find((r) => r.id === id)?.document_name
    return (name ? input.usable.find((c) => c.name === name) : null) ?? null
  }
  const site = byId(input.siteAsksId)
  if (site) return { choice: site, why: 'site' }
  const last = byId(input.lastShownId)
  if (last) return { choice: last, why: 'last' }
  const secrecy = input.usable.filter((c) => c.secrecy)
  return secrecy.length === 1 ? { choice: secrecy[0]!, why: 'only' } : null
}

// ── The code ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A code as the window holds it once it is made. */
export interface ShownCode {
  codeId: string
  /** The public page's address with the token. Kept nowhere but here. */
  url: string
  endsAt: string
  paperName: string
  /** How its maker is told of a signature, as the function answered it. Absent from a function older than the pick. */
  tell?: CodeTell
}

/** The function's answer to `make` as a shown code, or null when it is not one. */
export function shownCodeOf(json: unknown): ShownCode | null {
  const bag = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>
  const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
  const tell = codeTellPosted(bag.tell)
  const code: ShownCode = { codeId: text(bag.code_id), url: text(bag.url), endsAt: text(bag.ends_at), paperName: text(bag.document_name), ...(tell ? { tell } : {}) }
  return bag.ok === true && code.codeId && code.url && code.endsAt ? code : null
}

// ── Tell me ────────────────────────────────────────────────────────────────────────────

export { CODE_TELL_START, codeTellKey }
export { codeTellOfKey } from '../../../supabase/functions/_shared/signingCodeTell'
export type { CodeTell, CodeTellKey }

/** The four picks as the **Tell me** line prints them. The screen that shows the code always says who signed. */
export const CODE_TELL_WORDS: Record<CodeTellKey, string> = {
  push: 'Here and by push',
  push_email: 'Here, by push and by email',
  email: 'Here and by email',
  here: 'Here only',
}

/** The value of a pick this screen cannot make. It is never kept. */
export const CODE_TELL_TEXT_KEY = 'text'

/** Why a text is not a pick: the company's texts are off, or they are on and a text to a teammate is not built. */
export function codeTellTextWords(textsOn: boolean | null | undefined): string {
  return textsOn ? 'By text. Not built yet.' : 'By text. The company’s texts are off.'
}

/** The line's list: the four picks, then a text drawn grey with its reason. */
export function codeTellChoices(textsOn: boolean | null | undefined): Array<{ value: string; label: string; disabled?: boolean }> {
  return [...CODE_TELL_KEYS.map((key) => ({ value: key as string, label: CODE_TELL_WORDS[key] })), { value: CODE_TELL_TEXT_KEY, label: codeTellTextWords(textsOn), disabled: true }]
}

/**
 * The same code's address for our own device, handed over: the page then says whose device it is. A code drawn with
 * the short address (v2.9162) opens on this app's own origin, `/g/s/<token>?inperson=1`, and never by way of prts.co.
 */
export function codeInPersonUrl(url: string): string {
  const token = signingCodeTokenOf(url)
  if (token.length === SIGNING_CODE_TOKEN_LENGTH) return `${SIGNING_CODE_SHORT_PATH}/${token}?inperson=1`
  return `${url}${url.includes('?') ? '&' : '?'}inperson=1`
}

/** True once a code no longer works: ended by hand, or its hour is up. `row` is the code's row as last read. */
export function codeHasEnded(row: { ends_at: string; ended_at: string | null } | null | undefined, endsAt: string, nowMs: number): boolean {
  return signingCodeState(row ?? { ends_at: endsAt, ended_at: null }, nowMs) !== 'live'
}

/** *The signer reads nothing about the site. The code ends when you close this window, or at 3:14 PM.* */
export function codeEndsWords(endsAt: string): string {
  const ms = Date.parse(endsAt)
  const when = Number.isNaN(ms) ? 'in an hour' : `at ${val('time', formatDenverTimeOnly(ms))}`
  return `The signer reads nothing about the site. The code ends when you close this window, or ${when}.`
}

// ── The list ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A paper off a code, as the window reads its row. */
export interface CodePaperRow {
  id: string
  status: string | null
  created_at: string | null
  signer_name: string | null
  signer_printed_name: string | null
  signing_for: string | null
  party_name: string | null
  signer_last_viewed_at: string | null
  signer_consented_at: string | null
  signed_at: string | null
  witnessed_at: string | null
}

/** The columns that read, as a plain list: three are younger than the generated types. */
export const CODE_PAPER_COLUMNS = 'id, status, created_at, signer_name, signer_printed_name, signing_for, party_name, signer_last_viewed_at, signer_consented_at, signed_at, witnessed_at'

/** Where one person's paper stands: they typed in and have not opened it, they are reading it, or they signed. */
export type CodeLineState = 'started' | 'reading' | 'signed'

/** One line of the list. */
export interface CodeLine {
  id: string
  state: CodeLineState
  /**
   * Who: the name they typed on the code's page, from the first line to the last (finding 743). It is the name the
   * Leader was told at the table, so the line does not change its name when the paper is signed. A row with none
   * shows the name signed with.
   */
  name: string
  /** The name typed as the signature, when it differs from `name`: the line adds *signed as …*. Null otherwise. */
  signedAs: string | null
  /** The company they sign for, or null when they sign for themselves. */
  company: string | null
  /** When the line last moved: typed in, opened or signed. Null when the row keeps no moment. */
  atMs: number | null
  /** A signed line someone has said they saw signed. */
  witnessed: boolean
}

/** The name a line shows when its row keeps none. */
const NO_NAME = 'Someone'

const word = (v: string | null | undefined): string => (v ?? '').replace(/\s+/g, ' ').trim()
const msOf = (iso: string | null | undefined): number | null => {
  const ms = iso ? Date.parse(iso) : NaN
  return Number.isNaN(ms) ? null : ms
}

/** The list under the code, newest first. A paper that is neither out nor signed is left off: it was replaced. */
export function codeLines(rows: ReadonlyArray<CodePaperRow>): CodeLine[] {
  const lines: CodeLine[] = []
  for (const row of rows) {
    if (row.status !== 'sent' && row.status !== 'signed') continue
    const signed = row.status === 'signed'
    const opened = msOf(row.signer_last_viewed_at)
    const state: CodeLineState = signed ? 'signed' : opened != null ? 'reading' : 'started'
    const typed = word(row.signer_name)
    const printed = signed ? word(row.signer_printed_name) : ''
    const name = typed || printed || NO_NAME
    const signedAs = typed && printed && printed.toLowerCase() !== typed.toLowerCase() ? printed : null
    const party = word(row.signing_for) || word(row.party_name)
    const same = (other: string): boolean => party.toLowerCase() === other.toLowerCase()
    const company = party && !same(typed) && !same(printed) && !same(name) ? party : null
    const atMs = signed ? (msOf(row.signer_consented_at) ?? opened ?? msOf(row.created_at)) : (opened ?? msOf(row.created_at))
    lines.push({ id: row.id, state, name, signedAs, company, atMs, witnessed: signed && !!word(row.witnessed_at) })
  }
  return lines.sort((a, b) => (b.atMs ?? 0) - (a.atMs ?? 0) || a.name.localeCompare(b.name))
}

/**
 * What a signed line adds beside its name when the signature's name differs: *signed as Lena M. Park*, the name
 * marked (finding 743). The line showed the name typed on the code's page until the paper was signed, then the name
 * typed as the signature, so one person's line changed its name while the Leader watched. Agreements shows both. ''
 * when the two are the same, or the paper is not signed.
 */
export function codeLineSignedAsWords(line: Pick<CodeLine, 'signedAs'>): string {
  return line.signedAs ? `signed as ${val('name', line.signedAs)}` : ''
}

/** A line's chip and what it says under the name, with the time marked. */
export function codeLineWords(line: CodeLine): { chip: string; tone: 'waiting' | 'opened' | 'signed'; detail: string } {
  const time = line.atMs == null ? '' : val('time', formatDenverTimeOnly(line.atMs))
  if (line.state === 'signed') return { chip: line.witnessed ? 'Signed, seen' : 'Signed', tone: 'signed', detail: time ? `Signed at ${time}.` : 'It is signed.' }
  if (line.state === 'reading') return { chip: 'Reading', tone: 'opened', detail: time ? `Opened the paper at ${time}.` : 'Opened the paper.' }
  return { chip: 'Started', tone: 'waiting', detail: time ? `Typed in at ${time}. The paper is not opened yet.` : 'The paper is not opened yet.' }
}

/** How many lines stand where. */
export function codeCounts(lines: ReadonlyArray<CodeLine>): { signed: number; reading: number; started: number } {
  return { signed: lines.filter((l) => l.state === 'signed').length, reading: lines.filter((l) => l.state === 'reading').length, started: lines.filter((l) => l.state === 'started').length }
}

/** *2 signed, 1 reading.* over the list, each count marked. Empty for an empty list. */
export function codeCountsWords(lines: ReadonlyArray<CodeLine>): string {
  const { signed, reading, started } = codeCounts(lines)
  const parts = [signed > 0 ? `${val('count', String(signed))} signed` : '', reading > 0 ? `${val('count', String(reading))} reading` : '', started > 0 ? `${val('count', String(started))} not opened yet` : ''].filter(Boolean)
  return parts.length > 0 ? `${parts.join(', ')}.` : ''
}

/** The signed lines nobody has said they saw signed. */
export function codeUnwitnessed(lines: ReadonlyArray<CodeLine>): number {
  return lines.filter((l) => l.state === 'signed' && !l.witnessed).length
}

/** The press that says so: *I saw these 2 sign*, or *I saw this person sign* for one. It names its count. */
export function witnessLabel(n: number): string {
  return n === 1 ? 'I saw this person sign' : `I saw these ${n} sign`
}

/**
 * The one press under the list, worded so it says whom it marks (finding 720). It is still one press for every
 * signed line nobody has seen signed. With one such line the press names that person: under two rows, one of them
 * already *Signed, seen*, *I saw this person sign* did not say which. With several it keeps its count, and when the
 * list holds other lines too, a line under the press says which ones it marks. Null when there is nothing to mark.
 */
export function witnessPress(lines: ReadonlyArray<CodeLine>): { label: string; hint: string } | null {
  const waiting = lines.filter((l) => l.state === 'signed' && !l.witnessed)
  if (waiting.length === 0) return null
  if (waiting.length === 1) {
    const name = waiting[0]!.name
    return { label: name && name !== NO_NAME ? `I saw ${name} sign` : witnessLabel(1), hint: '' }
  }
  const others = lines.length > waiting.length
  return { label: witnessLabel(waiting.length), hint: others ? `It marks the ${waiting.length} lines that read Signed.` : '' }
}

/** A signed line's own press: the Leader saw that one person sign (finding 734). */
export const WITNESS_LINE_LABEL = SIGNING_CODE_WINDOW_WORDS.witnessLine

/**
 * A line's own press as a screen reader says it, with the person's name: several lines carry the same words, and
 * each must say whom it marks.
 */
export function witnessLineName(line: Pick<CodeLine, 'name'>): string {
  return line.name && line.name !== NO_NAME ? `I saw ${line.name} sign` : WITNESS_LINE_LABEL
}

/** True when a line has its own witness press: it is signed and nobody has said they saw it signed. */
export function lineAwaitsWitness(line: Pick<CodeLine, 'state' | 'witnessed'>): boolean {
  return line.state === 'signed' && !line.witnessed
}

/**
 * The one press under the list, beside the lines' own (finding 734). Each signed line nobody has marked carries its
 * own press, so a Leader can say they saw some people sign and not others: two of four signed on their own phones out
 * of sight on the walk, and the one press said the Leader saw all four. The press for the whole list stays for a
 * Leader who did see everyone, and shows once two or more lines wait: with one, the line's own press is the same act.
 */
export function witnessListPress(lines: ReadonlyArray<CodeLine>): { label: string; hint: string } | null {
  return lines.filter(lineAwaitsWitness).length >= 2 ? witnessPress(lines) : null
}

/** What the window says once the press landed. */
export function witnessedWords(n: number): string {
  return n === 1 ? 'Kept. You saw 1 person sign.' : `Kept. You saw ${n} people sign.`
}

/**
 * True once the note of a witness press no longer stands (finding 744). *Kept. You saw 1 person sign.* stayed under
 * the list after the next person signed, so it stood beside a press for someone the Leader had not marked. The note
 * is true of the lines that were there when it was said. It is dropped when a line awaits a witness that did not
 * await one then. `waitedBefore` is the ids of the lines that awaited a witness at the draw before.
 */
export function witnessNoteIsStale(waitedBefore: ReadonlySet<string>, lines: ReadonlyArray<Pick<CodeLine, 'id' | 'state' | 'witnessed'>>): boolean {
  return lines.some((l) => lineAwaitsWitness(l) && !waitedBefore.has(l.id))
}

/** True when a code has made every paper it may: the window says so beside the list. */
export function codeIsFullWords(papersMade: number | null | undefined): string {
  return (papersMade ?? 0) >= SIGNING_CODE_PAPER_CAP ? `This code has made ${SIGNING_CODE_PAPER_CAP} papers, the most one code makes. Show a new code for anyone else.` : ''
}

/** The confirm before a paper off a code is taken back. */
export function codeTakeBackConfirm(line: Pick<CodeLine, 'name'>, paperName: string): { title: string; message: string; confirmLabel: string; danger: true } {
  return {
    title: `Take it back: ${paperName}`,
    message: `This deletes the copy of ${paperName} that ${line.name} started. Their signing link stops working. Nobody is emailed. It cannot be undone.`,
    confirmLabel: 'Take back the paper',
    danger: true,
  }
}
