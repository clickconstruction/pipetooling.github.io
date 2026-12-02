/**
 * People → Contracts: what a paper's chip and its send press say when its working link was made by hand
 * (finding 692, the last screen of it).
 *
 * The chip drew the row's status as it is kept, so a paper only shown as a code, or handed over as a link, read
 * *sent*, and its press read **Resend**. Nothing was sent to anyone. The rule is the one the Agreements tab and a
 * company's record read by (`paperLinkMadeByHand`): the row waits and keeps `link_made_at`, which an email clears.
 */
import { paperLinkMadeByHand } from './partyPapers'

type ChipPaper = { status: string | null; link_made_at?: string | null }

/** The chip's words for such a paper, and what it says when pointed at. */
export const PERSON_PAPER_LINK_MADE_WORDS = {
  chip: 'link made',
  tip: 'A signing link was made by hand. Nothing was emailed.',
} as const

/** The chip of a paper with no row yet, and of a row with no status. */
const UNSENT = 'unsent'

/** What the chip says: *link made* for a waiting paper whose link was made by hand, else the row's own status. */
export function personPaperChipLabel(doc: ChipPaper | null | undefined): string {
  if (!doc) return UNSENT
  if (paperLinkMadeByHand(doc)) return PERSON_PAPER_LINK_MADE_WORDS.chip
  return doc.status || UNSENT
}

/** What the chip says when pointed at, or nothing for a paper whose chip is its own status. */
export function personPaperChipTip(doc: ChipPaper | null | undefined): string | undefined {
  return doc && paperLinkMadeByHand(doc) ? PERSON_PAPER_LINK_MADE_WORDS.tip : undefined
}

/** The press that sends a paper not signed yet: **Resend** only when an email went before. */
export function personPaperSendPressLabel(doc: ChipPaper): 'Send' | 'Resend' {
  return doc.status === 'sent' && !paperLinkMadeByHand(doc) ? 'Resend' : 'Send'
}
