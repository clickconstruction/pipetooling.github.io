import { describe, expect, it } from 'vitest'
import { PLAIN_WORDS_MAX_SENTENCE_WORDS } from '../plainWords'
import { allowLocationAlreadyWords, allowLocationSteps } from './allowLocation'
import { PHONE_KINDS, preciseSteps } from './preciseLocation'

describe('allowLocationSteps', () => {
  it('an iPhone is sent to its browser’s own row, and back to the press', () => {
    expect(allowLocationSteps('iphone-safari')).toEqual(['Open the Settings app.', 'Tap Privacy & Security, then Location Services.', 'Tap Safari Websites.', 'Tap While Using the App.', 'Come back to this screen and press again.'])
    expect(allowLocationSteps('iphone-home')[2]).toBe('Tap Safari Websites.')
    expect(allowLocationSteps('iphone-chrome')[2]).toBe('Tap Chrome.')
    expect(allowLocationSteps('iphone-other')[2]).toBe('Tap the browser you are using.')
  })

  it('an Android phone is sent to the browser’s App info', () => {
    expect(allowLocationSteps('android')).toEqual(['Press and hold the browser’s icon, then tap App info.', 'Tap Permissions, then Location.', 'Tap Allow only while using the app.', 'Come back to this screen and press again.'])
  })

  it('a desk, or a phone the page cannot tell, gets one line for each kind', () => {
    const lines = allowLocationSteps('other')
    expect(lines.map((l) => l.split(':')[0])).toEqual(['iPhone', 'Android', 'Computer'])
  })

  it('the way to the row is the Precise Location steps’ own, so a person learns one road', () => {
    for (const kind of PHONE_KINDS) {
      if (kind === 'other') continue
      const rowSteps = kind === 'android' ? 2 : 3
      expect(allowLocationSteps(kind).slice(0, rowSteps)).toEqual(preciseSteps(kind).slice(0, rowSteps))
    }
  })

  it('every sentence is within the plain-words length, for every phone', () => {
    for (const kind of PHONE_KINDS) {
      for (const text of [...allowLocationSteps(kind), allowLocationAlreadyWords(kind)]) {
        for (const sentence of text.split(/(?<=[.?])\s+/)) expect(sentence.split(/\s+/).length, sentence).toBeLessThanOrEqual(PLAIN_WORDS_MAX_SENTENCE_WORDS)
      }
    }
  })
})

describe('allowLocationAlreadyWords', () => {
  it('a no pressed on the page: an iPhone asks again on a new load, an Android browser keeps it beside the address', () => {
    expect(allowLocationAlreadyWords('iphone-safari')).toBe('Already allowed there? Load this page again. Press Allow when the phone asks.')
    expect(allowLocationAlreadyWords('android')).toBe('Already allowed there? In the browser, tap the icon beside the page’s address. Tap Permissions, then turn on Location.')
    expect(allowLocationAlreadyWords('other')).toBe('Already allowed there? Load this page again. Press Allow when it asks.')
  })
})
