// @vitest-environment jsdom
/**
 * Render smoke for `/ph/<link>` (punch list #501, step 2): the page asks photo-share's open door once, draws the
 * shared photos with their words and a Save press each, says a link turned off or unknown in plain words, and offers
 * to try again when the read fails.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('../lib/publicFunctionStaffHeaders', () => ({ staffAwarePublicHeaders: async () => ({ apikey: 'anon', Authorization: 'Bearer anon' }) }))

import PhotoSharePage from './PhotoSharePage'

const TOKEN = 'k3Pw9xQaB7cD2eF4gH6iJ8'
const photo = (id: string, words: string) => ({ id, words, url: `https://abc.supabase.co/functions/v1/photo-share?t=${TOKEN}&p=${id}` })
const urls: string[] = []
let reply: () => Promise<{ ok: boolean; json: () => Promise<unknown> }>

beforeEach(() => {
  urls.length = 0
  reply = async () => ({ ok: true, json: async () => ({ kind: 'photos', job: 'ZZ Test Job', sentAt: '2026-12-08T20:16:00.000Z', endsAt: '2027-01-07T20:16:00.000Z', photos: [photo('a', 'Cleanout by the back fence'), photo('b', '')] }) })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      urls.push(url)
      return reply()
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open(path = `/ph/${TOKEN}`, save = vi.fn(async () => undefined)) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/ph/:link" element={<PhotoSharePage save={save} />} />
      </Routes>
    </MemoryRouter>,
  )
  return save
}

describe('PhotoSharePage', () => {
  it('draws the shared photos with their words, the day it closes, and nothing else of the job', async () => {
    const save = open()
    expect(await screen.findByRole('heading', { name: '2 photos' })).toBeTruthy()
    expect(screen.getByText('ZZ Test Job · sent December 8')).toBeTruthy()
    expect(screen.getByText('Cleanout by the back fence')).toBeTruthy()
    expect(screen.getByText('Photo 2')).toBeTruthy()
    expect(screen.getByText('This page closes on January 7.')).toBeTruthy()
    expect(document.querySelectorAll('img')).toHaveLength(2)
    expect(urls).toEqual([`${import.meta.env.VITE_SUPABASE_URL ?? 'undefined'}/functions/v1/photo-share?t=${TOKEN}`])
    expect(document.querySelector('[data-photo-share]')?.getAttribute('data-theme')).toBe('light')
    fireEvent.click(screen.getByRole('button', { name: 'Save: Cleanout by the back fence' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ id: 'a', fileName: 'photo-1.jpg' })))
  })

  it('offers the failed photo only, then clears the error on a successful retry', async () => {
    const save = open()
    save.mockRejectedValueOnce(new Error('Offline'))
    const press = await screen.findByRole('button', { name: 'Save: Cleanout by the back fence' })
    fireEvent.click(press)
    expect((await screen.findByRole('alert')).textContent).toContain('Download failed.')
    const fallback = screen.getByRole('link', { name: /Open original photo/ })
    expect(fallback.getAttribute('href')).toBe(photo('a', '').url)
    expect(fallback.getAttribute('rel')).toContain('noreferrer')
    fireEvent.click(press)
    await waitFor(() => expect(press.hasAttribute('disabled')).toBe(false))
    expect(save).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('the office’s preview flag rides to the open door, so its look is not counted', async () => {
    open(`/ph/${TOKEN}?preview=1`)
    await screen.findByRole('heading', { name: '2 photos' })
    expect(urls[0]).toContain('&preview=1')
  })

  it('a link turned off says so and asks nothing more of the reader', async () => {
    reply = async () => ({ ok: false, json: async () => ({ kind: 'off', why: 'cut' }) })
    open()
    expect(await screen.findByText('This link was turned off.')).toBeTruthy()
    expect(screen.getByText(/Ask .* for a new one\./)).toBeTruthy()
    expect(document.querySelectorAll('img')).toHaveLength(0)
  })

  it('a link that is not a link is never asked of the function', async () => {
    open('/ph/nope')
    expect(await screen.findByText('This link does not open any photos. Check that it was copied whole.')).toBeTruthy()
    expect(urls).toHaveLength(0)
  })

  it('a read that fails offers another try, which reads again', async () => {
    reply = async () => Promise.reject(new Error('offline'))
    open()
    expect(await screen.findByText('The photos did not open. Try again in a minute.')).toBeTruthy()
    reply = async () => ({ ok: true, json: async () => ({ kind: 'off', why: 'unknown' }) })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('This link does not open any photos. Check that it was copied whole.')).toBeTruthy()
    expect(urls).toHaveLength(2)
  })
})
