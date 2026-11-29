/**
 * Changing a bid's photos from the photos window (punch list #306, PR 4): a rename, a remove with its Undo, Select
 * with its counted press, and a download. The asks go to the `bid-photos` function through the window's io. A remove
 * acts on what is ready: what went leaves the grid at once with an Undo, and what the function held stays, named with
 * its reason. The rules are `lib/bids/bidPhotoChange.ts`.
 */
import { useCallback, useMemo, useState } from 'react'
import { useToastContext } from '../../contexts/ToastContext'
import { bidPhotoChangeWords } from '../../lib/bids/bidPhotoChangeIo'
import { BID_PHOTO_CHANGE_WORDS, changeableIds, downloadFileName, heldLines, renamedRows, withoutRows, type BidPhotoCaller } from '../../lib/bids/bidPhotoChange'
import { BID_PHOTO_WORDS, type BidPhotoRow } from '../../lib/bids/bidPhotoWindow'
import type { BidPhotosWindowIo } from '../../lib/bids/bidPhotosIo'
import { saveBlobAs } from '../../lib/storageSave'

export interface BidPhotoChangesInput {
  bidId: string
  io: BidPhotosWindowIo
  photos: readonly BidPhotoRow[]
  previews: Record<string, string>
  caller: BidPhotoCaller
  /** The rows as they now stand, after a rename or a remove the function took. */
  setPhotos: (next: (rows: BidPhotoRow[]) => BidPhotoRow[]) => void
  /** Read the bid's photos again: after an Undo, which brings rows back. */
  reread: () => void
  /** The board's count is behind: a photo left or came back. */
  onChanged?: () => void
}

/** The photos the function would not change, for the line the window keeps on the screen. */
export interface BidPhotoHeld {
  head: string
  lines: Array<{ id: string; name: string; why: string }>
}

export interface BidPhotoChanges {
  /** The photos this person may rename or remove. */
  mine: ReadonlySet<string>
  selecting: boolean
  picked: ReadonlySet<string>
  busy: boolean
  held: BidPhotoHeld | null
  startSelect: () => void
  cancelSelect: () => void
  toggle: (id: string) => void
  removePicked: () => Promise<void>
  removeOne: (row: BidPhotoRow) => Promise<void>
  /** Rejects with the function's reason, for the field to show under itself. */
  rename: (row: BidPhotoRow, name: string) => Promise<void>
  download: (row: BidPhotoRow) => Promise<void>
  clearHeld: () => void
}

export function useBidPhotoChanges({ bidId, io, photos, previews, caller, setPhotos, reread, onChanged }: BidPhotoChangesInput): BidPhotoChanges {
  const { showToast, showActionToast } = useToastContext()
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [held, setHeld] = useState<BidPhotoHeld | null>(null)
  const mine = useMemo(() => changeableIds(caller, photos), [caller, photos])

  const undo = useCallback(
    async (ids: readonly string[]) => {
      const result = await io.change('restore', bidId, ids)
      const words = bidPhotoChangeWords('restore', result, null)
      showToast(words.line, words.tone)
      if (result.held.length) setHeld({ head: words.head ?? words.line, lines: heldLines(result.held, [], BID_PHOTO_WORDS.plainName) })
      if (result.done.length) {
        reread()
        onChanged?.()
      }
    },
    [io, bidId, showToast, reread, onChanged],
  )

  const remove = useCallback(
    async (rows: readonly BidPhotoRow[]) => {
      if (rows.length === 0 || busy) return
      setBusy(true)
      setHeld(null)
      try {
        const result = await io.change('remove', bidId, rows.map((r) => r.id))
        const one = result.done.length === 1 ? rows.find((r) => r.id === result.done[0]) : null
        const words = bidPhotoChangeWords('remove', result, one ? one.name.trim() || BID_PHOTO_WORDS.plainName : null)
        if (result.held.length) setHeld({ head: words.head ?? words.line, lines: heldLines(result.held, rows, BID_PHOTO_WORDS.plainName) })
        if (result.done.length === 0) {
          showToast(words.line, words.tone)
          return
        }
        const done = [...result.done]
        setPhotos((now) => withoutRows(now, done))
        setPicked(new Set())
        setSelecting(false)
        onChanged?.()
        // One Undo stands at a time for a bid: a second remove's line takes the first one's place.
        showActionToast(words.line, { label: BID_PHOTO_CHANGE_WORDS.undo, onClick: () => void undo(done) }, { type: words.tone, key: `bid-photos-removed:${bidId}` })
      } finally {
        setBusy(false)
      }
    },
    [busy, io, bidId, setPhotos, onChanged, showToast, showActionToast, undo],
  )

  const rename = useCallback(
    async (row: BidPhotoRow, name: string) => {
      const out = await io.rename(bidId, row.id, name)
      if (!out.ok) throw new Error(out.error)
      setPhotos((now) => renamedRows(now, row.id, out.name))
    },
    [io, bidId, setPhotos],
  )

  const download = useCallback(
    async (row: BidPhotoRow) => {
      // Drive's copy comes through the function, since the person may have no Drive access. A waiting photo is the app's own.
      const made = row.drive_file_id ? await io.full(bidId, row.drive_file_id).catch(() => null) : null
      const url = made ?? previews[row.id] ?? null
      try {
        if (!url) throw new Error('no picture')
        const blob = await (await fetch(url)).blob()
        saveBlobAs(blob, downloadFileName(row, blob.type, BID_PHOTO_WORDS.plainName))
      } catch {
        showToast(BID_PHOTO_CHANGE_WORDS.noDownload, 'warning')
      } finally {
        if (made) URL.revokeObjectURL(made)
      }
    },
    [io, bidId, previews, showToast],
  )

  return {
    mine,
    selecting,
    picked,
    busy,
    held,
    startSelect: () => {
      setPicked(new Set())
      setSelecting(true)
    },
    cancelSelect: () => {
      setPicked(new Set())
      setSelecting(false)
    },
    toggle: (id) =>
      setPicked((now) => {
        if (!mine.has(id)) return now
        const next = new Set(now)
        if (!next.delete(id)) next.add(id)
        return next
      }),
    removePicked: () => remove(photos.filter((r) => picked.has(r.id))),
    removeOne: (row) => remove([row]),
    rename,
    download,
    clearHeld: () => setHeld(null),
  }
}
