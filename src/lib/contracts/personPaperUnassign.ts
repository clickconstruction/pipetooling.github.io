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
 */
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
}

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

/** What an Unassign does with the person's papers named like the packet's: the copies it clears, and how many that are out stay. */
export function unassignPlan(papers: ReadonlyArray<UnassignPaper>): { remove: string[]; keptOut: number } {
  return { remove: papers.filter(paperIsEmptyCopy).map((p) => p.id), keptOut: papers.filter(paperIsOut).length }
}

/** What the press says when it is done. A paper that is out and stayed is said, so nobody thinks it went. */
export function unassignedWords(keptOut: number): string {
  if (keptOut <= 0) return 'Packet unassigned.'
  return keptOut === 1 ? 'Packet unassigned. 1 paper that is out for signature stays with them.' : `Packet unassigned. ${keptOut} papers that are out for signature stay with them.`
}
