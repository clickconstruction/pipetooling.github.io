import { describe, expect, it } from 'vitest'
import { bidPhotoMenu, canChangeBidPhoto, changeableIds, downloadFileName, heldLines, renameCheck, renamedRows, selectRemovePress, withoutRows } from './bidPhotoChange'

const ora = { id: 'u-ora', role: 'estimator', readOnly: false }
const office = { id: 'u-office', role: 'assistant', readOnly: false }

describe('who may change a bid’s photo, as the window reads it', () => {
  it('is the person who added it and the office', () => {
    expect(canChangeBidPhoto(ora, { by_user_id: 'u-ora' })).toBe(true)
    expect(canChangeBidPhoto(ora, { by_user_id: 'u-pell' })).toBe(false)
    expect(canChangeBidPhoto(office, { by_user_id: 'u-pell' })).toBe(true)
    // A picture adopted from the folder has no adder: the office's alone.
    expect(canChangeBidPhoto(ora, { by_user_id: null })).toBe(false)
    expect(canChangeBidPhoto(office, { by_user_id: null })).toBe(true)
  })

  it('is never a training account, or someone not signed in', () => {
    expect(canChangeBidPhoto({ ...office, readOnly: true }, { by_user_id: 'u-office' })).toBe(false)
    expect(canChangeBidPhoto({ id: null, role: 'dev', readOnly: false }, { by_user_id: null })).toBe(false)
  })

  it('names the photos a person may change', () => {
    const rows = [
      { id: 'a', by_user_id: 'u-ora' },
      { id: 'b', by_user_id: 'u-pell' },
      { id: 'c', by_user_id: null },
    ]
    expect([...changeableIds(ora, rows)]).toEqual(['a'])
    expect([...changeableIds(office, rows)]).toEqual(['a', 'b', 'c'])
  })
})

describe('the ⋯ menu', () => {
  it('holds all four for a filed photo of one’s own, in the drawing’s order', () => {
    expect(bidPhotoMenu({ drive_file_id: 'f1' }, true, false)).toEqual(['rename', 'drive', 'download', 'remove'])
  })

  it('leaves out Rename and Remove on someone else’s', () => {
    expect(bidPhotoMenu({ drive_file_id: 'f1' }, false, false)).toEqual(['drive', 'download'])
  })

  it('has no Drive door for a photo still waiting in the app, and a download only with a picture', () => {
    expect(bidPhotoMenu({ drive_file_id: null }, true, true)).toEqual(['rename', 'download', 'remove'])
    expect(bidPhotoMenu({ drive_file_id: null }, true, false)).toEqual(['rename', 'remove'])
    expect(bidPhotoMenu({ drive_file_id: null }, false, false)).toEqual([])
  })
})

describe('the Select press', () => {
  it('says what it will do with its count, and is dead with nothing picked', () => {
    expect(selectRemovePress(0, false)).toEqual({ label: 'Remove photos', dead: true })
    expect(selectRemovePress(1, false)).toEqual({ label: 'Remove 1 photo', dead: false })
    expect(selectRemovePress(2, false)).toEqual({ label: 'Remove 2 photos', dead: false })
  })

  it('waits while a remove is out', () => {
    expect(selectRemovePress(2, true)).toEqual({ label: 'Removing…', dead: true })
  })
})

describe('a typed name', () => {
  it('needs words, and keeps to the name’s length', () => {
    expect(renameCheck('   ')).toBe('Give the photo a name.')
    expect(renameCheck('Gas meter')).toBeNull()
    expect(renameCheck('x'.repeat(120))).toBeNull()
    expect(renameCheck('x'.repeat(121))).toBe('Keep the name to 120 characters.')
  })
})

describe('the rows after a change', () => {
  const rows = [
    { id: 'a', name: 'North wall' },
    { id: 'b', name: 'Meter' },
  ]

  it('takes the new name on one row and leaves the rest', () => {
    expect(renamedRows(rows, 'b', 'Gas meter (2)')).toEqual([
      { id: 'a', name: 'North wall' },
      { id: 'b', name: 'Gas meter (2)' },
    ])
    expect(rows[1]!.name).toBe('Meter')
  })

  it('drops what was removed', () => {
    expect(withoutRows(rows, ['a'])).toEqual([{ id: 'b', name: 'Meter' }])
    expect(withoutRows(rows, [])).toEqual(rows)
  })

  it('names each held photo beside the function’s reason', () => {
    expect(heldLines([{ id: 'b', why: 'It is already removed.' }, { id: 'z', why: 'That photo is not on this bid.' }], [...rows, { id: 'c', name: ' ' }], 'Photo')).toEqual([
      { id: 'b', name: 'Meter', why: 'It is already removed.' },
      { id: 'z', name: 'Photo', why: 'That photo is not on this bid.' },
    ])
  })
})

describe('a downloaded photo’s file name', () => {
  it('is its name with the picture’s ending', () => {
    expect(downloadFileName({ name: 'Gas meter' }, 'image/jpeg', 'Photo')).toBe('Gas meter.jpg')
    expect(downloadFileName({ name: 'Gas meter' }, 'image/png', 'Photo')).toBe('Gas meter.png')
    expect(downloadFileName({ name: 'Gas meter.JPG' }, 'image/jpeg', 'Photo')).toBe('Gas meter.JPG')
  })

  it('is Photo with no name, and drops what a file name cannot hold', () => {
    expect(downloadFileName({ name: '  ' }, null, 'Photo')).toBe('Photo.jpg')
    expect(downloadFileName({ name: 'Riser: grid C/4' }, 'image/webp', 'Photo')).toBe('Riser grid C 4.webp')
  })
})
