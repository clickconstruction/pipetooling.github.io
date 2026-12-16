import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { ESTIMATE_DOOR_WORDS, estimateDoorFor, estimateDoorHref, liveShareLinksForDoor, textDoorsFrom } from './estimateDoor'

const SUBJECT = 'Estimate #166 — Estimate for Evan Jarrow — $6,250 · Click Plumbing and Electrical'
const line = (set: Partial<{ channel: string; direction: string; subject: string | null; body: string }> = {}) => ({ channel: 'email', direction: 'out', subject: SUBJECT, body: SUBJECT, ...set })

describe('estimateDoorFor (v2.5698, punch list #139)', () => {
  it('reads the number off our estimate email, and knows when the words only repeat the subject', () => {
    expect(estimateDoorFor(line())).toEqual({ kind: 'estimate', number: 166, duplicate: true })
    expect(estimateDoorFor(line({ body: 'Hi Evan, here is the estimate.\nEstimate #166 …' }))).toEqual({ kind: 'estimate', number: 166, duplicate: false })
    expect(estimateDoorFor(line({ subject: 'Change order #80 — Added cleanout — $450 · Click Plumbing', body: 'Change order #80 — Added cleanout — $450 · Click Plumbing' }))).toEqual({ kind: 'change-order', number: 80, duplicate: true })
  })
  it('draws no door on anything else: their email, a text, a plain subject, no subject', () => {
    expect(estimateDoorFor(line({ direction: 'in' }))).toBeNull()
    expect(estimateDoorFor(line({ channel: 'text' }))).toBeNull()
    expect(estimateDoorFor(line({ subject: 'Re: Thursday' }))).toBeNull()
    expect(estimateDoorFor(line({ subject: null }))).toBeNull()
    expect(estimateDoorFor(line({ subject: 'Estimate #0 — nothing' }))).toBeNull()
  })
  it('a text’s door comes from its link’s token hash naming an estimate; a dead or unknown link names none (v2.5706)', () => {
    const doors = textDoorsFrom(
      [
        { id: 't1', hashes: ['AAA'] },
        { id: 't2', hashes: ['dead', 'bbb'] },
        { id: 't3', hashes: ['nope'] },
        { id: 't4', hashes: [] },
      ],
      [
        { number: 166, tokenHash: 'aaa', changeOrder: false },
        { number: 80, tokenHash: 'bbb', changeOrder: true },
      ],
    )
    expect([...doors.entries()]).toEqual([
      ['t1', { kind: 'estimate', number: 166, duplicate: false }],
      ['t2', { kind: 'change-order', number: 80, duplicate: false }],
    ])
  })
  it('a share link still working names its estimate; one that has run out, or whose end does not read, names none (v2.9733, #512)', () => {
    const now = Date.parse('2026-12-13T18:00:00Z')
    const live = liveShareLinksForDoor(
      [
        { number: 166, tokenHash: 'short', changeOrder: false, expiresAt: '2026-12-20T06:00:00+00:00' },
        { number: 80, tokenHash: 'co', changeOrder: true, expiresAt: '2026-12-13T12:00:01-06:00' },
        { number: 12, tokenHash: 'out', changeOrder: false, expiresAt: '2026-12-13T18:00:00Z' },
        // Later by its letters, earlier by its instant: 23:00 at +09:00 is 14:00 UTC.
        { number: 13, tokenHash: 'zone', changeOrder: false, expiresAt: '2026-12-13T23:00:00+09:00' },
        { number: 14, tokenHash: 'odd', changeOrder: false, expiresAt: 'soon' },
      ],
      now,
    )
    expect(live).toEqual([
      { number: 166, tokenHash: 'short', changeOrder: false },
      { number: 80, tokenHash: 'co', changeOrder: true },
    ])
    // Both link shapes through the one tie: the emailed link's hash, a live short link's, and a run-out one's.
    const doors = textDoorsFrom(
      [
        { id: 'emailed', hashes: ['long'] },
        { id: 'short', hashes: ['SHORT'] },
        { id: 'change', hashes: ['co'] },
        { id: 'ran-out', hashes: ['out'] },
      ],
      [{ number: 201, tokenHash: 'long', changeOrder: false }, ...live],
    )
    expect([...doors.entries()]).toEqual([
      ['emailed', { kind: 'estimate', number: 201, duplicate: false }],
      ['short', { kind: 'estimate', number: 166, duplicate: false }],
      ['change', { kind: 'change-order', number: 80, duplicate: false }],
    ])
  })
  it('names the press and the page, in plain words', () => {
    const d = estimateDoorFor(line())!
    expect(ESTIMATE_DOOR_WORDS.open(d)).toBe('Open estimate #166')
    expect(ESTIMATE_DOOR_WORDS.open({ kind: 'change-order', number: 80, duplicate: false })).toBe('Open change order #80')
    expect(estimateDoorHref(d)).toBe('/estimates/166')
    for (const words of [ESTIMATE_DOOR_WORDS.open(d), ESTIMATE_DOOR_WORDS.tip]) expect(plainWordsFailures(words), words).toEqual([])
  })
})
