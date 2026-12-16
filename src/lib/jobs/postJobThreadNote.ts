import { supabase } from '../supabase'
import { DatabaseError, withSupabaseRetry } from '../../utils/errorHandling'

/**
 * Plain thread-note insert for hosts without the useJobThreadNotes hook
 * (e.g. JobFormModal's "% done" auto-note). No optimistic UI — realtime and
 * the next stats fetch pick it up. Returns false instead of throwing so
 * callers can treat the note as best-effort.
 *
 * `noteId` (punch list #497, PR 2): a note written under an id the caller holds, the id of the marked copy it carries.
 * Such a note is written once. A second try that finds it there is the note told, so a replay never doubles it.
 */
export async function postJobThreadNoteBody(jobId: string, authorUserId: string, body: string, noteId?: string): Promise<boolean> {
  const trimmed = body.trim()
  if (!jobId || !authorUserId || !trimmed) return false
  try {
    await withSupabaseRetry(
      async () =>
        supabase.from('jobs_ledger_thread_notes').insert({
          ...(noteId ? { id: noteId } : null),
          job_id: jobId,
          author_user_id: authorUserId,
          body: trimmed,
        }),
      'post job thread note',
    )
    return true
  } catch (e) {
    if (noteId && e instanceof DatabaseError && e.code === '23505') return true
    return false
  }
}
