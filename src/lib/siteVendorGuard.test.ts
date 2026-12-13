import { describe, expect, it } from 'vitest'
import { SITE_ASK_DOOR_PER_DAY, SITE_ASK_PER_DAY, SITE_ASK_PER_HOUR } from '../../supabase/functions/_shared/siteAskGuard'
import {
  SITE_VENDOR_AGAIN_PER_DAY,
  SITE_VENDOR_CAPS,
  SITE_VENDOR_DOOR_PER_DAY,
  SITE_VENDOR_LINES,
  SITE_VENDOR_PER_DAY,
  SITE_VENDOR_PER_HOUR,
  SITE_VENDOR_SUBJECT,
  SITE_VENDOR_THANKS,
  SITE_VENDOR_WORDS,
  readSiteVendor,
  siteVendorAllowed,
  siteVendorTrade,
} from '../../supabase/functions/_shared/siteVendorGuard'

/** Every name and number is made up. */
const TRADES = ['Concrete', 'Framing and drywall', 'Electrical']
const form = { company: 'ZZ Test Trade Co', trade: 'Concrete', name: 'ZZ Test Vendor', email: 'zz.test.vendor@example.com', phone: '(512) 555-0142', website: '' }
const read = (over: Record<string, unknown> = {}) => readSiteVendor({ ...form, ...over }, TRADES)

describe('a vendor applies: the four boxes (punch list #499, PR 2)', () => {
  it('reads a whole application', () => {
    expect(read()).toEqual({ ok: true, vendor: { company: 'ZZ Test Trade Co', trade: 'Concrete', name: 'ZZ Test Vendor', email: 'zz.test.vendor@example.com', phone: '+15125550142' } })
  })

  it('a phone is extra: an application with none is whole', () => {
    expect(read({ phone: '' })).toMatchObject({ ok: true, vendor: { phone: null } })
    expect(read({ phone: undefined })).toMatchObject({ ok: true, vendor: { phone: null } })
  })

  it('an email is needed, since the link goes by email alone', () => {
    expect(read({ email: '' })).toEqual({ ok: false, why: 'noEmail' })
    expect(read({ email: '  ' })).toEqual({ ok: false, why: 'noEmail' })
    expect(read({ email: 'zz.test at example.com' })).toEqual({ ok: false, why: 'badEmail' })
  })

  it('names each missing box in the form’s order', () => {
    expect(read({ company: ' ' })).toEqual({ ok: false, why: 'noCompany' })
    expect(read({ trade: '' })).toEqual({ ok: false, why: 'noTrade' })
    expect(read({ name: '' })).toEqual({ ok: false, why: 'noName' })
    expect(read({ company: '', trade: '', name: '' })).toEqual({ ok: false, why: 'noCompany' })
  })

  it('refuses a phone that is typed and is not ten digits', () => {
    expect(read({ phone: '555-0142' })).toEqual({ ok: false, why: 'badPhone' })
  })

  it('the hidden box filled is the trap, before any other box is read', () => {
    expect(read({ website: 'https://example.com' })).toEqual({ ok: false, why: 'trap' })
    expect(readSiteVendor({ website: 'x' }, TRADES)).toEqual({ ok: false, why: 'trap' })
  })

  it('refuses a web address inside a name, since the names go into a mail', () => {
    expect(read({ company: 'Win at https://example.com' })).toEqual({ ok: false, why: 'noLinks' })
    expect(read({ name: 'see www.example.com' })).toEqual({ ok: false, why: 'noLinks' })
    expect(read({ trade: 'http example' })).toEqual({ ok: false, why: 'noLinks' })
    // A plain company name with a dot in it is a name.
    expect(read({ company: 'ZZ Test St. Trade Co.' })).toMatchObject({ ok: true })
  })

  it('keeps each name on one line, trimmed and cut at its cap', () => {
    const got = read({ company: '  ZZ Test\nTrade   Co  ', name: `${'n'.repeat(200)}`, email: ' ZZ.Test.Vendor@Example.com ' })
    expect(got).toMatchObject({ ok: true, vendor: { company: 'ZZ Test Trade Co', email: 'zz.test.vendor@example.com' } })
    if (got.ok) expect(got.vendor.name).toHaveLength(SITE_VENDOR_CAPS.name)
  })

  it('drops everything it does not know: nothing in the post picks a vetting, a link or an id', () => {
    const got = read({ vetting_status: null, known: true, token: 'x', company_id: 'y', trades: ['Electrical', 'Concrete'] })
    expect(got).toEqual({ ok: true, vendor: { company: 'ZZ Test Trade Co', trade: 'Concrete', name: 'ZZ Test Vendor', email: 'zz.test.vendor@example.com', phone: '+15125550142' } })
  })

  it('a body that is not a form is a form with no boxes', () => {
    expect(readSiteVendor(null, TRADES)).toEqual({ ok: false, why: 'noCompany' })
    expect(readSiteVendor('company=x', TRADES)).toEqual({ ok: false, why: 'noCompany' })
  })
})

describe('the trade box (pick 499-Q)', () => {
  it('takes the app’s own word when what they typed is one, in any case', () => {
    expect(siteVendorTrade('framing AND drywall', TRADES)).toBe('Framing and drywall')
    expect(read({ trade: ' electrical ' })).toMatchObject({ ok: true, vendor: { trade: 'Electrical' } })
  })

  it('keeps a word off the list as typed', () => {
    expect(read({ trade: 'Elevators' })).toMatchObject({ ok: true, vendor: { trade: 'Elevators' } })
  })
})

describe('the vendor door’s limit (pick 499-P)', () => {
  it('is the ask’s numbers', () => {
    expect([SITE_VENDOR_PER_HOUR, SITE_VENDOR_PER_DAY, SITE_VENDOR_DOOR_PER_DAY]).toEqual([SITE_ASK_PER_HOUR, SITE_ASK_PER_DAY, SITE_ASK_DOOR_PER_DAY])
    expect(SITE_VENDOR_AGAIN_PER_DAY).toBe(3)
  })

  it('stops at each of the three counts', () => {
    expect(siteVendorAllowed({ lastHour: 0, lastDay: 0, doorLastDay: 0 })).toBe(true)
    expect(siteVendorAllowed({ lastHour: SITE_VENDOR_PER_HOUR - 1, lastDay: SITE_VENDOR_PER_DAY - 1, doorLastDay: SITE_VENDOR_DOOR_PER_DAY - 1 })).toBe(true)
    expect(siteVendorAllowed({ lastHour: SITE_VENDOR_PER_HOUR, lastDay: 0, doorLastDay: 0 })).toBe(false)
    expect(siteVendorAllowed({ lastHour: 0, lastDay: SITE_VENDOR_PER_DAY, doorLastDay: 0 })).toBe(false)
    expect(siteVendorAllowed({ lastHour: 0, lastDay: 0, doorLastDay: SITE_VENDOR_DOOR_PER_DAY })).toBe(false)
  })
})

describe('the words a vendor reads', () => {
  it('has words for every mistake and for the limit, and none names the trap', () => {
    for (const words of Object.values(SITE_VENDOR_WORDS)) {
      expect(words.trim().length).toBeGreaterThan(10)
      expect(words.toLowerCase()).not.toContain('website')
      expect(words.toLowerCase()).not.toContain('hidden')
    }
  })

  it('the thanks and the mail carry no link and none of the vendor’s words', () => {
    for (const words of [SITE_VENDOR_THANKS, SITE_VENDOR_SUBJECT, ...SITE_VENDOR_LINES]) {
      expect(words).not.toMatch(/https?:|\/t\//)
      expect(words).not.toContain('ZZ Test')
    }
  })
})
