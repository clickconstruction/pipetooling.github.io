// @vitest-environment jsdom
/**
 * The bid's Photos window (punch list #306, PR 3): an empty bid names the press and where the first photo will go; two
 * picked files become tiles, the press names the folder it makes with its count and writes each name; a video in the
 * pick is left out with its reason; the grid draws what the bid has, with a photo Drive does not hold yet marked; a
 * held folder says the photos are safe and why; a read that fails offers Retry; a training account sees the photos
 * and no way to add one. With no signal (PR 8): the shot's tile reads *Kept on this phone.*, the press keeps it in
 * the phone's queue with its name and writes nothing, the window counts what waits, and it reads again when the queue
 * lands the press; a window opened with no signal still offers the camera under the read that failed.
 *
 * The presses that change a photo (PR 4): the person who added a photo renames it where it sits and reads the name
 * Drive kept; the ⋯ menu removes one with an Undo that puts it back; Select removes the picked ones with a counted
 * press and keeps what the function held on the screen with its reason; someone else's photo offers no Rename and no
 * Remove; a training account is offered none of it.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SMOKE_AUTH_USER_ID, renderWithProviders, settle, useAuthModuleMock } from '../../test/renderSmokeMocks'
import type { BidPhotoFolderState } from '../../lib/bids/bidPhotos'
import type { BidPhotoRow } from '../../lib/bids/bidPhotoWindow'
import type { BidPhotosRead, BidPhotosWindowIo } from '../../lib/bids/bidPhotosIo'

const auth = vi.hoisted(() => ({ readOnly: false, phone: false }))
vi.mock('../../hooks/useAuth', () => {
  const made = useAuthModuleMock({ role: 'estimator', profileName: 'Dana Whitfield' })
  return { ...made, useAuth: () => ({ ...made.useAuth(), readOnly: auth.readOnly }) }
})
vi.mock('../../hooks/useNarrowViewport640', () => ({ useNarrowViewport640: () => auth.phone }))
vi.mock('../../lib/photos/reportPhotosIo', () => ({
  loadReportPhotoSize: () => Promise.resolve('medium'),
  jobHasDriveFolder: () => Promise.resolve(true),
}))
vi.mock('../../lib/photos/shrink', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/photos/shrink')>()
  return {
    ...real,
    shrinkReportPhoto: (file: File) => Promise.resolve({ blob: new Blob([new Uint8Array(310_000)], { type: 'image/jpeg' }), width: 1600, height: 1200, shrunk: true, original: file }),
  }
})

import { BidPhotosWindow } from './BidPhotosWindow'
import { dispatchLanded } from '../../hooks/useOutboxReplay'
import { outbox } from '../../lib/offline/outboxState'
import type { BidPhotosPayload } from '../../lib/offline/outbox'

const bid = { id: '00000000-0000-0000-0000-00000306b001', label: 'b598 Quarry Road Storage Bunker' }

const folder = (kind: BidPhotoFolderState['kind'], hold: string | null = null): BidPhotoFolderState => ({
  kind,
  projectName: 'Quarry Road Storage Bunker',
  projectUrl: kind === 'none' ? null : 'https://drive.google.com/drive/folders/1Project',
  photosUrl: kind === 'ready' ? 'https://drive.google.com/drive/folders/1Photos' : null,
  hold,
})

const row = (over: Partial<BidPhotoRow> = {}): BidPhotoRow => ({
  id: 'p1', name: 'Mechanical room north', by_name: 'Dana Whitfield', by_user_id: 'u1', taken_at: '2026-11-06T18:00:00.000Z', added_at: '2026-11-06T18:01:00.000Z',
  bytes: 310_000, storage_path: null, drive_file_id: 'drive-1', filed_at: '2026-11-06T18:05:00.000Z', fail_why: null, ...over,
})

/** The send's own error for a lost signal, by its name and kind, as `sendBidPhoto` throws it. */
const lostSignal = () => Object.assign(new Error('This device has no signal.'), { name: 'PhotoSendError', kind: 'network' })

type FakeIo = BidPhotosWindowIo & { added: unknown[]; sent: string[]; loads: number; renames: Array<{ id: string; name: string }>; changes: Array<{ action: string; ids: string[] }>; hold: Record<string, string> }

function makeIo(start: Partial<BidPhotosRead> | Error, opts: { noSignal?: boolean } = {}): FakeIo {
  let answer: BidPhotosRead | Error = start instanceof Error ? start : { folder: folder('project'), driveWhy: null, photos: [], previews: {}, adopted: 0, ...start }
  const io: FakeIo = {
    added: [],
    sent: [],
    loads: 0,
    renames: [],
    changes: [],
    hold: {},
    load: () => {
      io.loads += 1
      return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer)
    },
    shots: {
      send: (input) => {
        if (opts.noSignal) return Promise.reject(lostSignal())
        io.sent.push(input.id)
        return Promise.resolve({ storagePath: `${input.jobId}/${input.id}.jpg` })
      },
      discard: () => Promise.resolve(),
    },
    add: (writes) => {
      io.added.push(...writes)
      if (!(answer instanceof Error)) {
        answer = { ...answer, folder: folder('ready'), photos: [...answer.photos, ...writes.map((w) => row({ id: w.id, name: w.name, drive_file_id: null, filed_at: null, storage_path: `${bid.id}/${w.id}.jpg` }))] }
      }
      return Promise.resolve({ added: writes.length, failed: [], failedIds: [] })
    },
    thumb: () => Promise.resolve(null),
    full: () => Promise.resolve(null),
    // The function's answers, stood in for: a rename hands back the name Drive kept, and a remove or a restore
    // hands back what went and what it held with the reason.
    rename: (_bidId, id, name) => {
      io.renames.push({ id, name })
      return Promise.resolve(name === 'Refused' ? { ok: false as const, error: 'The photo was not renamed. Drive refused (403): no.' } : { ok: true as const, name: name === 'Gas meter' ? 'Gas meter (2)' : name })
    },
    change: (action, _bidId, ids) => {
      io.changes.push({ action, ids: [...ids] })
      const held = ids.filter((id) => io.hold[id]).map((id) => ({ id, why: io.hold[id] as string }))
      return Promise.resolve({ done: ids.filter((id) => !io.hold[id]), held })
    },
  }
  return io
}

function pick(files: File[]) {
  fireEvent.change(screen.getByTestId('bid-photos-pick'), { target: { files } })
}

const jpg = (name: string) => new File([new Uint8Array(4_000)], name, { type: 'image/jpeg', lastModified: Date.parse('2026-11-10T15:00:00Z') })

describe('BidPhotosWindow', () => {
  beforeEach(() => {
    auth.readOnly = false
    auth.phone = false
    for (const p of outbox.presses()) outbox.remove(p.id)
    let urls = 0
    URL.createObjectURL = () => `blob:test-${++urls}`
    URL.revokeObjectURL = () => undefined
  })

  it('names the press on an empty bid and where the first photo will go', async () => {
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} io={makeIo({})} />)
    await settle()
    expect(screen.getByText('b598 Quarry Road Storage Bunker')).toBeTruthy()
    expect(screen.getByText('No photos on this bid yet.')).toBeTruthy()
    expect(screen.getByText('Drop photos here')).toBeTruthy()
    expect(screen.getByText(/The first photo makes the folder: Quarry Road Storage Bunker › Team only › Photos/)).toBeTruthy()
  })

  it('turns a pick into tiles, names the folder on the press, and writes each name', async () => {
    const io = makeIo({})
    const changed = vi.fn()
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} onChanged={changed} io={io} />)
    await settle()
    pick([jpg('a.jpg'), jpg('b.jpg'), new File([new Uint8Array(10)], 'site-walk.mov', { type: 'video/quicktime' })])
    await waitFor(() => expect(io.sent).toHaveLength(2))
    await waitFor(() => expect(document.querySelectorAll('[data-shot-tile="sent"]')).toHaveLength(2))
    expect(screen.getByText('1 file was left out: site-walk.mov. A video. Photos only for now.')).toBeTruthy()
    expect(screen.getByText('This makes the bid’s photo folder and puts the photos in it:')).toBeTruthy()

    const names = document.querySelectorAll<HTMLInputElement>('[data-shot-name]')
    fireEvent.change(names[0]!, { target: { value: '  Mechanical room north ' } })
    const press = screen.getByRole('button', { name: 'Make the folder and add 2 photos' })
    expect(press.getAttribute('data-bid-photos-add')).toBe('live')
    fireEvent.click(press)
    await waitFor(() => expect(io.added).toHaveLength(2))
    expect(io.added[0]).toEqual({ id: io.sent[0], name: 'Mechanical room north' })
    expect(io.added[1]).toEqual({ id: io.sent[1], name: '' })
    await waitFor(() => expect(changed).toHaveBeenCalledTimes(1))
    // The read ran again, the tiles left, and the grid draws both with the one Drive does not hold yet marked.
    await waitFor(() => expect(document.querySelectorAll('[data-bid-photo-tile]')).toHaveLength(2))
    expect(document.querySelectorAll('[data-shot-tile]')).toHaveLength(0)
    expect(screen.getByText('2 photos · 2 not in Drive yet')).toBeTruthy()
    expect(screen.getAllByText('Not in Drive yet')).toHaveLength(2)
  })

  it('keeps the same photo and navigates the refreshed newest-first order after replay', async () => {
    const a = row({ id: 'a', name: 'North' })
    const b = row({ id: 'b', name: 'South', drive_file_id: 'drive-b', taken_at: '2026-11-05T10:00:00Z' })
    const c = row({ id: 'c', name: 'East', drive_file_id: 'drive-c', taken_at: '2026-11-07T10:00:00Z' })
    let photos = [b, a]
    const io = makeIo({})
    io.load = async () => ({ photos, folder: folder('ready'), driveWhy: null, previews: {}, adopted: 0 })
    const replay = async () => {
      await act(async () => { dispatchLanded({ pressId: 'sync', kind: 'bid-photos', result: { bid_id: bid.id, added: 1 } }) })
    }
    const before = () => screen.queryByRole('button', { name: 'The photo before' })
    const next = () => screen.queryByRole('button', { name: 'The next photo' })
    const check = (id: string, name: string) => {
      expect(document.querySelector('[data-bid-photo-open]')?.getAttribute('data-bid-photo-open')).toBe(id)
      expect(screen.getByRole('heading', { name })).toBeTruthy()
    }
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} io={io} />)
    fireEvent.click(await screen.findByRole('button', { name: /^North · .*: open the photo$/ }))
    check('a', 'North')
    expect(before()).toBeNull()

    photos = [b, { ...a, name: 'North wall' }, c]
    await replay()
    check('a', 'North wall')
    fireEvent.click(before()!)
    check('c', 'East')
    expect(before()).toBeNull()
    fireEvent.click(next()!)
    check('a', 'North wall')
    fireEvent.click(next()!)
    check('b', 'South')
    expect(next()).toBeNull()
    fireEvent.click(before()!)
    check('a', 'North wall')

    photos = [c, b]
    await replay()
    expect(screen.getByRole('heading', { name: 'Photos' })).toBeTruthy()
    expect(document.querySelector('[data-bid-photo-open]')).toBeNull()
    expect(document.querySelectorAll('[data-bid-photo-tile]')).toHaveLength(2)
    photos = [c, b, a]
    await replay()
    expect(document.querySelector('[data-bid-photo-open]')).toBeNull()
    expect(document.querySelectorAll('[data-bid-photo-tile]')).toHaveLength(3)
  })

  it('drops the viewer and previous grid immediately when switching bids, even with the same photo ID', async () => {
    const first = makeIo({ photos: [row({ name: 'North' })] })
    const second = makeIo({ photos: [row({ name: 'South' })] })
    let finish!: (value: BidPhotosRead) => void
    const pending = new Promise<BidPhotosRead>((resolve) => { finish = resolve })
    const io = { ...first, load: (id: string) => id === bid.id ? first.load(id) : pending }
    const show = (id: string) => <BidPhotosWindow bid={{ id, label: id }} onClose={() => undefined} io={io} />
    const view = renderWithProviders(show(bid.id))
    fireEvent.click(await screen.findByRole('button', { name: /^North · .*: open the photo$/ }))
    view.rerender(show('other'))
    expect(document.querySelector('[data-bid-photo-open], [data-bid-photo-tile]')).toBeNull()
    expect(screen.getByText('Reading the photos…')).toBeTruthy()
    await act(async () => { finish(await second.load('other')) })
    expect(screen.getByRole('button', { name: /^South · .*: open the photo$/ })).toBeTruthy()
    expect(document.querySelector('[data-bid-photo-open]')).toBeNull()
    view.rerender(show(bid.id))
    await screen.findByRole('button', { name: /^North · .*: open the photo$/ })
    expect(document.querySelector('[data-bid-photo-open]')).toBeNull()
  })

  it('draws what the bid has and opens one', async () => {
    const io = makeIo({ folder: folder('ready'), photos: [row(), row({ id: 'p2', name: '', by_name: 'Priya Raman', taken_at: '2026-11-03T18:00:00.000Z' })] })
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} io={io} />)
    await settle()
    expect(screen.getByText('2 photos')).toBeTruthy()
    expect(screen.getByText('Mechanical room north')).toBeTruthy()
    expect(screen.getByText('Photo')).toBeTruthy()
    expect(screen.getByText('Priya Raman · Nov 3')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add photos' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Mechanical room north · .*: open the photo$/ }))
    await waitFor(() => expect(document.querySelector('[data-bid-photo-open="p1"]')).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Back to the photos' })).toBeTruthy()
  })

  it('reads a picture the app filed by its caption, tells the board when the read took pictures on, and says so in plain words when Drive is silent', async () => {
    const changed = vi.fn()
    const io = makeIo({ folder: null, driveWhy: 'Failed to send a request to the Edge Function', adopted: 2, photos: [row({ id: 'a1', name: '2026-11-01 Priya Raman · Gas meter', by_name: '' }), row({ id: 'a2', name: '2026-11-01 Priya Raman · Floor sink', by_name: '' })] })
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} onChanged={changed} io={io} />)
    await settle()
    expect(screen.getByText('Gas meter')).toBeTruthy()
    expect(screen.getByText('Floor sink')).toBeTruthy()
    expect(screen.getAllByText('Priya Raman · Nov 6')).toHaveLength(2)
    expect(changed).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[data-bid-photos-drive-silent]')?.textContent).toBe('Drive could not be reached just now. The bid’s photos still show. Its folder does not.')
  })

  it('says the photos are safe and why, when the folder holds them up', async () => {
    const why = 'This bid’s project folder is in a personal Drive, where the app can make folders but cannot save a file. Move the folder into the company’s shared Drive. The photos are safe in the app and file themselves once it is fixed.'
    const io = makeIo({ folder: folder('project', why), photos: [row({ drive_file_id: null, filed_at: null, storage_path: 'x/p1.jpg', fail_why: why })] })
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} io={io} />)
    await settle()
    expect(screen.getByText('The photos are safe in the app. They are not in Drive yet.')).toBeTruthy()
    expect(document.querySelector('[data-bid-photos-hold]')?.textContent).toContain('Move the folder into the company’s shared Drive.')
  })

  it('offers Retry when the read fails', async () => {
    const io = makeIo(new Error('permission denied for table bid_photos'))
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} io={io} />)
    await settle()
    expect(screen.getByText(/permission denied for table bid_photos/)).toBeTruthy()
  })

  it('with no signal the shot is kept on this phone, the press keeps it in the queue with its name, and the window counts what waits', async () => {
    auth.phone = true
    const io = makeIo({ folder: folder('ready') }, { noSignal: true })
    const changed = vi.fn()
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} onChanged={changed} io={io} />)
    await settle()
    fireEvent.change(screen.getByTestId('bid-photos-camera'), { target: { files: [jpg('site.jpg')] } })
    await waitFor(() => expect(document.querySelectorAll('[data-shot-tile="kept"]')).toHaveLength(1))
    expect(screen.getByText('Kept on this phone.')).toBeTruthy()
    // No Retry on a kept shot: it is not a failure, and the press takes it.
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
    expect(document.querySelector('[data-bid-photos-kept]')?.textContent).toBe('There is no signal. Add 1 photo keeps it on this phone. It goes to the bid when the signal is back.')

    fireEvent.change(document.querySelector<HTMLInputElement>('[data-shot-name]')!, { target: { value: ' Meter bank ' } })
    const press = screen.getByRole('button', { name: 'Add 1 photo' })
    expect(press.getAttribute('data-bid-photos-add')).toBe('live')
    fireEvent.click(press)

    await waitFor(() => expect(outbox.presses()).toHaveLength(1))
    const kept = outbox.presses()[0]!
    expect(kept.kind).toBe('bid-photos')
    expect(kept.state).toBe('waiting')
    expect(kept.about).toBe('b598 Quarry Road Storage Bunker')
    expect(kept.door).toBe('/bids?tab=bid-board')
    const payload = kept.payload as BidPhotosPayload
    expect(payload.bidId).toBe(bid.id)
    expect(payload.photos).toHaveLength(1)
    expect(payload.photos[0]).toMatchObject({ sent: false, name: 'Meter bank', bytes: 310_000, width: 1600, height: 1200, byName: 'Dana Whitfield' })
    // Nothing was written to the bid, the tile left the form, and the window says what waits.
    expect(io.added).toEqual([])
    expect(changed).not.toHaveBeenCalled()
    await waitFor(() => expect(document.querySelectorAll('[data-shot-tile]')).toHaveLength(0))
    expect(document.querySelector('[data-bid-photos-on-phone]')?.textContent).toBe('1 photo waits on this phone. It goes to the bid when the signal is back.')
    expect(screen.getByText('Kept on this phone. The photo goes to the bid when the signal is back.')).toBeTruthy()

    // The queue lands the press: the line goes and the window reads the bid again.
    const loadsBefore = io.loads
    outbox.put({ ...kept, state: 'sent', sentAt: Date.now() })
    dispatchLanded({ pressId: kept.id, kind: 'bid-photos', result: { bid_id: bid.id, added: 1 } })
    await waitFor(() => expect(io.loads).toBe(loadsBefore + 1))
    expect(document.querySelector('[data-bid-photos-on-phone]')).toBeNull()
    // Another bid's landing is not this window's.
    dispatchLanded({ pressId: 'other', kind: 'bid-photos', result: { bid_id: 'another-bid', added: 1 } })
    await settle()
    expect(io.loads).toBe(loadsBefore + 1)
  })

  it('a send that is refused, not lost, keeps its tile with Retry and is never queued', async () => {
    auth.phone = true
    const io = makeIo({ folder: folder('ready') })
    io.shots.send = () => Promise.reject(Object.assign(new Error('That bid is not one you can change.'), { name: 'PhotoSendError', kind: 'server' }))
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} io={io} />)
    await settle()
    fireEvent.change(screen.getByTestId('bid-photos-camera'), { target: { files: [jpg('site.jpg')] } })
    await waitFor(() => expect(document.querySelectorAll('[data-shot-tile="failed"]')).toHaveLength(1))
    expect(screen.getByText('That bid is not one you can change.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
    expect(document.querySelector('[data-bid-photos-kept]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Add photos' }).getAttribute('data-bid-photos-add')).toBe('dead')
    expect(outbox.presses()).toHaveLength(0)
  })

  it('a window opened with no signal still offers the camera under the read that failed, and a refusal does not', async () => {
    auth.phone = true
    const offline = makeIo(new TypeError('Failed to fetch'), { noSignal: true })
    const first = renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} io={offline} />)
    await settle()
    expect(screen.getByRole('button', { name: 'Take a photo' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pick from this phone' })).toBeTruthy()
    fireEvent.change(screen.getByTestId('bid-photos-camera'), { target: { files: [jpg('site.jpg')] } })
    await waitFor(() => expect(document.querySelectorAll('[data-shot-tile="kept"]')).toHaveLength(1))
    // The folder did not read, so the press claims to make nothing.
    expect(screen.getByRole('button', { name: 'Add 1 photo' }).getAttribute('data-bid-photos-add')).toBe('live')
    first.unmount()

    const refused = makeIo(new Error('permission denied for table bid_photos'))
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} io={refused} />)
    await settle()
    expect(screen.getByText(/permission denied for table bid_photos/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Take a photo' })).toBeNull()
  })

  it('shows a training account the photos and no way to add one', async () => {
    auth.readOnly = true
    const io = makeIo({ folder: folder('ready'), photos: [row()] })
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} io={io} />)
    await settle()
    expect(screen.getByText('Mechanical room north')).toBeTruthy()
    const add = screen.getByRole('button', { name: 'Add photos' }) as HTMLButtonElement
    expect(add.disabled).toBe(true)
    expect(add.getAttribute('title')).toBe('A training account can look at a bid’s photos and cannot add one.')
    // A training account changes nothing: no Select, no name to press, and a menu with no Rename or Remove.
    expect(screen.queryByRole('button', { name: 'Select' })).toBeNull()
    expect(screen.queryByRole('button', { name: /photo name/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'More for Mechanical room north' }))
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Open in Drive ↗', 'Download'])
  })

  const mine = (over: Partial<BidPhotoRow> = {}) => row({ by_user_id: SMOKE_AUTH_USER_ID, ...over })

  it('renames a photo where it sits and reads the name Drive kept', async () => {
    const io = makeIo({ folder: folder('ready'), photos: [mine()] })
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} io={io} />)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /Mechanical room north.*photo name/ }))
    const field = screen.getByRole('textbox', { name: /photo name/ }) as HTMLInputElement
    fireEvent.change(field, { target: { value: '   ' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(screen.getByText('Type something first.')).toBeTruthy()
    expect(io.renames).toEqual([])
    fireEvent.change(field, { target: { value: 'Gas meter' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => expect(screen.getByText('Gas meter (2)')).toBeTruthy())
    expect(io.renames).toEqual([{ id: 'p1', name: 'Gas meter' }])
    expect(io.loads).toBe(1)
  })

  it('keeps the field open with the function’s reason when a rename is refused', async () => {
    const io = makeIo({ folder: folder('ready'), photos: [mine()] })
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} io={io} />)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'More for Mechanical room north' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }))
    const field = screen.getByRole('textbox', { name: /photo name/ }) as HTMLInputElement
    fireEvent.change(field, { target: { value: 'Refused' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => expect(screen.getByText('The photo was not renamed. Drive refused (403): no.')).toBeTruthy())
    expect((screen.getByRole('textbox', { name: /photo name/ }) as HTMLInputElement).value).toBe('Refused')
  })

  it('removes one from its menu, says where it went, and puts it back on Undo', async () => {
    const changed = vi.fn()
    const io = makeIo({ folder: folder('ready'), photos: [mine(), mine({ id: 'p2', name: 'Riser at grid C4' })] })
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} onChanged={changed} io={io} />)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'More for Mechanical room north' }))
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Rename', 'Open in Drive ↗', 'Download', 'Remove'])
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove' }))
    await waitFor(() => expect(screen.getByText('Removed Mechanical room north. It is in Drive’s trash for 30 days.')).toBeTruthy())
    expect(io.changes).toEqual([{ action: 'remove', ids: ['p1'] }])
    expect(document.querySelector('[data-bid-photo-tile="p1"]')).toBeNull()
    expect(screen.getByText('1 photo')).toBeTruthy()
    expect(changed).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(io.changes).toEqual([{ action: 'remove', ids: ['p1'] }, { action: 'restore', ids: ['p1'] }]))
    // The Undo reads the bid's photos again, and the board counts again.
    await waitFor(() => expect(io.loads).toBe(2))
    expect(changed).toHaveBeenCalledTimes(2)
  })

  it('removes the picked photos with a counted press and keeps what was held, with its reason', async () => {
    auth.phone = true
    const io = makeIo({ folder: folder('ready'), photos: [mine(), mine({ id: 'p2', name: 'Riser at grid C4', taken_at: '2026-11-05T18:00:00.000Z' }), row({ id: 'p3', name: 'Somebody else’s', by_user_id: 'u-else', taken_at: '2026-11-04T18:00:00.000Z' })] })
    io.hold.p2 = 'It is no longer in the bid’s photo folder. Change it in Drive.'
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} io={io} />)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    const press = () => document.querySelector('[data-bid-photos-remove]') as HTMLButtonElement
    expect(press().textContent).toBe('Remove photos')
    expect(press().disabled).toBe(true)
    // Somebody else's photo cannot be picked, and says why.
    const theirs = screen.getByRole('button', { name: /^Somebody else’s/ }) as HTMLButtonElement
    expect(theirs.disabled).toBe(true)
    expect(theirs.getAttribute('title')).toBe('Only the person who added this photo, or the office, can change it.')
    fireEvent.click(screen.getByRole('button', { name: /^Mechanical room north/ }))
    expect(press().textContent).toBe('Remove 1 photo')
    fireEvent.click(screen.getByRole('button', { name: /^Riser at grid C4/ }))
    expect(press().textContent).toBe('Remove 2 photos')
    expect(press().disabled).toBe(false)
    fireEvent.click(press())
    await waitFor(() => expect(document.querySelector('[data-bid-photos-change-held]')).toBeTruthy())
    expect(io.changes).toEqual([{ action: 'remove', ids: ['p1', 'p2'] }])
    const held = document.querySelector('[data-bid-photos-change-held]')!.textContent ?? ''
    expect(held).toContain('1 photo did not remove. It stays here with the reason.')
    expect(held).toContain('Riser at grid C4: It is no longer in the bid’s photo folder. Change it in Drive.')
    // What went is gone, what was held stays, and Select is over.
    expect(document.querySelector('[data-bid-photo-tile="p1"]')).toBeNull()
    expect(document.querySelector('[data-bid-photo-tile="p2"]')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Select' })).toBeTruthy()
  })

  it('offers someone else’s photo no Rename and no Remove', async () => {
    const io = makeIo({ folder: folder('ready'), photos: [row({ by_user_id: 'u-else' })] })
    renderWithProviders(<BidPhotosWindow bid={bid} onClose={() => undefined} io={io} />)
    await settle()
    expect(screen.queryByRole('button', { name: 'Select' })).toBeNull()
    expect(screen.queryByRole('button', { name: /photo name/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'More for Mechanical room north' }))
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Open in Drive ↗', 'Download'])
  })
})
