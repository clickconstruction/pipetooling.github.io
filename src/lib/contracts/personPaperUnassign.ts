/**
 * Which of a person's papers an **Unassign** of a packet clears (finding 1000 of run 26's walk). Pure: no React, no
 * supabase.
 *
 * Assigning a packet makes an unsent copy of each of its papers on the person. Unassign clears the copies nobody
 * used. Until now a copy was "used" only when it held a file, words, a note or a signature day. A form holds none of
 * those until it is signed, so a form that was out for signature was deleted with nothing said, and its link died in
 * the signer's hand.
 *
 * The rule now: a copy is empty when it was never sent, no link was made for it, its signer never opened it, the
 * office completed nothing on it, and it holds no file, words or note. Everything else stays on the person.
 *
 * A copy of a paper of words went nowhere under that rule, since it carries its words from the moment it is made. The
 * owner's pick of 2026-12-07 (mend M3): Unassign clears that copy too, behind a confirm that names what goes. Such a
 * copy is one this packet made (its pin names one of the packet's papers), never sent, never opened, with no link, no
 * file, no note and nothing from the office: the packet's words and nothing a person added beside them. A paper of the
 * same name made another way, or one another packet handed out, has another pin or none and stays.
 *
 * Finding 1033: the confirm named the copies of words alone, and the empty copies went beside them unnamed, so a
 * packet of a paper of words and a form read *1 paper goes* while two went. The confirm now names every copy that
 * goes, and the press and the toast count them all.
 */
import { countedLabel } from '../batchWords'
import type { ConfirmDialogOptions } from '../confirmDialogPress'
import { personPaperIsKept } from './personPaperDelete'

export type UnassignPaper = {
  id: string
  status: string | null
  url: string | null
  signed_at: string | null
  sent_at: string | null
  link_made_at?: string | null
  signer_last_viewed_at: string | null
  note: string | null
  signing_body_html: string | null
  canonical_document_url: string | null
  office_completed_at?: string | null
  /** The paper's name, for the confirm. */
  document_name?: string | null
  /** The packet's paper this copy was made from; null on a paper made another way. */
  applied_contract_template_document_id?: string | null
}

/**
 * What an Unassign does: the empty copies it clears (`remove`, their ids, and `empty`, the same copies by name), the
 * copies of words it clears, and how many papers that are out stay. A copy of words puts the confirm up, and the
 * confirm then names the empty copies too (finding 1033).
 */
export type UnassignPlan = { remove: string[]; empty: Array<{ id: string; name: string }>; words: Array<{ id: string; name: string }>; keptOut: number }

/** A paper that is out for signature: sent, or a link made by hand, or opened by its signer, and not signed yet. */
export function paperIsOut(p: UnassignPaper): boolean {
  if (personPaperIsKept(p.status)) return false
  return p.status === 'sent' || Boolean(p.sent_at || p.link_made_at || p.signer_last_viewed_at)
}

/** A file, words, a note or a signature day: what the office or the signer put on the paper. */
function holdsSomething(p: UnassignPaper): boolean {
  return Boolean(p.url?.trim() || p.signed_at || p.note?.trim() || p.signing_body_html?.trim() || p.canonical_document_url?.trim() || p.office_completed_at)
}

/** A copy nobody used: the only kind an Unassign deletes. */
export function paperIsEmptyCopy(p: UnassignPaper): boolean {
  return p.status === 'unsent' && !paperIsOut(p) && !holdsSomething(p)
}

/**
 * A never-sent copy of a paper of words that this packet made (mend M3): unsent, not out, holding words and nothing a
 * person added (no file, note, signature day or office half), and pinned to one of the packet's own papers.
 */
export function paperIsUnsentWordsCopy(p: UnassignPaper, packetPaperIds: ReadonlySet<string>): boolean {
  if (p.status !== 'unsent' || paperIsOut(p)) return false
  if (!p.signing_body_html?.trim()) return false
  if (p.url?.trim() || p.signed_at || p.note?.trim() || p.office_completed_at) return false
  return Boolean(p.applied_contract_template_document_id && packetPaperIds.has(p.applied_contract_template_document_id))
}

/**
 * What an Unassign does with the person's papers named like the packet's: the empty copies it clears, the never-sent
 * copies of words the packet made (cleared only behind `unassignConfirm`), and how many that are out stay.
 * `packetPaperIds` are the ids of the packet's own papers; with none given no copy of words goes, as before.
 */
export function unassignPlan(papers: ReadonlyArray<UnassignPaper>, packetPaperIds: ReadonlySet<string> = new Set()): UnassignPlan {
  const named = (p: UnassignPaper) => ({ id: p.id, name: (p.document_name ?? '').trim() || 'A paper with no name' })
  const empty = papers.filter(paperIsEmptyCopy).map(named)
  return {
    remove: empty.map((p) => p.id),
    empty,
    words: papers.filter((p) => paperIsUnsentWordsCopy(p, packetPaperIds)).map(named),
    keptOut: papers.filter(paperIsOut).length,
  }
}

const PAPER = ['paper', 'papers'] as const

function namesList(names: ReadonlyArray<string>): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

function keptOutSentence(keptOut: number): string {
  if (keptOut <= 0) return ''
  return keptOut === 1 ? '1 paper that is out for signature stays with them.' : `${keptOut} papers that are out for signature stay with them.`
}

/** How many copies an Unassign clears: the copies of words and the empty ones, each once. */
export function unassignClears(plan: UnassignPlan): number {
  return plan.words.length + plan.empty.length
}

/**
 * The confirm an Unassign asks before it clears a copy of words (mend M3): what goes, by name, and what stays. Null
 * when no copy of words would go, so the press acts at once, as it did. Every copy that goes is named and counted,
 * the empty ones too (finding 1033), and the copies of words are said apart, since their words go with them.
 */
export function unassignConfirm(f: { packetName: string; personName: string; plan: UnassignPlan }): ConfirmDialogOptions | null {
  const n = f.plan.words.length
  if (n === 0) return null
  const total = unassignClears(f.plan)
  const words = namesList(f.plan.words.map((w) => w.name))
  const goes =
    total === n
      ? n === 1
        ? `1 paper that was never sent goes, with its words: ${words}.`
        : `${n} papers that were never sent go, with their words: ${words}.`
      : [`${total} papers that were never sent go: ${namesList([...f.plan.words, ...f.plan.empty].map((p) => p.name))}.`, n === 1 ? `${words} goes with its words.` : `${words} go with their words.`].join(' ')
  const lost = n === 1 ? 'A change made to the words on their copy goes with it.' : 'A change made to the words on their copies goes with them.'
  return {
    title: `Unassign ${f.packetName.trim() || 'this packet'} from ${f.personName.trim() || 'this person'}?`,
    message: [goes, lost, keptOutSentence(f.plan.keptOut)].filter(Boolean).join('\n'),
    confirmLabel: countedLabel('Unassign and clear', total, PAPER),
    danger: true,
  }
}

/** What the press says when it is done. A paper that is out and stayed is said, so nobody thinks it went, and so is every copy that was cleared, of words or empty (finding 1033). */
export function unassignedWords(keptOut: number, clearedCopies = 0): string {
  const cleared = clearedCopies <= 0 ? '' : clearedCopies === 1 ? '1 paper that was never sent was cleared.' : `${clearedCopies} papers that were never sent were cleared.`
  return ['Packet unassigned.', cleared, keptOutSentence(keptOut)].filter(Boolean).join(' ')
}
