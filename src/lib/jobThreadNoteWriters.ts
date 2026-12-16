/**
 * A job's notes with every writer named that can be (finding 1105, punch list #498).
 *
 * The job window reads a note's writer through an embed of `users`. A helper or a sub sees few rows there, so a
 * note the office wrote comes back with no writer, and the window's *Last note* row then reads *Someone*. The
 * writers a read left bare are asked of the names function, which answers a name alone to anyone signed in. It is
 * the mend My jobs took in v2.9716 (`nameBareWriters`, `jobMode/myJobsIo.ts`), on the job window's own row shape.
 *
 * The ask fails quiet: the rows then stay as they were read.
 */
import type { JobThreadNoteRow } from './jobThreadActivityItem'
import { fetchUserDisplayNames } from './userDisplayNames'

/** The writers a read left bare, each once, in the order met. A row with no writer id is not asked for. */
export function bareThreadWriterIds(rows: readonly JobThreadNoteRow[]): string[] {
  const ids = new Set<string>()
  for (const r of rows) if (r.author_user_id && !r.author?.name?.trim()) ids.add(r.author_user_id)
  return [...ids]
}

/**
 * The rows with a name on each one the read left bare, from the names function's rows. A name the read gave stays.
 * A writer the function does not name, or names with nothing, stays bare.
 */
export function withThreadWriterNames(rows: readonly JobThreadNoteRow[], named: ReadonlyArray<{ id: string; name: string | null }>): JobThreadNoteRow[] {
  const byId = new Map<string, string>()
  for (const n of named) {
    const name = (n.name ?? '').trim()
    if (n.id && name) byId.set(n.id, name)
  }
  if (byId.size === 0) return [...rows]
  return rows.map((r) => (r.author_user_id && !r.author?.name?.trim() && byId.has(r.author_user_id) ? { ...r, author: { name: byId.get(r.author_user_id)! } } : r))
}

/**
 * The rows with their bare writers named, by one ask. No bare writer, no ask. The asker is handed in so a test can
 * stand in for it; a failed ask leaves the rows as read.
 */
export async function nameBareThreadWriters(
  rows: readonly JobThreadNoteRow[],
  ask: (ids: string[]) => Promise<ReadonlyArray<{ id: string; name: string | null }>> = fetchUserDisplayNames,
): Promise<JobThreadNoteRow[]> {
  const bare = bareThreadWriterIds(rows)
  if (bare.length === 0) return [...rows]
  const named = await ask(bare).catch(() => [])
  return withThreadWriterNames(rows, named)
}
