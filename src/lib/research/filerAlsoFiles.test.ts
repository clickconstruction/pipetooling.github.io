import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { alsoFilesFor, alsoFilesWords } from './filerAlsoFiles'

// Every person and company here is made up.
const PEOPLE = [
  { key: 'danawhitlock', companyKeys: ['sablecreekconstruction', 'haldencommercial', 'juniperridgepartners'] },
  { key: 'omarreyes', companyKeys: ['haldencommercial'] },
]

describe('also files for (punch list #465, step 4)', () => {
  it('counts the other companies a filer files for, whatever the spelling of the name', () => {
    expect(alsoFilesFor('Dana Whitlock', 'sablecreekconstruction', PEOPLE)).toEqual({ key: 'danawhitlock', others: 2 })
    expect(alsoFilesFor('DANA  WHITLOCK', 'haldencommercial', PEOPLE)).toEqual({ key: 'danawhitlock', others: 2 })
  })
  it('counts every company when this one is not among the person’s own', () => {
    expect(alsoFilesFor('Dana Whitlock', 'tallpinedevelopment', PEOPLE)).toEqual({ key: 'danawhitlock', others: 3 })
  })
  it('is nothing for a person who files for this company alone, a person not on the People side, and a blank', () => {
    expect(alsoFilesFor('Omar Reyes', 'haldencommercial', PEOPLE)).toBeNull()
    expect(alsoFilesFor('Lena Ortiz', 'haldencommercial', PEOPLE)).toBeNull()
    expect(alsoFilesFor('  ', 'haldencommercial', PEOPLE)).toBeNull()
    expect(alsoFilesFor('Dana Whitlock', 'sablecreekconstruction', [])).toBeNull()
  })
  it('says the line', () => {
    expect(plainSentence(alsoFilesWords(2))).toBe('Also files for 2 other companies')
    expect(plainSentence(alsoFilesWords(1))).toBe('Also files for 1 other company')
  })
})
