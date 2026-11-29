import { describe, expect, it } from 'vitest'
import { plainSentence, sentenceParts } from '../valuesInPlace'
import { formatYmdMonthDay } from './billedExpectedPay'
import { claimDeltaWords, correctionSetWords } from './lienClaimCorrection'
import { lienGateMonthLine, propertyKindLine, sharedWithWords } from './lienDeskGates'
import { wordingLineText, type LienNoticeFieldKey } from './lienNoticePreview'
import { correctionSetValues, lienNoticeValues, propertyKindLineValues, sharedWithValues, wordingLineValues } from './lienNoticePaneValues'

/** The values a marked sentence holds, as `kind:text`. */
const values = (marked: string) => sentenceParts(marked).flatMap((p) => (typeof p === 'string' ? [] : [`${p.kind}:${p.text}`]))

describe('lienNoticeValues', () => {
  it('marks every amount in the claim box’s line and leaves the words as they were', () => {
    const under = claimDeltaWords(-1_500, 33_500)
    expect(values(lienNoticeValues(under))).toEqual(['amount:$1,500', 'amount:$33,500'])
    expect(plainSentence(lienNoticeValues(under))).toBe(under)
    const over = claimDeltaWords(1_400, 9_800)
    expect(values(lienNoticeValues(over))).toEqual(['amount:$1,400'])
    expect(plainSentence(lienNoticeValues(over))).toBe(over)
  })

  it('marks a figure with cents, and one below zero as the kernels write it', () => {
    expect(values(lienNoticeValues('Paid $1,250.00, then $-1,400 on top'))).toEqual(['amount:$1,250.00', 'amount:$-1,400'])
  })

  it('marks a gate month’s month, hours, people and days', () => {
    const line = lienGateMonthLine('Jun 2026', 82.6, '3 people · 12 days')
    expect(values(lienNoticeValues(line))).toEqual(['month:Jun 2026', 'count:82.6 approved hours', 'count:3 people', 'days:12 days'])
    expect(plainSentence(lienNoticeValues(line))).toBe(line)
    const one = lienGateMonthLine('Jul 2026', 1, '1 person · 1 day')
    expect(values(lienNoticeValues(one))).toEqual(['month:Jul 2026', 'count:1 approved hour', 'count:1 person', 'days:1 day'])
    expect(plainSentence(lienNoticeValues(one))).toBe(one)
  })

  it('leaves a number that counts nothing, and a sentence with no value, as words', () => {
    expect(lienNoticeValues('Gate 4 of 5 is open')).toBe('Gate 4 of 5 is open')
    expect(lienNoticeValues('Nothing is billed on this job yet.')).toBe('Nothing is billed on this job yet.')
    expect(lienNoticeValues(null)).toBe('')
  })
})

describe('correctionSetValues', () => {
  const c = { setByName: 'Dana', setAt: '2026-09-10T15:00:00Z', reason: 'GC disputes the 8/14 change order' }

  it('marks who set the claim and when, and keeps the reason as the person’s words', () => {
    const marked = correctionSetValues(c, formatYmdMonthDay)
    expect(values(marked)).toEqual(['who:Dana', 'when:Sep 10'])
    expect(plainSentence(marked)).toBe(correctionSetWords(c, formatYmdMonthDay))
  })

  it('reads as the kernel’s words with no name or no day', () => {
    for (const shape of [{ ...c, setByName: '' }, { ...c, setAt: '' }, { ...c, setByName: '', setAt: '' }]) {
      expect(plainSentence(correctionSetValues(shape, formatYmdMonthDay))).toBe(correctionSetWords(shape, formatYmdMonthDay))
    }
  })
})

describe('wordingLineValues', () => {
  const two = ['ownerName', 'claimAmount'] as unknown as LienNoticeFieldKey[]

  it('marks how many values changed and who changed them', () => {
    expect(values(wordingLineValues(two, 'Dana'))).toEqual(['count:2 values', 'who:Dana'])
    expect(plainSentence(wordingLineValues(two, 'Dana'))).toBe(wordingLineText(two, 'Dana'))
    expect(values(wordingLineValues(two.slice(0, 1), null))).toEqual(['count:1 value'])
    expect(plainSentence(wordingLineValues(two.slice(0, 1), null))).toBe(wordingLineText(two.slice(0, 1), null))
  })

  it('has nothing to mark when nothing changed', () => {
    expect(wordingLineValues([], 'Dana')).toBe(wordingLineText([], 'Dana'))
  })
})

describe('propertyKindLineValues and sharedWithValues', () => {
  it('marks the kind and the county', () => {
    expect(values(propertyKindLineValues('residential', 'Bexar'))).toEqual(['kind:Residential', 'county:Bexar County'])
    expect(values(propertyKindLineValues('', 'Bexar'))).toEqual(['kind:Not set', 'county:Bexar County'])
    expect(values(propertyKindLineValues('commercial', ''))).toEqual(['kind:Commercial'])
    for (const [kind, county] of [['residential', 'Bexar'], ['', 'Bexar'], ['commercial', ''], [null, '']] as const) {
      expect(plainSentence(propertyKindLineValues(kind, county))).toBe(propertyKindLine(kind, county))
    }
  })

  it('marks each job that shares the property record', () => {
    expect(values(sharedWithValues(['Z101', 'Z102']))).toEqual(['job:Z101', 'job:Z102'])
    expect(plainSentence(sharedWithValues(['Z101', 'Z102']))).toBe(sharedWithWords(['Z101', 'Z102']))
    expect(sharedWithValues([])).toBe('')
  })
})
