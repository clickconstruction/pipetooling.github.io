/**
 * The Contract library's **Add Contract**, its saves and its delete confirm: the rules and the words (the NDA road's
 * walk of 2026-11-29, findings 518, 519, 521 and 527). Pure: no React, no supabase.
 *
 *   - 518: the packet pick opened on the first packet in the list, so a paper landed in a packet nobody picked.
 *   - 519: a paper is kept in a packet, and Add Contract could not make one. The office had to cancel, make the
 *     packet on the Packets tab and start again.
 *   - 521: a save said nothing, and after a new paper's save its form stayed on the screen.
 *   - 527: the delete's confirm did not say what happens to the copies people hold, signed ones among them.
 *   - 620: that confirm counted people alone, so it read *Nobody holds a copy* for a paper a company held.
 *   - 621: a packet's delete said nothing once done, and its confirm did not say the packet's papers go with it.
 */
import { isCompanyPaperName } from '../../../supabase/functions/_shared/companyPaper'
import { isPartyPaperName } from './paperParty'
import type { ContractBodyFormat } from '../contractBodyFormat'

/** The pick's value for a packet that does not exist yet: Save makes it first. Never a packet's id, which is a uuid. */
export const NEW_PACKET = 'new-packet'

export const ADD_CONTRACT_WORDS = {
  /** The pick's first line while nothing is picked. */
  pickPacket: 'Pick a packet…',
  /** The pick's last line. */
  newPacket: 'New packet…',
  /** The box that shows once **New packet…** is picked. */
  newPacketName: 'New packet’s name',
  newPacketHint: 'Save makes this packet, then keeps the paper in it.',
} as const

/**
 * The Edit form's line on the paper's packet (finding 621f; the person's pick of 2026-11-30). Edit has no packet pick,
 * and a move does not belong there: the Packets tab sets which packets hold a paper, and says what that does to the
 * people each is assigned to. So Edit names the packet and points there. `packetName` empty says the rule alone.
 */
export function editPacketWords(packetName: string | null | undefined): { packet: string | null; where: string } {
  const packet = (packetName ?? '').trim() || null
  return { packet, where: 'The Packets tab sets which packets hold a paper.' }
}

/**
 * What the packet pick opens on (finding 518). With one packet there is no other to mean, so it is picked. With more,
 * nothing is: the office says which.
 */
export function startingPacket(packets: ReadonlyArray<{ id: string }>): string {
  return packets.length === 1 ? packets[0]!.id : ''
}

const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Why Add Contract's Save cannot go, in the order the form is read, or null when it can. Each names its box.
 * `packetNames` are the packets there are; `namesInPacket` the papers of the picked packet (none for a new one).
 */
export function addContractRefusal(input: { packet: string; newPacketName: string; documentName: string; packetNames: readonly string[]; namesInPacket: readonly string[] }): string | null {
  if (!input.packet) return 'Pick a packet for this paper.'
  if (input.packet === NEW_PACKET) {
    const name = input.newPacketName.trim()
    if (!name) return 'Enter the new packet’s name.'
    if (input.packetNames.some((n) => sameName(n, name))) return `A packet named ${name} is already here. Pick it from the list.`
  }
  if (!input.documentName.trim()) return 'Enter a document name.'
  if (input.packet !== NEW_PACKET && input.namesInPacket.some((n) => sameName(n, input.documentName))) return 'A document with this name already exists for that packet.'
  return null
}

const named = (documentName: string): string => documentName.trim() || 'The paper'

/** What a save says once it is done (finding 521), so the office is not left to look for the row. */
export function librarySavedWords(act: 'added' | 'saved' | 'deleted', documentName: string, packetName?: string | null): string {
  const name = named(documentName)
  const packet = (packetName ?? '').trim()
  if (act === 'added') return packet ? `${name} is in the library, in ${packet}.` : `${name} is in the library.`
  if (act === 'deleted') return `${name} is deleted from the library.`
  return `${name} is saved.`
}

/** What a packet's save says once it is done (finding 521). */
export function packetSavedWords(packetName: string): string {
  return `${packetName.trim() || 'The packet'} is saved.`
}

/** What a packet's delete says once it is done (finding 621): a paper's delete and every save drew a line, and this drew none. */
export function packetDeletedWords(packetName: string): string {
  return `${packetName.trim() || 'The packet'} is deleted.`
}

/**
 * The packet delete confirm's words, after its question (finding 621). A packet's papers are rows of the packet, so
 * the database takes them out of the library with it. The confirm said *its document list*, which did not say that.
 * A copy someone holds is a row of its own and stays.
 */
export function packetDeleteStaysWords(papers: number): string {
  const first = papers <= 0 ? 'It holds no paper.' : papers === 1 ? 'Its 1 paper leaves the Contract library with it.' : `Its ${papers} papers leave the Contract library with it.`
  return `${first} Copies people already hold stay on file. This cannot be undone.`
}

/**
 * How many companies hold a copy of each paper, by the paper's name (finding 620). A trade company's paper and an
 * outside party's share the copies' table under a stored name. The library's own lists leave them out, since they
 * are no person's, and the delete confirm then read *Nobody holds a copy of this paper.* for a paper a supply house
 * held. The confirm is told of them here: one for each stored name, whatever number of copies it holds.
 */
export function companyHoldersByPaper(rows: ReadonlyArray<{ person_name: string | null; document_name: string }>): Map<string, number> {
  const byPaper = new Map<string, Set<string>>()
  for (const row of rows) {
    const stored = row.person_name ?? ''
    if (!isCompanyPaperName(stored) && !isPartyPaperName(stored)) continue
    const set = byPaper.get(row.document_name) ?? new Set<string>()
    set.add(stored)
    byPaper.set(row.document_name, set)
  }
  const out = new Map<string, number>()
  for (const [name, holders] of byPaper) out.set(name, holders.size)
  return out
}

/**
 * The delete confirm's second line (finding 527): what happens to the copies that are held. A copy is a row of its
 * own and stays, a signed one too. `people` is how many people hold one, when the window knows, and `companies` how
 * many companies do (finding 620): a company can hold more than one, so with a company among them the line says
 * every copy stays.
 */
export function libraryDeleteStaysWords(people: number | null | undefined, companies?: number | null): string {
  if (people == null) return 'Copies people already hold stay, signed ones too. Only the library’s entry goes.'
  const firms = Math.max(0, companies ?? 0)
  if (people <= 0 && firms <= 0) return 'Nobody holds a copy of this paper.'
  if (firms <= 0) {
    const who = people === 1 ? '1 person holds a copy of this paper.' : `${people} people hold a copy of this paper.`
    return `${who} ${people === 1 ? 'That copy stays' : 'Those copies stay'}, signed or not. Only the library’s entry goes.`
  }
  const who = [people > 0 ? (people === 1 ? '1 person' : `${people} people`) : null, firms === 1 ? '1 company' : `${firms} companies`].filter(Boolean).join(' and ')
  return `${who} ${people + firms === 1 ? 'holds' : 'hold'} a copy of this paper. Every copy stays, signed or not. Only the library’s entry goes.`
}

/**
 * The format a new paper's words start on (punch list #459, step 2; finding 666). It was HTML, where lines typed with
 * blank lines between them drew as one run-on paragraph for the signer. Plain text keeps each line as it was typed, on
 * the signing page and on the PDF alike. A paper already kept as HTML or Markdown keeps its format, and so does a copy.
 */
export const NEW_PAPER_FORMAT: ContractBodyFormat = 'plain'

/** Said under the three format presses, in each form's fold of facts. */
export const BODY_FORMAT_HINT = 'Plain text keeps each line as you typed it. HTML and Markdown are for words that already carry their own markup.'

export const PAPER_FACTS_WORDS = {
  /** The fold under the words, in Add Contract and in Edit. */
  heading: 'The paper’s facts',
} as const

const AUDIENCE_WORDS: Record<'staff' | 'customer' | 'sub', string> = { staff: 'For staff', customer: 'For a customer', sub: 'For subs' }
const FORMAT_WORDS: Record<ContractBodyFormat, string> = { plain: 'plain text', html: 'HTML', markdown: 'Markdown' }

/**
 * What the fold of facts holds, said on the fold's own line so nothing is hidden by folding it: who the paper is for,
 * its tags, the secrecy tick, a link to its file, a version date set by hand, and how its words are kept.
 */
export function paperFactsSummary(f: { audience: 'staff' | 'customer' | 'sub'; tags: number; secrecy: boolean; format: ContractBodyFormat; hasLink: boolean; hasVersionDate: boolean; template?: boolean }): string {
  const said = [AUDIENCE_WORDS[f.audience], f.tags === 0 ? 'no tags' : f.tags === 1 ? '1 tag' : `${f.tags} tags`]
  if (f.secrecy) said.push('a secrecy agreement')
  if (f.template) said.push('on the template shelf')
  if (f.hasLink) said.push('a link to its file')
  if (f.hasVersionDate) said.push('a version date set by hand')
  said.push(`kept as ${FORMAT_WORDS[f.format]}`)
  return `${said.join(', ')}.`
}

/** The tags typed into a form's Tags box, one per comma, with the empty ones dropped. */
export function parseCommaTags(tagsStr: string): string[] {
  return tagsStr
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}
