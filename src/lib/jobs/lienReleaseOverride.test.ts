import { describe, expect, it } from 'vitest'
import { RELEASE_OVERRIDE_EMPTY, RELEASE_OVERRIDE_WORDS, readReleaseOverride, releaseOverrideBoxTwo, releaseOverrideBoxesLeft, releaseOverrideKeptLines, releaseOverrideKeptWords, releaseOverrideRead, releaseOverrideLeft, releaseOverrideNow, releaseOverrideReady, type ReleaseOverrideDraft } from './lienReleaseOverride'
import { plainWordsFailures } from '../plainWords'
import { plainSentence } from '../valuesInPlace'
import type { BankCheck } from './checkCleared'

// Every name, id and day here is made up.
const all = { noReLien: true, fundsCleared: true, chainAgrees: true }
const draft = (over: Partial<ReleaseOverrideDraft> = {}): ReleaseOverrideDraft => ({ boxes: all, reason: 'Counsel asked for it.', note: 'I spoke with the leader and counsel.', ...over })
const who = { id: 'u1', name: ' R. Castellan ', role: 'assistant' }

describe('the count over the presses', () => {
  it('starts with everything to do', () => {
    expect(releaseOverrideLeft(RELEASE_OVERRIDE_EMPTY)).toBe('Still to do: 3 boxes, the reason and the note.')
  })

  it('counts one box as a box, and joins what is left', () => {
    expect(releaseOverrideLeft(draft({ boxes: { ...all, chainAgrees: false } }))).toBe('Still to do: 1 box.')
    expect(releaseOverrideLeft(draft({ boxes: { ...all, chainAgrees: false }, note: ' ' }))).toBe('Still to do: 1 box and the note.')
    expect(releaseOverrideLeft(draft({ reason: '', note: '' }))).toBe('Still to do: the reason and the note.')
    expect(releaseOverrideLeft(draft({ reason: '' }))).toBe('Still to do: the reason.')
  })

  it('says nothing is left once all is done', () => {
    expect(releaseOverrideLeft(draft())).toBe('Still to do: nothing.')
  })
})

describe('Release it anyway is live only when everything is done', () => {
  it('needs every box', () => {
    expect(releaseOverrideBoxesLeft({ noReLien: true, fundsCleared: false, chainAgrees: false })).toBe(2)
    for (const key of ['noReLien', 'fundsCleared', 'chainAgrees'] as const) expect(releaseOverrideReady(draft({ boxes: { ...all, [key]: false } }))).toBe(false)
  })

  it('needs words in both fields, and spaces are not words', () => {
    expect(releaseOverrideReady(draft({ reason: '   ' }))).toBe(false)
    expect(releaseOverrideReady(draft({ note: '' }))).toBe(false)
    expect(releaseOverrideReady(draft())).toBe(true)
  })
})

describe('what the job keeps', () => {
  it('keeps who, when, the three boxes, the reason and the note, trimmed', () => {
    expect(releaseOverrideNow(who, draft({ reason: ' Counsel asked for it. ' }), '2026-12-04T20:16:00Z')).toEqual({ by: 'u1', name: 'R. Castellan', role: 'assistant', at: '2026-12-04T20:16:00Z', boxes: all, reason: 'Counsel asked for it.', note: 'I spoke with the leader and counsel.' })
  })

  it('keeps nothing while the prompt is not ready, or with nobody signed in', () => {
    expect(releaseOverrideNow(who, draft({ note: '' }), '2026-12-04T20:16:00Z')).toBeNull()
    expect(releaseOverrideNow({ ...who, id: '' }, draft(), '2026-12-04T20:16:00Z')).toBeNull()
  })

  it('reads its own record back, and nothing from a row that holds none', () => {
    const kept = releaseOverrideNow(who, draft(), '2026-12-04T20:16:00Z')!
    expect(readReleaseOverride({ releaseOverride: kept, paymentDate: '2026-12-01' })).toEqual(kept)
    expect(readReleaseOverride({})).toBeNull()
    expect(readReleaseOverride(null)).toBeNull()
    expect(readReleaseOverride({ releaseOverride: 'yes' })).toBeNull()
    expect(readReleaseOverride({ releaseOverride: { by: 'u1' } })).toBeNull()
  })

  it('says it in one line', () => {
    const kept = releaseOverrideNow(who, draft(), '2026-12-04T20:16:00Z')!
    expect(releaseOverrideKeptWords(kept, () => 'Dec 4, 2026 at 2:16 PM', (r) => r)).toBe('R. Castellan, assistant, released this lien early on Dec 4, 2026 at 2:16 PM. All three boxes were ticked. Reason: Counsel asked for it. Note: I spoke with the leader and counsel.')
  })

  it('does not say a box was ticked when the kept record lacks one', () => {
    const kept = { ...releaseOverrideNow(who, draft(), '2026-12-04T20:16:00Z')!, boxes: { ...all, fundsCleared: false } }
    expect(releaseOverrideKeptWords(kept, () => 'Dec 4, 2026', () => '')).toContain('Not every box was ticked.')
  })
})

describe('the second box', () => {
  it('names the check’s confirmation date on a job paid by check', () => {
    expect(releaseOverrideBoxTwo(true, 'Dec 9, 2026')).toBe('I checked that the money actually cleared the account. For a check, today is past its confirmation date, Dec 9, 2026, because checks bounce.')
    expect(releaseOverrideBoxTwo(true, '')).toBe('I checked that the money actually cleared the account. For a check, today is past its confirmation date because checks bounce.')
  })

  it('ends after its first sentence when no check paid the job', () => {
    expect(releaseOverrideBoxTwo(false, 'Dec 9, 2026')).toBe('I checked that the money actually cleared the account.')
  })
})

describe('the prompt’s words', () => {
  it('are plain words', () => {
    for (const text of [...Object.values(RELEASE_OVERRIDE_WORDS), releaseOverrideBoxTwo(true, 'December 9'), releaseOverrideLeft(RELEASE_OVERRIDE_EMPTY)]) expect(plainWordsFailures(text), text).toEqual([])
  })
})

describe('what the saved release draws', () => {
  it('marks who and when, and keeps the reason and the note on lines of their own', () => {
    const kept = releaseOverrideNow(who, draft(), '2026-12-04T20:16:00Z')!
    const lines = releaseOverrideKeptLines(kept, () => 'December 4, 2026 at 2:16 PM', () => 'assistant')
    expect(plainSentence(lines.who)).toBe('R. Castellan, assistant, released this lien early on December 4, 2026 at 2:16 PM. All three boxes were ticked.')
    expect(lines.who).not.toBe(plainSentence(lines.who))
    expect(lines).toMatchObject({ reason: 'Counsel asked for it.', note: 'I spoke with the leader and counsel.' })
  })
})

describe('the facts on top of the prompt', () => {
  const TODAY = '2026-12-04'
  const bank = (over: Partial<BankCheck> = {}): BankCheck => ({ id: 'b1', amount: 4220, status: 'sent', depositedYmd: '2026-11-24', postedYmd: '2026-11-25', bankDayYmd: '2026-12-02', checkNumber: '1042', failureReason: null, ...over })
  const read = (over: Partial<Parameters<typeof releaseOverrideRead>[0]> = {}) => releaseOverrideRead({ job: ' Cedar Bend, Lot 7 ', owed: 4820, open: 600, payments: [], bank: [], todayYmd: TODAY, ...over })

  it('names the job, what is owed, how it was paid and what is still open', () => {
    const r = read({ payments: [{ amount: 4220, paid_on: '2026-12-03', payment_type: 'ACH', reference_number: null }] })
    expect(r.facts).toEqual([
      { key: 'job', label: 'Job', text: 'Cedar Bend, Lot 7' },
      { key: 'owed', label: 'Owed to us', money: 4820 },
      { key: 'paid', label: 'Paid by', text: 'Bank transfer, ', money: 4220 },
      { key: 'open', label: 'Still open', money: 600 },
    ])
    // Not a check: the second box ends after its first sentence (sheet 2, call 3).
    expect(r.boxTwo).toBe(RELEASE_OVERRIDE_WORDS.boxFundsCleared)
  })

  it('says so when no payment is recorded, and leaves out what it does not know', () => {
    const r = read({ job: '', owed: null })
    expect(r.facts).toEqual([
      { key: 'paid', label: 'Paid by', text: 'No payment is recorded.' },
      { key: 'open', label: 'Still open', money: 600 },
    ])
    expect(r.boxTwo).toBe(RELEASE_OVERRIDE_WORDS.boxFundsCleared)
  })

  it('leaves out what is still open on a job with nothing open and no payment (finding 810)', () => {
    expect(read({ open: 0 }).facts).toEqual([
      { key: 'job', label: 'Job', text: 'Cedar Bend, Lot 7' },
      { key: 'owed', label: 'Owed to us', money: 4820 },
      { key: 'paid', label: 'Paid by', text: 'No payment is recorded.' },
    ])
  })

  it('reads the bank for a check, and the second box names its confirmation date', () => {
    const r = read({ payments: [{ amount: 4220, paid_on: '2026-11-24', payment_type: 'Check', reference_number: '1042' }], bank: [bank()] })
    expect(r.facts.map((f) => [f.key, f.text ?? f.money])).toEqual([
      ['job', 'Cedar Bend, Lot 7'],
      ['owed', 4820],
      ['paid', 'Check 1042, '],
      ['bank', 'Cleared Dec 2'],
      ['open', 600],
    ])
    expect(r.boxTwo).toBe('I checked that the money actually cleared the account. For a check, today is past its confirmation date, Dec 2, because checks bounce.')
    // A check the bank never matched to a deposit: the window says so.
    expect(read({ payments: [{ amount: 4220, paid_on: '2026-11-24', payment_type: 'Check', reference_number: '1042' }] }).facts.find((f) => f.key === 'bank')?.text).toBe('No deposit found for this check.')
  })

  it('keeps its own words plain', () => {
    for (const f of read({ payments: [{ amount: 4220, paid_on: '2026-11-24', payment_type: 'Check', reference_number: '1042' }] }).facts) if (f.text) expect(plainWordsFailures(f.text), f.text).toEqual([])
  })
})
