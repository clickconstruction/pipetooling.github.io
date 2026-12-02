import { describe, expect, it } from 'vitest'
import { paperSignedDay, signedOnPaperSentence } from './paperSignedDay'
import { signedRecordRecordedDay } from './signedRecordWords'

// Every name here is made up.
describe('a paper’s signed day, one way on the row and in the record (finding 840)', () => {
  it('reads the day in the words Recorded uses, never as the kept digits', () => {
    expect(paperSignedDay('2026-12-01')).toBe('Dec 1, 2026')
    expect(paperSignedDay('2026-12-01')).toBe(signedRecordRecordedDay('2026-12-01'))
  })

  it('gives a day that does not read back as it is kept, and nothing for none', () => {
    expect(paperSignedDay('2026-02-30')).toBe('2026-02-30')
    expect(paperSignedDay(' sometime in May ')).toBe('sometime in May')
    expect(paperSignedDay(null)).toBe('')
    expect(paperSignedDay('')).toBe('')
  })

  it('writes the record’s sentence for a paper filed by hand', () => {
    expect(signedOnPaperSentence({ signedAt: '2026-12-01', printedName: 'Lena Park' })).toBe('Signed on paper on Dec 1, 2026 by Lena Park; the signature is on the scan, not typed.')
    expect(signedOnPaperSentence({ signedAt: null, printedName: 'Lena Park' })).toBe('Signed on paper by Lena Park; the signature is on the scan, not typed.')
    expect(signedOnPaperSentence({ signedAt: '2026-12-01', printedName: ' ' })).toBe('Signed on paper on Dec 1, 2026; the signature is on the scan, not typed.')
    expect(signedOnPaperSentence({})).toBe('Signed on paper; the signature is on the scan, not typed.')
  })
})
