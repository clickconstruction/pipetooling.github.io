/**
 * The marked copies a job's thread draws on its notes (punch list #497, PR 2). A marked copy's note is written under
 * the copy's own id (`threadNotesOfAdd`), so the notes that may carry one are asked for by id: the copy's row and the
 * row of the photo as taken, as the `uploaded_photos` view holds them, for the tile and the viewer. Browser io, not
 * pure. A reader the photo's policy turns away is handed nothing and reads the note's words alone.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { formatErrorMessage } from '../../utils/errorHandling'
import { UPLOADED_PHOTOS_SELECT, type UploadedPhotoRow } from './uploadedPhotos'

const db = supabase as unknown as SupabaseClient

/** A marked copy on its note: the copy, and the photo it was drawn on when that photo can be read. */
export type MarkedPhotoOnNote = { copy: UploadedPhotoRow; taken: UploadedPhotoRow | null }

/** The copy on each of these notes, keyed by the note's id. A note with no copy is absent. Throws with the reason. */
export async function loadMarkedPhotosOfNotes(noteIds: ReadonlyArray<string>): Promise<Map<string, MarkedPhotoOnNote>> {
  const out = new Map<string, MarkedPhotoOnNote>()
  const ids = Array.from(new Set(noteIds.filter(Boolean)))
  if (ids.length === 0) return out
  const { data: ties, error } = await db.from('job_photo_notes').select('id, marked_of').in('id', ids).not('marked_of', 'is', null).not('added_at', 'is', null)
  if (error) throw new Error(formatErrorMessage(error, 'The marked photos did not read.'))
  const tied = (ties ?? []) as Array<{ id: string; marked_of: string }>
  if (tied.length === 0) return out
  const wanted = Array.from(new Set(tied.flatMap((t) => [t.id, t.marked_of])))
  const { data: rows, error: rowsError } = await db.from('uploaded_photos').select(UPLOADED_PHOTOS_SELECT).eq('source', 'job').in('id', wanted)
  if (rowsError) throw new Error(formatErrorMessage(rowsError, 'The marked photos did not read.'))
  const byId = new Map(((rows ?? []) as UploadedPhotoRow[]).map((r) => [r.id, r]))
  for (const t of tied) {
    const copy = byId.get(t.id)
    if (copy) out.set(t.id, { copy, taken: byId.get(t.marked_of) ?? null })
  }
  return out
}
