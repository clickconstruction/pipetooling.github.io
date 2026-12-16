// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SendShotInput, ShotIo } from '../lib/photos/jobPhotoNotesIo'
import { createKeptPhotos } from '../lib/offline/keptPhotos'

vi.mock('../lib/photos/reportPhotosIo', () => ({
  loadReportPhotoSize: () => Promise.resolve('medium'),
  jobHasDriveFolder: () => Promise.resolve(true),
}))
vi.mock('../lib/photos/shrink', async (importOriginal) => {
  const real = await importOriginal<typeof import('../lib/photos/shrink')>()
  return { ...real, shrinkReportPhoto: (file: File) => Promise.resolve({ blob: new Blob([new Uint8Array(310_000)], { type: 'image/jpeg' }), width: 1600, height: 1200, shrunk: true, original: file }) }
})

import { useShotTiles } from './useShotTiles'

/** A marked copy of a shot on the Job photos window (punch list #497): a shot of its own, tied to its photo. */

let urls = 0
const sends: SendShotInput[] = []
const discards: string[][] = []
let noSignal = false
// With no database the store keeps bytes in memory: a shot with no signal waits there.
const bytes = createKeptPhotos({ open: async () => null })

const io: ShotIo = {
  send: (input) => {
    if (noSignal) return Promise.reject(Object.assign(new Error('The phone has no signal.'), { name: 'PhotoSendError', kind: 'network' }))
    sends.push(input)
    return Promise.resolve({ storagePath: `${input.jobId}/${input.id}.jpg` })
  },
  discard: (photos) => {
    discards.push(photos.map((p) => p.id))
    return Promise.resolve()
  },
}

const copy = () => ({ blob: new Blob([new Uint8Array(400_000)], { type: 'image/jpeg' }), width: 1600, height: 1200 })
let lastCopyId: string | null | undefined

function Host() {
  const host = useShotTiles({ open: true, jobId: 'job-1', authUserId: 'user-1', byName: 'Carla Nguyen', cameraFirst: false, io, kept: bytes })
  return (
    <div>
      <input {...host.inputProps} />
      <output data-testid="order">{host.tiles.map((t) => `${t.markedOf ? 'copy' : 'photo'}:${t.status}`).join(' ')}</output>
      <output data-testid="queued">{JSON.stringify(host.queuedPhotos().map((p) => ({ sent: p.sent, copy: Boolean(p.markedOf), sameTime: p.takenAt === host.tiles[0]?.takenAt, from: p.takenAtFrom })))}</output>
      {host.tiles
        .filter((t) => !t.markedOf)
        .map((t, i) => (
          <span key={t.id}>
            <button type="button" onClick={() => (lastCopyId = host.addMarkedCopy(t.id, copy()))}>{`mark ${i}`}</button>
            <button type="button" onClick={() => host.remove(t.id)}>{`remove ${i}`}</button>
          </span>
        ))}
      <button type="button" onClick={() => (lastCopyId = host.addMarkedCopy('no-such-photo', copy()))}>
        mark nothing
      </button>
    </div>
  )
}

function pick(names: string[]) {
  fireEvent.change(screen.getByTestId('shot-input'), { target: { files: names.map((n) => new File([new Uint8Array(1000)], n, { type: 'image/jpeg', lastModified: Date.parse('2026-12-08T20:41:00Z') })) } })
}

const order = () => screen.getByTestId('order').textContent

describe('useShotTiles, a marked copy', () => {
  beforeEach(() => {
    urls = 0
    sends.length = 0
    discards.length = 0
    noSignal = false
    lastCopyId = undefined
    URL.createObjectURL = () => `blob:test-${++urls}`
    URL.revokeObjectURL = () => undefined
  })

  it('joins the window straight after its photo and is sent as it is, tied to the photo and carrying its time', async () => {
    render(<Host />)
    pick(['a.jpg', 'b.jpg'])
    await waitFor(() => expect(order()).toBe('photo:sent photo:sent'))
    fireEvent.click(screen.getByText('mark 0'))
    await waitFor(() => expect(order()).toBe('photo:sent copy:sent photo:sent'))
    const [first, , third] = sends
    expect(sends).toHaveLength(3)
    expect(third?.markedOf).toBe(first?.id)
    expect(third?.takenAt).toBe(first?.takenAt)
    // Where the photo's time came from is the copy's too (punch list #496). These files carry no time of their own.
    expect(first?.takenAtFrom).toBe('upload')
    expect(third?.takenAtFrom).toBe('upload')
    expect(third?.blob.size).toBe(400_000)
    expect(first?.markedOf).toBeUndefined()
    expect(lastCopyId).toBe(third?.id)
  })

  it('keeps one copy a photo: a second drawing takes the first one’s place', async () => {
    render(<Host />)
    pick(['a.jpg'])
    await waitFor(() => expect(order()).toBe('photo:sent'))
    fireEvent.click(screen.getByText('mark 0'))
    await waitFor(() => expect(order()).toBe('photo:sent copy:sent'))
    fireEvent.click(screen.getByText('mark 0'))
    await waitFor(() => expect(sends).toHaveLength(3))
    await waitFor(() => expect(order()).toBe('photo:sent copy:sent'))
    expect(discards).toEqual([[sends[1]!.id]])
  })

  it('lets the photo and its copy go in one call when the photo is removed', async () => {
    render(<Host />)
    pick(['a.jpg'])
    await waitFor(() => expect(order()).toBe('photo:sent'))
    fireEvent.click(screen.getByText('mark 0'))
    await waitFor(() => expect(order()).toBe('photo:sent copy:sent'))
    fireEvent.click(screen.getByText('remove 0'))
    await waitFor(() => expect(order()).toBe(''))
    expect(discards).toEqual([[sends[0]!.id, sends[1]!.id]])
  })

  it('waits on the phone with a photo that waits there, and rides the press after it', async () => {
    noSignal = true
    render(<Host />)
    pick(['a.jpg'])
    await waitFor(() => expect(order()).toBe('photo:kept'))
    // The signal is back, but the photo's row is still not there for the copy's row to name.
    noSignal = false
    fireEvent.click(screen.getByText('mark 0'))
    await waitFor(() => expect(order()).toBe('photo:kept copy:kept'))
    expect(sends).toHaveLength(0)
    expect(JSON.parse(screen.getByTestId('queued').textContent ?? '[]')).toEqual([
      { sent: false, copy: false, sameTime: true, from: 'upload' },
      { sent: false, copy: true, sameTime: true, from: 'upload' },
    ])
  })

  it('makes no copy of a photo that is not on the window', async () => {
    render(<Host />)
    fireEvent.click(screen.getByText('mark nothing'))
    expect(lastCopyId).toBeNull()
    expect(order()).toBe('')
  })
})
