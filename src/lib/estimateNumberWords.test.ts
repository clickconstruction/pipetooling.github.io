import { describe, expect, it } from 'vitest'
import { estimateNumberWords } from './estimateNumberWords'

describe('estimateNumberWords', () => {
  it('says which number it is', () => {
    expect(estimateNumberWords(229)).toBe('Estimate #229')
    expect(estimateNumberWords(' 41 ')).toBe('Estimate #41')
  })
  it('never leaves a bare mark when the number is not there yet', () => {
    expect(estimateNumberWords(null)).toBe('Estimate')
    expect(estimateNumberWords('')).toBe('Estimate')
  })
})
