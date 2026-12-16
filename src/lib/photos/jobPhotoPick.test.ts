/**
 * Punch list #501, step 4: what takes a tick in the Job photos grid, how many, and the bar's words.
 */
import { describe, expect, it } from 'vitest'
import { JOB_PHOTO_SHARE_MAX } from './jobPhotoShare'
import { PICK_FULL_WORDS, pickHead, pickHold, pickHoldWords, pickHolds, pickOwnWords, pickReadWords, pickStanding, pickTileLabel, pickToggle, pickedShots, type PickItem } from './jobPhotoPick'

function item(id: string, over: Partial<PickItem['row']> = {}, flags: { hand?: boolean; fromBid?: boolean } = {}): PickItem {
  return { hand: flags.hand ?? false, fromBid: flags.fromBid, row: { id, source: 'job', bytes: 310_000, original_bytes: 4_200_000, caption: 'Cleanout by the back fence', stage_name: 'Rough In', ...over } }
}

describe('pickHold', () => {
  it('a photo added in the window and shrunk takes a tick', () => {
    expect(pickHold(item('n1'))).toBeNull()
  })

  it('a report’s, a text’s, a bid’s and a hand-added photo take none', () => {
    expect(pickHold(item('r1', { source: 'report' }))).toBe('other')
    expect(pickHold(item('m1', { source: 'message' }))).toBe('other')
    expect(pickHold(item('b1', {}, { fromBid: true }))).toBe('other')
    expect(pickHold(item('drive:d9', {}, { hand: true }))).toBe('other')
  })

  it('a photo that went as the camera made it takes none: its two sizes are the same, or one is not known', () => {
    expect(pickHold(item('n2', { bytes: 4_200_000, original_bytes: 4_200_000 }))).toBe('raw')
    expect(pickHold(item('n3', { bytes: 0 }))).toBe('raw')
    expect(pickHold(item('n4', { original_bytes: 0 }))).toBe('raw')
  })

  it('counts each reason', () => {
    expect(pickHolds([item('n1'), item('r1', { source: 'report' }), item('m1', { source: 'message' }), item('n2', { bytes: 5, original_bytes: 5 })])).toEqual({ other: 2, raw: 1, pickable: 1 })
  })
})

describe('pickToggle', () => {
  it('puts a tick on and takes it off, keeping the order picked', () => {
    expect(pickToggle([], 'a')).toEqual({ picked: ['a'], full: false })
    expect(pickToggle(['a', 'b'], 'c')).toEqual({ picked: ['a', 'b', 'c'], full: false })
    expect(pickToggle(['a', 'b', 'c'], 'b')).toEqual({ picked: ['a', 'c'], full: false })
  })

  it('refuses a tick past the most that go at once, and still takes one off', () => {
    const ten = Array.from({ length: JOB_PHOTO_SHARE_MAX }, (_, i) => `p${i}`)
    expect(pickToggle(ten, 'one-more')).toEqual({ picked: ten, full: true })
    expect(pickToggle(ten, 'p3').picked).toHaveLength(JOB_PHOTO_SHARE_MAX - 1)
    expect(PICK_FULL_WORDS).toBe('10 go at once. Untick one to pick another.')
  })
})

describe('the picked photos', () => {
  const items = [item('n1'), item('n2', { caption: 'Rough In' }), item('n3', { caption: 'Job photo', stage_name: '' }), item('r1', { source: 'report' })]

  it('a pick that left the list, or takes no tick, is let go', () => {
    expect(pickStanding(['n2', 'gone', 'r1', 'n1'], items)).toEqual(['n2', 'n1'])
  })

  it('travel with their own words alone: never the stage’s name or the stand-in words', () => {
    expect(pickOwnWords({ caption: ' Main shutoff, garage wall ', stage_name: 'Top Out' })).toBe('Main shutoff, garage wall')
    expect(pickedShots(['n3', 'n1', 'n2', 'r1'], items)).toEqual([
      { id: 'n3', description: '', shrunk: true },
      { id: 'n1', description: 'Cleanout by the back fence', shrunk: true },
      { id: 'n2', description: '', shrunk: true },
    ])
  })
})

describe('the bar’s words', () => {
  it('the head counts the picks and says how many go at once', () => {
    expect(pickHead(0)).toBe('Tick the photos to share. Up to 10 go at once.')
    expect(pickHead(1)).toBe('1 photo picked. Up to 10 go at once.')
    expect(pickHead(3)).toBe('3 photos picked. Up to 10 go at once.')
    expect(pickHead(10)).toBe('10 photos picked. That is the most that go at once.')
  })

  it('says why a tile takes no tick, one line a reason', () => {
    expect(pickHoldWords({ other: 0, raw: 0 })).toEqual([])
    expect(pickHoldWords({ other: 1, raw: 0 })).toEqual(['1 photo cannot be picked. It came from a report, a text, a bid or the Drive folder.'])
    expect(pickHoldWords({ other: 4, raw: 2 })).toEqual([
      '4 photos cannot be picked. They came from a report, a text, a bid or the Drive folder.',
      '2 photos cannot be picked. The phone could not shrink them, so they may carry where they were taken.',
    ])
    expect(pickHoldWords({ other: 0, raw: 1 })).toEqual(['1 photo cannot be picked. The phone could not shrink it, so it may carry where it was taken.'])
  })

  it('says what is still being read and what did not read', () => {
    expect(pickReadWords({ reading: 0, notRead: 0 })).toEqual([])
    expect(pickReadWords({ reading: 2, notRead: 0 })).toEqual(['Reading 2 photos…'])
    expect(pickReadWords({ reading: 0, notRead: 1 })).toEqual(['1 photo did not read here, so it is left out. It is on the job.'])
    expect(pickReadWords({ reading: 1, notRead: 2 })).toEqual(['Reading 1 photo…', '2 photos did not read here, so they are left out. They are on the job.'])
  })

  it('a photo that did not read still goes by a link, and the words say so while the link press stands (finding 1077)', () => {
    expect(pickReadWords({ reading: 0, notRead: 1, link: true })).toEqual(['1 photo did not read here, so only a link can send it. It is on the job.'])
    expect(pickReadWords({ reading: 0, notRead: 2, link: true })).toEqual(['2 photos did not read here, so only a link can send them. They are on the job.'])
    // Never the old words, which named the share while the link press beside them counted the photo.
    for (const link of [true, false]) expect(pickReadWords({ reading: 0, notRead: 1, link }).join(' ')).not.toMatch(/left out of the share/)
  })

  it('a tile says what a press does', () => {
    expect(pickTileLabel({ words: 'Cleanout', who: 'Carla', picked: false, hold: null })).toBe('Cleanout · Carla: press to pick')
    expect(pickTileLabel({ words: 'Cleanout', who: 'Carla', picked: true, hold: null })).toBe('Cleanout · Carla: picked, press to untick')
    expect(pickTileLabel({ words: 'Rough In', who: 'Mateo', picked: false, hold: 'other' })).toBe('Rough In · Mateo: cannot be picked')
  })
})
