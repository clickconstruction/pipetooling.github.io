/**
 * The door from a prospect's card to their Messages thread (punch list #450): the bridge the owner asked for on
 * 2026-11-28, "so that a person can be contacted through the app in a way in a place that allows them to be
 * Followed up on and not left behind".
 *
 * Messages already keeps one thread a person, with whose move it is and who has them (Follow up). A prospect was
 * never put there: a call logged on the deck was a line on the deck alone. The press finds the contact on the
 * prospect's row, or makes it from the card's number and email through `contact_for_prospect`, the door the Subs
 * run's first text has used since v2.6032, and opens the thread window on Messages. From there a text, an email or
 * a logged call is a line on their thread, and Follow up holds the person.
 *
 * Since v2.8780 the deck's own call presses reach the thread too, once a person has one: an Answered with the
 * caller's words is a logged call, which Messages reads as our move made, and a call nobody picked up is a team
 * note, which changes nobody's move.
 *
 * Pure: the words and the address. The read and the door are `prospectThreadIo.ts`'s.
 */

export const THREAD_DOOR = {
  label: 'Open their thread',
  opening: 'Opening…',
  title: 'Their thread on Messages. A first press starts it from the number and email on this card.',
  failed: 'Their thread did not open.',
} as const

/** Their thread, open over Messages. */
export function threadHref(contactId: string): string {
  return `/messages?thread=${encodeURIComponent(contactId)}`
}

/** How many of a lane's people wait on us in Messages: a contact tied to one of its prospects, in Follow up's Waiting. */
export function waitingOnUs(threads: ReadonlyArray<{ prospect_id: string | null; state: string }>, inLane: (prospectId: string) => boolean): number {
  return threads.filter((t) => t.state === 'waiting' && !!t.prospect_id && inLane(t.prospect_id)).length
}

/** What a call logged on the deck writes on the person's thread. */
export type DeckCallLine =
  /** A call that reached them, with what was said: `log_call`, which Messages reads as our move made. */
  | { kind: 'call'; said: string }
  /** A team note: nobody picked up, or they did and nothing was typed. It changes nobody's move. */
  | { kind: 'note'; body: string }

/** The thread's line for a call the deck logged. `words` is what the caller typed for it, or nothing. */
export function deckCallLine(outcome: 'answered' | 'didnt_answer', words: string | null | undefined): DeckCallLine {
  const typed = (words ?? '').trim()
  if (outcome === 'answered') return typed ? { kind: 'call', said: typed } : { kind: 'note', body: 'Called from Prospects. They answered.' }
  return { kind: 'note', body: typed ? `Called from Prospects. No answer. ${typed}` : 'Called from Prospects. No answer.' }
}

/** What the caller reads when the deck kept the call and the thread did not take its line. */
export function threadLineFailed(reason: string): string {
  return `The call is on the deck. Their Messages thread did not take it: ${reason}`
}
