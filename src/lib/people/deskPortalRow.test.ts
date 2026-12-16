import { describe, expect, it } from 'vitest'
import { deskPortalRow } from './deskPortalRow'

describe('the Person Desk’s Portal row', () => {
  it('says there is no link yet, and offers the press, for a sub never given a page', () => {
    expect(deskPortalRow('unminted')).toEqual({ chip: { tone: 'gray', words: 'No link yet' }, words: 'Nobody has been given their page.', offersCreate: true })
  })

  it('reads On only where a link lives', () => {
    expect(deskPortalRow('active')).toEqual({ chip: { tone: 'blue', words: 'On' }, words: 'Copy the link or manage it from the globe', offersCreate: false })
    expect(deskPortalRow('legacy-active').chip).toEqual({ tone: 'blue', words: 'On' })
  })

  it('reads Off for a portal turned off, and offers no new link over it', () => {
    const off = deskPortalRow('off')
    expect(off.chip).toEqual({ tone: 'red', words: 'Off' })
    expect(off.offersCreate).toBe(false)
  })

  it('says nothing of On or Off while the state loads', () => {
    expect(deskPortalRow(null)).toEqual({ chip: null, words: 'Loading…', offersCreate: false })
  })
})
