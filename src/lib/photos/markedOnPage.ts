/**
 * Marked copies on Documents → Photos (punch list #497, PR 3): which rows of the page say *marked*, and where
 * **See it as taken** goes from an opened copy.
 *
 * The Job photos window holds one job's photos whole, so the photo a copy was drawn on is on its list or is gone.
 * This page is every job's, read a page at a time and narrowed by the server, so that photo may not be among the
 * rows shown. The ties are read by the rows shown, and a photo that is off the page is read by its id and opened
 * by itself. Pure: the reads are `jobPhotoNotesIo.ts`.
 */
import type { UploadedPhotoRow } from './uploadedPhotos'

type Row = Pick<UploadedPhotoRow, 'source' | 'id'>
type Ties = Pick<ReadonlyMap<string, string>, 'get'> | null | undefined

/** The ids the ties are asked for: the job photos among the rows shown, each once. A report's, a bid's or a box's photo carries no tie. */
export function jobPhotoIdsOnPage(rows: ReadonlyArray<Row>): string[] {
  return [...new Set(rows.filter((r) => r.source === 'job').map((r) => r.id))]
}

/** True when the row is a marked copy: a job photo with a tie read. */
export function isMarkedOnPage(row: Row | null | undefined, takenOf: Ties): boolean {
  return row?.source === 'job' && Boolean(takenOf?.get(row.id))
}

/** The photos as taken that are not among the rows shown, each once: what is read by id. */
export function takenIdsOffPage(rows: ReadonlyArray<Row>, takenOf: Ties): string[] {
  const here = new Set(jobPhotoIdsOnPage(rows))
  const out = new Set<string>()
  for (const r of rows) {
    if (!isMarkedOnPage(r, takenOf)) continue
    const takenId = takenOf!.get(r.id)!
    if (!here.has(takenId)) out.add(takenId)
  }
  return [...out]
}

/** Where **See it as taken** goes: a place among the rows shown, or a row read from off the page. */
export type AsTakenOnPage<R> = { kind: 'onPage'; index: number } | { kind: 'offPage'; row: R }

/**
 * From an opened row, the photo it was drawn on. Among the rows shown it is a place in that list, and the viewer
 * walks to it. Off the page it is the row that was read by id, opened by itself. Null when the opened row is not a
 * marked copy, or when its photo is neither shown nor read: the chip then stands with no press.
 */
export function asTakenOnPage<R extends Row>(input: { rows: ReadonlyArray<R>; open: R | null | undefined; takenOf: Ties; offPage: Pick<ReadonlyMap<string, R>, 'get'> | null | undefined }): AsTakenOnPage<R> | null {
  const { open } = input
  if (!open || !isMarkedOnPage(open, input.takenOf)) return null
  const takenId = input.takenOf!.get(open.id)!
  const index = input.rows.findIndex((r) => r.source === 'job' && r.id === takenId)
  if (index >= 0) return { kind: 'onPage', index }
  const row = input.offPage?.get(takenId)
  return row ? { kind: 'offPage', row } : null
}
