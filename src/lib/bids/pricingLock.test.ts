import { describe, expect, it } from 'vitest'
import {
  PRICING_REVISE_STORAGE_KEY,
  formatSentDay,
  lockForWrite,
  pricingLockChipText,
  pricingLockChipTextFor,
  pricingLockFor,
  pricingLockState,
  pricingLockedMessage,
  pricingLockedMessageFor,
  pricingNotSentWords,
  pricingReviseToast,
  readRevisedBids,
  writeRevisedBid,
  type LockVersion,
} from './pricingLock'
import type { VersionSendRow } from './versionSends'

describe('pricingLock (v2.3591)', () => {
  it('is open until the bid is sent, locked once it is, revising when this session said so', () => {
    expect(pricingLockState({ bidDateSent: null, bidId: 'b1', revised: new Set() })).toBe('open')
    expect(pricingLockState({ bidDateSent: '2026-07-01', bidId: null, revised: new Set(['b1']) })).toBe('open')
    expect(pricingLockState({ bidDateSent: '2026-07-01', bidId: 'b1', revised: new Set() })).toBe('locked')
    expect(pricingLockState({ bidDateSent: '2026-07-01', bidId: 'b1', revised: new Set(['b1']) })).toBe('revising')
    expect(pricingLockState({ bidDateSent: '2026-07-01', bidId: 'b1', revised: new Set(['b2']) })).toBe('locked')
  })

  it('names the sent day, with the year only when it is not this year', () => {
    expect(formatSentDay('2026-07-01', 2026)).toBe('Jul 1')
    expect(formatSentDay('2025-09-22', 2026)).toBe('Sep 22, 2025')
    expect(formatSentDay('2026-07-01T12:00:00Z', 2026)).toBe('Jul 1')
    expect(formatSentDay('garbage', 2026)).toBe('garbage')
    expect(pricingLockedMessage('2026-07-01', 2026)).toBe('This bid was sent Jul 1 — press Revise on the Pricing header to change its prices.')
  })

  it('words the chip for each state and stays off on an unsent bid', () => {
    expect(pricingLockChipText('open', '2026-07-01', 2026)).toBeNull()
    expect(pricingLockChipText('locked', null, 2026)).toBeNull()
    expect(pricingLockChipText('locked', '2026-07-01', 2026)).toBe('Sent Jul 1 · pricing locked')
    expect(pricingLockChipText('revising', '2025-07-01', 2026)).toBe('Revising a bid sent Jul 1, 2025')
  })

  it('round-trips the revised set through session storage and tolerates junk', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) } }
    expect(readRevisedBids(storage).size).toBe(0)
    expect([...writeRevisedBid(storage, 'b1', true)]).toEqual(['b1'])
    expect([...writeRevisedBid(storage, 'b2', true)]).toEqual(['b1', 'b2'])
    expect([...writeRevisedBid(storage, 'b1', false)]).toEqual(['b2'])
    expect(store.get(PRICING_REVISE_STORAGE_KEY)).toBe('["b2"]')
    store.set(PRICING_REVISE_STORAGE_KEY, '{not json')
    expect(readRevisedBids(storage).size).toBe(0)
    store.set(PRICING_REVISE_STORAGE_KEY, '[1, "", "b3"]')
    expect([...readRevisedBids(storage)]).toEqual(['b3'])
    expect(readRevisedBids(null).size).toBe(0)
    const broken = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } }
    expect(readRevisedBids(broken).size).toBe(0)
    expect(() => writeRevisedBid(broken, 'b1', true)).not.toThrow()
  })
})

describe('pricingLockFor: the lock asks about the open version (v2.9864)', () => {
  // A bid sent with its versions on record: the base went out Oct 1, the rebid was copied from it later.
  const BASE: LockVersion = { id: 'v-base', name: 'Base', created_at: '2026-09-20T15:00:00Z', source_bid_version_id: null }
  const REBID: LockVersion = { id: 'v-rebid', name: 'Rebid', created_at: '2026-11-05T15:00:00Z', source_bid_version_id: 'v-base' }
  const VERSIONS = [BASE, REBID]
  const send = (bid_version_id: string, sent_on: string): VersionSendRow => ({ bid_version_id, sent_on, value: null, created_at: `${sent_on}T12:00:00Z` })
  const lock = (over: Partial<Parameters<typeof pricingLockFor>[0]> = {}) =>
    pricingLockFor({ bidId: 'b1', bidDateSent: '2026-10-01', versionId: 'v-base', versions: VERSIONS, sends: [send('v-base', '2026-10-01')], revised: new Set(), ...over })

  it('a bid that was never sent is open, whatever version is open', () => {
    expect(lock({ bidDateSent: null }).state).toBe('open')
    expect(lock({ bidDateSent: null }).notSent).toBeNull()
    expect(lock({ bidId: null }).state).toBe('open')
  })

  it('case 1: the open version has a send row of its own, so it is locked on its own day', () => {
    const view = lock()
    expect(view).toMatchObject({ state: 'locked', scope: 'version', sentOn: '2026-10-01', versionName: 'Base', reviseKey: 'v-base' })
    expect(pricingLockChipTextFor(view, 2026)).toBe('Version "Base" sent Oct 1 · pricing locked')
    expect(pricingLockedMessageFor(view, 2026)).toBe('Version "Base" was sent Oct 1. Press Revise on the Pricing header to change its prices.')
  })

  it('case 1: the day is the version\'s latest send, not the bid\'s first', () => {
    const view = lock({ versionId: 'v-rebid', sends: [send('v-base', '2026-10-01'), send('v-rebid', '2026-11-10'), send('v-rebid', '2026-11-20')] })
    expect(view).toMatchObject({ state: 'locked', scope: 'version', sentOn: '2026-11-20' })
  })

  it('case 2: a version with no send row beside one that has one is open, and the words name the one that went out', () => {
    const view = lock({ versionId: 'v-rebid' })
    expect(view).toMatchObject({ state: 'open', scope: null, reviseKey: null, notSent: { sentOn: '2026-10-01', other: 'Base', others: 1 } })
    expect(pricingLockChipTextFor(view, 2026)).toBeNull()
    expect(pricingNotSentWords(view, 2026)).toBe('This version has not been sent. Version "Base" went out Oct 1.')
  })

  it('case 2: with more than one version sent, the words count them and name the last day', () => {
    const third: LockVersion = { id: 'v-three', name: 'Value engineered', created_at: '2026-11-12T15:00:00Z', source_bid_version_id: 'v-rebid' }
    const view = lock({ versionId: 'v-three', versions: [...VERSIONS, third], sends: [send('v-base', '2026-10-01'), send('v-rebid', '2026-11-10')] })
    expect(view.state).toBe('open')
    expect(pricingNotSentWords(view, 2026)).toBe('This version has not been sent. 2 other versions went out, the last on Nov 10.')
  })

  it('case 2: a version made before the send and left off the letter is open too, since the send names the version that went', () => {
    const early: LockVersion = { id: 'v-early', name: 'Scratch', created_at: '2026-09-25T15:00:00Z', source_bid_version_id: 'v-base' }
    expect(lock({ versionId: 'v-early', versions: [...VERSIONS, early] }).state).toBe('open')
  })

  it('case 3: a bid with no versions keeps the bid-wide lock, and Revise keys on the bid', () => {
    const view = lock({ versionId: null, versions: [], sends: [] })
    expect(view).toMatchObject({ state: 'locked', scope: 'bid', sentOn: '2026-10-01', versioned: false, reviseKey: 'b1' })
    expect(pricingLockChipTextFor(view, 2026)).toBe('Sent Oct 1 · pricing locked')
    expect(pricingLockedMessageFor(view, 2026)).toBe(pricingLockedMessage('2026-10-01', 2026))
    expect(lock({ versionId: null, versions: [], sends: [], revised: new Set(['b1']) }).state).toBe('revising')
  })

  it('case 3: a send with no version on record locks the version that was there when it went out', () => {
    // The bid went out by a hand stamp while it had no versions. Both versions were made afterwards:
    // the first holds what went out (it is no copy), the second is a copy of it.
    const kept: LockVersion = { id: 'v-kept', name: 'To Plans', created_at: '2026-12-22T15:00:00Z', source_bid_version_id: null }
    const view = lock({ bidDateSent: '2026-08-04', versionId: 'v-kept', versions: [kept], sends: [] })
    expect(view).toMatchObject({ state: 'locked', scope: 'bid', sentOn: '2026-08-04', versioned: true, reviseKey: 'v-kept' })
    expect(pricingLockChipTextFor(view, 2026)).toBe('Sent Aug 4 · pricing locked')
    expect(pricingLockedMessageFor(view, 2026)).toBe('This bid was sent Aug 4 — press Revise on the Pricing header to change its prices.')
  })

  it('case 3: sends that are not read yet, or a read that failed, keep the bid-wide lock', () => {
    expect(lock({ versionId: 'v-rebid', sends: null })).toMatchObject({ state: 'locked', scope: 'bid' })
    expect(lock({ versionId: 'v-rebid', sends: undefined })).toMatchObject({ state: 'locked', scope: 'bid' })
  })

  it('case 3: a version the list does not hold is never cleared', () => {
    expect(lock({ bidDateSent: '2026-08-04', versionId: 'v-unknown', sends: [] })).toMatchObject({ state: 'locked', scope: 'bid' })
  })

  it('case 4: a copy made on a later day than a send with no version on record is open', () => {
    const kept: LockVersion = { id: 'v-kept', name: 'To Plans', created_at: '2026-12-22T15:00:00Z', source_bid_version_id: null }
    const copy: LockVersion = { id: 'v-copy', name: 'Rebid', created_at: '2026-12-22T15:05:00Z', source_bid_version_id: 'v-kept' }
    const view = lock({ bidDateSent: '2026-08-04', versionId: 'v-copy', versions: [kept, copy], sends: [] })
    expect(view).toMatchObject({ state: 'open', notSent: { sentOn: '2026-08-04', other: null, others: 0 } })
    expect(pricingNotSentWords(view, 2026)).toBe('This version has not been sent. The bid went out Aug 4, before this version was made.')
  })

  it('case 4: a copy made the day of that send, or before it, stays locked, since it may be what went out', () => {
    const sameDay: LockVersion = { id: 'v-same', name: 'Rebid', created_at: '2026-08-04T20:00:00Z', source_bid_version_id: 'v-base' }
    const before: LockVersion = { id: 'v-before', name: 'Option B', created_at: '2026-07-30T20:00:00Z', source_bid_version_id: 'v-base' }
    expect(lock({ bidDateSent: '2026-08-04', versionId: 'v-same', versions: [BASE, sameDay], sends: [] })).toMatchObject({ state: 'locked', scope: 'bid' })
    expect(lock({ bidDateSent: '2026-08-04', versionId: 'v-before', versions: [BASE, before], sends: [] })).toMatchObject({ state: 'locked', scope: 'bid' })
  })

  it('case 4: the day a version was made is read in the company time zone', () => {
    // 03:30 UTC on Aug 5 is still the evening of Aug 4 in the company zone: the day of the send, so no clearance.
    const lateEvening: LockVersion = { id: 'v-late', name: 'Rebid', created_at: '2026-08-05T03:30:00Z', source_bid_version_id: 'v-base' }
    expect(lock({ bidDateSent: '2026-08-04', versionId: 'v-late', versions: [BASE, lateEvening], sends: [] }).state).toBe('locked')
  })

  it('a bid sent by hand before its first send row keeps the hand send in doubt for a version with no row', () => {
    // Sent by hand Aug 4, then one version marked sent Nov 10: the Aug 4 send is on no version.
    const sends = [send('v-rebid', '2026-11-10')]
    expect(lock({ bidDateSent: '2026-08-04', versionId: 'v-base', sends })).toMatchObject({ state: 'locked', scope: 'bid', sentOn: '2026-08-04' })
    expect(lock({ bidDateSent: '2026-08-04', versionId: 'v-rebid', sends })).toMatchObject({ state: 'locked', scope: 'version', sentOn: '2026-11-10' })
    const later: LockVersion = { id: 'v-later', name: 'Round 3', created_at: '2026-11-15T15:00:00Z', source_bid_version_id: 'v-rebid' }
    expect(lock({ bidDateSent: '2026-08-04', versionId: 'v-later', versions: [...VERSIONS, later], sends }).state).toBe('open')
  })

  it('Revise on one version leaves the other locked', () => {
    const sends = [send('v-base', '2026-10-01'), send('v-rebid', '2026-11-10')]
    const revised = new Set(['v-base'])
    expect(lock({ sends, revised })).toMatchObject({ state: 'revising', scope: 'version' })
    expect(lock({ versionId: 'v-rebid', sends, revised })).toMatchObject({ state: 'locked', scope: 'version' })
    expect(pricingLockChipTextFor(lock({ sends, revised }), 2026)).toBe('Revising version "Base", sent Oct 1')
  })

  it('a bid\'s id left in the session is honored where the lock is bid-wide, never for a version locked by its own send', () => {
    const revised = new Set(['b1'])
    expect(lock({ revised }).state).toBe('locked')
    const kept: LockVersion = { id: 'v-kept', name: 'To Plans', created_at: '2026-12-22T15:00:00Z', source_bid_version_id: null }
    const bidWide = lock({ bidDateSent: '2026-08-04', versionId: 'v-kept', versions: [kept], sends: [], revised })
    expect(bidWide.state).toBe('revising')
    expect(pricingLockChipTextFor(bidWide, 2026)).toBe('Revising this version of a bid sent Aug 4')
  })

  it('a version with no name reads as this version', () => {
    const nameless = lock({ versions: [{ id: 'v-base', name: '  ' }] })
    expect(pricingLockChipTextFor(nameless, 2026)).toBe('This version sent Oct 1 · pricing locked')
    expect(pricingLockedMessageFor(nameless, 2026)).toBe('This version was sent Oct 1. Press Revise on the Pricing header to change its prices.')
    expect(pricingNotSentWords(lock({ versionId: 'v-rebid', versions: [{ id: 'v-base' }, REBID] }), 2026)).toBe('This version has not been sent. Another version went out Oct 1.')
  })

  it('a write asks the open price\'s own version too: a locked owner refuses through the version beside it', () => {
    const open = lock({ versionId: 'v-rebid' })
    const owner = lock()
    expect(lockForWrite(open, owner)).toBe(owner)
    expect(lockForWrite(open, null)).toBe(open)
    expect(lockForWrite(open, lock({ revised: new Set(['v-base']) }))).toBe(open)
  })

  it('words the Revise toast by what the lock covers', () => {
    expect(pricingReviseToast(lock(), true)).toBe('Revising version "Base". The sent number stays on the record. The grid and the letter will move. Other versions stay as they are.')
    expect(pricingReviseToast(lock({ versionId: null, versions: [], sends: [] }), true)).toBe('Revising a sent bid — the sent number stays on the record; the grid and the letter will move.')
    expect(pricingReviseToast(lock(), false)).toBe('Pricing locked again.')
    expect(pricingNotSentWords(lock(), 2026)).toBeNull()
    expect(pricingLockChipText('locked', '2026-10-01', 2026)).toBe('Sent Oct 1 · pricing locked')
    expect(pricingLockState({ bidDateSent: '2026-10-01', bidId: 'b1', revised: new Set() })).toBe('locked')
  })
})
