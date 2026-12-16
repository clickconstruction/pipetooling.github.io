/**
 * What a signing form still needs when Submit signature is pressed (finding 1050): the list in the page's order and
 * the toast's one sentence, in both languages.
 */
import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { SIGN_MISSING_ORDER, signMissingList, signMissingWords, type SignFormState, type SignMissing } from './signMissing'

const FULL: SignFormState = { name: 'Pat Sample', mode: 'type', drawn: false, copyGiven: true, consentAsked: true, consented: true, agreed: true }

describe('signMissingList', () => {
  it('is empty when the form can be sent, typed or drawn', () => {
    expect(signMissingList(FULL)).toEqual([])
    expect(signMissingList({ ...FULL, mode: 'draw', drawn: true })).toEqual([])
    // A form with no box to sign electronically is not held for one.
    expect(signMissingList({ ...FULL, consentAsked: false, consented: false })).toEqual([])
  })

  it('names each missing thing alone', () => {
    expect(signMissingList({ ...FULL, name: '   ' })).toEqual(['name'])
    expect(signMissingList({ ...FULL, mode: 'draw', drawn: false })).toEqual(['drawing'])
    expect(signMissingList({ ...FULL, copyGiven: false })).toEqual(['copy'])
    expect(signMissingList({ ...FULL, consented: false })).toEqual(['consent'])
    expect(signMissingList({ ...FULL, agreed: false })).toEqual(['agree'])
  })

  it('names every missing thing, in the page’s order from the top', () => {
    const empty: SignFormState = { name: '', mode: 'draw', drawn: false, copyGiven: false, consentAsked: true, consented: false, agreed: false }
    expect(signMissingList(empty)).toEqual(['name', 'drawing', 'copy', 'consent', 'agree'])
    expect(signMissingList(empty)).toEqual([...SIGN_MISSING_ORDER])
    // Type is chosen: a drawing is never asked, whatever the pad holds.
    expect(signMissingList({ ...empty, mode: 'type' })).toEqual(['name', 'copy', 'consent', 'agree'])
  })
})

describe('signMissingWords', () => {
  it('says nothing when nothing is missing', () => {
    expect(signMissingWords([], 'en')).toBeNull()
    expect(signMissingWords([], 'es')).toBeNull()
  })

  it('says one thing, two things and many, in the order handed', () => {
    expect(signMissingWords(['copy'], 'en')).toBe('Still needed: where your copy goes.')
    expect(signMissingWords(['name', 'agree'], 'en')).toBe('Still needed: your full name and a tick that you agree.')
    expect(signMissingWords(['name', 'copy', 'consent'], 'en')).toBe('Still needed: your full name, where your copy goes and a tick to sign electronically.')
    expect(signMissingWords(['drawing'], 'en')).toBe('Still needed: your drawn signature.')
  })

  it('says the two boxes as one thing when both are unticked', () => {
    expect(signMissingWords(['consent', 'agree'], 'en')).toBe('Still needed: a tick in both boxes.')
    expect(signMissingWords(['name', 'drawing', 'copy', 'consent', 'agree'], 'en')).toBe('Still needed: your full name, your drawn signature, where your copy goes and a tick in both boxes.')
  })

  it('says the same in Spanish, and English for a language it does not know', () => {
    expect(signMissingWords(['copy'], 'es')).toBe('Falta: a dónde va su copia.')
    expect(signMissingWords(['name', 'agree'], 'es')).toBe('Falta: su nombre completo y marcar que está de acuerdo.')
    expect(signMissingWords(['name', 'drawing', 'copy', 'consent', 'agree'], 'es')).toBe('Falta: su nombre completo, su firma dibujada, a dónde va su copia y marcar las dos casillas.')
    expect(signMissingWords(['consent'], 'es')).toBe('Falta: marcar que firma electrónicamente.')
    expect(signMissingWords(['name'], undefined)).toBe('Still needed: your full name.')
  })

  it('keeps every sentence it can say in plain words, none over 20 words', () => {
    const all: SignMissing[] = [...SIGN_MISSING_ORDER]
    // Every subset of the five, in the page's order.
    for (let mask = 1; mask < 1 << all.length; mask++) {
      const missing = all.filter((_, at) => mask & (1 << at))
      for (const lang of ['en', 'es'] as const) {
        const words = signMissingWords(missing, lang) ?? ''
        expect(words.split(/\s+/).length, words).toBeLessThanOrEqual(20)
        if (lang === 'en') expect(plainWordsFailures(words), words).toEqual([])
      }
    }
  })
})
