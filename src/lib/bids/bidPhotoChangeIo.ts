/**
 * The photos window's door to the three asks that change a bid's photo (punch list #306, PR 4): rename, remove and
 * restore, through the `bid-photos` function. The function holds who may (the person who added the photo and the
 * office) and what it will touch (a file in the bid's own photo folder, by Drive's trash, never a delete).
 *
 * A remove and a restore act on what is ready: the function hands back what went and what it held with the reason. A
 * list longer than the function takes is sent in its size, and a call that fails whole holds its own photos with that
 * reason while the next call still goes.
 *
 * **It calls what only a deployed function answers**: `rename`, `remove` and `restore` are in `bid-photos` since
 * v2.8831, which waits on its deploy. No screen calls this file yet.
 *
 * Browser io, with the words the window says after. Not pure.
 */
import { supabase } from '../supabase'
import { batchOutcomeWords, type BatchOutcome } from '../batchWords'
import { formatErrorMessage } from '../../utils/errorHandling'
import { fnProblem, type FnResult } from '../gc/gcIo'
import { BID_PHOTO_CHANGE_MAX } from './bidPhotos'

const FN = 'bid-photos'

/** What a remove or a restore did: the photos that went, and the ones held with their reason. */
export type BidPhotoChangeResult = { done: string[]; held: Array<{ id: string; why: string }> }

/** Rename one photo. The name handed back is the one Drive kept, which may carry a *(2)*. */
export async function renameBidPhoto(bidId: string, photoId: string, name: string): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  try {
    const r = (await supabase.functions.invoke(FN, { body: { action: 'rename', bid_id: bidId, photo_id: photoId, name } })) as FnResult
    const problem = await fnProblem(r, 'The photo was not renamed.')
    if (problem) return { ok: false, error: problem }
    const kept = (r.data as { photo?: { name?: string } } | null)?.photo?.name
    return { ok: true, name: typeof kept === 'string' && kept ? kept : name }
  } catch (e) {
    return { ok: false, error: formatErrorMessage(e, 'The photo was not renamed.') }
  }
}

/** Remove photos, or put removed ones back. It never throws: a call that fails holds its photos with the reason. */
export async function changeBidPhotos(action: 'remove' | 'restore', bidId: string, photoIds: readonly string[]): Promise<BidPhotoChangeResult> {
  const out: BidPhotoChangeResult = { done: [], held: [] }
  const fallback = action === 'remove' ? 'The photos were not removed.' : 'The photos were not put back.'
  for (let at = 0; at < photoIds.length; at += BID_PHOTO_CHANGE_MAX) {
    const ids = photoIds.slice(at, at + BID_PHOTO_CHANGE_MAX)
    let why: string | null = null
    try {
      const r = (await supabase.functions.invoke(FN, { body: { action, bid_id: bidId, photo_ids: ids } })) as FnResult
      why = await fnProblem(r, fallback)
      if (!why) {
        const d = (r.data ?? {}) as Partial<BidPhotoChangeResult>
        out.done.push(...(Array.isArray(d.done) ? d.done : []))
        out.held.push(...(Array.isArray(d.held) ? d.held : []))
      }
    } catch (e) {
      why = formatErrorMessage(e, fallback)
    }
    if (why) for (const id of ids) out.held.push({ id, why })
  }
  return out
}

/**
 * What the window says after a remove or a restore. One photo removed is named, with where it went, as the drawing's
 * toast says it. Several are counted. Anything held is counted, and the head over its list says it stays with its reason.
 */
export function bidPhotoChangeWords(action: 'remove' | 'restore', result: BidPhotoChangeResult, oneName: string | null): BatchOutcome {
  const done = result.done.length
  const failed = result.held.length
  const base = batchOutcomeWords(action === 'remove' ? { verb: 'remove', past: 'removed', done, failed, noun: 'photo' } : { verb: 'put back', past: 'put back', done, failed, noun: 'photo' })
  if (action !== 'remove' || failed > 0 || done === 0) return base
  const trash = done === 1 ? 'It is in Drive’s trash for 30 days.' : 'They are in Drive’s trash for 30 days.'
  return { ...base, line: done === 1 && oneName ? `Removed ${oneName}. ${trash}` : `${base.line} ${trash}` }
}
