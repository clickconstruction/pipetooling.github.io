/**
 * Materials on site: the office's own low mark on a part (punch list #503, call 2).
 *
 * The app calls a part low from how fast a site used it (`runningLow.ts`). Nobody is asked for a mark. On a part the
 * pace gets wrong the office may set its own: a count, kept on the part in the parts book (`material_parts.low_mark`),
 * so it is the same on every site. A part with a mark is low at or under it, whatever the pace says.
 *
 *   * **Empty is no mark.** The part is then low by its pace alone. Nothing is ever asked for.
 *   * **A mark is a whole number from 1 up**, held to the ledger's own cap on a count.
 *   * **A part known only by a typed name carries none.** It has no row in the parts book.
 *   * **Every signed-in seat reads the marks.** A helper and a subcontractor read no row of the parts book, so the
 *     marks reach every seat through one function that hands out part id and mark and nothing else
 *     (`part_low_marks()`, the owner's word of 2026-12-10).
 *
 * Pure: nothing here reads or writes (`lowMarkIo.ts` does). `marksByKey` makes the map `runningLowRows` takes as
 * `marks`. The site's screen, the Tally's On site tab and the Job Mode card each hand it in (`useLowMarks`,
 * `runningLowDoorIo.ts`).
 */

/** A mark is a whole number between these. The upper one is the ledger's own cap on a count. */
export const LOW_MARK_MIN = 1
export const LOW_MARK_MAX = 100_000

/** The field's name on the part's window. */
export const LOW_MARK_LABEL = 'Low on site at'

/** A stored mark as the kernel reads it: a whole number in its range, or none. */
export function lowMarkOf(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
  if (!Number.isInteger(n) || n < LOW_MARK_MIN || n > LOW_MARK_MAX) return null
  return n
}

/** Why a typed mark cannot be kept, or null when it can. An empty field is no mark, and that can be kept. */
export function lowMarkCheck(draft: string): string | null {
  const text = draft.trim().replace(/,/g, '')
  if (text === '') return null
  const n = Number(text)
  if (!Number.isInteger(n)) return 'Type a whole number, or leave it empty for no mark.'
  if (n < LOW_MARK_MIN) return 'Type 1 or more, or leave it empty for no mark.'
  if (n > LOW_MARK_MAX) return `Type a number up to ${LOW_MARK_MAX.toLocaleString('en-US')}.`
  return null
}

/** The mark a typed field holds: a count, or none for an empty field and for one that cannot be kept. */
export function lowMarkFromDraft(draft: string): number | null {
  if (lowMarkCheck(draft)) return null
  return lowMarkOf(draft.trim().replace(/,/g, ''))
}

/** The field's text for a stored mark: the count, or empty for none. */
export function lowMarkDraft(mark: number | null): string {
  return mark == null ? '' : String(mark)
}

/** True when the field holds another mark than the part had. A field that cannot be kept changes nothing. */
export function lowMarkChanged(was: number | null, draft: string): boolean {
  if (lowMarkCheck(draft)) return false
  return lowMarkFromDraft(draft) !== was
}

/** The line under the field: what the typed mark will do, or why it cannot be kept. */
export function lowMarkHint(draft: string): string {
  const why = lowMarkCheck(draft)
  if (why) return why
  const mark = lowMarkFromDraft(draft)
  if (mark == null) return 'Blank means no mark. The app calls a part low from how fast a site uses it.'
  return `Low on every site with ${mark.toLocaleString('en-US')} or fewer on hand, whatever the pace.`
}

/** A part's row as the feed reads it. */
export type PartLowMark = { id: string; low_mark: unknown }

/**
 * The marks keyed as By part keys a row (`rollKey`'s `id:` key, then `canon` for the names a person joined on the
 * site's screen): the map `runningLowRows` takes as `marks`. Two marked parts joined into one row keep the higher
 * mark, which errs to saying low.
 */
export function marksByKey(parts: ReadonlyArray<PartLowMark>, canon: (key: string) => string = (key) => key): Map<string, number> {
  const out = new Map<string, number>()
  for (const p of parts) {
    const mark = lowMarkOf(p.low_mark)
    if (mark == null) continue
    const key = canon(`id:${p.id}`)
    const cur = out.get(key)
    if (cur == null || mark > cur) out.set(key, mark)
  }
  return out
}
