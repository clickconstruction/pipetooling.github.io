/**
 * The photos window's door to rename, remove and restore (punch list #306, PR 4). The function is mocked with the
 * shapes it answers. Every id is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ bodies: [] as Array<Record<string, unknown>>, answer: (_body: Record<string, unknown>): { data: unknown; error: unknown } => ({ data: {}, error: null }) }))

vi.mock('../supabase', () => ({
  supabase: {
    functions: {
      invoke: async (_fn: string, opts: { body: Record<string, unknown> }) => {
        calls.bodies.push(opts.body)
        return calls.answer(opts.body)
      },
    },
  },
}))

import { BID_PHOTO_CHANGE_MAX } from './bidPhotos'
import { bidPhotoChangeWords, changeBidPhotos, renameBidPhoto } from './bidPhotoChangeIo'

const BID = '00000000-0000-0000-0000-00000306b001'
const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`

beforeEach(() => {
  calls.bodies = []
  calls.answer = () => ({ data: {}, error: null })
})

describe('a rename', () => {
  it('asks the function and hands back the name Drive kept', async () => {
    calls.answer = () => ({ data: { photo: { id: id(1), name: 'Back door (2)' } }, error: null })
    expect(await renameBidPhoto(BID, id(1), 'Back door')).toEqual({ ok: true, name: 'Back door (2)' })
    expect(calls.bodies).toEqual([{ action: 'rename', bid_id: BID, photo_id: id(1), name: 'Back door' }])
  })

  it('says the function\'s own words when it is refused', async () => {
    calls.answer = () => ({ data: { error: 'Only the person who added this photo, or the office, can change it.' }, error: null })
    expect(await renameBidPhoto(BID, id(1), 'Back door')).toEqual({ ok: false, error: 'Only the person who added this photo, or the office, can change it.' })
  })
})

describe('a remove and a restore', () => {
  it('hands back what went and what was held, each with its reason', async () => {
    calls.answer = () => ({ data: { done: [id(1)], held: [{ id: id(2), why: 'It is already removed.' }] }, error: null })
    expect(await changeBidPhotos('remove', BID, [id(1), id(2)])).toEqual({ done: [id(1)], held: [{ id: id(2), why: 'It is already removed.' }] })
    expect(calls.bodies).toEqual([{ action: 'remove', bid_id: BID, photo_ids: [id(1), id(2)] }])
    await changeBidPhotos('restore', BID, [id(1)])
    expect(calls.bodies[1]).toEqual({ action: 'restore', bid_id: BID, photo_ids: [id(1)] })
  })

  it('sends a long list in the function\'s own size, and keeps going past a call that fails', async () => {
    const many = Array.from({ length: BID_PHOTO_CHANGE_MAX + 3 }, (_, i) => id(i + 1))
    calls.answer = (body) => ((body.photo_ids as string[]).length === BID_PHOTO_CHANGE_MAX ? { data: { error: 'Drive did not answer.' }, error: null } : { data: { done: body.photo_ids, held: [] }, error: null })
    const out = await changeBidPhotos('remove', BID, many)
    expect(calls.bodies.map((b) => (b.photo_ids as string[]).length)).toEqual([BID_PHOTO_CHANGE_MAX, 3])
    // The first call failed whole: each of its photos is held with that reason, and the second call still went.
    expect(out.done).toEqual(many.slice(BID_PHOTO_CHANGE_MAX))
    expect(out.held).toHaveLength(BID_PHOTO_CHANGE_MAX)
    expect(out.held[0]).toEqual({ id: id(1), why: 'Drive did not answer.' })
  })

  it('asks nothing for an empty list', async () => {
    expect(await changeBidPhotos('remove', BID, [])).toEqual({ done: [], held: [] })
    expect(calls.bodies).toEqual([])
  })
})

describe('what the window says after', () => {
  it('names the one photo removed and where it went, or counts several', () => {
    expect(bidPhotoChangeWords('remove', { done: [id(1)], held: [] }, 'Back door')).toEqual({ line: 'Removed Back door. It is in Drive’s trash for 30 days.', head: null, tone: 'success' })
    expect(bidPhotoChangeWords('remove', { done: [id(1), id(2)], held: [] }, null).line).toBe('Removed 2 photos. They are in Drive’s trash for 30 days.')
  })

  it('says what did not go, and that it stays with its reason', () => {
    const out = bidPhotoChangeWords('remove', { done: [id(1)], held: [{ id: id(2), why: 'It is already removed.' }] }, null)
    expect(out.line).toBe('Removed 1 photo. 1 did not remove.')
    expect(out.head).toBe('1 photo did not remove. It stays here with the reason.')
    expect(out.tone).toBe('warning')
  })

  it('says a restore plainly', () => {
    expect(bidPhotoChangeWords('restore', { done: [id(1), id(2)], held: [] }, null).line).toBe('Put back 2 photos.')
    expect(bidPhotoChangeWords('restore', { done: [], held: [{ id: id(1), why: 'Drive no longer has this photo.' }] }, null).tone).toBe('error')
  })
})
