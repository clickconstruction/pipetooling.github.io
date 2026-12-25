import { describe, expect, it } from 'vitest'
import { peopleTabRows } from './peopleTabRows'
import { phoneTabRows } from '../phoneLayout/phoneTabRows'

describe('peopleTabRows', () => {
  it('a phone draws each row as one sliding line and leaves the title out, with the switch off', () => {
    expect(peopleTabRows({ narrow: true, phoneLayoutOn: false, barNamesPage: false })).toEqual({ oneLine: true, titleDrawn: false })
  })

  it('a phone with the switch on keeps the trial’s rule: the title stays where the top bar names no page', () => {
    expect(peopleTabRows({ narrow: true, phoneLayoutOn: true, barNamesPage: true })).toEqual({ oneLine: true, titleDrawn: false })
    expect(peopleTabRows({ narrow: true, phoneLayoutOn: true, barNamesPage: false })).toEqual({ oneLine: true, titleDrawn: true })
  })

  it('a desk reads the shared rule as it did', () => {
    for (const barNamesPage of [true, false]) {
      expect(peopleTabRows({ narrow: false, phoneLayoutOn: false, barNamesPage })).toEqual(phoneTabRows({ phoneLayoutOn: false, barNamesPage }))
    }
    expect(peopleTabRows({ narrow: false, phoneLayoutOn: false, barNamesPage: false })).toEqual({ oneLine: false, titleDrawn: true })
  })
})
