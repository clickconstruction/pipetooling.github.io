/**
 * The marked copies among a list of photos that is not one job's (punch list #497, PR 3): Documents → Photos reads
 * them by the rows shown. Answers each copy's id with the id of the photo it was drawn on, and the photos as taken
 * that are not among the rows, read by id. The rules are `lib/photos/markedOnPage.ts`.
 *
 * Both are extras. A read of the ties that fails draws the list without the chip, and a photo as taken that does
 * not read leaves its copy's chip with no press.
 */
import { useEffect, useMemo, useState } from 'react'
import { jobPhotoIdsOnPage, takenIdsOffPage } from '../lib/photos/markedOnPage'
import { supabaseMarkedOnPageIo, type MarkedOnPageIo } from '../lib/photos/jobPhotoNotesIo'
import type { UploadedPhotoRow } from '../lib/photos/uploadedPhotos'

const NO_TIES: ReadonlyMap<string, string> = new Map()
const NONE_OFF_PAGE: ReadonlyMap<string, UploadedPhotoRow> = new Map()

export function useMarkedOnPage(rows: ReadonlyArray<UploadedPhotoRow>, givenIo?: MarkedOnPageIo): { takenOf: ReadonlyMap<string, string>; offPage: ReadonlyMap<string, UploadedPhotoRow> } {
  const io = useMemo(() => givenIo ?? supabaseMarkedOnPageIo(), [givenIo])
  const [takenOf, setTakenOf] = useState<ReadonlyMap<string, string>>(NO_TIES)
  const [offPage, setOffPage] = useState<ReadonlyMap<string, UploadedPhotoRow>>(NONE_OFF_PAGE)
  useEffect(() => {
    const ids = jobPhotoIdsOnPage(rows)
    if (ids.length === 0) {
      setTakenOf(NO_TIES)
      setOffPage(NONE_OFF_PAGE)
      return
    }
    let live = true
    void (async () => {
      const ties = await io.copies(ids).catch(() => NO_TIES)
      if (!live) return
      setTakenOf(ties)
      const away = takenIdsOffPage(rows, ties)
      const found = away.length > 0 ? await io.taken(away).catch(() => []) : []
      if (!live) return
      setOffPage(found.length > 0 ? new Map(found.map((r) => [r.id, r])) : NONE_OFF_PAGE)
    })()
    return () => {
      live = false
    }
  }, [io, rows])
  return { takenOf, offPage }
}
