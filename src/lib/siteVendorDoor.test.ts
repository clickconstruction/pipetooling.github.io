import { describe, expect, it } from 'vitest'
import type { SiteAskCounts } from '../../supabase/functions/_shared/siteAskGuard'
import { answerSiteVendor, type SiteVendorIo, type SiteVendorLanded, type SiteVendorLanding } from '../../supabase/functions/_shared/siteVendorDoor'
import {
  SITE_VENDOR_AGAIN_PER_DAY,
  SITE_VENDOR_DOOR_PER_DAY,
  SITE_VENDOR_FAILED,
  SITE_VENDOR_PER_DAY,
  SITE_VENDOR_PER_HOUR,
  SITE_VENDOR_THANKS,
  SITE_VENDOR_WORDS,
} from '../../supabase/functions/_shared/siteVendorGuard'

/** Every name and number is made up. */
const TRADES = ['Concrete', 'Electrical']
const form = { company: 'ZZ Test Trade Co', trade: 'concrete', name: 'ZZ Test Vendor', email: 'zz.test.vendor@example.com', phone: '(512) 555-0142', website: '' }
const HASH = 'b'.repeat(64)
const MAIL = { to: 'zz.test.vendor@example.com', token: 'c'.repeat(64), companyId: '00000000-0000-0000-0000-0000004992c0', company: 'ZZ Test Trade Co', contactName: 'ZZ Test Vendor' }
const fresh: SiteVendorLanded = { limited: false, existing: false, mail: MAIL }

/** A made-up database and mail service that remember what the door asked of them. */
function world(over: { counts?: SiteAskCounts | Error; land?: SiteVendorLanded | Error; send?: boolean | Error } = {}) {
  const counts = over.counts ?? { lastHour: 0, lastDay: 0, doorLastDay: 0 }
  const land = over.land ?? fresh
  const send = over.send ?? true
  const calls = { counts: [] as string[], land: [] as SiteVendorLanding[], send: [] as NonNullable<SiteVendorLanded['mail']>[] }
  const io: SiteVendorIo = {
    async counts(hash) {
      calls.counts.push(hash)
      if (counts instanceof Error) throw counts
      return counts
    },
    async land(l) {
      calls.land.push(l)
      if (land instanceof Error) throw land
      return land
    },
    async send(mail) {
      calls.send.push(mail)
      if (send instanceof Error) throw send
      return send
    },
  }
  return { io, calls }
}

const thanks = (outcome: string) => ({ status: 200, body: { ok: true, thanks: SITE_VENDOR_THANKS }, outcome })
const failed = (outcome: string) => ({ status: 500, body: { ok: false, code: 'failed', error: SITE_VENDOR_FAILED }, outcome })

describe('the vendor’s public door: one post, in order (punch list #499, PR 2)', () => {
  it('a whole application is counted, landed once with the kernel’s limits, then mailed to the address the database handed back', async () => {
    const { io, calls } = world()
    expect(await answerSiteVendor(form, HASH, io, TRADES)).toEqual(thanks('applied'))
    expect(calls.counts).toEqual([HASH])
    expect(calls.land).toEqual([
      {
        addressHash: HASH,
        perHour: SITE_VENDOR_PER_HOUR,
        perDay: SITE_VENDOR_PER_DAY,
        doorPerDay: SITE_VENDOR_DOOR_PER_DAY,
        againPerDay: SITE_VENDOR_AGAIN_PER_DAY,
        company: 'ZZ Test Trade Co',
        trade: 'Concrete',
        name: 'ZZ Test Vendor',
        email: 'zz.test.vendor@example.com',
        phone: '+15125550142',
      },
    ])
    expect(calls.send).toEqual([MAIL])
  })

  it('the answer never carries the link', async () => {
    const { io } = world()
    const answer = await answerSiteVendor(form, HASH, io, TRADES)
    expect(JSON.stringify(answer)).not.toContain(MAIL.token)
    expect(JSON.stringify(answer)).not.toContain('/t/')
  })

  it('the hidden box filled hears the same thanks, and nothing is read, written or mailed', async () => {
    const { io, calls } = world()
    expect(await answerSiteVendor({ ...form, website: 'x' }, HASH, io, TRADES)).toEqual(thanks('trap'))
    expect(calls).toEqual({ counts: [], land: [], send: [] })
  })

  it('a mistake is said in the page’s words before anything is read, written or mailed', async () => {
    const { io, calls } = world()
    expect(await answerSiteVendor({ ...form, email: '' }, HASH, io, TRADES)).toEqual({ status: 422, body: { ok: false, code: 'noEmail', error: SITE_VENDOR_WORDS.noEmail }, outcome: 'refused:noEmail' })
    expect(calls).toEqual({ counts: [], land: [], send: [] })
  })

  it('past the limit by the count, nothing is written or mailed', async () => {
    const { io, calls } = world({ counts: { lastHour: SITE_VENDOR_PER_HOUR, lastDay: SITE_VENDOR_PER_HOUR, doorLastDay: SITE_VENDOR_PER_HOUR } })
    expect(await answerSiteVendor(form, HASH, io, TRADES)).toEqual({ status: 429, body: { ok: false, code: 'limited', error: SITE_VENDOR_WORDS.limited }, outcome: 'limited' })
    expect(calls.land).toEqual([])
    expect(calls.send).toEqual([])
  })

  it('past the limit under the write’s own lock, nothing is mailed', async () => {
    const { io, calls } = world({ land: { limited: true, existing: false, mail: null } })
    expect((await answerSiteVendor(form, HASH, io, TRADES)).status).toBe(429)
    expect(calls.send).toEqual([])
  })

  it('a company already on record hears the same thanks, and the address on record is mailed (pick 499-O)', async () => {
    const onRecord = { ...MAIL, to: 'office@zz-test-on-record.example.com', company: 'ZZ Test On Record', contactName: 'ZZ Test Keeper' }
    const { io, calls } = world({ land: { limited: false, existing: true, mail: onRecord } })
    expect(await answerSiteVendor(form, HASH, io, TRADES)).toEqual(thanks('again'))
    // The typed address is not where it goes: the database's answer is.
    expect(calls.send).toEqual([onRecord])
  })

  it('nothing to mail hears the same thanks and mails nothing', async () => {
    const { io, calls } = world({ land: { limited: false, existing: true, mail: null } })
    expect(await answerSiteVendor(form, HASH, io, TRADES)).toEqual(thanks('quiet'))
    expect(calls.send).toEqual([])
  })

  it('a count that does not read, or a write that does not land, fails with nothing mailed', async () => {
    const a = world({ counts: new Error('down') })
    expect(await answerSiteVendor(form, HASH, a.io, TRADES)).toEqual(failed('failed'))
    expect(a.calls.land).toEqual([])
    const b = world({ land: new Error('down') })
    expect(await answerSiteVendor(form, HASH, b.io, TRADES)).toEqual(failed('failed'))
    expect(b.calls.send).toEqual([])
  })

  it('a mail that does not go asks for a second try', async () => {
    const refused = world({ send: false })
    expect(await answerSiteVendor(form, HASH, refused.io, TRADES)).toEqual(failed('mailFailed'))
    const thrown = world({ send: new Error('down') })
    expect(await answerSiteVendor(form, HASH, thrown.io, TRADES)).toEqual(failed('mailFailed'))
  })
})
