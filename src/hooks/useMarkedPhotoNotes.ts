import { useEffect, useRef, useState } from 'react'
import { loadMarkedPhotosOfNotes, type MarkedPhotoOnNote } from '../lib/photos/markedPhotoNotesIo'

/**
 * The marked copy on each note of a thread (punch list #497, PR 2): one read for the notes the thread has not asked
 * about yet, never one a note. The caller hands the ids of the notes whose words are a marked copy's
 * (`markedNoteIds`), so a thread with none reads nothing. A read that fails draws no picture and never throws, since
 * the words of a note matter more than its picture; those ids are asked again when the list next changes.
 */
export function useMarkedPhotoNotes(noteIds: ReadonlyArray<string>, load: typeof loadMarkedPhotosOfNotes = loadMarkedPhotosOfNotes): ReadonlyMap<string, MarkedPhotoOnNote> {
  const [found, setFound] = useState<Map<string, MarkedPhotoOnNote>>(() => new Map())
  const askedRef = useRef<Set<string>>(new Set())
  const key = Array.from(new Set(noteIds.filter(Boolean))).sort().join('\u0001')
  useEffect(() => {
    const fresh = (key ? key.split('\u0001') : []).filter((id) => !askedRef.current.has(id))
    if (fresh.length === 0) return
    for (const id of fresh) askedRef.current.add(id)
    load(fresh).then(
      (photos) => {
        if (photos.size === 0) return
        setFound((prev) => {
          const next = new Map(prev)
          for (const [id, photo] of photos) next.set(id, photo)
          return next
        })
      },
      () => {
        for (const id of fresh) askedRef.current.delete(id)
      },
    )
  }, [key, load])
  return found
}
