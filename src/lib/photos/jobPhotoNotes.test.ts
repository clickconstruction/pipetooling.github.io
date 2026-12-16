import { describe, expect, it } from 'vitest'
import { JOB_PHOTO_CAPTION_MAX, JOB_PHOTO_WORDS, MARKED_NOTE_HEAD, addPress, addWrites, addedWords, asTakenDoor, canEditJobPhotoWords, threadLineWords, descriptionTrimmed, gridBySource, gridChips, gridFootWords, gridItems, gridTileName, gridSearch, gridTileWords, isMarkedNoteBody, jobModePhotosLineWords, jobPhotoCaption, jobPhotoNotePath, markedCaption, markedCopyOf, markedNoteIds, newPhotosLine, offersWordsForTheRest, threadNotesOfAdd, tilesAsTaken, tileWords, wordsForTheRest, type JobPhotoTile } from './jobPhotoNotes'
import type { UploadedPhotoRow } from './uploadedPhotos'

function tile(over: Partial<JobPhotoTile> & { id: string }): JobPhotoTile {
  return {
    status: 'sent',
    previewUrl: 'blob:x',
    originalBytes: 4_200_000,
    bytes: 310_000,
    width: 1600,
    height: 1200,
    longEdge: 1600,
    shrunk: true,
    fixtureId: null,
    stageName: null,
    description: '',
    storagePath: `job/${over.id}.jpg`,
    takenAt: '2026-11-02T20:41:00.000Z',
    failWhy: null,
    ...over,
  }
}

describe('jobPhotoNotes', () => {
  it('names the bucket object by the job and the photo, the gate’s shape', () => {
    expect(jobPhotoNotePath('job-1', 'photo-9')).toBe('job-1/photo-9.jpg')
  })

  it('the caption is the description’s first line cut on a word, else the stage, else Job photo', () => {
    expect(jobPhotoCaption({ description: 'Cracked flange under the second lav, unit 204', stageName: 'Rough In' })).toBe('Cracked flange under the second lav, unit 204')
    expect(jobPhotoCaption({ description: 'Before: the old slab penetration at the kitchen island, east wall, with the saw cut marked', stageName: null })).toBe('Before: the old slab penetration at the kitchen island, east')
    expect(jobPhotoCaption({ description: 'First line\nSecond line', stageName: null })).toBe('First line')
    expect(jobPhotoCaption({ description: '  ', stageName: 'Top Out' })).toBe('Top Out')
    expect(jobPhotoCaption({ description: '', stageName: null })).toBe('Job photo')
  })

  it('trims the description, folds blank runs and cuts at the cap', () => {
    expect(descriptionTrimmed('  a\r\n\r\n\r\n\r\nb  ')).toBe('a\n\nb')
    expect(descriptionTrimmed('x'.repeat(600))).toHaveLength(500)
  })

  it('the press names the count and is dead while a shot is on its way or nothing is ready', () => {
    expect(addPress({ tiles: [tile({ id: 'a' }), tile({ id: 'b' })], adding: false })).toEqual({ label: 'Add 2 photos to the job', dead: false })
    expect(addPress({ tiles: [tile({ id: 'a' })], adding: false })).toEqual({ label: 'Add 1 photo to the job', dead: false })
    expect(addPress({ tiles: [tile({ id: 'a' }), tile({ id: 'b', status: 'sending' })], adding: false })).toEqual({ label: 'Sending 1 photo…', dead: true })
    expect(addPress({ tiles: [tile({ id: 'a', status: 'shrinking' }), tile({ id: 'b', status: 'sending' })], adding: false })).toEqual({ label: 'Sending 2 photos…', dead: true })
    expect(addPress({ tiles: [tile({ id: 'a', status: 'failed' })], adding: false })).toEqual({ label: 'Add photos', dead: true })
    expect(addPress({ tiles: [], adding: false })).toEqual({ label: 'Add photos', dead: true })
    expect(addPress({ tiles: [tile({ id: 'a' })], adding: true })).toEqual({ label: 'Adding…', dead: true })
  })

  it('Use these words for the rest fills only the tiles with no words of their own', () => {
    const tiles = [tile({ id: 'a', description: 'Meter location' }), tile({ id: 'b' }), tile({ id: 'c', description: 'Its own words' })]
    expect(wordsForTheRest(tiles, 'a').map((t) => t.description)).toEqual(['Meter location', 'Meter location', 'Its own words'])
    expect(wordsForTheRest(tiles, 'b').map((t) => t.description)).toEqual(['Meter location', '', 'Its own words'])
    expect(offersWordsForTheRest(tiles, 'a')).toBe(true)
    expect(offersWordsForTheRest(tiles, 'b')).toBe(false)
    expect(offersWordsForTheRest([tiles[0]!], 'a')).toBe(false)
    expect(offersWordsForTheRest([tiles[0]!, tiles[2]!], 'a')).toBe(false)
  })

  it('the line over the tiles counts them and says where they go', () => {
    expect(newPhotosLine({ count: 1, longEdge: 1600, jobHasFolder: true })).toBe('New photo · shrunk to 1600 px · goes to the job’s Drive folder')
    expect(newPhotosLine({ count: 2, longEdge: 1600, jobHasFolder: true })).toBe('2 new photos · shrunk to 1600 px · they go to the job’s Drive folder')
    expect(newPhotosLine({ count: 2, longEdge: 1200, jobHasFolder: false })).toBe('2 new photos · shrunk to 1200 px · the first makes the job’s Drive folder')
  })

  it('a tile reads its first line, else its stage, else No description', () => {
    expect(tileWords({ description: 'Cracked flange\nunder the lav', stage_name: 'Rough In' })).toEqual({ text: 'Cracked flange', none: false })
    expect(tileWords({ description: '', stage_name: 'Rough In' })).toEqual({ text: 'Rough In', none: false })
    expect(tileWords({ description: ' ', stage_name: '' })).toEqual({ text: 'No description', none: true })
  })

  it('the writes are one per sent tile with the words trimmed and the caption named', () => {
    const writes = addWrites([tile({ id: 'a', description: '  Meter location  ', fixtureId: 'f1', stageName: 'Rough In' }), tile({ id: 'b', status: 'failed' }), tile({ id: 'c' })])
    expect(writes).toEqual([
      { id: 'a', description: 'Meter location', fixtureId: 'f1', stageName: 'Rough In', caption: 'Meter location' },
      { id: 'c', description: '', fixtureId: null, stageName: null, caption: 'Job photo' },
    ])
  })

  it('the toast counts what added and names the first reason for what did not', () => {
    expect(addedWords({ added: 2, failed: [] })).toEqual({ text: '2 photos added to the job', tone: 'success' })
    expect(addedWords({ added: 1, failed: ['The gate refused it.'] })).toEqual({ text: '1 photo added to the job, but one did not: The gate refused it.', tone: 'warning' })
    expect(addedWords({ added: 0, failed: ['No signal.'] })).toEqual({ text: 'The photo did not add: No signal.', tone: 'warning' })
  })

  const base: UploadedPhotoRow = {
    source: 'job', id: 'n1', job_id: 'job-1', bid_id: null, project_id: null, report_id: null, container_id: null, question_id: null, message_id: null, contact_id: null,
    caption: 'Cracked flange under the second lav', stage_name: 'Rough In', by_user_id: 'u1', by_name: 'Carla Nguyen', direction: null, channel: null,
    taken_at: '2026-11-02T20:41:00.000Z', bytes: 310_000, original_bytes: 4_200_000, bucket: 'job-photo-notes', storage_path: null, drive_file_id: 'd-1', filed_at: '2026-11-02T20:46:00.000Z', fail_why: null, status: null,
    job_hcp_number: '1077', job_click_number: null, job_name: 'Cedar Ridge', customer_name: 'Ridgeway Builders', bid_number: null,
  }
  const report: UploadedPhotoRow = { ...base, source: 'report', id: 'r1', caption: 'Rough In', by_name: 'Mateo Ruiz', taken_at: '2026-11-02T17:05:00.000Z', drive_file_id: 'd-2', report_id: 'rep-1' }
  const waiting: UploadedPhotoRow = { ...base, id: 'n2', caption: '', stage_name: '', taken_at: '2026-11-02T20:40:00.000Z', storage_path: 'job-1/n2.jpg', drive_file_id: null, filed_at: null }

  it('the grid is our rows plus the folder’s hand-added files, newest first, never a row doubled', () => {
    const drive = [
      { id: 'd-1', name: '2026-11-02 Carla Nguyen · Cracked flange.jpg', mime: 'image/jpeg', bytes: 310_000, modified: '2026-11-02T20:46:00.000Z', from: 'pictures' as const },
      { id: 'd-9', name: 'IMG_4471.jpg', mime: 'image/jpeg', bytes: 2_000_000, modified: '2026-11-01T13:48:00.000Z', from: 'pictures' as const },
    ]
    const items = gridItems({ rows: [report, base, waiting], drive, job: { id: 'job-1', hcp_number: '1077', job_name: 'Cedar Ridge' } })
    expect(items.map((i) => i.row.id)).toEqual(['n1', 'n2', 'r1', 'drive:d-9'])
    expect(items[3]).toMatchObject({ hand: true, row: { caption: 'IMG_4471.jpg', by_name: 'Added in Drive', drive_file_id: 'd-9', job_id: 'job-1', job_hcp_number: '1077' } })
    expect(gridTileWords(items[3]!)).toEqual({ text: 'IMG_4471.jpg', none: true, who: 'Added in Drive' })
    expect(gridTileWords(items[0]!)).toEqual({ text: 'Cracked flange under the second lav', none: false, who: 'Carla Nguyen' })
    expect(gridTileWords(items[1]!)).toEqual({ text: 'No description', none: true, who: 'Carla Nguyen' })
    expect(gridTileWords(items[2]!)).toEqual({ text: 'Rough In', none: false, who: 'Mateo Ruiz · Report' })
    expect(gridItems({ rows: [], drive: null, job: { id: 'job-1' } })).toEqual([])
  })

  // Finding 1104 (punch list #497): the view hands a marked copy its photo's words, so the grid is told which rows are copies.
  it('a marked copy’s tile says marked with its photo’s words, and the photo as taken does not', () => {
    const copy: UploadedPhotoRow = { ...base, id: 'n9', taken_at: base.taken_at }
    const items = gridItems({ rows: [base, copy, report], drive: null, job: { id: 'job-1' }, marked: new Set(['n9', 'r1']) })
    const byId = new Map(items.map((i) => [i.row.id, i]))
    expect(gridTileWords(byId.get('n9')!)).toEqual({ text: 'Cracked flange under the second lav', none: false, who: 'Carla Nguyen', marked: true })
    expect(gridTileName(gridTileWords(byId.get('n9')!))).toBe('Cracked flange under the second lav marked')
    expect(gridTileWords(byId.get('n1')!)).toEqual({ text: 'Cracked flange under the second lav', none: false, who: 'Carla Nguyen' })
    expect(gridTileName(gridTileWords(byId.get('n1')!))).toBe('Cracked flange under the second lav')
    // Only a job photo is ever a marked copy: an id that names a report's photo marks nothing.
    expect(byId.get('r1')!.marked).toBeUndefined()
    // A copy with no words still says it is one.
    const bare = gridItems({ rows: [{ ...waiting, id: 'n8' }], drive: null, job: { id: 'job-1' }, marked: new Set(['n8']) })[0]!
    expect(gridTileWords(bare)).toEqual({ text: 'No description', none: true, who: 'Carla Nguyen', marked: true })
    // The search finds the marked copies by the word.
    expect(gridSearch(items, 'marked').map((i) => i.row.id)).toEqual(['n9'])
    // With no ids handed in, nothing is marked.
    expect(gridItems({ rows: [base, copy], drive: null, job: { id: 'job-1' } }).some((i) => i.marked)).toBe(false)
    expect(gridItems({ rows: [base, copy], drive: null, job: { id: 'job-1' }, marked: null }).some((i) => i.marked)).toBe(false)
  })

  // Punch list #497, PR 3: from an opened marked copy, See it as taken goes to the photo it was drawn on.
  it('See it as taken goes to the photo the copy was drawn on, in the list shown or one search back', () => {
    const copy: UploadedPhotoRow = { ...base, id: 'n9', taken_at: base.taken_at }
    const takenOf = new Map([['n9', 'n1']])
    const all = gridItems({ rows: [copy, report, base], drive: null, job: { id: 'job-1' }, marked: takenOf })
    const at = (id: string) => all.find((i) => i.row.id === id)!
    // Both on the list shown: the photo's own place, and the search stays.
    expect(asTakenDoor({ shown: all, all, open: at('n9'), takenOf })).toEqual({ index: all.indexOf(at('n1')), clearSearch: false })
    // A search for *marked* shows the copies alone: the photo is in the whole list, and the search is cleared.
    const shown = gridSearch(all, 'marked')
    expect(shown.map((i) => i.row.id)).toEqual(['n9'])
    expect(asTakenDoor({ shown, all, open: shown[0], takenOf })).toEqual({ index: all.indexOf(at('n1')), clearSearch: true })
    // The photo as taken, and a report's photo, offer no such press.
    expect(asTakenDoor({ shown: all, all, open: at('n1'), takenOf })).toBeNull()
    expect(asTakenDoor({ shown: all, all, open: at('r1'), takenOf })).toBeNull()
    // No tie read, a tie to a photo that is not on the list, or nothing opened: no press.
    expect(asTakenDoor({ shown: all, all, open: at('n9'), takenOf: null })).toBeNull()
    expect(asTakenDoor({ shown: all, all, open: at('n9'), takenOf: new Map([['n9', 'gone']]) })).toBeNull()
    expect(asTakenDoor({ shown: all, all, open: undefined, takenOf })).toBeNull()
  })

  it('the search reads the words, the person, the stage and the source; the chips show only with two sources and carry counts', () => {
    const items = gridItems({ rows: [report, base, waiting], drive: null, job: { id: 'job-1' } })
    expect(gridSearch(items, 'flange').map((i) => i.row.id)).toEqual(['n1'])
    expect(gridSearch(items, 'mateo').map((i) => i.row.id)).toEqual(['r1'])
    expect(gridSearch(items, 'rough').map((i) => i.row.id)).toEqual(['n1', 'r1'])
    expect(gridSearch(items, 'report').map((i) => i.row.id)).toEqual(['r1'])
    expect(gridSearch(items, 'f')).toHaveLength(3)
    expect(gridBySource(items, 'report').map((i) => i.row.id)).toEqual(['r1'])
    expect(gridChips(items, 'primary')).toEqual([
      { key: 'all', label: 'All · 3' },
      { key: 'report', label: 'Reports · 1' },
      { key: 'job', label: 'Job photos · 2' },
    ])
    expect(gridChips(items.filter((i) => i.row.source === 'job'), 'dev')).toEqual([])
  })

  it('the foot counts, names the folder and the hand-added files', () => {
    expect(gridFootWords({ count: 14, hand: 1, folderKind: 'pictures' })).toBe('14 photos · In Drive: Customer Pictures · 1 was put in the folder by hand and read by file name')
    expect(gridFootWords({ count: 1, hand: 0, folderKind: null })).toBe('1 photo')
    expect(gridFootWords({ count: 3, hand: 2, folderKind: 'photos' })).toBe('3 photos · In Drive: Team only › Photos · 2 were put in the folder by hand and read by file name')
  })

  it('the taker and the office may change the words; a helper may not change another’s', () => {
    expect(canEditJobPhotoWords({ role: 'helpers', byUserId: 'u1', authUserId: 'u1' })).toBe(true)
    expect(canEditJobPhotoWords({ role: 'helpers', byUserId: 'u1', authUserId: 'u2' })).toBe(false)
    expect(canEditJobPhotoWords({ role: 'assistant', byUserId: 'u1', authUserId: 'u2' })).toBe(true)
    expect(canEditJobPhotoWords({ role: 'estimator', byUserId: null, authUserId: 'u2' })).toBe(true)
    expect(canEditJobPhotoWords({ role: 'primary', byUserId: null, authUserId: 'u2' })).toBe(false)
  })

  it('the thread line counts the photos and names the ones with words', () => {
    expect(threadLineWords([])).toBe('')
    expect(threadLineWords([{ caption: 'Cracked flange under the second lav', description: 'Cracked flange under the second lav, unit 204', stageName: 'Rough In' }])).toBe('Added 1 photo: Cracked flange under the second lav')
    expect(threadLineWords([{ caption: 'Job photo', description: '', stageName: null }, { caption: 'Meter location', description: 'Meter location', stageName: null }])).toBe('Added 2 photos: Meter location')
    expect(threadLineWords([{ caption: 'Rough In', description: '', stageName: 'Rough In' }])).toBe('Added 1 photo: Rough In')
    expect(threadLineWords([{ caption: 'Job photo', description: '', stageName: null }, { caption: 'Job photo', description: ' ', stageName: '' }])).toBe('Added 2 photos')
  })

  it('the Job Mode line counts, or names the first', () => {
    expect(jobModePhotosLineWords(null)).toBe('Photos')
    expect(jobModePhotosLineWords(0)).toBe('Photos · add the first')
    expect(jobModePhotosLineWords(14)).toBe('Photos · 14')
  })
})

describe('a marked copy on the window (punch list #497)', () => {
  it('ends the photo’s own caption with marked', () => {
    expect(markedCaption('Leak at the tee behind the water heater')).toBe('Leak at the tee behind the water heater marked')
  })
  it('names a photo with no words', () => {
    expect(markedCaption('  ')).toBe('Job photo marked')
  })
  it('cuts a long caption on a word so the whole stays inside the cap', () => {
    const long = 'The cleanout behind the second water heater in the north mechanical room closet'
    const out = markedCaption(long)
    expect(out.length).toBeLessThanOrEqual(JOB_PHOTO_CAPTION_MAX)
    expect(out.endsWith(` ${JOB_PHOTO_WORDS.marked}`)).toBe(true)
    expect(long.startsWith(out.slice(0, -(JOB_PHOTO_WORDS.marked.length + 1)))).toBe(true)
  })
  it('takes the words and the stage of the photo it was drawn on, as they stand at the press', () => {
    const tiles = [
      tile({ id: 'a', description: ' Leak at the tee \n behind the heater', fixtureId: 'f1', stageName: 'Rough in' }),
      tile({ id: 'b', markedOf: 'a', description: '' }),
      tile({ id: 'c' }),
    ]
    expect(addWrites(tiles)).toEqual([
      { id: 'a', description: 'Leak at the tee \n behind the heater', fixtureId: 'f1', stageName: 'Rough in', caption: 'Leak at the tee' },
      { id: 'b', description: 'Leak at the tee \n behind the heater', fixtureId: 'f1', stageName: 'Rough in', caption: 'Leak at the tee marked', markedOf: 'a' },
      { id: 'c', description: '', fixtureId: null, stageName: null, caption: 'Job photo' },
    ])
  })
  it('counts a photo and its marked copy as one photo, on the press and on the thread', () => {
    const tiles = [tile({ id: 'a', description: 'Leak at the tee' }), tile({ id: 'b', markedOf: 'a' }), tile({ id: 'c' })]
    expect(addPress({ tiles, adding: false })).toEqual({ label: 'Add 2 photos to the job', dead: false })
    expect(addPress({ tiles: [...tiles, tile({ id: 'd', markedOf: 'c', status: 'sending' })], adding: false })).toEqual({ label: 'Sending 1 photo…', dead: true })
    expect(threadLineWords(addWrites(tiles))).toBe('Added 2 photos: Leak at the tee')
  })
  it('tells the photos as taken from their copies', () => {
    const tiles = [tile({ id: 'a' }), tile({ id: 'b', markedOf: 'a' }), tile({ id: 'c' })]
    expect(tilesAsTaken(tiles).map((t) => t.id)).toEqual(['a', 'c'])
    expect(markedCopyOf(tiles, 'a')?.id).toBe('b')
    expect(markedCopyOf(tiles, 'c')).toBeNull()
  })
})

describe('Keep it and tell the job: what the thread is told (punch list #497, PR 2)', () => {
  it('writes a marked copy as a note of its own, under the copy’s id, named by the photo’s words', () => {
    const tiles = [tile({ id: 'a', description: 'Leak at the tee behind the water heater' }), tile({ id: 'b', markedOf: 'a' })]
    expect(threadNotesOfAdd(addWrites(tiles))).toEqual({ marked: [{ id: 'b', body: 'Added a marked photo: Leak at the tee behind the water heater' }], line: '' })
  })
  it('keeps the one line for the photos with no drawing, and never counts a marked photo twice', () => {
    const tiles = [tile({ id: 'a', description: 'Leak at the tee' }), tile({ id: 'b', markedOf: 'a' }), tile({ id: 'c', description: 'Meter location' }), tile({ id: 'd' })]
    expect(threadNotesOfAdd(addWrites(tiles))).toEqual({ marked: [{ id: 'b', body: 'Added a marked photo: Leak at the tee' }], line: 'Added 2 photos: Meter location' })
  })
  it('names a marked photo with no words by its stage, or not at all', () => {
    expect(threadNotesOfAdd(addWrites([tile({ id: 'a', stageName: 'Rough In' }), tile({ id: 'b', markedOf: 'a' })])).marked).toEqual([{ id: 'b', body: 'Added a marked photo: Rough In' }])
    expect(threadNotesOfAdd(addWrites([tile({ id: 'a' }), tile({ id: 'b', markedOf: 'a' })])).marked).toEqual([{ id: 'b', body: MARKED_NOTE_HEAD }])
  })
  it('counts a photo in the plain line when its copy did not land, and tells of a copy whose photo did not', () => {
    const writes = addWrites([tile({ id: 'a', description: 'Leak at the tee' }), tile({ id: 'b', markedOf: 'a' })])
    expect(threadNotesOfAdd(writes.filter((w) => w.id === 'a'))).toEqual({ marked: [], line: 'Added 1 photo: Leak at the tee' })
    expect(threadNotesOfAdd(writes.filter((w) => w.id === 'b'))).toEqual({ marked: [{ id: 'b', body: 'Added a marked photo: Leak at the tee' }], line: '' })
  })
  it('says nothing with nothing added', () => {
    expect(threadNotesOfAdd([])).toEqual({ marked: [], line: '' })
  })
  it('tells a marked copy’s note by its first words, and no other note', () => {
    expect(isMarkedNoteBody('Added a marked photo')).toBe(true)
    expect(isMarkedNoteBody(' Added a marked photo: Leak at the tee ')).toBe(true)
    expect(isMarkedNoteBody('Added 2 photos: Leak at the tee')).toBe(false)
    expect(isMarkedNoteBody('Added a marked photograph')).toBe(false)
    expect(markedNoteIds([{ id: 'n1', body: 'Added a marked photo: Leak at the tee' }, { id: 'n2', body: 'Called the customer' }, { id: 'n3', body: 'Added a marked photo' }])).toEqual(['n1', 'n3'])
  })
})
