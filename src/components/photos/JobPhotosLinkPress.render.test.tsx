// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { JobPhotosLinkPress } from './JobPhotosLinkPress'
import type { JobPhotoLinkIo } from '../../lib/photos/jobPhotoLinkIo'
import type { AddedShot } from '../../lib/photos/jobPhotoShare'

afterEach(cleanup)

const shot = (id: string, description: string, shrunk = true): AddedShot => ({ id, description, shrunk })

function ioWith(over: Partial<JobPhotoLinkIo> = {}): JobPhotoLinkIo {
  return {
    randomBytes: (n) => new Uint8Array(n).fill(7),
    sha256: async () => new Uint8Array([171, 205]).buffer,
    origin: () => 'https://example.test',
    secret: async () => false,
    make: vi.fn(async () => {}),
    list: async () => [],
    cut: async () => {},
    canShareText: () => false,
    shareText: vi.fn(async () => true),
    copy: vi.fn(async () => {}),
    ...over,
  }
}

describe('JobPhotosLinkPress', () => {
  it('makes a link in one press, writes its hash and never the link, then copies it at a desk', async () => {
    const io = ioWith()
    const onMade = vi.fn()
    render(<JobPhotosLinkPress shots={[shot('p1', 'Cleanout'), shot('p2', 'Shutoff'), shot('p3', 'Raw', false)]} jobId="j1" jobLabel="ZZ Test Job" userId="u1" site="open" io={io} onMade={onMade} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Make a link to 2 photos' }))
    const copy = await screen.findByRole('button', { name: 'Copy the link' })
    expect(io.make).toHaveBeenCalledWith({ token_hash: 'abcd', job_id: 'j1', photo_ids: ['p1', 'p2'], made_by: 'u1' })
    expect(onMade).toHaveBeenCalledWith([shot('p1', 'Cleanout'), shot('p2', 'Shutoff')])
    const url = 'https://example.test/ph/BwcHBwcHBwcHBwcHBwcHBw'
    expect(screen.getByText(url)).toBeTruthy()
    expect(JSON.stringify(vi.mocked(io.make).mock.calls)).not.toContain('BwcHBwcH')
    fireEvent.click(copy)
    await waitFor(() => expect(io.copy).toHaveBeenCalledWith(url))
    expect(await screen.findByText('The link is copied. Paste it into a text or an email.')).toBeTruthy()
  })

  it('on a phone the second press hands the link and its words to the share sheet', async () => {
    const io = ioWith({ canShareText: () => true })
    render(<JobPhotosLinkPress shots={[shot('p1', 'Cleanout')]} jobId="j1" jobLabel="ZZ Test Job" userId="u1" site="open" io={io} onMade={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Make a link to 1 photo' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Share the link' }))
    expect(io.shareText).toHaveBeenCalledWith('ZZ Test Job: 1 photo. https://example.test/ph/BwcHBwcHBwcHBwcHBwcHBw')
    expect(await screen.findByText('The link was handed to your phone. The job’s activity says so.')).toBeTruthy()
  })

  it('on the production app the link shown, copied and shared is the short address', async () => {
    const short = 'https://my.clickplumbing.com/ph/BwcHBwcHBwcHBwcHBwcHBw'
    const io = ioWith({ origin: () => 'https://clicktooling.com' })
    const first = render(<JobPhotosLinkPress shots={[shot('p1', 'Cleanout')]} jobId="j1" jobLabel="ZZ Test Job" userId="u1" site="open" io={io} onMade={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Make a link to 1 photo' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Copy the link' }))
    expect(screen.getByText(short)).toBeTruthy()
    await waitFor(() => expect(io.copy).toHaveBeenCalledWith(short))
    expect(await screen.findByText('The link is copied. Paste it into a text or an email.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('clicktooling.com')
    first.unmount()

    const phone = ioWith({ origin: () => 'https://clicktooling.com', canShareText: () => true })
    render(<JobPhotosLinkPress shots={[shot('p1', 'Cleanout')]} jobId="j1" jobLabel="ZZ Test Job" userId="u1" site="open" io={phone} onMade={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Make a link to 1 photo' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Share the link' }))
    expect(phone.shareText).toHaveBeenCalledWith(`ZZ Test Job: 1 photo. ${short}`)
    expect(await screen.findByText('The link was handed to your phone. The job’s activity says so.')).toBeTruthy()
  })

  it('at a secret site it says why and offers no press', async () => {
    const io = ioWith()
    render(<JobPhotosLinkPress shots={[shot('p1', 'Cleanout')]} jobId="j1" jobLabel="ZZ Test Job" userId="u1" site="secret" io={io} onMade={() => {}} />)
    expect(await screen.findByText('This job’s site is kept secret, so its photos do not leave by a link or a share.')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
    expect(io.make).not.toHaveBeenCalled()
  })

  it('a refusal shows the database’s reason and makes no link', async () => {
    const onMade = vi.fn()
    const io = ioWith({ make: vi.fn(async () => Promise.reject({ message: 'new row violates row-level security policy' })) })
    render(<JobPhotosLinkPress shots={[shot('p1', 'Cleanout')]} jobId="j1" jobLabel="ZZ Test Job" userId="u1" site="open" io={io} onMade={onMade} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Make a link to 1 photo' }))
    expect(await screen.findByText(/row-level security/)).toBeTruthy()
    expect(onMade).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Copy the link' })).toBeNull()
  })

  it('while the site is being checked, and when the check failed, the press is dead with its count', () => {
    const io = ioWith()
    const { rerender } = render(<JobPhotosLinkPress shots={[shot('p1', 'Cleanout')]} jobId="j1" jobLabel="ZZ Test Job" userId="u1" site="reading" io={io} onMade={() => {}} />)
    expect((screen.getByRole('button', { name: 'Make a link to 1 photo' }) as HTMLButtonElement).disabled).toBe(true)
    rerender(<JobPhotosLinkPress shots={[shot('p1', 'Cleanout')]} jobId="j1" jobLabel="ZZ Test Job" userId="u1" site="unread" io={io} onMade={() => {}} />)
    expect((screen.getByRole('button', { name: 'Make a link to 1 photo' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/could not be checked/)).toBeTruthy()
  })
})
