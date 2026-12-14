// @vitest-environment jsdom
/**
 * Render smoke for `UnknownPath` (finding 762, punch list #471): the last route in `App.tsx`. An address this copy
 * of the app does not know asks for a newer build and loads the same address again once, before it offers the app’s start.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { UNKNOWN_PATH_LAND_MAX_MS, UNKNOWN_PATH_NO_BUILD_KEY, UNKNOWN_PATH_TRIED_KEY, UNKNOWN_PATH_WORDS } from '../lib/unknownPath'
import { UnknownPath } from './UnknownPath'

const hardReloadFromRoot = vi.hoisted(() => vi.fn())
vi.mock('../lib/hardReload', () => ({ hardReloadFromRoot }))
const pageHoldsTypedText = vi.hoisted(() => vi.fn(() => false))
vi.mock('../lib/typedText', () => ({ pageHoldsTypedText }))

type Worker = { waiting?: unknown; installing?: unknown; update: () => Promise<void> }

/** Stands the page behind a service worker, or behind none. */
function standBehind(worker: Worker | null, controlled = worker !== null) {
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { controller: controlled ? {} : null, getRegistration: async () => worker ?? undefined },
  })
}

function open(address: string) {
  return render(
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route path="/" element={<p>The app’s start</p>} />
        <Route path="/known" element={<p>A known page</p>} />
        <Route path="*" element={<UnknownPath />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('UnknownPath', () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
    hardReloadFromRoot.mockClear()
    pageHoldsTypedText.mockReturnValue(false)
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('an older kept copy with a newer build out says Loading… and loads the same address again, once', async () => {
    standBehind({
      update: async function (this: Worker) {
        this.installing = {}
      },
    })
    open('/contract/code?c=abc')
    expect(screen.getByRole('status').textContent).toBe(UNKNOWN_PATH_WORDS)
    await waitFor(() => expect(hardReloadFromRoot).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('The app’s start')).toBeNull()
    expect(JSON.parse(sessionStorage.getItem(UNKNOWN_PATH_TRIED_KEY) ?? 'null').address).toBe('/contract/code?c=abc')
    cleanup()

    // The reload landed and the address is still unknown: it offers the start, with no second reload.
    open('/contract/code?c=abc')
    expect(await screen.findByText('Go to start')).toBeTruthy()
    expect(hardReloadFromRoot).toHaveBeenCalledTimes(1)
  })

  it('a worker already waiting is a newer build with no ask', async () => {
    const update = vi.fn(async () => {})
    standBehind({ waiting: {}, update })
    open('/a-new-page')
    await waitFor(() => expect(hardReloadFromRoot).toHaveBeenCalledTimes(1))
    expect(update).not.toHaveBeenCalled()
  })

  it('no newer build: the address is unknown to every build, so it offers the start as before', async () => {
    standBehind({ update: async () => {} })
    open('/no-such-page')
    expect(await screen.findByText('Go to start')).toBeTruthy()
    expect(hardReloadFromRoot).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(UNKNOWN_PATH_TRIED_KEY)).toBeNull()
  })

  it('no worker in charge: offers the start, with no ask and no word', () => {
    const update = vi.fn(async () => {})
    standBehind({ update }, false)
    open('/no-such-page')
    expect(screen.getByText('Go to start')).toBeTruthy()
    expect(update).not.toHaveBeenCalled()
    expect(hardReloadFromRoot).not.toHaveBeenCalled()
    expect(screen.queryByText('The app’s start')).toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Go to start' }))
    expect(screen.getByText('The app’s start')).toBeTruthy()
  })

  it('an address the newest build itself did not know is not asked about again that day (an old bookmark)', async () => {
    // The page came from the network, with no worker in charge: the newest build, and it does not know the address.
    standBehind(null)
    open('/old-bookmark')
    expect(screen.getByText('Go to start')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem(UNKNOWN_PATH_NO_BUILD_KEY) ?? 'null').address).toBe('/old-bookmark')
    cleanup()

    // The next morning, in a new tab, behind a worker with a newer build out: the same address reloads nothing.
    sessionStorage.clear()
    standBehind({ waiting: {}, update: async () => {} })
    open('/old-bookmark')
    expect(screen.getByText('Go to start')).toBeTruthy()
    expect(hardReloadFromRoot).not.toHaveBeenCalled()
    cleanup()

    // Another address is its own question.
    open('/a-new-page')
    await waitFor(() => expect(hardReloadFromRoot).toHaveBeenCalledTimes(1))
  })

  it('offline: offers the start', () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    standBehind({ waiting: {}, update: async () => {} })
    open('/a-new-page')
    expect(screen.getByText('Go to start')).toBeTruthy()
    expect(hardReloadFromRoot).not.toHaveBeenCalled()
  })

  it('never reloads over words someone typed, before the ask or while it was out', async () => {
    pageHoldsTypedText.mockReturnValue(true)
    standBehind({ waiting: {}, update: async () => {} })
    open('/a-new-page')
    expect(screen.getByText('Go to start')).toBeTruthy()
    cleanup()

    pageHoldsTypedText.mockReturnValue(false)
    standBehind({
      update: async function (this: Worker) {
        pageHoldsTypedText.mockReturnValue(true)
        this.installing = {}
      },
    })
    open('/a-new-page')
    expect(await screen.findByText('Go to start')).toBeTruthy()
    expect(hardReloadFromRoot).not.toHaveBeenCalled()
  })

  it('a reload that never lands gives way to the start', async () => {
    vi.useFakeTimers()
    standBehind({ waiting: {}, update: async () => {} })
    open('/a-new-page')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(hardReloadFromRoot).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status').textContent).toBe(UNKNOWN_PATH_WORDS)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(UNKNOWN_PATH_LAND_MAX_MS)
    })
    expect(screen.getByText('Go to start')).toBeTruthy()
  })

  it('a known address never reaches it', () => {
    standBehind({ waiting: {}, update: async () => {} })
    open('/known')
    expect(screen.getByText('A known page')).toBeTruthy()
    expect(hardReloadFromRoot).not.toHaveBeenCalled()
  })
})
