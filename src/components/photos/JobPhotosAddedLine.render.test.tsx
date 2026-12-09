// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { JobPhotosAddedLine, type AddedShotFile } from './JobPhotosAddedLine'
import type { JobPhotoShareIo } from '../../lib/photos/jobPhotoShareIo'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'

afterEach(cleanup)

const file = (name: string) => new File(['x'], name, { type: 'image/jpeg' })
const shot = (id: string, description: string, over: Partial<AddedShotFile> = {}): AddedShotFile => ({ id, description, shrunk: true, file: file(`${id}.jpg`), ...over })

function ioWith(over: Partial<JobPhotoShareIo> = {}): JobPhotoShareIo {
  return { fileOf: vi.fn(async () => null), canShare: vi.fn(() => true), share: vi.fn(async () => true), download: vi.fn(), ...over }
}

describe('JobPhotosAddedLine (punch list #501)', () => {
  it('on a phone the press hands the pictures and the words to the share sheet, and the job is told', async () => {
    const io = ioWith()
    const onShared = vi.fn()
    render(<JobPhotosAddedLine added={2} shots={[shot('a', 'Cleanout'), shot('b', 'Shutoff')]} jobLabel="ZZ Test Job" io={io} onShared={onShared} onClose={() => {}} />)
    expect(screen.getByText('2 photos added to the job')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Share 2 photos' }))
    expect(io.share).toHaveBeenCalledTimes(1)
    const [files, text] = (io.share as ReturnType<typeof vi.fn>).mock.calls[0] as [File[], string]
    expect(files.map((f) => f.name)).toEqual(['a.jpg', 'b.jpg'])
    expect(text).toBe('ZZ Test Job: Cleanout. Shutoff.')
    await waitFor(() => expect(onShared).toHaveBeenCalledWith('share', expect.any(Array)))
    expect(screen.getByText('2 photos handed to your phone. The job’s activity says so.')).toBeTruthy()
  })

  it('backing out of the sheet tells the job nothing, and a refusal shows its reason', async () => {
    const onShared = vi.fn()
    const backedOut = ioWith({ share: vi.fn(async () => false) })
    const { unmount } = render(<JobPhotosAddedLine added={1} shots={[shot('a', '')]} jobLabel="ZZ Test Job" io={backedOut} onShared={onShared} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Share 1 photo' }))
    await waitFor(() => expect(backedOut.share).toHaveBeenCalled())
    expect(onShared).not.toHaveBeenCalled()
    unmount()
    const refused = ioWith({ share: vi.fn(async () => Promise.reject(new Error('Not allowed here'))) })
    render(<JobPhotosAddedLine added={1} shots={[shot('a', '')]} jobLabel="ZZ Test Job" io={refused} onShared={onShared} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Share 1 photo' }))
    expect(await screen.findByText('Not allowed here')).toBeTruthy()
    expect(onShared).not.toHaveBeenCalled()
  })

  it('at a desk the press downloads, a shot that was not shrunk is held with its reason, and Not now lets the line go', () => {
    const io = ioWith({ canShare: vi.fn(() => false) })
    const onShared = vi.fn()
    const onClose = vi.fn()
    render(<JobPhotosAddedLine added={2} shots={[shot('a', 'Cleanout'), shot('b', 'Raw', { shrunk: false })]} jobLabel="ZZ Test Job" io={io} onShared={onShared} onClose={onClose} />)
    expect(screen.getByText('1 photo is left out. The phone could not shrink it, so it may carry where it was taken.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Download 1 photo' }))
    expect(io.download).toHaveBeenCalledTimes(1)
    expect(onShared).toHaveBeenCalledWith('download', [expect.objectContaining({ id: 'a' })])
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('with no bytes in hand the line says the photos are on the job and offers no share', () => {
    render(<JobPhotosAddedLine added={1} shots={[shot('a', '', { file: null })]} jobLabel="ZZ Test Job" io={ioWith()} onShared={() => {}} onClose={() => {}} />)
    expect(screen.getByText('The photos were let go before they could be shared. They are on the job.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Share|Download/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Not now' })).toBeTruthy()
    // Finding 1061: the second press is a fingertip tall, as the first is.
    expect(screen.getByRole('button', { name: 'Not now' }).style.minHeight).toBe(`${PHONE_PRESS_MIN_HEIGHT}px`)
  })
})
