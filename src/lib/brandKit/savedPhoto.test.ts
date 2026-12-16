import { describe, expect, it } from 'vitest'
import type { CardPhoto } from './cardIo'
import { savedPhotoError, savedPhotoReader, type SavedPhoto } from './savedPhoto'

const picture = { href: 'data:image/jpeg;base64,AAAA', w: 400, h: 600 }

describe('savedPhotoReader', () => {
  it('describes a network read failure without making a claim about the save', () => {
    expect(savedPhotoError(new TypeError('Failed to fetch'))).toBe('No connection. Check your signal and press Retry.')
    expect(savedPhotoError(new Error('The picture could not be read.'))).toBe('The picture could not be read.')
  })

  it('distinguishes no file, failure and recovery, reading only the named file on retry', async () => {
    const calls: string[] = []
    const states: SavedPhoto[] = []
    const error = new Error('Offline')
    const reader = savedPhotoReader({ photo: async (path) => {
      calls.push(path)
      if (calls.length === 1) throw error
      return picture
    } }, (s) => states.push(s))
    await reader.read(null)
    await reader.read('one.jpg')
    await reader.read('one.jpg')
    expect(calls).toEqual(['one.jpg', 'one.jpg'])
    expect(states).toEqual([{ state: 'absent' }, { state: 'reading' }, { state: 'failed', error }, { state: 'reading' }, { state: 'ready', photo: picture }])
  })

  it('drops a late success or failure after a save, removal, newer retry or cleanup', async () => {
    for (const next of ['two.jpg', null, 'one.jpg', 'unmount']) {
      for (const fails of [false, true]) {
        let finish = () => {}
        const pending = new Promise<CardPhoto>((resolve, reject) => {
          finish = () => fails ? reject(new Error('Stale')) : resolve({ ...picture, href: 'data:image/jpeg;base64,BBBB' })
        })
        const states: SavedPhoto[] = []
        let first = true
        const reader = savedPhotoReader({ photo: async () => {
          if (!first) return picture
          first = false
          return pending
        } }, (s) => states.push(s))
        const old = reader.read('one.jpg')
        if (next === 'unmount') reader.cancel()
        else await reader.read(next)
        finish()
        await old
        const expected = next === 'unmount' ? [] : next === null ? [{ state: 'absent' }] : [{ state: 'reading' }, { state: 'ready', photo: picture }]
        expect(states).toEqual([{ state: 'reading' }, ...expected])
      }
    }
  })
})
