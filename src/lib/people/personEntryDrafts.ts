/**
 * The entry composer's draft on a person's HR file, kept with the person it was started on (punch list #315, the
 * audit of 2026-11-20). The file's panel is not remounted when the roster opens another person, so words typed about
 * one person stood in the composer on the next person's file, one press from being filed there. Clearing them would
 * lose a person's typing. So a draft is set aside under its person when the panel moves on, and is handed back when
 * that person's file opens again. Nothing is cleared and nothing follows the panel.
 *
 * Pure. The files and the theme picks are the panel's own types, so they ride as type parameters. Kept in memory
 * alone: leaving the HR tab or reloading the page drops every draft, as it always has.
 */
import { val } from '../valuesInPlace'

/** A composer draft as the panel holds it. `F` is a file waiting to be kept, `M` the theme picks, `T` a link pick. */
export type EntryDraft<F, M, T> = { open: boolean; date: string; source: string; content: string; files: F[]; mark: M; targets: T[] }

/** A draft set aside, with the name of the person it was started on. */
export type ParkedEntryDraft<F, M, T> = EntryDraft<F, M, T> & { personName: string }

export type ParkedEntryDrafts<F, M, T> = ReadonlyMap<string, ParkedEntryDraft<F, M, T>>

/** Whether a draft holds anything a person made: typed words, a file, or a pick of what the entry corrects. */
export function entryDraftHoldsWork<F, M, T>(draft: EntryDraft<F, M, T>): boolean {
  return draft.content.trim() !== '' || draft.files.length > 0 || draft.targets.length > 0
}

/** Set a person's draft aside. One that holds nothing is not kept, and takes any older one for that person with it. */
export function parkEntryDraft<F, M, T>(kept: ParkedEntryDrafts<F, M, T>, personId: string, personName: string, draft: EntryDraft<F, M, T>): ParkedEntryDrafts<F, M, T> {
  const next = new Map(kept)
  if (entryDraftHoldsWork(draft)) next.set(personId, { ...draft, personName })
  else next.delete(personId)
  return next
}

/** The draft a person's file opens on: the one set aside for them, handed back and no longer kept, or a fresh one. */
export function takeEntryDraft<F, M, T>(kept: ParkedEntryDrafts<F, M, T>, personId: string, fresh: EntryDraft<F, M, T>): { draft: EntryDraft<F, M, T>; kept: ParkedEntryDrafts<F, M, T> } {
  const mine = kept.get(personId)
  if (!mine) return { draft: fresh, kept }
  const next = new Map(kept)
  next.delete(personId)
  return {
    draft: { open: mine.open, date: mine.date, source: mine.source, content: mine.content, files: mine.files, mark: mine.mark, targets: mine.targets },
    kept: next,
  }
}

/**
 * The line a file shows while a draft waits on another person's file, or null. It names the person when there is one,
 * marked as a value (`val`), so the panel draws the name apart from the words.
 */
export function parkedEntryDraftWords<F, M, T>(kept: ParkedEntryDrafts<F, M, T>, personId: string): string | null {
  const others = [...kept.entries()].filter(([id]) => id !== personId).map(([, d]) => d.personName.trim())
  if (others.length === 0) return null
  if (others.length === 1) return others[0] ? `An entry you started on ${val('person', others[0])}’s file is kept there.` : 'An entry you started on another file is kept there.'
  return `Entries you started on ${val('count', `${others.length} other files`)} are kept there.`
}
