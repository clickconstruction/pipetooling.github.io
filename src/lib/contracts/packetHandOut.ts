/**
 * What a packet hands a person (punch list #459, step 6). Pure: no React, no supabase.
 *
 * A packet holds papers of the library, and a paper kept on the template shelf is one of them: every paper lives in
 * a packet. A template is not sent as it is, so a packet does not hand it out. Assigning the packet makes no copy of
 * it, a person who has the packet is not shown as owing it, and adding it to a packet people already have makes no
 * copy for them. The template stays in the packet in the library, where a new paper is started from it.
 *
 * A copy a person already holds from before is left as it is. It is theirs, and it shows on their list as any paper
 * of their own does.
 *
 * Every road that turns a packet into a person's papers reads this file, so the rule has one home.
 */
import { isTemplatePaper } from './templateShelf'

type Tagged = { tags?: ReadonlyArray<string> | null }

/** True when a packet hands this paper to a person. */
export function isHandedOut(doc: Tagged): boolean {
  return !isTemplatePaper(doc.tags)
}

/** The papers of the library a packet hands out: every one but the templates. */
export function handedOut<T extends Tagged>(docs: ReadonlyArray<T>): T[] {
  return docs.filter(isHandedOut)
}

/** One packet's papers in two piles: what it hands a person, and the templates it keeps back. */
export function packetHandOut<T extends Tagged & { template_id: string }>(docs: ReadonlyArray<T>, packetId: string): { handed: T[]; kept: T[] } {
  const handed: T[] = []
  const kept: T[] = []
  for (const d of docs) {
    if (d.template_id !== packetId) continue
    ;(isHandedOut(d) ? handed : kept).push(d)
  }
  return { handed, kept }
}

/** The names a packet keeps back, each once, in the order they came. */
export function keptBackNames(docs: ReadonlyArray<Tagged & { document_name: string }>): string[] {
  return [...new Set(docs.filter((d) => !isHandedOut(d)).map((d) => d.document_name))]
}

/** What a packet's line says of the templates it holds. Nothing when it holds none. */
export function keptBackWords(count: number): string {
  if (count <= 0) return ''
  return count === 1 ? '1 template stays in the library.' : `${count} templates stay in the library.`
}

/** What the packet editor says of a template ticked into a packet. */
export const KEPT_BACK_ON_SAVE = 'It is a template, so nobody is handed a copy.'

/** What a desk asks before it assigns a packet: what the person gets, and what stays behind. */
export function assignAskWords(packetName: string, personName: string, counts: { handed: number; kept: number }): string {
  const lead = `Assign the ${packetName} packet to ${personName}?`
  const gets = counts.handed > 0 ? 'Its documents appear as unsent until you send them.' : 'It holds no paper to hand out.'
  return [lead, gets, keptBackWords(counts.kept)].filter(Boolean).join(' ')
}

/** What a desk says once the packet is assigned. */
export function assignedWords(packetName: string, counts: { handed: number; kept: number }): string {
  if (counts.handed > 0) return `${packetName} assigned. Send each document from Contracts.`
  return `${packetName} assigned. It handed out no paper.`
}
