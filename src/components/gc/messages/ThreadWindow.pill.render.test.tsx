// @vitest-environment jsdom
/**
 * Finding 351: a thread on a phone fills the screen and keeps its send press at its foot, where the app's *A new
 * version is ready* pill is pinned. The window marks the pill's store as a window that fills a phone for as long as it
 * is drawn, so the pill waits and shows when the thread closes. At a desk it marks nothing. Greg Paulk from the
 * spine's demo rows.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'

vi.mock('../../../hooks/useMeasuredWidth', () => ({ useMeasuredWidth: () => [{ current: null }, null] }))

import { ThreadWindow } from './ThreadWindow'
import type { MessagesWrites } from './messagesWrites'
import { renderWithProviders } from '../../../test/renderSmokeMocks'
import { DEMO_NOW } from '../../../lib/messages/messagesDemo'
import { spineMessagesView } from '../../../lib/messages/spineRows'
import type { JobTile } from '../../../lib/messages/jobTiles'
import { isPhoneSheetOpen, isPhoneWindowOpen, resetPhoneSheetOpenForTests, updatePillStands } from '../../../lib/phoneSheetOpen'

const realMatchMedia = window.matchMedia
function screenIs(phone: boolean) {
  window.matchMedia = ((query: string) => ({ matches: phone && query === '(max-width: 760px)', media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia
}
afterEach(() => {
  cleanup()
  window.matchMedia = realMatchMedia
  resetPhoneSheetOpenForTests()
})

const writes = (): MessagesWrites => ({
  nameContact: vi.fn(() => Promise.resolve(null)),
  tieMessage: vi.fn(() => Promise.resolve()),
  setDefaultJob: vi.fn(() => Promise.resolve()),
  addJob: vi.fn(() => Promise.resolve()),
  removeJob: vi.fn(() => Promise.resolve()),
  searchRecords: vi.fn(() => Promise.resolve([])),
  searchJobs: vi.fn(() => Promise.resolve([] as JobTile[])),
})
const open = () => renderWithProviders(<ThreadWindow contactId="c-greg" onClose={vi.fn()} slots={{ box: () => <button type="button">Send email…</button> }} view={spineMessagesView()} nowIso={DEMO_NOW} writes={writes()} />)
const stands = () => updatePillStands({ sheetOpen: isPhoneSheetOpen(), windowOpen: isPhoneWindowOpen() })

describe('a thread and the app’s new version pill (finding 351)', () => {
  it('on a phone the thread marks the store while it is drawn, so the pill waits, and unmarks it when it closes', () => {
    screenIs(true)
    expect(stands()).toBe('bottom')
    const thread = open()
    expect(screen.getByRole('dialog', { name: 'Greg Paulk: messages' })).toBeTruthy()
    expect(isPhoneWindowOpen()).toBe(true)
    expect(isPhoneSheetOpen()).toBe(false)
    expect(stands()).toBe('wait')
    thread.unmount()
    expect(isPhoneWindowOpen()).toBe(false)
    expect(stands()).toBe('bottom')
  })

  it('at a desk the thread marks nothing, and the pill stays at the foot', () => {
    screenIs(false)
    const thread = open()
    expect(screen.getByRole('dialog', { name: 'Greg Paulk: messages' })).toBeTruthy()
    expect(isPhoneWindowOpen()).toBe(false)
    expect(stands()).toBe('bottom')
    thread.unmount()
  })
})
