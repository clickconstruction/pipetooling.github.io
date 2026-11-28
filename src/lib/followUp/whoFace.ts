/**
 * Who has a conversation, as a face (v2.8768, the owner's pick A of 2026-11-28): the look `WhoHasItPill` draws on a
 * Follow up row and in a folded thread header in place of its words. Three looks that read apart with no colour:
 * a teammate's letters on a tint, your own on a solid fill inside a ring, and an empty dashed ring with a plus when
 * nobody has it. A moon rides the face while whoever has it is off, or the whole office when nobody does. The words
 * the pill said stay as the face's name and its hover (`queue.ts`'s `hasPillWords`, `whoIsOff.ts`). Pure.
 */
import { backAt, backWords, type PushHoursByUser } from '../messages/pushHours'

export type WhoFaceKind = 'mine' | 'theirs' | 'nobody'

/** Which of the three looks a face wears. */
export function whoFaceKind(has: string | null | undefined, mine: boolean): WhoFaceKind {
  if (!has?.trim()) return 'nobody'
  return mine ? 'mine' : 'theirs'
}

/** What an empty face draws: a plus, never the ? a row's own circle draws for a sender nobody has named. */
export const NOBODY_FACE = '+'

const wordsOf = (name: string): string[] => name.trim().split(/\s+/).filter(Boolean)

/** A name's initials: the first letters of its first two words. */
export function initialsOf(name: string): string {
  return wordsOf(name)
    .map((w) => w[0]!.toUpperCase())
    .join('')
    .slice(0, 2)
}

const startOf = (name: string, letters: number): string => (wordsOf(name)[0] ?? '').slice(0, letters).toLowerCase()

/**
 * The letters a person's face draws: their initials, or the shortest start of their first name, two letters then
 * three, that no teammate shares, when a teammate's initials are the same. Wendi and William are *We* and *Wi*; Rosa
 * and Robert are *Ros* and *Rob*. `team` is everyone a face may show, this person among them or not.
 */
export function faceLetters(name: string, team: readonly string[]): string {
  const own = name.trim().toLowerCase()
  const others = team.map((t) => t.trim()).filter((t) => t && t.toLowerCase() !== own)
  const initials = initialsOf(name)
  if (!others.some((o) => initialsOf(o) === initials)) return initials
  const first = wordsOf(name)[0] ?? ''
  for (const letters of [2, 3]) {
    if (first.length < letters) break
    const start = startOf(name, letters)
    if (!others.some((o) => startOf(o, letters) === start)) return start[0]!.toUpperCase() + start.slice(1)
  }
  return initials
}

/** A teammate's row in the window while their Push me hours are closed: "off until 6 AM". '' while they are pushed. */
export function teammateOffWords(userId: string, hours: PushHoursByUser | undefined, now: string): string {
  if (!hours) return ''
  const back = backAt(now, hours.get(userId) ?? null)
  return back ? `off until ${backWords(back, now)}` : ''
}

/** The window's words (v2.8768): a title that asks the New row's own question, and the label over the name box. */
export const WHO_WINDOW_WORDS = {
  title: 'Who has it?',
  /** Over the name box while *I'll take it* is offered above it. */
  orHandTo: 'Or hand it to someone',
  /** Over the name box when it is yours already, so there is nothing to take. */
  handTo: 'Hand it to someone',
} as const
