import { describe, expect, it } from 'vitest'
import { APP_ORIGIN } from '../appOrigin'
import { PORTAL_SHORT_ORIGIN } from '../portal/portalShortOrigin'
import { PHOTO_LINK_SHORT_ORIGIN, photoLinkOrigin } from './photoLinkOrigin'

describe('photoLinkOrigin (punch list #501, step 5)', () => {
  it('the production app hands a photo link out on the short host', () => {
    expect(PHOTO_LINK_SHORT_ORIGIN).toBe('https://my.clickplumbing.com')
    expect(photoLinkOrigin(APP_ORIGIN)).toBe('https://my.clickplumbing.com')
    expect(photoLinkOrigin(`${APP_ORIGIN}/`)).toBe('https://my.clickplumbing.com')
  })

  it('is the host the portal address rides, so one Worker answers both', () => {
    expect(`${PHOTO_LINK_SHORT_ORIGIN}/`).toBe(PORTAL_SHORT_ORIGIN)
  })

  it('any other origin keeps its own, since the Worker bounces to the production app alone', () => {
    for (const own of ['http://localhost:5173', 'http://127.0.0.1:4173', 'https://pipetooling.github.io', 'https://www.clicktooling.com', 'https://clicktooling.com.example.test']) {
      expect(photoLinkOrigin(own)).toBe(own)
    }
    expect(photoLinkOrigin('http://localhost:5173/')).toBe('http://localhost:5173')
  })

  it('with no short host set, the production app hands out its own origin', () => {
    expect(photoLinkOrigin(APP_ORIGIN, null)).toBe(APP_ORIGIN)
  })

  it('a short host written with a slash still joins a path cleanly', () => {
    expect(photoLinkOrigin(APP_ORIGIN, 'https://my.example.test/')).toBe('https://my.example.test')
  })
})
